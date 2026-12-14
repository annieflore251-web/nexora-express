<script setup lang="ts">
withDefaults(defineProps<{
  title: string
  value: string | number
  delta?: string
  tone?: 'cyan' | 'amber' | 'emerald' | 'rose'
  icon?: string
}>(), {
  delta: '',
  tone: 'cyan',
  icon: '↗',
})

const toneClasses = {
  cyan: 'border-cyan-500/30 bg-cyan-500/5 text-cyan-100',
  amber: 'border-amber-500/30 bg-amber-500/5 text-amber-100',
  emerald: 'border-emerald-500/30 bg-emerald-500/5 text-emerald-100',
  rose: 'border-rose-500/30 bg-rose-500/5 text-rose-100',
}
</script>

<template>
  <div class="panel overflow-hidden p-5" :class="toneClasses[tone]">
    <div class="mb-4 flex items-center justify-between">
      <div class="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">{{ title }}</div>
      <div class="grid h-9 w-9 place-items-center rounded-xl border border-white/10 bg-slate-950/70 text-base">{{ icon }}</div>
    </div>
    <div class="text-3xl font-black text-white">{{ value }}</div>
    <div v-if="delta" class="mt-3 text-xs font-medium" :class="tone === 'rose' ? 'text-rose-200' : 'text-emerald-200'">{{ delta }}</div>
  </div>
</template>
