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

// Cartões de curso nas respostas do assistente (chat): um degradê leve de cor
// diferente por curso, pela posição do curso na lista (mesmo curso, mesma cor).
export interface TomCursoChat {
  /** A cor em "R G B" (degradê do fundo, borda e ícone): rgb(var(--tom) / 0.1). */
  rgb: string
  /** Ícones e destaques do texto (claro e escuro). */
  texto: string
  /** Botão "Matricular-se" (texto branco com contraste bom). */
  botao: string
}

export const TONS_CURSO_CHAT: TomCursoChat[] = [
  // verde, laranja, azul, violeta e rosa
  { rgb: '16 185 129', texto: 'text-emerald-700 dark:text-emerald-300', botao: 'bg-emerald-700 hover:bg-emerald-800 focus-visible:ring-emerald-500/50' },
  { rgb: '249 115 22', texto: 'text-orange-700 dark:text-orange-300', botao: 'bg-orange-700 hover:bg-orange-800 focus-visible:ring-orange-500/50' },
  { rgb: '14 165 233', texto: 'text-sky-700 dark:text-sky-300', botao: 'bg-sky-700 hover:bg-sky-800 focus-visible:ring-sky-500/50' },
  { rgb: '139 92 246', texto: 'text-violet-700 dark:text-violet-300', botao: 'bg-violet-600 hover:bg-violet-700 focus-visible:ring-violet-500/50' },
  { rgb: '236 72 153', texto: 'text-pink-700 dark:text-pink-300', botao: 'bg-pink-600 hover:bg-pink-700 focus-visible:ring-pink-500/50' }
]

export function tomDoCursoNoChat(indice: number): TomCursoChat {
  return TONS_CURSO_CHAT[Math.max(0, indice) % TONS_CURSO_CHAT.length]!
}
