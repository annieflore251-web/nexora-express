<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import AppShell from '~/components/layout/AppShell.vue'
import MetricCard from '~/components/ui/MetricCard.vue'
import StatusBadge from '~/components/ui/StatusBadge.vue'
import CourierMap from '~/components/maps/CourierMap.vue'
import { useNexoraApi } from '~/composables/useNexoraApi'

const { request, restoreSession } = useNexoraApi()

const stats = ref([
  { title: 'Total colis', value: '0', delta: 'Chargement…', tone: 'cyan' as const, icon: '▣' },
  { title: 'En cours', value: '0', delta: 'Chargement…', tone: 'amber' as const, icon: '◫' },
  { title: 'Livrés', value: '0', delta: 'Chargement…', tone: 'emerald' as const, icon: '✓' },
  { title: 'Échecs', value: '0', delta: 'Chargement…', tone: 'rose' as const, icon: '!' },
])

const parcels = ref([] as Array<{ trackingNumber: string; recipient: string; zone: string; status: string; fee: number; variant: 'info' | 'warning' | 'success' | 'danger' }>)
const agencies = ref([] as Array<{ name: string; city: string; active: boolean }>)
const loading = ref(false)
const error = ref('')

const formatCurrency = (value: number) => new Intl.NumberFormat('fr-SN', { style: 'currency', currency: 'XOF', maximumFractionDigits: 0 }).format(value)

const statusText: Record<string, string> = {
  OUT_FOR_DELIVERY: 'En cours de livraison',
  AWAITING_DELIVERY: 'En attente de livraison',
  DELIVERED: 'Livré',
  DELIVERY_FAILED: 'Échec de livraison',
  RECEIVED: 'Reçu',
  REGISTERED: 'Enregistré',
  RETURNED: 'Retourné',
}

const revenue = computed(() => parcels.value.reduce((sum, parcel) => sum + (parcel.fee || 0), 0))

async function loadDashboardData() {
  loading.value = true
  error.value = ''

  try {
    const [statsRes, parcelsRes, agenciesRes] = await Promise.all([
      request('/dashboard/stats'),
      request('/parcels?page=1&limit=5'),
      request('/agencies'),
    ])

    if (statsRes.ok) {
      const payload = await statsRes.json()
      const byStatus = payload.parcelsByStatus || {}
      stats.value = [
  {
    title: 'Total colis',
    value: String(payload.totalParcels ?? 0),
    delta: 'Total enregistré',
    tone: 'cyan',
    icon: '▣',
  },
  {
    title: 'En cours',
    value: String(byStatus.OUT_FOR_DELIVERY ?? 0),
    delta: 'En livraison',
    tone: 'amber',
    icon: '◫',
  },
  {
    title: 'Livrés',
    value: String(byStatus.DELIVERED ?? 0),
    delta: 'Livraisons terminées',
    tone: 'emerald',
    icon: '✓',
  },
  {
    title: 'Échecs',
    value: String(byStatus.DELIVERY_FAILED ?? 0),
    delta: 'Livraisons échouées',
    tone: 'rose',
    icon: '!',
  },
]
    }

    if (parcelsRes.ok) {
      const payload = await parcelsRes.json()
      const list = Array.isArray(payload.parcels) ? payload.parcels : Array.isArray(payload.data) ? payload.data : []
      parcels.value = list.slice(0, 4).map((parcel: any) => ({
        trackingNumber: parcel.trackingNumber,
        recipient: parcel.recipientName,
       zone: parcel.deliveryZone ?? parcel.destinationCity ?? '—',
        status: parcel.status,
        fee: parcel.deliveryFee ?? 0,
        variant:
  parcel.status === 'DELIVERED'
    ? 'success'
    : parcel.status === 'OUT_FOR_DELIVERY'
      ? 'info'
      : parcel.status === 'AWAITING_DELIVERY'
        ? 'warning'
        : parcel.status === 'DELIVERY_FAILED'
          ? 'danger'
          : 'info',
      }))
    }

    if (agenciesRes.ok) {
      const payload = await agenciesRes.json()
      const list = Array.isArray(payload.agencies) ? payload.agencies : Array.isArray(payload.data) ? payload.data : []
      agencies.value = list.slice(0, 3).map((agency: any) => ({
        name: agency.name,
        city: agency.city ?? 'N/A',
        active: agency.isActive ?? agency.active ?? true,
      }))
    }
  } catch (fetchError) {
    console.error('Unable to load dashboard data from the backend:', fetchError)
    error.value = 'Les données du tableau de bord ne sont pas disponibles pour le moment.'
  } finally {
    loading.value = false
  }
}

