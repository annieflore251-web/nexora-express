
<script setup lang="ts">
import { onMounted, ref } from 'vue'
import AppShell from '~/components/layout/AppShell.vue'
import StatusBadge from '~/components/ui/StatusBadge.vue'
import { useNexoraApi } from '~/composables/useNexoraApi'

const { request } = useNexoraApi()

interface Parcel {
  id: string
  trackingNumber: string
  recipient: string
  phone: string
  zone: string
  status: string
  fee: number
}

interface Courier {
  id: string
  fullName: string
  phone: string | null
  isActive: boolean
}

const parcels = ref<Parcel[]>([])
const loading = ref(false)
const error = ref('')
const formMessage = ref('')
const actionMessage = ref('')
const actionError = ref('')
const savingStatus = ref(false)
const selectedParcel = ref<any>(null)
const loadingDetails = ref(false)
const selectedStatus = ref('')

// Courier assignment
const couriers = ref<Courier[]>([])
const selectedCourierId = ref('')
const loadingCouriers = ref(false)
const assigningCourier = ref(false)

// Recipient confirmation link
const confirmationLink = ref('')
const confirmationLinkCopied = ref(false)
const copyingConfirmationLink = ref(false)

const parcelForm = ref({
  recipientName: '',
  recipientPhone: '',
  deliveryZone: 'Dakar Plateau',
  agencyId: '',
  sendingAgency: 'NEXORA HQ',
  externalTrackingNumber: '',
  deliveryInstructions: '',
  description: '',
  isExpress: false,
  isBulky: false,
  isCashOnDelivery: false,
})

const formatCurrency = (value: number) =>
  new Intl.NumberFormat('fr-SN', {
    style: 'currency',
    currency: 'XOF',
    maximumFractionDigits: 0,
  }).format(value)

const statusText: Record<string, string> = {
  OUT_FOR_DELIVERY: 'En cours de livraison',
  AWAITING_DELIVERY: 'En attente de livraison',
  DELIVERED: 'Livré',
  DELIVERY_FAILED: 'Échec de livraison',
  RECEIVED: 'Reçu',
  REGISTERED: 'Enregistré',
  RETURNED: 'Retourné',
}

const statusVariant: Record<
  string,
  'info' | 'warning' | 'success' | 'danger' | 'neutral'
> = {
  OUT_FOR_DELIVERY: 'info',
  AWAITING_DELIVERY: 'warning',
  DELIVERED: 'success',
  DELIVERY_FAILED: 'danger',
  RECEIVED: 'neutral',
  REGISTERED: 'neutral',
  RETURNED: 'neutral',
}

const nextStatuses: Record<string, string[]> = {
  RECEIVED: ['REGISTERED'],
  REGISTERED: ['AWAITING_DELIVERY'],
  AWAITING_DELIVERY: ['OUT_FOR_DELIVERY'],
  OUT_FOR_DELIVERY: ['DELIVERED', 'DELIVERY_FAILED'],
  DELIVERY_FAILED: ['AWAITING_DELIVERY', 'RETURNED'],
  DELIVERED: [],
  RETURNED: [],
}

function parcelId(parcel: any): string {
  return String(parcel?.id ?? '')
}

async function loadParcels() {
  loading.value = true
  error.value = ''

  try {
    const response = await request('/parcels?page=1&limit=20')
    const payload = await response.json()

    if (!response.ok) {
      throw new Error(payload.message || 'Impossible de charger les colis.')
    }

    const list = Array.isArray(payload.parcels)
      ? payload.parcels
      : Array.isArray(payload.data)
        ? payload.data
        : []

    parcels.value = list.map((parcel: any) => ({
      id: parcelId(parcel),
      trackingNumber: parcel.trackingNumber ?? parcel.id ?? 'N/A',
      recipient: parcel.recipientName ?? parcel.recipient ?? 'Inconnu',
      phone: parcel.recipientPhone ?? 'N/A',
      zone: parcel.deliveryZone ?? parcel.zone ?? 'N/A',
      status: parcel.status ?? 'REGISTERED',
      fee: Number(parcel.deliveryFee ?? parcel.fee ?? 0),
    }))
  } catch (err) {
    error.value = err instanceof Error
      ? err.message
      : 'Impossible de charger les colis depuis le backend.'
  } finally {
    loading.value = false
  }
}

