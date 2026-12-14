
<script setup lang="ts">
interface ConfirmationParcel {
  trackingNumber: string
  recipientName: string
  recipientAddress: string | null
  preferredDeliveryDate: string | null
  preferredTimeSlot: string | null
  confirmed: boolean
}

const route = useRoute()
const config = useRuntimeConfig()

const baseUrl = (
  config.public.apiBase as string
) || 'http://localhost:4000/api'

const token = computed(() => {
  const value = route.params.token
  return Array.isArray(value) ? value[0] : value
})

const parcel = ref<ConfirmationParcel | null>(null)
const recipientAddress = ref('')
const preferredDeliveryDate = ref('')
const preferredTimeSlot = ref('')
const loading = ref(true)
const submitting = ref(false)
const errorMessage = ref('')
const successMessage = ref('')

const today = new Date()
const minDate = [
  today.getFullYear(),
  String(today.getMonth() + 1).padStart(2, '0'),
  String(today.getDate()).padStart(2, '0'),
].join('-')

const timeSlots = [
  '08:00 - 10:00',
  '10:00 - 12:00',
  '12:00 - 14:00',
  '14:00 - 16:00',
  '16:00 - 18:00',
]

async function loadParcel() {
  loading.value = true
  errorMessage.value = ''

  try {
    const response = await fetch(
      `${baseUrl}/recipient-confirmation/${encodeURIComponent(token.value)}`,
    )

    const data = await response.json()

    if (!response.ok || !data.success) {
      throw new Error(
        data.message || 'Impossible de retrouver ce colis.',
      )
    }

    parcel.value = data.parcel

    recipientAddress.value =
      data.parcel.recipientAddress || ''

    preferredDeliveryDate.value =
      data.parcel.preferredDeliveryDate
        ? data.parcel.preferredDeliveryDate.slice(0, 10)
        : ''

    preferredTimeSlot.value =
      data.parcel.preferredTimeSlot || ''

    if (data.parcel.confirmed) {
      successMessage.value =
        'Les informations de livraison de ce colis ont déjà été confirmées.'
    }
  } catch (error) {
    errorMessage.value =
      error instanceof Error
        ? error.message
        : 'Une erreur est survenue.'
  } finally {
    loading.value = false
  }
}

async function confirmDelivery() {
  errorMessage.value = ''
  successMessage.value = ''

  if (!recipientAddress.value.trim() ||
      recipientAddress.value.trim().length < 5) {
    errorMessage.value =
      'Veuillez saisir une adresse complète (au moins 5 caractères).'
    return
  }

  if (!preferredDeliveryDate.value) {
    errorMessage.value =
      'Veuillez choisir une date de livraison.'
    return
  }

  if (preferredDeliveryDate.value < minDate) {
    errorMessage.value =
      'La date de livraison ne peut pas être dans le passé.'
    return
  }

  if (!preferredTimeSlot.value) {
    errorMessage.value =
      'Veuillez choisir un créneau horaire.'
    return
  }

  submitting.value = true

  try {
    const response = await fetch(
      `${baseUrl}/recipient-confirmation/${encodeURIComponent(token.value)}`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          recipientAddress: recipientAddress.value.trim(),
          preferredDeliveryDate: preferredDeliveryDate.value,
          preferredTimeSlot: preferredTimeSlot.value,
        }),
      },
    )

    const data = await response.json()

    if (!response.ok || !data.success) {
      throw new Error(
        data.message || 'La confirmation a échoué.',
      )
    }

    parcel.value = data.parcel
    successMessage.value =
      'Merci ! Vos informations de livraison ont été confirmées.'
  } catch (error) {
    errorMessage.value =
      error instanceof Error
        ? error.message
        : 'Une erreur est survenue. Veuillez réessayer.'
  } finally {
    submitting.value = false
  }
}

onMounted(loadParcel)

useHead({
  title: 'Confirmation de livraison | NEXORA EXPRESS',
})
</script>

