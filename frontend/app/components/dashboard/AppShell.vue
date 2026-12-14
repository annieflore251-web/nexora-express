<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useNexoraApi } from '~/composables/useNexoraApi'

type View = 'dashboard' | 'parcels' | 'agencies' | 'staff' | 'pricing' | 'reports'
type ParcelStatus = 'RECEIVED' | 'REGISTERED' | 'AWAITING_DELIVERY' | 'OUT_FOR_DELIVERY' | 'DELIVERED' | 'DELIVERY_FAILED' | 'RETURNED'

const { request, token, user, clearSession, persistSession, restoreSession } = useNexoraApi()
const currentView = ref<View>('dashboard')
const loading = ref(false)
const authBusy = ref(false)
const loginError = ref('')
const apiState = ref<'demo' | 'live'>('demo')
const parcelMessage = ref('')

const loginForm = ref({
  identifier: 'admin@nexora.com',
  password: 'Password123!',
})

const parcelForm = ref({
  recipientName: 'Amadou Diop',
  recipientPhone: '+221 77 234 56 78',
  deliveryZone: 'Dakar Plateau',
  agencyId: '',
  sendingAgency: 'NEXORA HQ',
  externalTrackingNumber: '',
  deliveryInstructions: 'Leave at reception',
  description: 'Electronics package',
  isExpress: false,
  isBulky: false,
  isCashOnDelivery: false,
})

const navItems = [
  { key: 'dashboard', label: 'Tableau de bord', icon: '▣' },
  { key: 'parcels', label: 'Colis', icon: '◫' },
  { key: 'agencies', label: 'Agences', icon: '⌂' },
  { key: 'staff', label: 'Équipe', icon: '◎' },
  { key: 'pricing', label: 'Tarifs', icon: '◌' },
  { key: 'reports', label: 'Rapports', icon: '↗' },
] as const

const fallbackStats = [
  { label: 'Total colis', value: 1248, delta: '+12,4%', trend: 'up', accent: 'cyan' },
  { label: 'En cours', value: 344, delta: '+8,1%', trend: 'up', accent: 'amber' },
  { label: 'Livrés', value: 731, delta: '+15,7%', trend: 'up', accent: 'green' },
  { label: 'Échecs', value: 28, delta: '-2,3%', trend: 'down', accent: 'red' },
]

const fallbackParcels = [
  { trackingNumber: 'NEX-2808-6GBC', recipient: 'Moussa Diop', phone: '+221 77 456 98 10', zone: 'Dakar Plateau', status: 'OUT_FOR_DELIVERY', fee: 3500, date: '2026-10-26' },
  { trackingNumber: 'NEX-2808-98AB', recipient: 'Awa Sall', phone: '+221 76 230 12 44', zone: 'Grand Yoff', status: 'AWAITING_DELIVERY', fee: 4200, date: '2026-10-26' },
  { trackingNumber: 'NEX-2808-AF12', recipient: 'Ibrahim Mbaye', phone: '+221 78 090 45 20', zone: 'Mermoz', status: 'DELIVERED', fee: 3400, date: '2026-10-25' },
  { trackingNumber: 'NEX-2808-3F7D', recipient: 'Fatou Niane', phone: '+221 77 652 34 12', zone: 'Hann', status: 'DELIVERY_FAILED', fee: 3950, date: '2026-10-24' },
]

const fallbackAgencies = [
  { name: 'Dakar Central', code: 'DKC', city: 'Dakar', parcels: 214, active: true },
  { name: 'Thies Hub', code: 'THS', city: 'Thiès', parcels: 146, active: true },
  { name: 'Saint-Louis', code: 'SLU', city: 'Saint-Louis', parcels: 83, active: false },
]

const fallbackStaff = [
  { name: 'Mamadou Sarr', role: 'ADMIN', email: 'mamadou@nexora.sn', active: true },
  { name: 'Khady Diagne', role: 'COORDINATOR', email: 'khady@nexora.sn', active: true },
  { name: 'Lamine Fall', role: 'COURIER', email: 'lamine@nexora.sn', active: true },
  { name: 'Aicha Sow', role: 'PARTNER', email: 'aicha@partner.sn', active: false },
]