onMounted(async () => {
  restoreSession()
  await loadDashboardData()
})
</script>

<template>
  <AppShell>
    <div class="space-y-6">
      <div v-if="loading" class="text-sm text-slate-400">Chargement des données…</div>
      <div v-else-if="error" class="rounded-xl border border-rose-500/40 bg-rose-500/5 p-4 text-sm text-rose-200">{{ error }}</div>

      <div v-else class="space-y-6">
        <div class="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <MetricCard v-for="item in stats" :key="item.title" :title="item.title" :value="item.value" :delta="item.delta" :tone="item.tone" :icon="item.icon" />
        </div>

        <CourierMap />
        
        <div class="grid gap-6 xl:grid-cols-[1.8fr_0.7fr_0.7fr]">
          <div class="panel p-5">
            <div class="mb-4 flex items-center justify-between">
              <h3 class="text-lg font-bold text-white">Activité récente</h3>
              <button class="secondary-btn px-3 py-1.5 text-xs">Voir tout</button>
            </div>

            <div class="overflow-x-auto">
              <table class="min-w-full text-left text-sm">
                <thead class="text-slate-400">
                  <tr>
                    <th class="pb-3 pr-4">Suivi</th>
                    <th class="pb-3 pr-4">Destinataire</th>
                    <th class="pb-3 pr-4">Zone</th>
                    <th class="pb-3 pr-4">Statut</th>
                    <th class="pb-3">Frais</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="parcel in parcels" :key="parcel.trackingNumber" class="border-t border-slate-800 text-slate-200">
                    <td class="py-3 pr-4 font-medium text-cyan-200">{{ parcel.trackingNumber }}</td>
                    <td class="py-3 pr-4">{{ parcel.recipient }}</td>
                    <td class="py-3 pr-4">{{ parcel.zone }}</td>
                    <td class="py-3 pr-4">
                      <StatusBadge :status="statusText[parcel.status] ?? parcel.status" :variant="parcel.variant" />
                    </td>
                    <td class="py-3">{{ formatCurrency(parcel.fee) }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <div class="panel p-5">
            <h3 class="text-lg font-bold text-white">Recettes</h3>
            <div class="mt-4 rounded-2xl border border-cyan-500/20 bg-cyan-500/5 p-4">
              <div class="text-[10px] uppercase tracking-[0.18em] text-slate-400">Total confirmé</div>
              <div class="mt-3 text-3xl font-black text-white">{{ formatCurrency(revenue) }}</div>
            </div>
           <p class="mt-4 text-sm text-slate-400">
  Les statistiques détaillées des paiements ne sont pas encore disponibles.
</p>
          </div>

          <div class="panel p-5">
            <h3 class="text-lg font-bold text-white">Couverture des agences</h3>
            <div class="mt-4 space-y-4">
              <div v-for="agency in agencies" :key="agency.name" class="flex items-center justify-between gap-3 border-b border-slate-800 pb-3 last:border-none last:pb-0">
                <div>
                  <div class="font-semibold text-white">{{ agency.name }}</div>
                  <div class="text-xs text-slate-400">{{ agency.city }}</div>
                </div>
                <StatusBadge :status="agency.active ? 'Actif' : 'Inactif'" :variant="agency.active ? 'success' : 'neutral'" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </AppShell>
</template>
