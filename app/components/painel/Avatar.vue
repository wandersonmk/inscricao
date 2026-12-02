<script setup lang="ts">
// Bolinha com as iniciais do nome, em degradê (a cor sai do nome, então a
// mesma pessoa tem sempre a mesma cor). Só enfeite: o nome fica ao lado.
const props = withDefaults(defineProps<{
  nome: string
  tamanho?: 'xs' | 'sm' | 'md' | 'lg' | 'xl'
}>(), { tamanho: 'md' })

// Tons escuros o bastante para a letra branca ler bem.
const TONS = [
  'from-violet-600 to-fuchsia-600',
  'from-blue-600 to-cyan-700',
  'from-emerald-700 to-teal-700',
  'from-amber-700 to-orange-700',
  'from-rose-600 to-pink-700',
  'from-indigo-600 to-purple-600'
]

const iniciais = computed(() => {
  const partes = props.nome.trim().split(/\s+/).filter(Boolean)
  const primeira = partes[0]?.[0] ?? '?'
  const ultima = partes.length > 1 ? partes[partes.length - 1]![0] : ''
  return (primeira + ultima).toUpperCase()
})

const tom = computed(() => {
  let h = 0
  for (const letra of props.nome) h = (h * 31 + letra.charCodeAt(0)) >>> 0
  return TONS[h % TONS.length]
})

const classeTamanho = computed(() => ({
  xs: 'h-7 w-7 text-[10px]',
  sm: 'h-8 w-8 text-[11px]',
  md: 'h-10 w-10 text-xs',
  lg: 'h-12 w-12 text-sm',
  xl: 'h-20 w-20 text-2xl'
}[props.tamanho]))
</script>

<template>
  <span
    class="inline-flex shrink-0 select-none items-center justify-center rounded-full bg-gradient-to-br font-medium tracking-wide text-white"
    :class="[tom, classeTamanho]"
    aria-hidden="true"
  >{{ iniciais }}</span>
</template>
