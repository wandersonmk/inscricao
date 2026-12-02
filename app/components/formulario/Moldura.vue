<script setup lang="ts">
// Aplica a cor de destaque do formulário (<FormularioMoldura :cor>) em
// variáveis CSS usadas pelos campos, botões e tela final:
//   --cor-forte: a cor escolhida, escurecida até ler bem com letra branca
//                (contraste mínimo de 4,5:1), para botão e marcações;
//   --cor-suave: anel de foco; --cor-fundo: fundo da opção marcada.
const props = withDefaults(defineProps<{ cor?: string | null }>(), { cor: null })

function canais(hex: string): [number, number, number] {
  return [1, 3, 5].map(i => Number.parseInt(hex.slice(i, i + 2), 16)) as [number, number, number]
}

function luminancia([r, g, b]: [number, number, number]) {
  const f = (c: number) => {
    const v = c / 255
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
}

const variaveis = computed(() => {
  const hex = props.cor && /^#[0-9a-f]{6}$/i.test(props.cor) ? props.cor : APARENCIA_PADRAO.cor
  const base = canais(hex)
  let forte = base
  // Escurece aos poucos até o branco ler bem por cima.
  for (let i = 0; i < 12 && 1.05 / (luminancia(forte) + 0.05) < 4.5; i++) {
    forte = forte.map(c => Math.round(c * 0.9)) as [number, number, number]
  }
  const [r, g, b] = base
  return {
    '--cor': hex,
    '--cor-forte': `rgb(${forte.join(' ')})`,
    '--cor-suave': `rgb(${r} ${g} ${b} / 0.22)`,
    '--cor-fundo': `rgb(${r} ${g} ${b} / 0.07)`
  }
})
</script>

<template>
  <div :style="variaveis">
    <slot />
  </div>
</template>