const fallbackPricing = [
  { zone: 'Dakar Plateau', baseFee: 2500, express: 1500, bulky: 850, cod: 600, active: true },
  { zone: 'Grand Yoff', baseFee: 2800, express: 1800, bulky: 900, cod: 650, active: true },
  { zone: 'Mermoz', baseFee: 2600, express: 1650, bulky: 700, cod: 550, active: false },
]

const stats = ref(fallbackStats)
const parcels = ref(fallbackParcels)
const agencies = ref(fallbackAgencies)
const staff = ref(fallbackStaff)
const pricing = ref(fallbackPricing)

const totalRevenue = computed(() => parcels.value.reduce((sum, parcel) => sum + (parcel.fee || 0), 0))

const titleForView = computed(() => {
  const titles: Record<View, string> = {
    dashboard: 'Tableau de bord',
    parcels: 'Colis',
    agencies: 'Agences',
    staff: 'Équipe',
    pricing: 'Tarifs',
    reports: 'Rapports',
  }
  return titles[currentView.value]
})

function formatCurrency(value: number) {
  return new Intl.NumberFormat('fr-SN', {
    style: 'currency',
    currency: 'XOF',
    maximumFractionDigits: 0,
  }).format(value)
}

function formatStatus(status: ParcelStatus) {
  const map: Record<ParcelStatus, string> = {
    RECEIVED: 'Reçu',
    REGISTERED: 'Enregistré',
    AWAITING_DELIVERY: 'En attente de livraison',
    OUT_FOR_DELIVERY: 'En cours de livraison',
    DELIVERED: 'Livré',
    DELIVERY_FAILED: 'Échec de livraison',
    RETURNED: 'Retourné',
  }
  return map[status]
}

function statusStyle(status: ParcelStatus) {
  const map: Record<ParcelStatus, string> = {
    RECEIVED: 'status-pill border-blue-500/40 bg-blue-500/10 text-blue-200',
    REGISTERED: 'status-pill border-violet-500/40 bg-violet-500/10 text-violet-200',
    AWAITING_DELIVERY: 'status-pill border-amber-500/40 bg-amber-500/10 text-amber-200',
    OUT_FOR_DELIVERY: 'status-pill border-cyan-500/40 bg-cyan-500/10 text-cyan-200',
    DELIVERED: 'status-pill border-emerald-500/40 bg-emerald-500/10 text-emerald-200',
    DELIVERY_FAILED: 'status-pill border-rose-500/40 bg-rose-500/10 text-rose-200',
    RETURNED: 'status-pill border-slate-500/40 bg-slate-500/10 text-slate-200',
  }
  return map[status]
}

