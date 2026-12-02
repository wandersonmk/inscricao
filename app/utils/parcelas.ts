// Texto das parcelas do cartão de um curso, igual em todo o site.
// `parcelas` = sem juros (por conta da escola); `parcelasMax` = máximo, com o
// aluno pagando a taxa do cartão acima das sem juros.
// Com `valor`, respeita a parcela mínima do Asaas (R$ 5,00), pela mesma conta
// da tela de pagamento (planoCartao): um curso de R$ 5,00 é só à vista.
import { MAX_PARCELAS_CARTAO, planoCartao } from '#shared/utils/cartao'

interface CursoParcelas { parcelas: number | null, parcelasMax?: number | null, valor?: number | null }

export function limitesParcelas(curso: CursoParcelas) {
  const semJuros = Math.min(MAX_PARCELAS_CARTAO, Math.max(1, curso.parcelas ?? 1))
  const maximo = Math.min(MAX_PARCELAS_CARTAO, Math.max(semJuros, curso.parcelasMax ?? 0))
  const valor = Number(curso.valor)
  if (curso.valor === null || curso.valor === undefined || !(valor > 0)) return { semJuros, maximo }

  const opcoes = planoCartao(Math.round(valor * 100), semJuros, maximo)
  return {
    semJuros: Math.max(1, opcoes.filter(o => !o.juros).length),
    maximo: Math.max(1, opcoes[opcoes.length - 1]?.parcelas ?? 1)
  }
}

/**
 * "6x sem juros", "3x sem juros ou 12x com juros", "12x com juros" ou "" (só
 * à vista). Use depois de "até": "até 3x sem juros ou 12x com juros".
 */
export function textoParcelas(curso: CursoParcelas): string {
  const { semJuros, maximo } = limitesParcelas(curso)
  if (semJuros > 1 && maximo > semJuros) return `${semJuros}x sem juros ou ${maximo}x com juros`
  if (semJuros > 1) return `${semJuros}x sem juros`
  if (maximo > 1) return `${maximo}x com juros`
  return ''
}
