
<script setup lang="ts">
import { useNexoraApi } from '~/composables/useNexoraApi'

const { request, user, restoreSession, clearSession } = useNexoraApi()

interface Parcel {
  id: string
  trackingNumber: string
  recipientName: string
  recipientPhone: string
  deliveryZone: string
  status: string
}

const parcels = ref<Parcel[]>([])
const loading = ref(true)
const busyId = ref('')
const message = ref('')
const error = ref('')
const otpCodes = reactive<Record<string, string>>({})
const recipientNames = reactive<Record<string, string>>({})
const proofNotes = reactive<Record<string, string>>({})
// Suivi GPS automatique
const gpsStatus = ref('En attente')
const gpsError = ref('')
const gpsWatchId = ref<number | null>(null)
const lastGpsSentAt = ref(0)
const gpsSending = ref(false)
let parcelRefreshTimer: ReturnType<typeof setInterval> | null = null

const activeParcels = computed(() =>
  parcels.value.filter(p => p.status === 'OUT_FOR_DELIVERY'),
)

async function loadParcels() {
  loading.value = true
  error.value = ''

  try {
    const response = await request('/parcels?page=1&limit=100')
    const payload = await response.json()

    if (!response.ok) throw new Error(payload.message || 'Chargement impossible.')

    const list = Array.isArray(payload.parcels)
      ? payload.parcels
      : Array.isArray(payload.data) ? payload.data : []

    parcels.value = list.map((p: any) => ({
      id: String(p.id),
      trackingNumber: p.trackingNumber ?? p.id,
      recipientName: p.recipientName ?? p.recipient ?? 'Destinataire',
      recipientPhone: p.recipientPhone ?? '',
      deliveryZone: p.deliveryZone ?? p.zone ?? 'Non précisée',
      status: p.status ?? '',
    }))
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Erreur de chargement.'
  } finally {
    loading.value = false
  }
}

async function requestOtp(parcel: Parcel) {
  busyId.value = parcel.id
  message.value = ''
  error.value = ''

  try {
    const response = await request(
      `/parcels/${encodeURIComponent(parcel.id)}/delivery-otp`,
      { method: 'POST' },
    )
    const payload = await response.json()
    if (!response.ok) throw new Error(payload.message || 'Envoi du code impossible.')
    message.value = payload.message
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Erreur.'
  } finally {
    busyId.value = ''
  }
}

async function verifyOtp(parcel: Parcel) {
  busyId.value = parcel.id
  message.value = ''
  error.value = ''

  try {
    const response = await request(
      `/parcels/${encodeURIComponent(parcel.id)}/verify-delivery-otp`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: otpCodes[parcel.id] }),
      },
    )
    const payload = await response.json()
    if (!response.ok) throw new Error(payload.message || 'Code invalide.')
    message.value = payload.message
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Erreur.'
  } finally {
    busyId.value = ''
  }
}

async function confirmDelivery(parcel: Parcel) {
  if (!recipientNames[parcel.id]?.trim()) {
    error.value = 'Saisissez le nom de la personne qui reçoit le colis.'
    return
  }

  busyId.value = parcel.id
  message.value = ''
  error.value = ''

  try {
    const response = await request(
      `/parcels/${encodeURIComponent(parcel.id)}/status`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: 'DELIVERED',
          deliveredToName: recipientNames[parcel.id],
          deliveryProofNote: proofNotes[parcel.id] || '',
        }),
      },
    )
    const payload = await response.json()
    if (!response.ok) throw new Error(payload.message || 'Confirmation impossible.')

    message.value = 'Livraison confirmée.'
    await loadParcels()
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Erreur.'
  } finally {
    busyId.value = ''
  }
}


function stopGpsTracking() {
  if (gpsWatchId.value !== null) {
    navigator.geolocation.clearWatch(gpsWatchId.value)
    gpsWatchId.value = null
  }

  gpsStatus.value = 'Arrêté'
  gpsError.value = ''
  lastGpsSentAt.value = 0
}

