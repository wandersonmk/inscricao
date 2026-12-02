<script setup lang="ts">
// Selo (badge) do site público: contorno fino por dentro, fundo bem claro.
// <AppSelo tom="sucesso" ponto>Matrícula aberta</AppSelo>
// <AppSelo icone="fa-solid fa-lock">Dados protegidos</AppSelo>
const props = withDefaults(defineProps<{
  tom?: 'neutro' | 'marca' | 'sucesso' | 'aviso' | 'perigo'
  /** Bolinha de status antes do texto. */
  ponto?: boolean
  /** A bolinha pulsa (algo "ao vivo", como matrícula aberta). */
  pulsar?: boolean
  /** Classes do Font Awesome, ex.: "fa-solid fa-lock". */
  icone?: string
  /** Cor do ícone (ex.: "text-teal-600" no Pix). Padrão: violeta no neutro. */
  corIcone?: string
  /** pilula: bem redondo; etiqueta: cantos curtos (status em cartões). */
  forma?: 'pilula' | 'etiqueta'
}>(), {
  tom: 'neutro',
  ponto: false,
  pulsar: false,
  icone: undefined,
  corIcone: undefined,
  forma: 'etiqueta'
})

const classesTom = computed(() => ({
  neutro: 'bg-white text-slate-700 ring-slate-900/10 shadow-[0_1px_2px_rgb(15_23_42/0.04)]',
  marca: 'bg-violet-50 text-violet-700 ring-violet-600/15',
  sucesso: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  aviso: 'bg-amber-50 text-amber-800 ring-amber-600/25',
  perigo: 'bg-rose-50 text-rose-700 ring-rose-600/20'
}[props.tom]))

const corPonto = computed(() => ({
  neutro: 'bg-slate-400',
  marca: 'bg-violet-500',
  sucesso: 'bg-emerald-500',
  aviso: 'bg-amber-500',
  perigo: 'bg-rose-500'
}[props.tom]))

const corIcone = computed(() => props.corIcone ?? (props.tom === 'neutro' ? 'text-violet-600' : ''))
</script>

<template>
  <span
    class="inline-flex items-center gap-1.5 whitespace-nowrap px-2.5 py-1 text-xs font-medium leading-none ring-1 ring-inset"
    :class="[classesTom, props.forma === 'pilula' ? 'rounded-full' : 'rounded-md']"
  >
    <span v-if="props.ponto" class="relative flex h-1.5 w-1.5 shrink-0" aria-hidden="true">
      <span v-if="props.pulsar" class="absolute inline-flex h-full w-full rounded-full opacity-60 motion-safe:animate-ping" :class="corPonto" />
      <span class="relative inline-flex h-1.5 w-1.5 rounded-full" :class="corPonto" />
    </span>
    <i v-if="props.icone" :class="[props.icone, corIcone]" class="text-[11px]" aria-hidden="true" />
    <slot />
  </span>
</template>
