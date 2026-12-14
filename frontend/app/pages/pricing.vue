
<script setup lang="ts">
import { onMounted, ref } from 'vue'
import AppShell from '~/components/layout/AppShell.vue'
import { useNexoraApi } from '~/composables/useNexoraApi'

interface PricingRule {
  id: string
  zone: string
  baseFee: number
  expressSurcharge: number
  bulkySurcharge: number
  cashOnDeliverySurcharge: number
  secondPresentationSurcharge: number
  isActive: boolean
}

const { request } = useNexoraApi()
const zones = ref<PricingRule[]>([])
const loading = ref(false)
const saving = ref(false)
const error = ref('')
const message = ref('')
const showForm = ref(false)
const editingId = ref<string | null>(null)

const emptyForm = () => ({
  zone: '',
  baseFee: 0,
  expressSurcharge: 0,
  bulkySurcharge: 0,
  cashOnDeliverySurcharge: 0,
  secondPresentationSurcharge: 0,
  isActive: true,
})

const form = ref(emptyForm())

const fields = [
  { key: 'baseFee', label: 'Tarif standard (FCFA)' },
  { key: 'expressSurcharge', label: 'Supplément express (FCFA)' },
  { key: 'bulkySurcharge', label: 'Supplément colis volumineux (FCFA)' },
  { key: 'cashOnDeliverySurcharge', label: 'Supplément paiement à la livraison (FCFA)' },
  { key: 'secondPresentationSurcharge', label: 'Supplément deuxième présentation (FCFA)' },
] as const

const formatCurrency = (value: number) =>
  new Intl.NumberFormat('fr-CM', {
    style: 'currency',
    currency: 'XAF',
    maximumFractionDigits: 0,
  }).format(value)

async function loadPricing() {
  loading.value = true
  error.value = ''

  try {
    const response = await request('/pricing')
    const payload = await response.json()

    if (!response.ok) {
      throw new Error(payload.message || 'Impossible de charger les tarifs.')
    }

    zones.value = Array.isArray(payload.data) ? payload.data : []
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Erreur de chargement.'
  } finally {
    loading.value = false
  }
}

function openCreateForm() {
  editingId.value = null
  form.value = emptyForm()
  error.value = ''
  message.value = ''
  showForm.value = true
}

function openEditForm(rule: PricingRule) {
  editingId.value = rule.id
  form.value = {
    zone: rule.zone,
    baseFee: rule.baseFee,
    expressSurcharge: rule.expressSurcharge,
    bulkySurcharge: rule.bulkySurcharge,
    cashOnDeliverySurcharge: rule.cashOnDeliverySurcharge,
    secondPresentationSurcharge: rule.secondPresentationSurcharge,
    isActive: rule.isActive,
  }
  error.value = ''
  message.value = ''
  showForm.value = true
}

async function savePricing() {
  error.value = ''
  message.value = ''

  if (!form.value.zone.trim()) {
    error.value = 'Veuillez saisir le nom de la zone.'
    return
  }

  const amounts = fields.map(({ key }) => form.value[key])
  if (amounts.some(value => !Number.isSafeInteger(value) || value < 0)) {
    error.value = 'Les tarifs doivent être des nombres entiers positifs ou nuls.'
    return
  }

  saving.value = true

  try {
    const editing = Boolean(editingId.value)
    const response = await request(
      editing ? `/pricing/${editingId.value}` : '/pricing',
      {
        method: editing ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form.value),
      },
    )

    const payload = await response.json()

    if (!response.ok) {
      throw new Error(payload.message || 'Enregistrement impossible.')
    }

    showForm.value = false
    message.value = payload.message || 'Tarif enregistré avec succès.'
    await loadPricing()
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Erreur lors de l’enregistrement.'
  } finally {
    saving.value = false
  }
}

onMounted(loadPricing)
</script>

