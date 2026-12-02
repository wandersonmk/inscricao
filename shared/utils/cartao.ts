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

/**
 * Antecipação automática do cartão, ligada na conta Asaas: o valor cai em até
 * 2 dias úteis em vez de uma parcela a cada 32 dias. Taxa ao mês sobre o
 * líquido de cada parcela, pelos dias antecipados (conta conferida numa
 * simulação do Asaas). Taxas da conta em /myAccount/fees em 02/12/2026.
 * Se desligar a antecipação no Asaas, mude `ativa` para false.
 */
export const ANTECIPACAO_CARTAO = { ativa: true, aVistaMes: 0.0115, parceladoMes: 0.016 }
/** Cada parcela cai 32 dias depois da anterior; a folga cobre fim de semana e feriado. */
const DIAS_POR_PARCELA = 32
const DIAS_FOLGA = 3

/** Parte do líquido que a antecipação leva, em média, num parcelamento de n vezes. */
export function fatorAntecipacao(parcelas: number): number {
  if (!ANTECIPACAO_CARTAO.ativa) return 0
  const taxaMes = parcelas > 1 ? ANTECIPACAO_CARTAO.parceladoMes : ANTECIPACAO_CARTAO.aVistaMes
  const mediaDias = (DIAS_POR_PARCELA * (parcelas + 1)) / 2 + DIAS_FOLGA
  return taxaMes * (mediaDias / 30)
}

const entre = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n))

/**
 * Opções do cartão de 1x até o máximo do curso. Até `semJuros` as taxas são da
 * escola (o aluno paga o valor do curso). Acima disso o aluno paga as taxas do
 * Asaas (cartão e antecipação): o total é tal que, descontadas as duas, a
 * escola recebe o valor cheio. À vista nunca tem acréscimo.
 */
export function planoCartao(valorCentavos: number, semJurosCurso: number | null | undefined, maximoCurso: number | null | undefined): ParcelaCartao[] {
  const semJuros = entre(Math.floor(Number(semJurosCurso) || 1), 1, MAX_PARCELAS_CARTAO)
  const maximo = entre(Math.max(Math.floor(Number(maximoCurso) || 0), semJuros), 1, MAX_PARCELAS_CARTAO)
  const opcoes: ParcelaCartao[] = []
  for (let n = 1; n <= maximo; n++) {
    const juros = n > semJuros
    // Líquido necessário antes da antecipação; depois, soma a taxa do cartão.
    const totalCentavos = juros
      ? Math.ceil((valorCentavos / (1 - fatorAntecipacao(n)) + TAXA_FIXA_CARTAO_CENTAVOS) / (1 - taxaCartao(n)))
      : valorCentavos
    if (n > 1 && totalCentavos / n < PARCELA_MINIMA * 100) break
    opcoes.push({ parcelas: n, total: totalCentavos / 100, juros })
  }
  return opcoes
}
