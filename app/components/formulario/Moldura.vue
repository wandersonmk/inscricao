<script setup lang="ts">
// Aplica as cores do formulário (<FormularioMoldura :cor :cor2>) em
// variáveis CSS usadas pelos campos, botões, fundo e tela final:
//   --cor:         a 1ª cor;
//   --cor-forte:   a mesma, escurecida até ler bem com letra branca
//                  (contraste mínimo de 4,5:1), para marcações;
//   --cor-2:       a 2ª cor (sem ela, a vizinha no círculo de cores): luzes do fundo;
//   --cor-2-forte / --cor-2-clara: a 2ª cor escurecida / bem clara;
//   --degrade:     fundo dos botões e da barra: da 1ª para a 2ª cor (sem a 2ª, cor única);
//   --cor-clara:   um tom bem claro (fundo da página);
//   --cor-suave:   anel de foco; --cor-fundo: fundo da opção marcada.
const props = withDefaults(defineProps<{ cor?: string | null, cor2?: string | null }>(), { cor: null, cor2: null })

type Rgb = [number, number, number]

function canais(hex: string): Rgb {
  return [1, 3, 5].map(i => Number.parseInt(hex.slice(i, i + 2), 16)) as Rgb
}

function luminancia([r, g, b]: Rgb) {
  const f = (c: number) => {
    const v = c / 255
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
}

/** Gira o matiz (graus) mantendo saturação e luz. */
function girar([r, g, b]: Rgb, graus: number): Rgb {
  const [rr, gg, bb] = [r / 255, g / 255, b / 255]
  const max = Math.max(rr, gg, bb)
  const min = Math.min(rr, gg, bb)
  const l = (max + min) / 2
  const d = max - min
  if (!d) return [r, g, b]
  const s = d / (1 - Math.abs(2 * l - 1))
  let h = max === rr ? ((gg - bb) / d) % 6 : max === gg ? (bb - rr) / d + 2 : (rr - gg) / d + 4
  h = (h * 60 + graus + 360) % 360
  const c = (1 - Math.abs(2 * l - 1)) * s
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1))
  const m = l - c / 2
  const [a, b2, c2] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x]
  return [a, b2, c2].map(v => Math.round((v + m) * 255)) as Rgb
}

const HEX = /^#[0-9a-f]{6}$/i

/** Escurece aos poucos até o branco ler bem por cima. */
function forteDe(base: Rgb): Rgb {
  let forte = base
  for (let i = 0; i < 12 && 1.05 / (luminancia(forte) + 0.05) < 4.5; i++) {
    forte = forte.map(c => Math.round(c * 0.9)) as Rgb
  }
  return forte
}

const claraDe = (base: Rgb) => base.map(c => Math.round(c + (255 - c) * 0.93)) as Rgb
const rgb = (c: Rgb) => `rgb(${c.join(' ')})`

const variaveis = computed(() => {
  const hex = props.cor && HEX.test(props.cor) ? props.cor : APARENCIA_PADRAO.cor
  const hex2 = props.cor2 && HEX.test(props.cor2) ? props.cor2 : null
  const base = canais(hex)
  const forte = forteDe(base)
  const base2 = hex2 ? canais(hex2) : girar(base, 38)
  const forte2 = hex2 ? forteDe(base2) : forte
  const [r, g, b] = base
  return {
    '--cor': hex,
    '--cor-forte': rgb(forte),
    '--cor-2': rgb(base2),
    '--cor-2-forte': rgb(forte2),
    '--cor-clara': rgb(claraDe(base)),
    '--cor-2-clara': rgb(claraDe(hex2 ? base2 : base)),
    '--degrade': `linear-gradient(120deg, ${rgb(forte)}, ${rgb(forte2)})`,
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