function startGpsTracking() {
  if (gpsWatchId.value !== null) return

  if (!navigator.geolocation) {
    gpsStatus.value = 'Indisponible'
    gpsError.value = 'La géolocalisation n’est pas prise en charge par ce navigateur.'
    return
  }

  gpsStatus.value = 'Démarrage'
  gpsError.value = ''

  gpsWatchId.value = navigator.geolocation.watchPosition(
    async (position) => {
      const now = Date.now()

      // Envoyer une position toutes les 15 secondes maximum
      if (now - lastGpsSentAt.value < 15000 || gpsSending.value) return

      gpsSending.value = true
      lastGpsSentAt.value = now

      try {
        const response = await request('/courier-locations', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
            accuracy: position.coords.accuracy,
          }),
        })

        const payload = await response.json()

        if (!response.ok) {
          throw new Error(payload.message || 'Envoi de la position impossible.')
        }

        gpsStatus.value = 'Actif'
        gpsError.value = ''
      } catch (e) {
        gpsError.value = e instanceof Error
          ? e.message
          : 'Erreur lors de l’envoi de la position.'
      } finally {
        gpsSending.value = false
      }
    },
    (geoError) => {
      if (gpsWatchId.value !== null) {
        navigator.geolocation.clearWatch(gpsWatchId.value)
        gpsWatchId.value = null
      }

      gpsStatus.value = 'Erreur GPS'

      if (geoError.code === 1) {
        gpsError.value = 'Autorisez la géolocalisation dans votre navigateur.'
      } else if (geoError.code === 2) {
        gpsError.value = 'Position GPS indisponible.'
      } else {
        gpsError.value = 'Délai dépassé lors de la récupération GPS.'
      }
    },
    {
      enableHighAccuracy: true,
      maximumAge: 10000,
      timeout: 20000,
    },
  )
}

// Démarrer ou arrêter le GPS selon les livraisons actives
watch(
  () => activeParcels.value.length,
  (count) => {
    if (count > 0) {
      startGpsTracking()
    } else {
      stopGpsTracking()
    }
  },
  { immediate: true },
)


function logout() {
  clearSession()
  navigateTo('/login')
}

onMounted(async () => {
  restoreSession()

  if (!user.value) {
    await navigateTo('/login')
    return
  }

  if (user.value.role !== 'COURIER') {
    await navigateTo('/')
    return
  }

  await loadParcels()

// Actualiser les colis toutes les 30 secondes
parcelRefreshTimer = setInterval(() => {
  if (!loading.value) {
    void loadParcels()
  }
}, 30000)
})
onBeforeUnmount(() => {
  stopGpsTracking()

  if (parcelRefreshTimer !== null) {
    clearInterval(parcelRefreshTimer)
    parcelRefreshTimer = null
  }
})
</script>

<template>
  <main class="min-h-screen bg-slate-50 p-4 sm:p-8">
    <header class="mx-auto mb-8 flex max-w-4xl items-center justify-between">
      <div>
        <p class="text-sm font-semibold text-orange-600">NEXORA EXPRESS</p>
        <h1 class="text-2xl font-bold text-slate-900">Espace coursier</h1>
        <p class="text-sm text-slate-500">{{ user?.fullName }}</p>
      </div>
      <button class="rounded-lg border bg-white px-4 py-2 text-sm"
        @click="logout">
        Déconnexion
      </button>
    </header>

    <section class="mx-auto max-w-4xl">
      <div class="mb-6 grid grid-cols-2 gap-4">
        <div class="rounded-xl bg-white p-5 shadow-sm">
          <p class="text-sm text-slate-500">Colis attribués</p>
          <p class="mt-2 text-3xl font-bold">{{ parcels.length }}</p>
        </div>
        <div class="rounded-xl bg-white p-5 shadow-sm">
          <p class="text-sm text-slate-500">En livraison</p>
          <p class="mt-2 text-3xl font-bold">{{ activeParcels.length }}</p>
        </div>
      </div>

      <div class="mb-6 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
  <div class="flex items-center justify-between gap-3">
    <div>
      <p class="font-semibold text-slate-800">Suivi GPS</p>
      <p class="mt-1 text-sm text-slate-500">
        Suivi automatique pendant les livraisons actives
      </p>
    </div>

    <button
  type="button"
  @click="startGpsTracking"
  class="mt-3 rounded-lg bg-orange-500 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-600"
