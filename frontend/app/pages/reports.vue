<script setup lang="ts">
import { onMounted, ref } from 'vue'
import AppShell from '~/components/layout/AppShell.vue'
import MetricCard from '~/components/ui/MetricCard.vue'
import { useNexoraApi } from '~/composables/useNexoraApi'

const { request } = useNexoraApi()

const metrics = ref([
  { title: 'Livraison à temps', value: '0%', delta: 'Chargement…', tone: 'emerald' as const, icon: '↗' },
  { title: 'Livraisons échouées', value: '0%', delta: 'Chargement…', tone: 'rose' as const, icon: '!' },
  { title: 'Temps moyen de tournée', value: '0 min', delta: 'Chargement…', tone: 'cyan' as const, icon: '⏱' },
])
const reportRows = ref<Array<{ name: string; completed: number; failed: number; onTime: number }>>([])
const loading = ref(false)
const error = ref('')

async function loadReports() {
  loading.value = true
  error.value = ''

  try {
    const [statsRes, reportRes] = await Promise.all([
      request('/dashboard/stats'),
      request('/dashboard/delivery-report/export'),
    ])

    if (statsRes.ok) {
      const payload = await statsRes.json()
      const totals = payload.totalParcels ?? 0
      const delivered = payload.parcelsByStatus?.DELIVERED ?? 0
      const failed = payload.parcelsByStatus?.DELIVERY_FAILED ?? 0
      const onTimePct = totals ? Math.round((delivered / totals) * 100) : 0

      metrics.value = [
        { title: 'Livraison à temps', value: `${onTimePct}%`, delta: '+2,1 % par rapport à la semaine dernière', tone: 'emerald', icon: '↗' },
        { title: 'Livraisons échouées', value: `${failed ? Math.round((failed / Math.max(totals, 1)) * 100) : 0}%`, delta: '-0,7 % par rapport au cycle précédent', tone: 'rose', icon: '!' },
        { title: 'Temps moyen de tournée', value: `${payload.avgDeliveryMinutes ?? 0} min`, delta: '-7 min d’amélioration', tone: 'cyan', icon: '⏱' },
      ]
    }

    if (reportRes.ok) {
      const payload = await reportRes.json()
      const list = Array.isArray(payload.regions) ? payload.regions : Array.isArray(payload.data) ? payload.data : []
      reportRows.value = list.map((row: any) => ({
        name: row.region ?? row.name ?? 'Région',
        completed: Number(row.completed ?? row.delivered ?? 0),
        failed: Number(row.failed ?? row.deliveryFailed ?? 0),
        onTime: Number(row.onTime ?? row.ontime ?? row.punctuality ?? 0),
      }))
    }
  } catch (fetchError) {
    console.error('Unable to load reports from backend:', fetchError)
    error.value = 'Impossible de charger les rapports depuis le backend.'
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  loadReports()
})
</script>

<template>
  <AppShell>
    <div class="space-y-6">
      <div v-if="loading" class="text-sm text-slate-400">Chargement des rapports…</div>
      <div v-else-if="error" class="rounded-xl border border-rose-500/40 bg-rose-500/5 p-4 text-sm text-rose-200">{{ error }}</div>

      <div v-else class="space-y-6">
        <div class="grid gap-4 md:grid-cols-3">
          <MetricCard v-for="item in metrics" :key="item.title" :title="item.title" :value="item.value" :delta="item.delta" :tone="item.tone" :icon="item.icon" />
        </div>

        <div class="panel p-5">
          <div class="mb-4 flex items-center justify-between gap-3">
            <h3 class="text-lg font-bold text-white">Rapport de livraison régional</h3>
            <button class="secondary-btn px-3 py-1.5 text-xs" type="button" @click="loadReports">Actualiser</button>
          </div>
          <div class="overflow-x-auto">
            <table class="min-w-full text-left text-sm">
              <thead class="text-slate-400">
                <tr>
                  <th class="pb-3 pr-4">Région</th>
                  <th class="pb-3 pr-4">Terminés</th>
                  <th class="pb-3 pr-4">Échecs</th>
                  <th class="pb-3">Taux ponctualité</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="row in reportRows" :key="row.name" class="border-t border-slate-800 text-slate-200">
                  <td class="py-3 pr-4 font-medium text-white">{{ row.name }}</td>
                  <td class="py-3 pr-4">{{ row.completed }}</td>
                  <td class="py-3 pr-4">{{ row.failed }}</td>
                  <td class="py-3">{{ row.onTime }}%</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  </AppShell>
</template>