async function loadDashboardData() {
  if (!token.value) return

  loading.value = true

  try {
    const [statsRes, parcelsRes, agenciesRes, staffRes, pricingRes] = await Promise.all([
      request('/dashboard/stats'),
      request('/parcels?page=1&limit=5'),
      request('/agencies'),
      request('/users'),
      request('/pricing'),
    ])

    if (statsRes.ok) {
      const payload = await statsRes.json()
      apiState.value = 'live'
      const byStatus = payload.parcelsByStatus || {}
      if (payload.totalParcels !== undefined) {
        stats.value = [
          { label: 'Total colis', value: payload.totalParcels, delta: '+12,4%', trend: 'up', accent: 'cyan' },
          { label: 'En cours', value: byStatus.OUT_FOR_DELIVERY || 0, delta: '+8,1%', trend: 'up', accent: 'amber' },
          { label: 'Livrés', value: byStatus.DELIVERED || 0, delta: '+15,7%', trend: 'up', accent: 'green' },
          { label: 'Échecs', value: byStatus.DELIVERY_FAILED || 0, delta: '-2,3%', trend: 'down', accent: 'red' },
        ]
      }
    }

    if (parcelsRes.ok) {
      const payload = await parcelsRes.json()
      const list = Array.isArray(payload.parcels) ? payload.parcels : Array.isArray(payload.data) ? payload.data : []
      if (list.length) {
        parcels.value = list.slice(0, 5).map((parcel: any) => ({
          trackingNumber: parcel.trackingNumber,
          recipient: parcel.recipientName,
          phone: parcel.recipientPhone,
          zone: parcel.deliveryZone,
          status: parcel.status,
          fee: parcel.deliveryFee ?? 0,
          date: parcel.createdAt?.slice(0, 10) ?? new Date().toISOString().slice(0, 10),
        }))
      }
    }

    if (agenciesRes.ok) {
      const payload = await agenciesRes.json()
      const list = Array.isArray(payload.agencies) ? payload.agencies : Array.isArray(payload.data) ? payload.data : []
      if (list.length) {
        agencies.value = list.slice(0, 3).map((agency: any) => ({
          name: agency.name,
          code: agency.code,
          city: agency.city ?? 'N/A',
          parcels: agency._count?.parcels ?? 0,
          active: agency.isActive,
        }))
      }
    }

    if (staffRes.ok) {
      const payload = await staffRes.json()
      const list = Array.isArray(payload.users) ? payload.users : Array.isArray(payload.data) ? payload.data : []
      if (list.length) {
        staff.value = list.slice(0, 4).map((userItem: any) => ({
          name: userItem.fullName,
          role: userItem.role,
          email: userItem.email,
          active: userItem.isActive,
        }))
      }
    }

    if (pricingRes.ok) {
      const payload = await pricingRes.json()
      const list = Array.isArray(payload.data) ? payload.data : Array.isArray(payload.pricingRules) ? payload.pricingRules : []
      if (list.length) {
        pricing.value = list.slice(0, 3).map((rule: any) => ({
          zone: rule.zone,
          baseFee: rule.baseFee,
          express: rule.expressSurcharge,
          bulky: rule.bulkySurcharge,
          cod: rule.cashOnDeliverySurcharge,
          active: rule.isActive,
        }))
      }
    }
  } catch (error) {
    console.warn('Using demo data because the API is unavailable.', error)
    apiState.value = 'demo'
    stats.value = fallbackStats
    parcels.value = fallbackParcels
    agencies.value = fallbackAgencies
    staff.value = fallbackStaff
    pricing.value = fallbackPricing
  } finally {
    loading.value = false
  }
}