<template>
  <AppShell>
    <div class="space-y-6">
      <div class="panel p-5">
        <div class="mb-6 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 class="text-2xl font-black text-white">Grille tarifaire</h2>
            <p class="mt-1 text-sm text-slate-400">
              Gérez les tarifs par zone et les suppléments de livraison.
            </p>
          </div>

          <div class="flex gap-2">
            <button class="primary-btn" type="button" @click="loadPricing">
              Actualiser
            </button>
            <button class="primary-btn" type="button" @click="openCreateForm">
              + Ajouter un tarif
            </button>
          </div>
        </div>

        <p v-if="message" class="mb-4 text-sm text-emerald-400">{{ message }}</p>
        <p v-if="error && !showForm" class="mb-4 text-sm text-rose-400">{{ error }}</p>
        <p v-if="loading" class="text-sm text-slate-400">Chargement des tarifs…</p>

        <div v-else class="overflow-x-auto">
          <table class="min-w-full text-left text-sm">
            <thead class="text-slate-400">
              <tr>
                <th class="pb-3 pr-4">Zone</th>
                <th class="pb-3 pr-4">Standard</th>
                <th class="pb-3 pr-4">Express</th>
                <th class="pb-3 pr-4">Volumineux</th>
                <th class="pb-3 pr-4">Paiement livraison</th>
                <th class="pb-3 pr-4">Deuxième présentation</th>
                <th class="pb-3 pr-4">Statut</th>
                <th class="pb-3">Action</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="zone in zones" :key="zone.id"
                class="border-t border-slate-800 text-slate-200">
                <td class="py-3 pr-4 font-medium text-white">{{ zone.zone }}</td>
                <td class="py-3 pr-4">{{ formatCurrency(zone.baseFee) }}</td>
                <td class="py-3 pr-4">{{ formatCurrency(zone.expressSurcharge) }}</td>
                <td class="py-3 pr-4">{{ formatCurrency(zone.bulkySurcharge) }}</td>
                <td class="py-3 pr-4">{{ formatCurrency(zone.cashOnDeliverySurcharge) }}</td>
                <td class="py-3 pr-4">{{ formatCurrency(zone.secondPresentationSurcharge) }}</td>
                <td class="py-3 pr-4">
                  <span :class="zone.isActive ? 'text-emerald-400' : 'text-slate-500'">
                    {{ zone.isActive ? 'Actif' : 'Inactif' }}
                  </span>
                </td>
                <td class="py-3">
                  <button class="primary-btn" type="button" @click="openEditForm(zone)">
                    Modifier
                  </button>
                </td>
              </tr>
              <tr v-if="!zones.length">
                <td colspan="8" class="py-6 text-center text-slate-400">
                  Aucun tarif enregistré.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div v-if="showForm" class="panel space-y-4 p-5">
        <h3 class="text-xl font-bold text-white">
          {{ editingId ? 'Modifier le tarif' : 'Ajouter un tarif' }}
        </h3>

        <form class="space-y-4" @submit.prevent="savePricing">
          <div>
            <label class="mb-1 block text-sm text-slate-300">Zone de livraison</label>
            <input v-model="form.zone" class="input w-full" maxlength="100"
              placeholder="Ex. Douala Centre" required />
          </div>

          <div class="grid gap-4 md:grid-cols-2">
            <div v-for="field in fields" :key="field.key">
              <label class="mb-1 block text-sm text-slate-300">{{ field.label }}</label>
              <input v-model.number="form[field.key]" class="input w-full"
                type="number" min="0" step="1" required />
            </div>
          </div>

          <label v-if="editingId" class="flex items-center gap-2 text-sm text-slate-300">
            <input v-model="form.isActive" type="checkbox" />
            Tarif actif
          </label>

          <p v-if="error" class="text-sm text-rose-400">{{ error }}</p>

          <div class="flex flex-wrap gap-3">
            <button class="primary-btn" type="submit" :disabled="saving">
              {{ saving ? 'Enregistrement…' : 'Enregistrer' }}
            </button>
            <button class="rounded-lg border border-slate-700 px-4 py-2 text-slate-300"
              type="button" :disabled="saving" @click="showForm = false">
              Annuler
            </button>
          </div>
        </form>
      </div>
    </div>
  </AppShell>
</template>