<template>
  <main class="confirmation-page">
    <section class="confirmation-card">
      <header class="brand">
        <div class="brand-icon">N</div>
        <div>
          <h1>NEXORA EXPRESS</h1>
          <p>Confirmation de livraison</p>
        </div>
      </header>

      <div v-if="loading" class="message loading">
        Chargement des informations du colis...
      </div>

      <div v-else-if="errorMessage && !parcel"
           class="message error">
        {{ errorMessage }}
      </div>

      <template v-else-if="parcel">
        <div class="parcel-summary">
          <p class="eyebrow">COLIS À CONFIRMER</p>
          <h2>{{ parcel.recipientName }}</h2>
          <p class="tracking">
            Suivi : {{ parcel.trackingNumber }}
          </p>
        </div>

        <div v-if="parcel.confirmed" class="message success">
          <strong>Confirmation déjà enregistrée</strong>
          <p>{{ successMessage }}</p>
        </div>

        <template v-else>
          <p class="intro">
            Veuillez vérifier votre adresse et choisir la date
            et le créneau qui vous conviennent pour la livraison.
          </p>

          <form @submit.prevent="confirmDelivery">
            <label for="address">Adresse complète de livraison</label>
            <textarea
              id="address"
              v-model="recipientAddress"
              required
              minlength="5"
              maxlength="500"
              rows="3"
              placeholder="Ville, quartier, rue, repère..."
            />

            <label for="date">Date souhaitée</label>
            <input
              id="date"
              v-model="preferredDeliveryDate"
              type="date"
              :min="minDate"
              required
            />

            <label for="slot">Créneau horaire</label>
            <select
              id="slot"
              v-model="preferredTimeSlot"
              required
            >
              <option value="" disabled>
                Choisir un créneau
              </option>
              <option
                v-for="slot in timeSlots"
                :key="slot"
                :value="slot"
              >
                {{ slot }}
              </option>
            </select>

            <div v-if="errorMessage" class="message error">
              {{ errorMessage }}
            </div>

            <button type="submit" :disabled="submitting">
              {{ submitting
                ? 'Confirmation en cours...'
                : 'Confirmer ma livraison' }}
            </button>
          </form>
        </template>

        <div v-if="successMessage && !parcel.confirmed"
             class="message success">
          {{ successMessage }}
        </div>
      </template>

      <footer>
        NEXORA EXPRESS · Service de livraison
      </footer>
    </section>
  </main>
</template>

<style scoped>
.confirmation-page {
  min-height: 100vh;
  padding: 32px 16px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #f4f6fa;
  color: #172033;
  font-family: Arial, sans-serif;
}

.confirmation-card {
  width: 100%;
  max-width: 520px;
  padding: 32px;
  background: white;
  border: 1px solid #e4e8ef;
  border-radius: 18px;
  box-shadow: 0 12px 36px rgb(20 35 60 / 8%);
}

.brand {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 28px;
}

.brand-icon {
  display: grid;
  width: 46px;
  height: 46px;
  place-items: center;
  border-radius: 12px;
  background: #172033;
  color: white;
  font-size: 23px;
  font-weight: 800;
}

.brand h1 {
  margin: 0;
  font-size: 18px;
  letter-spacing: 0.5px;
}

.brand p,
.tracking,
.eyebrow {
  margin: 5px 0 0;
  color: #68758b;
  font-size: 13px;
}

.parcel-summary {
  padding: 18px;
  margin-bottom: 22px;
  border-radius: 12px;
  background: #f6f8fb;
}

.eyebrow {
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 1px;
}

.parcel-summary h2 {
  margin: 10px 0 0;
  font-size: 21px;
}

.intro {
  margin-bottom: 22px;
  color: #596579;
  line-height: 1.6;
  font-size: 14px;
}

form {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

label {
  margin-top: 8px;
  font-size: 13px;
  font-weight: 700;
}

input,
textarea,
select {
  box-sizing: border-box;
  width: 100%;
  padding: 12px;
  border: 1px solid #d7deea;
  border-radius: 9px;
  background: white;
  color: #172033;
  font: inherit;
  font-size: 14px;
}

textarea {
  resize: vertical;
}

input:focus,
textarea:focus,
select:focus {
  outline: 2px solid #c4d4ff;
  border-color: #466de8;
}

button {
  margin-top: 12px;
  padding: 14px;
  border: 0;
  border-radius: 9px;
  background: #2447c6;
  color: white;
  font-size: 14px;
  font-weight: 700;
  cursor: pointer;
}

button:disabled {
  cursor: not-allowed;
  opacity: 0.65;
}

.message {
  padding: 13px;
  margin: 12px 0;
  border-radius: 9px;
  font-size: 14px;
  line-height: 1.5;
}

.message p {
  margin-bottom: 0;
}

.error {
  background: #fff0f0;
  color: #a52828;
}

.success {
  background: #eaf8ef;
  color: #17663a;
}

.loading {
  background: #f1f4f9;
  color: #475569;
}

footer {
  margin-top: 28px;
  text-align: center;
  color: #8791a2;
  font-size: 12px;
}

@media (max-width: 480px) {
  .confirmation-card {
    padding: 22px;
  }
}
</style>
