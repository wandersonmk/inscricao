// Parcelas do cartão (Asaas), usadas pelo servidor (cobrança) e pelo painel
// (prévia no cadastro do curso). A mesma conta nos dois lados.
import type { CartaoDigitado, ErrosCartao, ParcelaCartao } from '../types/academy'
import { cpfValido } from './inscricao'

/** O Asaas aceita até 21 parcelas no cartão (Visa e Mastercard). */
export const MAX_PARCELAS_CARTAO = 21
/**
 * Menor cobrança que o Asaas aceita, em reais (Pix e cartão). Abaixo disso ele
 * recusa: "não pode ser menor que R$ 5,00". Conferido no sandbox em 02/12/2026.
 */
export const VALOR_MINIMO_ASAAS = 5
/** Parcela mínima no cartão, em reais. */
const PARCELA_MINIMA = VALOR_MINIMO_ASAAS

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

// ---------------------------------------------------------------------------
// Cartão digitado no site (checkout transparente): confere na tela e de novo no
// servidor antes de ir ao Asaas. Os dados do cartão nunca são guardados.

export type BandeiraCartao = 'visa' | 'mastercard' | 'amex' | 'elo' | 'hipercard' | 'diners' | 'discover' | 'jcb' | null

const ELO = /^(4011(78|79)|43(1274|8935)|45(1416|7393|763(1|2))|50(4175|6699|67[0-7][0-9]|9[0-9]{3})|627780|63(6297|6368)|650(0(3([1-3]|[5-9])|4([0-9])|5[0-1])|4(0[5-9]|[1-3][0-9]|8[5-9]|9[0-9])|5([0-2][0-9]|3[0-8]|4[1-9]|[5-8][0-9]|9[0-8])|7(0[0-9]|1[0-8]|2[0-7])|9(0[1-9]|[1-6][0-9]|7[0-8]))|6516(5[2-9]|[6-7][0-9])|6550([0-5][0-9]))/

/** Bandeira pelo começo do número (só para mostrar o ícone e o tamanho do CVV). */
export function bandeiraDoCartao(numero: string): BandeiraCartao {
  const d = numero.replace(/\D/g, '')
  if (!d) return null
  if (ELO.test(d)) return 'elo'
  if (/^(606282|3841)/.test(d)) return 'hipercard'
  if (/^3[47]/.test(d)) return 'amex'
  if (/^3(0[0-5]|[68])/.test(d)) return 'diners'
  if (/^35(2[89]|[3-8])/.test(d)) return 'jcb'
  if (/^(6011|65|64[4-9])/.test(d)) return 'discover'
  if (/^4/.test(d)) return 'visa'
  if (/^(5[1-5]|2(2[2-9]|[3-6]|7[01]|720))/.test(d)) return 'mastercard'
  return null
}

/** "4111 1111 1111 1111" (Amex: 4-6-5), enquanto digita. */
export function formatarNumeroCartao(valor: string): string {
  const d = valor.replace(/\D/g, '').slice(0, 19)
  if (bandeiraDoCartao(d) === 'amex') return [d.slice(0, 4), d.slice(4, 10), d.slice(10, 15)].filter(Boolean).join(' ')
  return d.replace(/(\d{4})(?=\d)/g, '$1 ')
}

/** "MM/AA", enquanto digita. */
export function formatarValidade(valor: string): string {
  let d = valor.replace(/\D/g, '').slice(0, 4)
  // "9" vira "09" para quem digita o mês com um número só.
  if (d.length === 1 && Number(d) > 1) d = `0${d}`
  return d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d
}

function luhn(d: string): boolean {
  let soma = 0
  for (let i = 0; i < d.length; i++) {
    let n = Number(d[d.length - 1 - i])
    if (i % 2 === 1) {
      n *= 2
      if (n > 9) n -= 9
    }
    soma += n
  }
  return soma % 10 === 0
}

/** Mês e ano (4 dígitos) da validade "MM/AA"; null se não der para ler. */
export function lerValidade(validade: string): { mes: string, ano: string } | null {
  const m = validade.trim().match(/^(\d{2})\s*\/\s*(\d{2}|\d{4})$/)
  if (!m) return null
  const mes = Number(m[1])
  if (mes < 1 || mes > 12) return null
  const ano = m[2]!.length === 2 ? `20${m[2]}` : m[2]!
  return { mes: m[1]!, ano }
}

const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,24}$/

/**
 * Confere o cartão digitado. `outroTitular`: o cartão é de outra pessoa (pede o
 * CPF dela). `agora` só para testes.
 */
export function validarCartaoDigitado(c: CartaoDigitado, outroTitular: boolean, agora = new Date()): ErrosCartao {
  const erros: ErrosCartao = {}
  const numero = c.numero.replace(/\D/g, '')
  if (!numero) erros.numero = 'Digite o número do cartão.'
  else if (numero.length < 13 || numero.length > 19 || !luhn(numero)) erros.numero = 'Número do cartão inválido. Confira os dígitos.'

  const nome = c.nome.trim().replace(/\s+/g, ' ')
  if (nome.length < 3) erros.nome = 'Digite o nome como está no cartão.'
  else if (nome.length > 100 || !/^[\p{L}\s.'-]+$/u.test(nome)) erros.nome = 'Use só letras, como está impresso no cartão.'

  const validade = lerValidade(c.validade)
  if (!c.validade.trim()) erros.validade = 'Digite a validade (mês/ano).'
  else if (!validade) erros.validade = 'Use o formato MM/AA.'
  else {
    const fim = new Date(Number(validade.ano), Number(validade.mes), 1)
    if (fim <= agora) erros.validade = 'Este cartão está vencido.'
    else if (Number(validade.ano) > agora.getFullYear() + 20) erros.validade = 'Confira o ano da validade.'
  }

  const cvv = c.cvv.replace(/\D/g, '')
  const tamanho = bandeiraDoCartao(numero) === 'amex' ? 4 : 3
  if (!cvv) erros.cvv = 'Digite o código de segurança.'
  else if (cvv.length !== tamanho) erros.cvv = tamanho === 4 ? 'São 4 números na frente do cartão.' : 'São 3 números no verso do cartão.'

  const email = c.email.trim()
  if (!email) erros.email = 'Digite seu e-mail.'
  else if (!EMAIL.test(email)) erros.email = 'Confira o e-mail (ex.: nome@gmail.com).'

  if (outroTitular && !cpfValido(c.cpfTitular)) erros.cpfTitular = 'Digite o CPF de quem é o cartão.'
  return erros
}