async function submitParcel() {
  formMessage.value = ''
  confirmationLink.value = ''
  confirmationLinkCopied.value = false

  if (
    !parcelForm.value.recipientName.trim() ||
    !parcelForm.value.recipientPhone.trim() ||
    !parcelForm.value.deliveryZone.trim()
  ) {
    formMessage.value = 'Le nom, le téléphone et la zone sont obligatoires.'
    return
  }

  try {
    const response = await request('/parcels', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...parcelForm.value,
        agencyId: parcelForm.value.agencyId || undefined,
        isExpress: Boolean(parcelForm.value.isExpress),
        isBulky: Boolean(parcelForm.value.isBulky),
        isCashOnDelivery: Boolean(parcelForm.value.isCashOnDelivery),
      }),
    })

    const payload = await response.json()

    if (!response.ok || !payload.success) {
      throw new Error(payload.message || 'La création du colis a échoué.')
    }

    const createdParcel = payload.parcel
    const confirmationToken = createdParcel?.recipientConfirmationToken

    formMessage.value =
      `Le colis ${createdParcel?.trackingNumber || 'créé'} a bien été enregistré.`

    // Build a link only when the backend returns the confirmation token.
    if (typeof confirmationToken === 'string' && confirmationToken.trim()) {
      confirmationLink.value =
        `${window.location.origin}/confirm/${encodeURIComponent(confirmationToken)}`
    } else {
      confirmationLink.value = ''
    }

    parcelForm.value = {
      recipientName: '',
      recipientPhone: '',
      deliveryZone: 'Dakar Plateau',
      agencyId: '',
      sendingAgency: 'NEXORA HQ',
      externalTrackingNumber: '',
      deliveryInstructions: '',
      description: '',
      isExpress: false,
      isBulky: false,
      isCashOnDelivery: false,
    }

    await loadParcels()
  } catch (err) {
    formMessage.value = err instanceof Error
      ? err.message
      : 'L’enregistrement du colis a échoué.'
  }
}

async function copyConfirmationLink() {
  if (!confirmationLink.value) return

  copyingConfirmationLink.value = true
  confirmationLinkCopied.value = false

  try {
    await navigator.clipboard.writeText(confirmationLink.value)
    confirmationLinkCopied.value = true
  } catch {
    formMessage.value =
      'La copie automatique a échoué. Sélectionnez et copiez le lien manuellement.'
  } finally {
    copyingConfirmationLink.value = false
  }
}

async function loadCouriers() {
  loadingCouriers.value = true

  try {
    const response = await request('/users')
    const payload = await response.json()

    if (!response.ok) {
      throw new Error(
        payload.message || 'Impossible de charger les livreurs.',
      )
    }

    couriers.value = (Array.isArray(payload.users) ? payload.users : [])
      .filter(
        (user: any) =>
          user.role === 'COURIER' && user.isActive === true,
      )
      .map((user: any) => ({
        id: String(user.id),
        fullName: String(user.fullName ?? 'Livreur'),
        phone: user.phone ?? null,
        isActive: user.isActive === true,
      }))
  } catch (err) {
    actionError.value = err instanceof Error
      ? err.message
      : 'Impossible de charger les livreurs.'
  } finally {
    loadingCouriers.value = false
  }
}

async function viewDetails(parcel: Parcel) {
  selectedParcel.value = null
  actionMessage.value = ''
  actionError.value = ''
  selectedCourierId.value = ''
  loadingDetails.value = true

  try {
    if (!parcel.id) {
      throw new Error('Identifiant du colis introuvable.')
    }

    const response = await request(
      `/parcels/${encodeURIComponent(parcel.id)}`,
    )
    const payload = await response.json()

    if (!response.ok) {
      throw new Error(payload.message || 'Impossible de charger les détails.')
    }

    selectedParcel.value = payload.parcel ?? payload.data ?? payload
    selectedStatus.value = selectedParcel.value.status ?? parcel.status
    selectedCourierId.value =
      selectedParcel.value.assignedCourierId ??
      selectedParcel.value.assignedCourier?.id ??
      ''

    await loadCouriers()
  } catch (err) {
    actionError.value = err instanceof Error
      ? err.message
      : 'Impossible de charger les détails du colis.'
  } finally {
    loadingDetails.value = false
  }
}