async function doLogin() {
  if (!loginForm.value.identifier || !loginForm.value.password) {
    loginError.value = 'Veuillez renseigner l’email et le mot de passe.'
    return
  }

  authBusy.value = true
  loginError.value = ''

  try {
    const response = await fetch(`${useRuntimeConfig().public.apiBase}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identifier: loginForm.value.identifier,
        password: loginForm.value.password,
      }),
    })

    const payload = await response.json()

    if (!response.ok || !payload.success) {
      throw new Error(payload.message || 'Échec de la connexion.')
    }

    token.value = payload.token
    user.value = payload.user
    persistSession()
    await loadDashboardData()
  } catch (error) {
    loginError.value = error instanceof Error ? error.message : 'Unable to log in at the moment.'
    clearSession()
  } finally {
    authBusy.value = false
  }
}

async function registerParcel() {
  parcelMessage.value = ''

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
      throw new Error(payload.message || 'Unable to create the parcel.')
    }

    parcelMessage.value = `Le colis ${payload.parcel?.trackingNumber || 'créé'} a bien été enregistré.`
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
    await loadDashboardData()
  } catch (error) {
    parcelMessage.value = error instanceof Error ? error.message : 'L’enregistrement du colis a échoué.'
  }
}

async function exportReport() {
  try {
    const response = await request('/dashboard/delivery-report/export?startDate=2026-10-01&endDate=2026-10-31')
    if (!response.ok) throw new Error('Unable to download report.')
    const blob = await response.blob()
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'nexora-delivery-report.csv'
    link.click()
    URL.revokeObjectURL(url)
  } catch (error) {
    console.error('Error exporting CSV', error)
  }
}

function logout() {
  clearSession()
  loginError.value = ''
  parcelMessage.value = ''
}

onMounted(() => {
  restoreSession()
  if (token.value) {
    loadDashboardData()
  }
})
</script>

<template>
  <div class="min-h-screen bg-slate-950 text-slate-100">
    <div v-if="!token" class="flex min-h-screen items-center justify-center p-6">
      <div class="panel grid w-full max-w-5xl overflow-hidden lg:grid-cols-[1.4fr_1fr]">
        <div class="relative overflow-hidden bg-linear-to-br from-cyan-500/20 via-slate-900 to-slate-950 p-8 lg:p-12">
          <div class="absolute inset-0 bg-[radial-gradient(circle_at_top_left,_rgba(34,211,238,0.22),transparent_35%)]" />
          <div class="relative z-10">
            <div class="mb-8 flex items-center gap-4">
              <div class="grid h-14 w-14 place-items-center rounded-2xl bg-linear-to-br from-cyan-300 to-blue-500 text-2xl font-black text-slate-950">N</div>
              <div>
                <p class="text-[10px] font-semibold uppercase tracking-[0.24em] text-cyan-300">Parcel operations</p>
                <h1 class="mt-2 text-4xl font-black tracking-tight text-white lg:text-5xl">NEXORA Express</h1>
              </div>
            </div>
            <div class="max-w-md space-y-4 text-slate-300">
              <p class="text-lg font-medium text-slate-200">Regional logistics, parcel tracking, agency coordination, and delivery operations in one workflow.</p>
              <div class="rounded-2xl border border-cyan-500/25 bg-slate-900/60 p-4 text-sm text-cyan-100">
                <div class="font-semibold">Demo access</div>
                <div class="mt-2 text-cyan-200/90">admin@nexora.com / Password123!</div>
              </div>
            </div>
          </div>
        </div>

        <div class="bg-slate-950/80 p-8 lg:p-10">
          <div class="mb-6">
            <span class="status-pill border-emerald-500/40 bg-emerald-500/10 text-emerald-200">Secure access</span>
            <h2 class="mt-4 text-3xl font-bold text-white">Connexion admin</h2>
          </div>

          <div class="space-y-5">
            <div>
              <label class="label">Email or phone</label>
              <input v-model="loginForm.identifier" class="input" type="text" placeholder="admin@nexora.com" />
            </div>

            <div>
              <label class="label">Password</label>
              <input v-model="loginForm.password" class="input" type="password" placeholder="•••••••••••" />
            </div>

            <button class="primary-btn w-full" :disabled="authBusy" @click="doLogin">
              {{ authBusy ? 'Connexion...' : 'Se connecter' }}
            </button>

            <p v-if="loginError" class="text-sm font-medium text-rose-300">{{ loginError }}</p>
          </div>
        </div>
      </div>
    </div>

    <div v-else class="flex min-h-screen">
      <aside class="w-full max-w-[260px] border-r border-slate-800 bg-slate-950/90 p-5">
        <div class="mb-8 flex items-center gap-3 border-b border-slate-800 pb-5">
          <div class="grid h-11 w-11 place-items-center rounded-xl bg-linear-to-br from-cyan-300 to-blue-500 font-black text-slate-950">N</div>
          <div>
            <h2 class="text-lg font-bold text-white">NEXORA</h2>
            <p class="text-xs text-slate-400">Operations</p>
          </div>
        </div>

        <nav class="space-y-2">
          <button
            v-for="item in navItems"
            :key="item.key"
            class="flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left text-sm font-semibold transition"
            :class="currentView === item.key ? 'border-cyan-500/40 bg-cyan-500/10 text-cyan-100' : 'border-transparent bg-slate-900/40 text-slate-300 hover:border-slate-700 hover:bg-slate-900/80'"
            @click="currentView = item.key"
          >
            <span>{{ item.icon }}</span>
            {{ item.label }}
          </button>
        </nav>

        <div class="mt-8 rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
          <div class="flex items-center gap-3">
            <div class="grid h-10 w-10 place-items-center rounded-full bg-linear-to-br from-cyan-300 to-blue-500 font-bold text-slate-950">
              {{ user?.fullName?.charAt(0) || 'A' }}
            </div>
            <div class="min-w-0">
              <div class="truncate text-sm font-semibold text-white">{{ user?.fullName || 'Admin' }}</div>
              <div class="text-xs text-slate-400">{{ user?.role || 'ADMIN' }}</div>
            </div>
          </div>
          <button class="secondary-btn mt-4 w-full" @click="logout">Sign out</button>
        </div>
      </aside>

      <main class="flex-1 p-4 md:p-8">
        <header class="mb-8 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <p class="text-[10px] font-semibold uppercase tracking-[0.22em] text-cyan-300">Operations overview</p>
            <h1 class="mt-2 text-3xl font-black text-white md:text-4xl">{{ titleForView }}</h1>
          </div>

          <div class="flex items-center gap-3">
            <span :class="apiState === 'live' ? 'status-pill border-emerald-500/40 bg-emerald-500/10 text-emerald-200' : 'status-pill border-amber-500/40 bg-amber-500/10 text-amber-200'">
              {{ apiState === 'live' ? 'API active' : 'Demo data' }}
            </span>
            <button class="secondary-btn">Filter</button>
            <button class="primary-btn" @click="exportReport">Export CSV</button>
          </div>
        </header>

        <div v-if="loading" class="rounded-2xl border border-cyan-500/30 bg-cyan-500/5 p-4 text-sm text-cyan-100">Loading latest operational data...</div>

        <section v-if="currentView === 'dashboard'" class="space-y-6">
          <div class="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            <article v-for="stat in stats" :key="stat.label" class="panel p-5" :class="{ 'border-t-2 border-cyan-400': stat.accent === 'cyan', 'border-t-2 border-amber-400': stat.accent === 'amber', 'border-t-2 border-emerald-400': stat.accent === 'green', 'border-t-2 border-rose-400': stat.accent === 'red' }">
              <div class="flex items-center justify-between text-xs text-slate-400">
                <span>{{ stat.label }}</span>
                <span :class="stat.trend === 'up' ? 'text-emerald-300' : 'text-rose-300'">{{ stat.delta }}</span>
              </div>
              <div class="mt-5 text-3xl font-black text-white">{{ stat.value }}</div>
            </article>
          </div>

          <div class="grid gap-6 xl:grid-cols-[1.7fr_0.7fr_0.7fr]">
            <div class="panel p-4 md:p-5">
              <div class="mb-4 flex items-center justify-between">
                <h3 class="text-lg font-bold text-white">Recent activity</h3>
                <button class="secondary-btn px-3 py-1.5 text-xs">View all</button>
              </div>

              <div class="overflow-x-auto">
                <table class="min-w-full text-left text-sm">
                  <thead class="text-slate-400">
                    <tr>
                      <th class="pb-3 pr-4">Tracking</th>
                      <th class="pb-3 pr-4">Recipient</th>
                      <th class="pb-3 pr-4">Zone</th>
                      <th class="pb-3 pr-4">Status</th>
                      <th class="pb-3">Fee</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="parcel in parcels" :key="parcel.trackingNumber" class="border-t border-slate-800 text-slate-200">
                      <td class="py-3 pr-4 font-medium text-cyan-200">{{ parcel.trackingNumber }}</td>
                      <td class="py-3 pr-4">{{ parcel.recipient }}</td>
                      <td class="py-3 pr-4">{{ parcel.zone }}</td>
                      <td class="py-3 pr-4"><span :class="statusStyle(parcel.status)">{{ formatStatus(parcel.status) }}</span></td>
                      <td class="py-3">{{ formatCurrency(parcel.fee) }}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            <div class="panel p-4 md:p-5">
              <h3 class="text-lg font-bold text-white">Revenue</h3>
              <div class="mt-4 rounded-2xl border border-cyan-500/20 bg-cyan-500/5 p-4">
                <div class="text-xs uppercase tracking-[0.2em] text-slate-400">Confirmed total</div>
                <div class="mt-3 text-3xl font-black text-white">{{ formatCurrency(totalRevenue) }}</div>
              </div>
              <ul class="mt-4 space-y-3 text-sm text-slate-300">
                <li class="flex items-center justify-between border-b border-slate-800 pb-2"><span>Cash on delivery</span><strong>42%</strong></li>
                <li class="flex items-center justify-between border-b border-slate-800 pb-2"><span>Express orders</span><strong>26%</strong></li>
                <li class="flex items-center justify-between"><span>Returns</span><strong>7%</strong></li>
              </ul>
            </div>

            <div class="panel p-4 md:p-5">
              <h3 class="text-lg font-bold text-white">Agency coverage</h3>
              <div class="mt-4 space-y-4">
                <div v-for="agency in agencies" :key="agency.code" class="flex items-center justify-between gap-3 border-b border-slate-800 pb-3 last:border-none last:pb-0">
                  <div>
                    <div class="font-semibold text-white">{{ agency.name }}</div>
                    <div class="text-xs text-slate-400">{{ agency.city }}</div>
                  </div>
                  <span :class="agency.active ? 'status-pill border-emerald-500/40 bg-emerald-500/10 text-emerald-200' : 'status-pill border-slate-600 bg-slate-800 text-slate-300'">
                    {{ agency.active ? 'Active' : 'Inactive' }}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section v-else-if="currentView === 'parcels'" class="panel p-5">
          <div class="mb-5 flex items-center justify-between">
            <h3 class="text-lg font-bold text-white">Parcel management</h3>
            <button class="primary-btn">+ New parcel</button>
          </div>

          <div class="mb-6 space-y-4 rounded-2xl border border-slate-800 bg-slate-950/70 p-4">
            <div class="grid gap-4 md:grid-cols-2">
              <div>
                <label class="label">Recipient name</label>
                <input v-model="parcelForm.recipientName" class="input" type="text" />
              </div>
              <div>
                <label class="label">Recipient phone</label>
                <input v-model="parcelForm.recipientPhone" class="input" type="text" />
              </div>
              <div>
                <label class="label">Delivery zone</label>
                <input v-model="parcelForm.deliveryZone" class="input" type="text" />
              </div>
              <div>
                <label class="label">External tracking</label>
                <input v-model="parcelForm.externalTrackingNumber" class="input" type="text" />
              </div>
              <div>
                <label class="label">Sending agency</label>
                <input v-model="parcelForm.sendingAgency" class="input" type="text" />
              </div>
              <div>
                <label class="label">Agency ID</label>
                <input v-model="parcelForm.agencyId" class="input" type="text" placeholder="optional" />
              </div>
            </div>

            <div class="flex flex-wrap gap-4 text-sm text-slate-200">
              <label class="flex items-center gap-2"><input v-model="parcelForm.isExpress" type="checkbox" /> Express</label>
              <label class="flex items-center gap-2"><input v-model="parcelForm.isBulky" type="checkbox" /> Bulky</label>
              <label class="flex items-center gap-2"><input v-model="parcelForm.isCashOnDelivery" type="checkbox" /> Cash on delivery</label>
            </div>

            <div>
              <label class="label">Delivery instructions</label>
              <textarea v-model="parcelForm.deliveryInstructions" class="input min-h-24" rows="3" />
            </div>

            <div class="flex justify-end">
              <button class="primary-btn" @click="registerParcel">Register parcel</button>
            </div>

            <p v-if="parcelMessage" class="text-sm font-medium text-emerald-300">{{ parcelMessage }}</p>
          </div>

          <div class="overflow-x-auto">
            <table class="min-w-full text-left text-sm">
              <thead class="text-slate-400">
                <tr>
                  <th class="pb-3 pr-4">Tracking</th>
                  <th class="pb-3 pr-4">Recipient</th>
                  <th class="pb-3 pr-4">Phone</th>
                  <th class="pb-3 pr-4">Zone</th>
                  <th class="pb-3 pr-4">Fee</th>
                  <th class="pb-3">Status</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="parcel in parcels" :key="parcel.trackingNumber + '-parcel'" class="border-t border-slate-800 text-slate-200">
                  <td class="py-3 pr-4 font-medium text-cyan-200">{{ parcel.trackingNumber }}</td>
                  <td class="py-3 pr-4">{{ parcel.recipient }}</td>
                  <td class="py-3 pr-4">{{ parcel.phone }}</td>
                  <td class="py-3 pr-4">{{ parcel.zone }}</td>
                  <td class="py-3 pr-4">{{ formatCurrency(parcel.fee) }}</td>
                  <td class="py-3"><span :class="statusStyle(parcel.status)">{{ formatStatus(parcel.status) }}</span></td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <section v-else-if="currentView === 'agencies'" class="panel p-5">
          <div class="mb-5 flex items-center justify-between">
            <h3 class="text-lg font-bold text-white">Agency network</h3>
            <button class="primary-btn">+ Add agency</button>
          </div>
          <div class="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            <div v-for="agency in agencies" :key="agency.code" class="rounded-2xl border border-slate-800 bg-slate-950/70 p-4">
              <div class="mb-3 flex items-center justify-between gap-3">
                <h4 class="font-semibold text-white">{{ agency.name }}</h4>
                <span :class="agency.active ? 'status-pill border-emerald-500/40 bg-emerald-500/10 text-emerald-200' : 'status-pill border-slate-600 bg-slate-800 text-slate-300'">{{ agency.active ? 'Active' : 'Inactive' }}</span>
              </div>
              <p class="text-sm text-slate-300">{{ agency.code }} • {{ agency.city }}</p>
              <p class="mt-3 text-xs uppercase tracking-[0.18em] text-slate-500">{{ agency.parcels }} parcels processed</p>
            </div>
          </div>
        </section>

        <section v-else-if="currentView === 'staff'" class="panel p-5">
          <div class="mb-5 flex items-center justify-between">
            <h3 class="text-lg font-bold text-white">Team & partners</h3>
            <button class="primary-btn">+ Add member</button>
          </div>
          <div class="space-y-3">
            <div v-for="member in staff" :key="member.email" class="flex flex-col gap-3 rounded-2xl border border-slate-800 bg-slate-950/70 p-4 md:flex-row md:items-center md:justify-between">
              <div>
                <div class="font-semibold text-white">{{ member.name }}</div>
                <div class="text-sm text-slate-400">{{ member.email }}</div>
              </div>
              <div class="flex items-center gap-3">
                <span class="status-pill border-blue-500/40 bg-blue-500/10 text-blue-200">{{ member.role }}</span>
                <span :class="member.active ? 'status-pill border-emerald-500/40 bg-emerald-500/10 text-emerald-200' : 'status-pill border-slate-600 bg-slate-800 text-slate-300'">{{ member.active ? 'Active' : 'Inactive' }}</span>
              </div>
            </div>
          </div>
        </section>

        <section v-else-if="currentView === 'pricing'" class="panel p-5">
          <div class="mb-5 flex items-center justify-between">
            <h3 class="text-lg font-bold text-white">Pricing rules</h3>
            <button class="primary-btn">+ New zone</button>
          </div>
          <div class="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            <div v-for="rule in pricing" :key="rule.zone" class="rounded-2xl border border-slate-800 bg-slate-950/70 p-4">
              <div class="mb-3 flex items-center justify-between gap-3">
                <h4 class="font-semibold text-white">{{ rule.zone }}</h4>
                <span :class="rule.active ? 'status-pill border-emerald-500/40 bg-emerald-500/10 text-emerald-200' : 'status-pill border-slate-600 bg-slate-800 text-slate-300'">{{ rule.active ? 'Active' : 'Draft' }}</span>
              </div>
              <ul class="space-y-2 text-sm text-slate-300">
                <li class="flex justify-between"><span>Base fee</span><strong>{{ formatCurrency(rule.baseFee) }}</strong></li>
                <li class="flex justify-between"><span>Express</span><strong>{{ formatCurrency(rule.express) }}</strong></li>
                <li class="flex justify-between"><span>Bulky</span><strong>{{ formatCurrency(rule.bulky) }}</strong></li>
                <li class="flex justify-between"><span>COD</span><strong>{{ formatCurrency(rule.cod) }}</strong></li>
              </ul>
            </div>
          </div>
        </section>

        <section v-else class="panel p-5">
          <div class="mb-5 flex items-center justify-between">
            <h3 class="text-lg font-bold text-white">Delivery reports</h3>
            <button class="primary-btn">Download CSV</button>
          </div>
          <div class="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            <div class="rounded-2xl border border-slate-800 bg-slate-950/80 p-4">
              <div class="text-[10px] uppercase tracking-[0.18em] text-slate-400">Delivered</div>
              <div class="mt-3 text-3xl font-black text-white">731</div>
            </div>
            <div class="rounded-2xl border border-slate-800 bg-slate-950/80 p-4">
              <div class="text-[10px] uppercase tracking-[0.18em] text-slate-400">In progress</div>
              <div class="mt-3 text-3xl font-black text-white">344</div>
            </div>
            <div class="rounded-2xl border border-slate-800 bg-slate-950/80 p-4">
              <div class="text-[10px] uppercase tracking-[0.18em] text-slate-400">Failures</div>
              <div class="mt-3 text-3xl font-black text-white">28</div>
            </div>
            <div class="rounded-2xl border border-slate-800 bg-slate-950/80 p-4">
              <div class="text-[10px] uppercase tracking-[0.18em] text-slate-400">Awaiting</div>
              <div class="mt-3 text-3xl font-black text-white">145</div>
            </div>
          </div>
        </section>
      </main>
    </div>
  </div>
</template>
