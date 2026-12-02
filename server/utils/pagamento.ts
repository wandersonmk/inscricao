// Pagamento online da matrícula (Asaas): o que a tela precisa para pagar (Pix e
// cartão), usado na hora da matrícula e no link de pagamento (/pagar/:id).
import { createHash } from 'node:crypto'
import type { H3Event } from 'h3'
import { planoCartao, VALOR_MINIMO_ASAAS } from '#shared/utils/cartao'
import { chamarFuncaoSupabase, erroDoSupabase } from './supabase'
import { asaasAtivo, assinarCartao, conferirPagamento, erroAsaas, garantirCliente, listarCobrancas, obterPix } from './asaas'

/** Dados da matrícula para cobrar (só no servidor: tem CPF e endereço). */
export interface DadosPagamento {
  id: string
  tipo: TipoInscricao
  status: StatusInscricao
  nome: string
  whatsapp: string
  cpf: string | null
  cep: string | null
  rua: string | null
  numero: string | null
  complemento: string | null
  bairro: string | null
  curso_id: string | null
  curso_nome: string | null
  curso_sugerido: string | null
  valor: number | null
  link_pagamento: string | null
  chave_pix: string | null
  pix_titular: string | null
  whatsapp_comprovante: string | null
}

/** Lê a matrícula no banco (com o segredo do servidor). Não achou: null. */
export async function dadosDoPagamento(inscricaoId: string): Promise<DadosPagamento | null> {
  try {
    return await chamarFuncaoSupabase<DadosPagamento>('academy_pagamento_dados', {
      dados: { segredo: String(useRuntimeConfig().academySegredo || ''), inscricao: inscricaoId }
    })
  } catch (falha) {
    if (erroDoSupabase(falha)?.message === 'inscricao_nao_encontrada') return null
    throw falha
  }
}

/** Parcelas do cartão do curso (sem juros e máximo). Falhou: só à vista. */
export async function parcelasDoCurso(cursoId: string | null): Promise<{ semJuros: number | null, maximo: number | null }> {
  if (!cursoId) return { semJuros: null, maximo: null }
  try {
    const cursos = await chamarFuncaoSupabase<{ id: string, parcelas: number | null, parcelas_max: number | null }[]>('academy_cursos_cartao')
    const curso = cursos.find(c => c.id === cursoId)
    return { semJuros: curso?.parcelas ?? null, maximo: curso?.parcelas_max ?? null }
  } catch (falha) {
    console.error('[pagamento] não leu as parcelas do curso:', erroDoSupabase(falha) ?? falha)
    return { semJuros: null, maximo: null }
  }
}

/** O Asaas cobra esta matrícula? (ligado e com valor a partir de R$ 5,00) */
export function cobraPeloAsaas(valor: number | null): boolean {
  return valor !== null && Number(valor) >= VALOR_MINIMO_ASAAS && asaasAtivo()
}

/**
 * Pix (QR Code + copia e cola) e o passe do cartão da matrícula. Se ela já foi
 * paga, avisa em vez de cobrar de novo. Se o Asaas falhar, volta sem Pix e sem
 * cartão (a tela usa o link e a chave do curso).
 */
export async function prepararPagamentoOnline(d: {
  inscricaoId: string
  cursoId: string | null
  cursoNome: string | null
  valor: number
  pessoa: { nome: string, cpf: string, whatsapp: string, cep: string, rua: string, numero: string, complemento: string, bairro: string }
}): Promise<{ pago: boolean, pix: CobrancaPix | null, cartao: OpcaoCartao | null }> {
  try {
    const [cliente, cobrancas, parcelas] = await Promise.all([
      garantirCliente(d.pessoa),
      listarCobrancas(d.inscricaoId),
      parcelasDoCurso(d.cursoId)
    ])
    // Já pago (envio repetido ou link aberto depois de pagar): confirma em vez de cobrar.
    if ((await conferirPagamento(d.inscricaoId, cobrancas)).status === 'pago') {
      return { pago: true, pix: null, cartao: null }
    }
    const centavos = Math.round(d.valor * 100)
    const opcoes = planoCartao(centavos, parcelas.semJuros, parcelas.maximo)
    const semJuros = opcoes.filter(o => !o.juros).length
    const cartao: OpcaoCartao = {
      opcoes,
      token: assinarCartao({ i: d.inscricaoId, c: cliente, v: centavos, s: semJuros, p: opcoes.length, n: d.cursoNome })
    }
    const pix = await obterPix({ inscricaoId: d.inscricaoId, cliente, valor: d.valor, curso: d.cursoNome, cobrancas }).catch((falha) => {
      console.error('[pagamento] o Asaas não gerou o Pix:', erroAsaas(falha))
      return null
    })
    return { pago: false, pix, cartao }
  } catch (falha) {
    console.error('[pagamento] o Asaas não respondeu:', erroAsaas(falha))
    return { pago: false, pix: null, cartao: null }
  }
}

/** IP de quem está pagando (o Asaas pede no cartão; nunca o do servidor). */
export function ipDoPagador(event: H3Event): string {
  const ip = getRequestIP(event, { xForwardedFor: true })?.split(',')[0]?.trim() ?? ''
  // No computador de teste o IP é local; o sandbox aceita um IP qualquer.
  if (!ip || ip === '::1' || ip.startsWith('127.') || ip.startsWith('::ffff:127.')) return '127.0.0.1'
  return ip.replace(/^::ffff:/, '')
}

/** Hash do IP com o segredo (para limitar tentativas sem guardar o IP). */
export function hashDoIp(ip: string): string {
  return createHash('sha256').update(`${ip}:${String(useRuntimeConfig().academySegredo || '')}`).digest('hex').slice(0, 32)
}
