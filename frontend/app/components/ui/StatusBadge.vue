<script setup lang="ts">
withDefaults(defineProps<{
  status: string
  variant?: 'neutral' | 'success' | 'warning' | 'info' | 'danger' | 'purple'
}>(), {
  variant: 'neutral',
})

const map = {
  neutral: 'border-slate-600/50 bg-slate-700/30 text-slate-200',
  success: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200',
  warning: 'border-amber-500/40 bg-amber-500/10 text-amber-200',
  info: 'border-cyan-500/40 bg-cyan-500/10 text-cyan-200',
  danger: 'border-rose-500/40 bg-rose-500/10 text-rose-200',
  purple: 'border-violet-500/40 bg-violet-500/10 text-violet-200',
} as const
</script>

<template>
  <span class="inline-flex items-center rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.14em]" :class="map[variant]">
    {{ status }}
  </span>
</template>