async function assignCourier() {
  if (!selectedParcel.value) return

  if (!selectedCourierId.value) {
    actionError.value = 'Veuillez sélectionner un livreur.'
    return
  }

  const id = parcelId(selectedParcel.value)

  if (!id) {
    actionError.value = 'Identifiant du colis introuvable.'
    return
  }

  if (
    !['AWAITING_DELIVERY', 'DELIVERY_FAILED'].includes(
      selectedParcel.value.status,
    )
  ) {
    actionError.value =
      'Le colis doit être en attente de livraison ou en échec de livraison.'
    return
  }

  assigningCourier.value = true
  actionError.value = ''
  actionMessage.value = ''

  try {
    const response = await request(
      `/parcels/${encodeURIComponent(id)}/assign`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          courierId: selectedCourierId.value,
        }),
      },
    )

    const payload = await response.json()

    if (!response.ok || payload.success === false) {
      throw new Error(
        payload.message || 'L’attribution du livreur a échoué.',
      )
    }

    actionMessage.value = 'Le livreur a été attribué avec succès.'

    const currentParcel = parcels.value.find(item => item.id === id)

    if (currentParcel) {
      await viewDetails(currentParcel)
      actionMessage.value = 'Le livreur a été attribué avec succès.'
    } else {
      await loadParcels()
    }
  } catch (err) {
    actionError.value = err instanceof Error
      ? err.message
      : 'L’attribution du livreur a échoué.'
  } finally {
    assigningCourier.value = false
  }
}

async function updateStatus() {
  if (!selectedParcel.value) return

  const id = parcelId(selectedParcel.value)

  if (!id) {
    actionError.value = 'Identifiant du colis introuvable.'
    return
  }

  if (
    !selectedStatus.value ||
    selectedStatus.value === selectedParcel.value.status
  ) {
    actionError.value = 'Choisissez un nouveau statut.'
    return
  }

  savingStatus.value = true
  actionError.value = ''
  actionMessage.value = ''

  try {
    const response = await request(
      `/parcels/${encodeURIComponent(id)}/status`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: selectedStatus.value }),
      },
    )

    const payload = await response.json()

    if (!response.ok || payload.success === false) {
      throw new Error(
        payload.message ||
        payload.error ||
        'La modification du statut a été refusée par le serveur.',
      )
    }

    actionMessage.value = 'Le statut du colis a été mis à jour.'

    await loadParcels()

    const updatedParcel = parcels.value.find(item => item.id === id)

    if (updatedParcel) {
      await viewDetails(updatedParcel)
      actionMessage.value = 'Le statut du colis a été mis à jour.'
    } else {
      selectedParcel.value.status = selectedStatus.value
    }
  } catch (err) {
    actionError.value = err instanceof Error
      ? err.message
      : 'La modification du statut a échoué.'
  } finally {
    savingStatus.value = false
  }
}

function closeDetails() {
  selectedParcel.value = null
  selectedCourierId.value = ''
  actionMessage.value = ''
  actionError.value = ''
}

onMounted(loadParcels)
</script>

