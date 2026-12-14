<script setup lang="ts">
import { computed } from 'vue'

const route = useRoute()
const { user, clearSession, token } = useNexoraApi()

const navItems = [
  { label: 'Vue d’ensemble', to: '/', icon: '▣' },
  { label: 'Colis', to: '/parcels', icon: '◫' },
  { label: 'Agences', to: '/agencies', icon: '⌂' },
  { label: 'Équipe', to: '/staff', icon: '◎' },
  { label: 'Tarifs', to: '/pricing', icon: '◌' },
  { label: 'Rapports', to: '/reports', icon: '↗' },
]

const activeTitle = computed(() => {
  const item = navItems.find((nav) => nav.to === route.path)
  return item?.label ?? 'Tableau de bord'
})

const signOut = () => {
  clearSession()
  navigateTo('/login')
}

watch(() => route.path, () => {
  if (!token.value && route.path !== '/login') {
    navigateTo('/login')
  }
})
</script>

<template>
  <div class="flex min-h-screen bg-slate-950 text-slate-100">
    <aside class="hidden w-[260px] shrink-0 border-r border-slate-800 bg-slate-950/80 px-5 py-6 lg:block">
      <div class="mb-8 flex items-center gap-3 border-b border-slate-800 pb-4">
        <div class="grid h-11 w-11 place-items-center rounded-2xl bg-gradient-to-br from-cyan-300 to-blue-500 text-lg font-black text-slate-950">N</div>
        <div>
          <div class="text-lg font-black tracking-tight text-white">NEXORA</div>
          <div class="text-[10px] uppercase tracking-[0.22em] text-slate-400">Operations</div>
        </div>
      </div>

      <nav class="space-y-2">
        <NuxtLink
          v-for="item in navItems"
          :key="item.to"
          :to="item.to"
          class="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition"
          :class="route.path === item.to ? 'border border-cyan-500/30 bg-cyan-500/10 text-cyan-100' : 'text-slate-300 hover:bg-slate-900/80 hover:text-white'"
        >
          <span>{{ item.icon }}</span>
          {{ item.label }}
        </NuxtLink>
      </nav>

      <div class="mt-8 rounded-2xl border border-slate-800 bg-slate-900/80 p-4">
        <div class="flex items-center gap-3">
          <div class="grid h-10 w-10 place-items-center rounded-full bg-gradient-to-br from-cyan-300 to-blue-500 font-bold text-slate-950">
            {{ user?.fullName?.charAt(0) || 'A' }}
          </div>
          <div class="min-w-0">
            <div class="truncate text-sm font-semibold text-white">{{ user?.fullName || 'Admin' }}</div>
            <div class="text-xs text-slate-400">{{ user?.role || 'ADMIN' }}</div>
          </div>
        </div>
        <button class="secondary-btn mt-4 w-full" @click="signOut">Déconnexion</button>
      </div>
    </aside>

    <div class="flex-1">
      <header class="border-b border-slate-800 bg-slate-950/70 px-4 py-4 backdrop-blur md:px-8">
        <div class="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <div class="text-[10px] font-semibold uppercase tracking-[0.22em] text-cyan-300">Vue d’ensemble des opérations</div>
            <h1 class="mt-2 text-3xl font-black tracking-tight text-white">{{ activeTitle }}</h1>
          </div>

          <div class="flex items-center gap-2 md:gap-3">
            <span class="status-pill border-emerald-500/40 bg-emerald-500/10 text-emerald-200">API active</span>
            <button class="secondary-btn" type="button" @click="() => navigateTo(route.path)">Filtrer</button>
            <button class="primary-btn" type="button" @click="() => navigateTo(route.path)">Exporter</button>
          </div>
        </div>
      </header>

      <main class="p-4 md:p-8">
        <slot />
      </main>
    </div>
  </div>
</template>
