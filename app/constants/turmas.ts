// Cor de cada turma no site, pela posição na lista (ordem do painel).
// A mesma turma usa a mesma cor no topo e na seção "Turmas abertas".
export interface TomTurma {
  /** Degradê da faixa do topo e do ícone (chapéu). */
  faixa: string
  /** Sombra colorida do ícone. */
  sombra: string
  /** Cor de destaque nos textos (parcelas). */
  texto: string
  /** A cor em "R G B", para tingir fundos e sombras no CSS: rgb(var(--tom) / 0.1). */
  rgb: string
}

export const TONS_TURMA: TomTurma[] = [
  { faixa: 'from-violet-600 to-purple-500', sombra: 'shadow-[0_6px_14px_-4px_rgb(124_58_237/0.55)]', texto: 'text-violet-700', rgb: '124 58 237' },
  { faixa: 'from-fuchsia-600 to-pink-500', sombra: 'shadow-[0_6px_14px_-4px_rgb(192_38_211/0.5)]', texto: 'text-fuchsia-700', rgb: '192 38 211' },
  { faixa: 'from-indigo-600 to-sky-500', sombra: 'shadow-[0_6px_14px_-4px_rgb(79_70_229/0.5)]', texto: 'text-indigo-700', rgb: '79 70 229' }
]

export function tomDaTurma(indice: number): TomTurma {
  return TONS_TURMA[indice % TONS_TURMA.length]!
}
