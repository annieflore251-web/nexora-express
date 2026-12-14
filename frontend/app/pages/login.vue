<script setup lang="ts">
const { token, user, persistSession } = useNexoraApi()
const runtimeConfig = useRuntimeConfig()
const isSubmitting = ref(false)
const errorMessage = ref('')
const form = reactive({ identifier: 'admin@nexora.com', password: 'Password123!' })

const submit = async () => {
  if (!form.identifier || !form.password) {
    errorMessage.value = 'Veuillez renseigner l’email et le mot de passe.'
    return
  }

  isSubmitting.value = true
  errorMessage.value = ''

  try {
    const response = await fetch(`${runtimeConfig.public.apiBase}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identifier: form.identifier,
        password: form.password,
      }),
    })

    const payload = await response.json()
    if (!response.ok || !payload.success) {
      throw new Error(payload.message || 'Échec de la connexion.')
    }

    token.value = payload.token
    user.value = payload.user
    persistSession()
    await navigateTo(payload.user.role === 'COURIER' ? '/courier' : '/')
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : 'Connexion impossible.'
  } finally {
    isSubmitting.value = false
  }
}
</script>

<template>
  <div class="grid min-h-screen bg-white lg:grid-cols-[1.15fr_1fr]">
    <!-- Brand panel -->
    <section class="relative flex flex-col justify-between overflow-hidden bg-gradient-to-br from-navy-800 via-navy-900 to-navy-950 px-8 py-10 lg:px-14 lg:py-14">
      <div class="pointer-events-none absolute -left-32 -top-32 h-96 w-96 rounded-full bg-brand-500/10 blur-3xl" aria-hidden="true"></div>
      <div class="pointer-events-none absolute -right-8 top-24 hidden w-80 lg:block" aria-hidden="true">
        <span class="mb-3 ml-auto block h-1.5 w-80 -skew-x-12 rounded-full bg-gradient-to-r from-transparent to-brand-500/70"></span>
        <span class="mb-3 ml-auto block h-1.5 w-64 -skew-x-12 rounded-full bg-gradient-to-r from-transparent to-brand-500/55"></span>
        <span class="mb-3 ml-auto block h-1.5 w-48 -skew-x-12 rounded-full bg-gradient-to-r from-transparent to-brand-500/40"></span>
        <span class="mb-3 ml-auto block h-1.5 w-32 -skew-x-12 rounded-full bg-gradient-to-r from-transparent to-brand-500/30"></span>
      </div>

      <div class="relative z-10">
        <h1 class="sr-only">NEXORA Express</h1>
        <div class="text-3xl font-extrabold tracking-wider text-white lg:text-4xl">
  NEXORA <span class="text-brand-500">EXPRESS</span>
</div>
        <div class="mt-8 text-[11px] font-semibold uppercase tracking-[0.28em] text-brand-400">Parcel operations</div>

        <div class="mt-4 space-y-6">
          <p class="hidden max-w-md text-xl leading-relaxed text-white/90 lg:block">Manage parcel flow, agency coverage, pricing, and delivery performance from a single operations dashboard.</p>
          <div class="max-w-md rounded-2xl border border-white/10 bg-white/5 p-4 text-sm text-white/80 backdrop-blur">
            <div class="flex items-center gap-2 font-semibold text-white">
              <span class="h-2 w-2 rounded-full bg-brand-500"></span>
              Accès de démonstration
            </div>
            <div class="mt-2 font-mono text-brand-300">admin@nexora.com / Password123!</div>
          </div>
        </div>
      </div>

      <div class="relative z-10 mt-12 hidden grid-cols-2 gap-5 lg:grid xl:grid-cols-4" aria-hidden="true">
        <div class="flex flex-col items-start gap-2 text-sm text-white/80">
          <span class="grid h-10 w-10 place-items-center rounded-xl bg-white/10 text-brand-400 ring-1 ring-white/10">
            <svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5"><path stroke-linecap="round" stroke-linejoin="round" d="M15 10.5a3 3 0 11-6 0 3 3 0 016 0z" /><path stroke-linecap="round" stroke-linejoin="round" d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1115 0z" /></svg>
          </span>
          Suivi en temps réel
        </div>
        <div class="flex flex-col items-start gap-2 text-sm text-white/80">
          <span class="grid h-10 w-10 place-items-center rounded-xl bg-white/10 text-brand-400 ring-1 ring-white/10">
            <svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5"><path stroke-linecap="round" stroke-linejoin="round" d="M14.857 17.082a23.848 23.848 0 005.454-1.31A8.967 8.967 0 0118 9.75v-.7V9A6 6 0 006 9v.75a8.967 8.967 0 01-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 01-5.714 0m5.714 0a3 3 0 11-5.714 0" /></svg>
          </span>
          Notifications instantanées
        </div>
        <div class="flex flex-col items-start gap-2 text-sm text-white/80">
          <span class="grid h-10 w-10 place-items-center rounded-xl bg-white/10 text-brand-400 ring-1 ring-white/10">
            <svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5"><path stroke-linecap="round" stroke-linejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
          </span>
          Preuve de remise
        </div>
        <div class="flex flex-col items-start gap-2 text-sm text-white/80">
          <span class="grid h-10 w-10 place-items-center rounded-xl bg-white/10 text-brand-400 ring-1 ring-white/10">
            <svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5"><path stroke-linecap="round" stroke-linejoin="round" d="M16.5 10.5V6.75a4.5 4.5 0 10-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 002.25-2.25v-6.75a2.25 2.25 0 00-2.25-2.25H6.75a2.25 2.25 0 00-2.25 2.25v6.75a2.25 2.25 0 002.25 2.25z" /></svg>
          </span>
          100 % sécurisé
        </div>
      </div>
    </section>

    <!-- Form panel -->
    <section class="flex items-center justify-center bg-white px-6 py-12 sm:px-10 lg:px-14">
      <div class="w-full max-w-md">
        <div class="mb-8">
          <div class="inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
            <span class="h-1.5 w-1.5 rounded-full bg-emerald-500"></span>
            Accès sécurisé
          </div>
          <h2 class="mt-4 text-3xl font-bold tracking-tight text-navy-900">Connexion admin</h2>
          <div class="mt-3 h-1 w-12 rounded-full bg-brand-500"></div>
        </div>

        <div class="space-y-5">
          <div>
            <label for="identifier" class="mb-1.5 block text-sm font-semibold text-navy-800">Email ou téléphone</label>
            <div class="relative">
              <span class="pointer-events-none absolute inset-y-0 left-0 grid w-12 place-items-center text-navy-400" aria-hidden="true">
                <svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5"><path stroke-linecap="round" stroke-linejoin="round" d="M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z" /></svg>
              </span>
              <input id="identifier" v-model="form.identifier" class="w-full rounded-xl border border-navy-200 bg-white py-3 pl-12 pr-4 text-navy-900 shadow-sm outline-none transition placeholder:text-navy-400 focus:border-brand-500 focus:ring-4 focus:ring-brand-500/20" type="text" placeholder="admin@nexora.com" />
            </div>
          </div>

          <div>
            <label for="password" class="mb-1.5 block text-sm font-semibold text-navy-800">Mot de passe</label>
            <div class="relative">
              <span class="pointer-events-none absolute inset-y-0 left-0 grid w-12 place-items-center text-navy-400" aria-hidden="true">
                <svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5"><path stroke-linecap="round" stroke-linejoin="round" d="M16.5 10.5V6.75a4.5 4.5 0 10-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 002.25-2.25v-6.75a2.25 2.25 0 00-2.25-2.25H6.75a2.25 2.25 0 00-2.25 2.25v6.75a2.25 2.25 0 002.25 2.25z" /></svg>
              </span>
              <input id="password" v-model="form.password" class="w-full rounded-xl border border-navy-200 bg-white py-3 pl-12 pr-4 text-navy-900 shadow-sm outline-none transition placeholder:text-navy-400 focus:border-brand-500 focus:ring-4 focus:ring-brand-500/20" type="password" placeholder="•••••••••••" />
            </div>
          </div>

          <button class="w-full rounded-xl bg-brand-500 px-5 py-3.5 text-base font-bold text-navy-950 shadow-lg shadow-brand-500/30 transition hover:bg-brand-400 focus:outline-none focus-visible:ring-4 focus-visible:ring-brand-500/40 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60" :disabled="isSubmitting" @click="submit">
            {{ isSubmitting ? 'Connexion...' : 'Se connecter' }}
          </button>

          <p v-if="errorMessage" role="alert" class="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">{{ errorMessage }}</p>
        </div>
      </div>
    </section>
  </div>
</template>