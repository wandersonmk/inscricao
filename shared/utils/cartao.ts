// Parcelas do cartão (Asaas), usadas pelo servidor (cobrança) e pelo painel
// (prévia no cadastro do curso). A mesma conta nos dois lados.
import type { ParcelaCartao } from '../types/academy'

/** O Asaas aceita até 21 parcelas no cartão (Visa e Mastercard). */
export const MAX_PARCELAS_CARTAO = 21
/** Parcela mínima no cartão, em reais. */
const PARCELA_MINIMA = 5

/**
 * Taxa do cartão na conta Asaas da Agzap (consultada em /myAccount/fees em
 * 02/12/2026): percentual por faixa de parcelas + R$ 0,49 por cobrança.
 * Se o Asaas mudar as taxas, atualize aqui.
 */
export const TAXA_FIXA_CARTAO_CENTAVOS = 49
export function taxaCartao(parcelas: number): number {
  if (parcelas <= 1) return 0.0299
  if (parcelas <= 6) return 0.0349
  if (parcelas <= 12) return 0.0399
  return 0.0429
}

const entre = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n))

/**
 * Opções do cartão de 1x até o máximo do curso. Até `semJuros` a taxa é da
 * escola (o aluno paga o valor do curso). Acima disso o aluno paga a taxa do
 * Asaas: o total é tal que, descontada a taxa, a escola recebe o valor cheio.
 * À vista nunca tem acréscimo.
 */
export function planoCartao(valorCentavos: number, semJurosCurso: number | null | undefined, maximoCurso: number | null | undefined): ParcelaCartao[] {
  const semJuros = entre(Math.floor(Number(semJurosCurso) || 1), 1, MAX_PARCELAS_CARTAO)
  const maximo = entre(Math.max(Math.floor(Number(maximoCurso) || 0), semJuros), 1, MAX_PARCELAS_CARTAO)
  const opcoes: ParcelaCartao[] = []
  for (let n = 1; n <= maximo; n++) {
    const juros = n > semJuros
    const totalCentavos = juros
      ? Math.ceil((valorCentavos + TAXA_FIXA_CARTAO_CENTAVOS) / (1 - taxaCartao(n)))
      : valorCentavos
    if (n > 1 && totalCentavos / n < PARCELA_MINIMA * 100) break
    opcoes.push({ parcelas: n, total: totalCentavos / 100, juros })
  }
  return opcoes
}
