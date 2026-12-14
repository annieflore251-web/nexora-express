<script setup lang="ts">
import { onMounted, ref } from 'vue'
import AppShell from '~/components/layout/AppShell.vue'
import StatusBadge from '~/components/ui/StatusBadge.vue'
import { useNexoraApi } from '~/composables/useNexoraApi'

type Agency = {
  id?: string
  name: string
  code?: string
  city?: string
  parcels: number
  active: boolean
}

const { request } = useNexoraApi()
const agencies = ref<Agency[]>([])
const loading = ref(false)
const error = ref('')
const formMessage = ref('')
const agencyForm = ref({
  name: '',
  code: '',
  city: '',
  isActive: true,
})

async function loadAgencies() {
  loading.value = true
  error.value = ''

  try {
    const response = await request('/agencies')

    if (!response.ok) {
      throw new Error(`Request failed with status ${response.status}`)
    }

    const payload = await response.json()
    const list = Array.isArray(payload.agencies) ? payload.agencies : Array.isArray(payload.data) ? payload.data : []

    agencies.value = list.map((agency: any) => ({
      id: agency.id,
      name: agency.name ?? 'Agence inconnue',
      code: agency.code ?? agency.shortCode ?? 'N/A',
      city: agency.city ?? 'N/A',
      parcels: agency._count?.parcels ?? agency.parcels ?? 0,
      active: agency.isActive ?? agency.active ?? true,
    }))
  } catch (fetchError) {
    console.error('Unable to load agencies from the backend:', fetchError)
    error.value = 'Impossible de charger les agences depuis le backend.'
    agencies.value = []
  } finally {
    loading.value = false
  }
}

async function submitAgency() {
  formMessage.value = ''

  if (!agencyForm.value.name.trim() || !agencyForm.value.city.trim()) {
    formMessage.value = 'Le nom et la ville de l’agence sont obligatoires.'
    return
  }

  try {
    const response = await request('/agencies', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: agencyForm.value.name.trim(),
        code: agencyForm.value.code.trim(),
        city: agencyForm.value.city.trim(),
        isActive: Boolean(agencyForm.value.isActive),
      }),
    })

    const payload = await response.json()

    if (!response.ok || !payload.success) {
      throw new Error(payload.message || 'La création de l’agence a échoué.')
    }

    formMessage.value = `L’agence ${payload.agency?.name || agencyForm.value.name} a bien été enregistrée.`
    agencyForm.value = { name: '', code: '', city: '', isActive: true }
    await loadAgencies()
  } catch (fetchError) {
    console.error('Unable to create agency:', fetchError)
    formMessage.value = fetchError instanceof Error ? fetchError.message : 'L’enregistrement de l’agence a échoué.'
  }
}

onMounted(() => {
  loadAgencies()
})
</script>

<template>
  <AppShell>
    <div class="space-y-6">
      <div class="panel p-5">
        <div class="mb-6 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 class="text-2xl font-black text-white">Réseau d’agences</h2>
            <p class="mt-1 text-sm text-slate-400">Planification de couverture et performance du réseau terrain.</p>
          </div>
        </div>

        <div class="mb-6 rounded-2xl border border-slate-800 bg-slate-950/70 p-4">
          <div class="grid gap-4 md:grid-cols-3">
            <div>
              <label class="label">Nom de l’agence</label>
              <input v-model="agencyForm.name" class="input" type="text" placeholder="Dakar Central" />
            </div>
            <div>
              <label class="label">Code</label>
              <input v-model="agencyForm.code" class="input" type="text" placeholder="DKC" />
            </div>
            <div>
              <label class="label">Ville</label>
              <input v-model="agencyForm.city" class="input" type="text" placeholder="Dakar" />
            </div>
          </div>

          <div class="mt-4 flex items-center justify-between gap-4">
            <label class="flex items-center gap-2 text-sm text-slate-200">
              <input v-model="agencyForm.isActive" type="checkbox" />
              Agence active
            </label>
            <button class="primary-btn" @click="submitAgency">+ Ajouter une agence</button>
          </div>

          <div v-if="formMessage" class="mt-4 rounded-xl border border-cyan-500/30 bg-cyan-500/5 p-3 text-sm text-cyan-100">
            {{ formMessage }}
          </div>
        </div>

        <div v-if="loading" class="text-sm text-slate-400">Chargement des agences…</div>
        <div v-else-if="error" class="rounded-xl border border-rose-500/40 bg-rose-500/5 p-4 text-sm text-rose-200">{{ error }}</div>

        <div v-else class="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <div v-for="agency in agencies" :key="agency.code ?? agency.name" class="rounded-2xl border border-slate-800 bg-slate-950/70 p-4">
            <div class="mb-3 flex items-center justify-between">
              <div>
                <h3 class="font-bold text-white">{{ agency.name }}</h3>
                <p class="text-xs uppercase tracking-[0.18em] text-slate-500">{{ agency.code }}</p>
              </div>
              <StatusBadge :status="agency.active ? 'Active' : 'Inactive'" :variant="agency.active ? 'success' : 'neutral'" />
            </div>
            <div class="text-sm text-slate-300">{{ agency.city }}</div>
            <div class="mt-3 text-xs uppercase tracking-[0.18em] text-slate-500">{{ agency.parcels }} colis traités</div>
          </div>
        </div>
      </div>
    </div>
  </AppShell>
</template>
