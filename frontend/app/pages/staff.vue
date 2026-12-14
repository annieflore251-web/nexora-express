<script setup lang="ts">
import { onMounted, ref } from 'vue'
import AppShell from '~/components/layout/AppShell.vue'
import StatusBadge from '~/components/ui/StatusBadge.vue'
import { useNexoraApi } from '~/composables/useNexoraApi'

const { request } = useNexoraApi()
const staff = ref<Array<{ name: string; role: string; region: string; status: string; shift: string }>>([])
const loading = ref(false)
const error = ref('')

const statusVariant: Record<string, 'success' | 'neutral'> = {
  ONLINE: 'success',
  OFFLINE: 'neutral',
}

async function loadStaff() {
  loading.value = true
  error.value = ''

  try {
    const response = await request('/users')
    if (!response.ok) throw new Error(`Request failed with status ${response.status}`)

    const payload = await response.json()
    const list = Array.isArray(payload.users) ? payload.users : Array.isArray(payload.data) ? payload.data : []

    staff.value = list.map((person: any) => ({
      name: person.fullName ?? person.name ?? 'Membre inconnu',
      role: person.role ?? 'Non défini',
      region: person.agency?.city ?? person.city ?? 'N/A',
      status: person.isActive ? 'ONLINE' : 'OFFLINE',
      shift: person.shift ?? 'N/A',
    }))
  } catch (fetchError) {
    console.error('Unable to load staff from backend:', fetchError)
    error.value = 'Impossible de charger l’équipe depuis le backend.'
    staff.value = []
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  loadStaff()
})
</script>

<template>
  <AppShell>
    <div class="space-y-6">
      <div class="rounded-2xl bg-white p-5 shadow-card ring-1 ring-navy-100 sm:p-6">
        <div class="mb-6 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 class="text-2xl font-black tracking-tight text-navy-900">Équipe d’exploitation</h2>
            <p class="mt-1 text-sm text-navy-700">Suivez la disponibilité de l’équipe et les affectations de tournée.</p>
          </div>
          <button class="inline-flex items-center justify-center gap-2 rounded-xl bg-brand-500 px-4 py-2.5 text-sm font-bold text-navy-950 shadow-md shadow-brand-500/25 transition hover:bg-brand-400 focus:outline-none focus-visible:ring-4 focus-visible:ring-brand-500/40 active:scale-[0.99]" type="button" @click="loadStaff">+ Ajouter un membre</button>
        </div>

        <div v-if="loading" class="flex items-center gap-3 rounded-xl bg-navy-50 p-4 text-sm font-medium text-navy-700">
          <svg class="h-4 w-4 animate-spin text-brand-600" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" /><path class="opacity-90" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" /></svg>
          Chargement de l’équipe…
        </div>
        <div v-else-if="error" role="alert" class="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm font-medium text-rose-700">{{ error }}</div>

        <div v-else class="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <div v-for="person in staff" :key="person.name" class="rounded-2xl border border-navy-100 bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-card-lg">
            <div class="flex items-center justify-between gap-3">
              <span class="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-navy-900 text-base font-bold text-white ring-4 ring-brand-500/15" aria-hidden="true">{{ person.name.charAt(0).toUpperCase() }}</span>
              <StatusBadge :status="person.status" :variant="statusVariant[person.status]" />
            </div>
            <div class="mt-3 min-w-0">
              <h3 class="break-words font-bold leading-tight text-navy-900">{{ person.name }}</h3>
              <p class="mt-0.5 break-words text-xs font-semibold uppercase tracking-wide text-brand-700">{{ person.role }}</p>
            </div>
            <div class="mt-4 space-y-2 border-t border-navy-100 pt-4 text-sm text-navy-700">
              <div class="flex items-center gap-2">
                <svg class="h-4 w-4 shrink-0 text-brand-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M15 10.5a3 3 0 11-6 0 3 3 0 016 0z" /><path stroke-linecap="round" stroke-linejoin="round" d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1115 0z" /></svg>
                <span>Région : {{ person.region }}</span>
              </div>
              <div class="flex items-center gap-2">
                <svg class="h-4 w-4 shrink-0 text-brand-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                <span>Créneau : {{ person.shift }}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </AppShell>
</template>