>
  Tester le GPS
</button>

    <span
      class="rounded-full px-3 py-1 text-xs font-semibold"
      :class="gpsStatus === 'Actif'
        ? 'bg-green-100 text-green-700'
        : gpsStatus === 'Erreur GPS' || gpsStatus === 'Indisponible'
          ? 'bg-red-100 text-red-700'
          : 'bg-slate-100 text-slate-600'"
    >
      {{ gpsStatus }}
    </span>
  </div>

  <p v-if="gpsError" class="mt-3 text-sm text-red-600">
    {{ gpsError }}
  </p>
</div>

      <div class="mb-4 flex items-center justify-between">
        <h2 class="text-lg font-bold">Mes colis</h2>
        <button class="rounded-lg border bg-white px-3 py-2 text-sm"
          @click="loadParcels">
          Actualiser
        </button>
      </div>

      <p v-if="error" class="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">
        {{ error }}
      </p>
      <p v-if="message" class="mb-4 rounded-lg bg-green-50 p-3 text-sm text-green-700">
        {{ message }}
      </p>
      <p v-if="loading" class="py-8 text-center">Chargement des colis…</p>
      <p v-else-if="!parcels.length" class="rounded-xl bg-white p-8 text-center text-slate-500">
        Aucun colis attribué.
      </p>

      <article v-for="parcel in parcels" :key="parcel.id"
        class="mb-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p class="font-bold">{{ parcel.trackingNumber }}</p>
            <p class="mt-1">{{ parcel.recipientName }}</p>
            <p class="text-sm text-slate-500">{{ parcel.recipientPhone }}</p>
            <p class="mt-1 text-sm text-slate-500">{{ parcel.deliveryZone }}</p>
          </div>
          <span class="rounded-full bg-orange-50 px-3 py-1 text-xs font-semibold text-orange-700">
            {{ parcel.status }}
          </span>
        </div>

        <div v-if="parcel.status === 'OUT_FOR_DELIVERY'" class="mt-5 space-y-3 border-t pt-4">
          <button class="w-full rounded-lg bg-orange-600 px-4 py-3 font-semibold text-white disabled:opacity-50"
            :disabled="busyId === parcel.id"
            @click="requestOtp(parcel)">
            Demander le code SMS
          </button>

          <div class="flex gap-2">
            <input v-model="otpCodes[parcel.id]" maxlength="6" inputmode="numeric"
              placeholder="Code à 6 chiffres"
              class="min-w-0 flex-1 rounded-lg border px-3 py-3" />
            <button class="rounded-lg bg-slate-800 px-4 py-3 text-white disabled:opacity-50"
              :disabled="busyId === parcel.id"
              @click="verifyOtp(parcel)">
              Vérifier
            </button>
          </div>

          <input v-model="recipientNames[parcel.id]"
            placeholder="Nom de la personne ayant reçu le colis"
            class="w-full rounded-lg border px-3 py-3" />

          <textarea v-model="proofNotes[parcel.id]"
            placeholder="Note de livraison (facultatif)"
            class="w-full rounded-lg border px-3 py-3" />

          <button class="w-full rounded-lg bg-green-600 px-4 py-3 font-semibold text-white disabled:opacity-50"
            :disabled="busyId === parcel.id"
            @click="confirmDelivery(parcel)">
            Confirmer la livraison
          </button>
        </div>
      </article>
    </section>
  </main>
</template>
