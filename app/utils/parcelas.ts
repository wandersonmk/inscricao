// Texto das parcelas do cartão de um curso, igual em todo o site.
// `parcelas` = sem juros (por conta da escola); `parcelasMax` = máximo, com o
// aluno pagando a taxa do cartão acima das sem juros.

export function limitesParcelas(curso: { parcelas: number | null, parcelasMax?: number | null }) {
  const semJuros = Math.min(MAX_PARCELAS_CARTAO, Math.max(1, curso.parcelas ?? 1))
  const maximo = Math.min(MAX_PARCELAS_CARTAO, Math.max(semJuros, curso.parcelasMax ?? 0))
  return { semJuros, maximo }
}

/**
 * "6x sem juros", "3x sem juros ou 12x com juros", "12x com juros" ou "" (só
 * à vista). Use depois de "até": "até 3x sem juros ou 12x com juros".
 */
export function textoParcelas(curso: { parcelas: number | null, parcelasMax?: number | null }): string {
  const { semJuros, maximo } = limitesParcelas(curso)
  if (semJuros > 1 && maximo > semJuros) return `${semJuros}x sem juros ou ${maximo}x com juros`
  if (semJuros > 1) return `${semJuros}x sem juros`
  if (maximo > 1) return `${maximo}x com juros`
  return ''
}