<template>
  <AppShell>
    <div class="space-y-6">
      <!-- Parcel creation -->
      <section class="panel p-5">
        <div class="mb-6">
          <h2 class="text-2xl font-black text-white">Gestion des colis</h2>
          <p class="mt-1 text-sm text-slate-400">
            Enregistrez les colis, consultez leurs détails et suivez leur livraison.
          </p>
        </div>

        <form
          class="rounded-2xl border border-slate-800 bg-slate-950/70 p-4"
          @submit.prevent="submitParcel"
        >
          <div class="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            <div>
              <label class="label">Nom du destinataire</label>
              <input
                v-model="parcelForm.recipientName"
                class="input"
                required
                placeholder="Nom complet"
              >
            </div>

            <div>
              <label class="label">Téléphone du destinataire</label>
              <input
                v-model="parcelForm.recipientPhone"
                class="input"
                required
                placeholder="+237..."
              >
            </div>

            <div>
              <label class="label">Zone de livraison</label>
              <input
                v-model="parcelForm.deliveryZone"
                class="input"
                required
                placeholder="Zone configurée dans Tarifs"
              >
            </div>

            <div>
              <label class="label">Suivi externe</label>
              <input
                v-model="parcelForm.externalTrackingNumber"
                class="input"
                placeholder="Optionnel"
              >
            </div>
          </div>

          <div class="mt-5 flex flex-wrap gap-4 text-sm text-slate-200">
            <label class="flex items-center gap-2">
              <input v-model="parcelForm.isExpress" type="checkbox">
              Express
            </label>

            <label class="flex items-center gap-2">
              <input v-model="parcelForm.isBulky" type="checkbox">
              Volumineux
            </label>

            <label class="flex items-center gap-2">
              <input v-model="parcelForm.isCashOnDelivery" type="checkbox">
              Paiement à la livraison
            </label>
          </div>

          <div class="mt-5">
            <label class="label">Instructions de livraison</label>
            <textarea
              v-model="parcelForm.deliveryInstructions"
              class="input min-h-24"
              rows="3"
              placeholder="Informations utiles pour le livreur"
            />
          </div>

          <div class="mt-5 flex justify-end">
            <button class="primary-btn" type="submit">
              Enregistrer le colis
            </button>
          </div>

          <p
            v-if="formMessage"
            class="mt-4 rounded-xl border border-cyan-500/30 bg-cyan-500/5 p-3 text-sm text-cyan-100"
            role="status"
          >
            {{ formMessage }}
          </p>

          <!-- Recipient confirmation link -->
          <div
            v-if="confirmationLink"
            class="mt-4 rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4"
          >
            <h3 class="font-semibold text-white">
              Lien de confirmation du destinataire
            </h3>

            <p class="mt-1 text-sm text-slate-300">
              Partagez ce lien avec le destinataire pour qu’il confirme son
              adresse et ses préférences de livraison.
            </p>

            <a
              :href="confirmationLink"
              target="_blank"
              rel="noopener noreferrer"
              class="mt-3 block break-all text-sm text-cyan-300 underline"
            >
              {{ confirmationLink }}
            </a>

            <button
              type="button"
              class="primary-btn mt-3"
              :disabled="copyingConfirmationLink"
              @click="copyConfirmationLink"
            >
              {{
                copyingConfirmationLink
                  ? 'Copie en cours…'
                  : confirmationLinkCopied
                    ? 'Lien copié !'
                    : 'Copier le lien'
              }}
            </button>

            <p class="mt-2 text-xs text-slate-400">
              En environnement local, ce lien n’est accessible que depuis
              un appareil pouvant accéder à votre ordinateur. Pour le partager
              avec un destinataire distant, le frontend devra être hébergé
              et accessible sur Internet.
            </p>
          </div>
        </form>
      </section>

      <!-- Parcel list -->
      <section class="panel p-5">
        <div class="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 class="text-lg font-bold text-white">Liste des colis</h3>
            <p class="text-xs text-slate-400">
              {{ parcels.length }} colis affiché(s)
            </p>
          </div>

          <button
            class="secondary-btn px-3 py-1.5 text-xs"
            :disabled="loading"
            @click="loadParcels"
          >
            {{ loading ? 'Chargement…' : 'Actualiser' }}
          </button>
        </div>

        <div v-if="loading" class="text-sm text-slate-400">
          Chargement des colis…
        </div>

        <div
          v-else-if="error"
          class="rounded-xl border border-rose-500/40 bg-rose-500/5 p-4 text-sm text-rose-200"
        >
          {{ error }}
        </div>

        <div
          v-else-if="parcels.length === 0"
          class="py-8 text-center text-sm text-slate-400"
        >
          Aucun colis à afficher.
        </div>

        <div v-else class="overflow-x-auto">
          <table class="min-w-full text-left text-sm">
            <thead class="text-slate-400">
              <tr>
                <th class="pb-3 pr-4">Suivi</th>
                <th class="pb-3 pr-4">Destinataire</th>
                <th class="pb-3 pr-4">Téléphone</th>
                <th class="pb-3 pr-4">Zone</th>
                <th class="pb-3 pr-4">Frais</th>
                <th class="pb-3 pr-4">Statut</th>
                <th class="pb-3">Actions</th>
              </tr>
            </thead>

            <tbody>
              <tr
                v-for="parcel in parcels"
                :key="parcel.id || parcel.trackingNumber"
                class="border-t border-slate-800 text-slate-200"
              >
                <td class="py-3 pr-4 font-medium text-cyan-200">
                  {{ parcel.trackingNumber }}
                </td>
                <td class="py-3 pr-4">{{ parcel.recipient }}</td>
                <td class="py-3 pr-4">{{ parcel.phone }}</td>
                <td class="py-3 pr-4">{{ parcel.zone }}</td>
                <td class="py-3 pr-4">{{ formatCurrency(parcel.fee) }}</td>

                <td class="py-3 pr-4">
                  <StatusBadge
                    :status="statusText[parcel.status] ?? parcel.status"
                    :variant="statusVariant[parcel.status] ?? 'neutral'"
                  />
                </td>

                <td class="py-3">
                  <button
                    class="secondary-btn whitespace-nowrap px-3 py-1.5 text-xs"
                    @click="viewDetails(parcel)"
                  >
                    Détails
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section
        v-if="loadingDetails"
        class="panel p-5 text-sm text-slate-400"
      >
        Chargement des détails du colis…
      </section>

      <section
        v-if="actionError && !selectedParcel"
        class="panel p-4 text-sm text-rose-200"
      >
        {{ actionError }}
      </section>

      <!-- Parcel details -->
      <section v-if="selectedParcel" class="panel space-y-5 p-5">
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 class="text-xl font-bold text-white">Détails du colis</h3>
            <p class="mt-1 text-sm text-cyan-200">
              {{ selectedParcel.trackingNumber ?? selectedParcel.id }}
            </p>
          </div>

          <button
            class="secondary-btn px-3 py-1.5 text-xs"
            @click="closeDetails"
          >
            Fermer
          </button>
        </div>

        <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <p class="text-xs text-slate-400">Destinataire</p>
            <p class="mt-1 text-white">
              {{ selectedParcel.recipientName ?? selectedParcel.recipient ?? 'N/A' }}
            </p>
          </div>

          <div>
            <p class="text-xs text-slate-400">Téléphone</p>
            <p class="mt-1 text-white">
              {{ selectedParcel.recipientPhone ?? 'N/A' }}
            </p>
          </div>

          <div>
            <p class="text-xs text-slate-400">Zone de livraison</p>
            <p class="mt-1 text-white">
              {{ selectedParcel.deliveryZone ?? 'N/A' }}
            </p>
          </div>

          <div>
            <p class="text-xs text-slate-400">Frais</p>
            <p class="mt-1 text-white">
              {{ formatCurrency(Number(selectedParcel.deliveryFee ?? 0)) }}
            </p>
          </div>

          <div>
            <p class="text-xs text-slate-400">Statut actuel</p>
            <p class="mt-1 text-white">
              {{ statusText[selectedParcel.status] ?? selectedParcel.status }}
            </p>
          </div>

          <div>
            <p class="text-xs text-slate-400">Livreur attribué</p>
            <p class="mt-1 text-white">
              {{
                selectedParcel.assignedCourier?.fullName ??
                selectedParcel.assignedCourier?.name ??
                'Non attribué'
              }}
            </p>
          </div>

          <div class="sm:col-span-2 lg:col-span-3">
            <p class="text-xs text-slate-400">Instructions</p>
            <p class="mt-1 whitespace-pre-wrap text-white">
              {{ selectedParcel.deliveryInstructions || 'Aucune instruction' }}
            </p>
          </div>
        </div>
                <!-- Recipient delivery confirmation -->
        <div class="rounded-xl border border-slate-700 bg-slate-900/50 p-4">
          <h4 class="font-bold text-white">
            Confirmation du destinataire
          </h4>

          <div class="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <p class="text-xs text-slate-400">État de confirmation</p>
              <p class="mt-1 text-white">
                {{
                  selectedParcel.recipientConfirmedAt
                    ? 'Confirmée'
                    : 'En attente'
                }}
              </p>
            </div>

            <div>
              <p class="text-xs text-slate-400">Adresse confirmée</p>
              <p class="mt-1 whitespace-pre-wrap text-white">
                {{ selectedParcel.recipientAddress || 'Non renseignée' }}
              </p>
            </div>

            <div>
              <p class="text-xs text-slate-400">Date souhaitée</p>
              <p class="mt-1 text-white">
                {{
                  selectedParcel.preferredDeliveryDate
                    ? new Date(selectedParcel.preferredDeliveryDate).toLocaleDateString('fr-FR')
                    : 'Non renseignée'
                }}
              </p>
            </div>

            <div>
              <p class="text-xs text-slate-400">Créneau horaire</p>
              <p class="mt-1 text-white">
                {{ selectedParcel.preferredTimeSlot || 'Non renseigné' }}
              </p>
            </div>
          </div>
        </div>

        <!-- Courier assignment -->
        <div class="border-t border-slate-800 pt-5">
          <h4 class="font-bold text-white">Attribuer un livreur</h4>

          <p class="mt-1 text-sm text-slate-400">
            Sélectionnez un livreur actif pour prendre en charge ce colis.
          </p>

          <div class="mt-4 flex flex-col gap-3 sm:flex-row">
            <select
              v-model="selectedCourierId"
              class="input sm:max-w-xs"
              :disabled="loadingCouriers || assigningCourier"
            >
              <option value="">
                {{
                  loadingCouriers
                    ? 'Chargement des livreurs…'
                    : 'Sélectionner un livreur'
                }}
              </option>

              <option
                v-for="courier in couriers"
                :key="courier.id"
                :value="courier.id"
              >
                {{ courier.fullName }}
                {{ courier.phone ? `— ${courier.phone}` : '' }}
              </option>
            </select>

            <button
              class="primary-btn"
              :disabled="
                loadingCouriers ||
                assigningCourier ||
                !selectedCourierId ||
                !['AWAITING_DELIVERY', 'DELIVERY_FAILED'].includes(selectedParcel.status)
              "
              @click="assignCourier"
            >
              {{
                assigningCourier
                  ? 'Attribution…'
                  : 'Attribuer le livreur'
              }}
            </button>
          </div>

          <p
            v-if="!loadingCouriers && couriers.length === 0"
            class="mt-3 text-sm text-amber-300"
          >
            Aucun livreur actif disponible.
          </p>

          <p class="mt-2 text-xs text-slate-500">
            L’attribution est autorisée uniquement lorsque le colis est
            en attente de livraison ou en échec de livraison.
          </p>
        </div>

        <!-- Status update -->
        <div class="border-t border-slate-800 pt-5">
          <h4 class="font-bold text-white">Mettre à jour le statut</h4>

          <p class="mt-1 text-sm text-slate-400">
            Seules les transitions prévues par le workflow sont proposées.
            Certaines étapes nécessitent une confirmation du destinataire ou un OTP.
          </p>

          <div class="mt-4 flex flex-col gap-3 sm:flex-row">
            <select v-model="selectedStatus" class="input sm:max-w-xs">
              <option :value="selectedParcel.status">
                {{
                  statusText[selectedParcel.status] ?? selectedParcel.status
                }}
                (actuel)
              </option>

              <option
                v-for="status in (nextStatuses[selectedParcel.status] ?? [])"
                :key="status"
                :value="status"
              >
                {{ statusText[status] ?? status }}
              </option>
            </select>

            <button
              class="primary-btn"
              :disabled="
                savingStatus ||
                selectedStatus === selectedParcel.status
              "
              @click="updateStatus"
            >
              {{
                savingStatus
                  ? 'Enregistrement…'
                  : 'Enregistrer le statut'
              }}
            </button>
          </div>
        </div>

        <p
          v-if="actionMessage"
          class="text-sm text-emerald-300"
          role="status"
        >
          {{ actionMessage }}
        </p>

        <p
          v-if="actionError && selectedParcel"
          class="text-sm text-rose-300"
          role="alert"
        >
          {{ actionError }}
        </p>

        <!-- Status history -->
        <div
          v-if="
            Array.isArray(selectedParcel.statusHistory) &&
            selectedParcel.statusHistory.length
          "
        >
          <h4 class="mb-3 font-bold text-white">
            Historique des statuts
          </h4>

          <div class="space-y-3">
            <div
              v-for="(entry, index) in selectedParcel.statusHistory"
              :key="entry.id ?? index"
              class="rounded-xl border border-slate-800 p-3"
            >
              <p class="text-sm text-white">
                {{ statusText[entry.status] ?? entry.status ?? 'Événement' }}
              </p>

              <p
                v-if="entry.createdAt"
                class="mt-1 text-xs text-slate-400"
              >
                {{ new Date(entry.createdAt).toLocaleString('fr-FR') }}
              </p>

              <p
                v-if="entry.notes"
                class="mt-1 text-sm text-slate-300"
              >
                {{ entry.notes }}
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  </AppShell>
</template>
