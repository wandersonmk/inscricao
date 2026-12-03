// Palestra paga pelo Asaas (Pix e cartão na página segura do Asaas).
// As cobranças levam externalReference "palestra:<id da inscrição>": assim o
// webhook sabe que não é matrícula, e o servidor acha as cobranças no próprio
// Asaas sem guardar nada. Como na matrícula, o banco só confirma depois de ver
// a cobrança paga no Asaas (nunca pelo que chega do navegador ou do webhook).
import type { CobrancaPix } from '#shared/types/academy'
import type { PagamentoPalestraPago } from '#shared/types/palestras'
import { cobrancaPaga, ehUuid, erroAsaas, garantirCliente, listarCobrancas, obterPix, removerPendente } from './asaas'
import type { CobrancaAsaas } from './asaas'
import { chamarFuncaoSupabase, erroDoSupabase } from './supabase'

const PREFIXO = 'palestra:'

/** externalReference das cobranças de uma inscrição de palestra. */
export function refDaPalestra(inscricaoId: string): string {
  return `${PREFIXO}${inscricaoId}`
}

/** Id da inscrição de palestra no externalReference (senão, null). */
export function inscricaoDaRef(ref: unknown): string | null {
  if (typeof ref !== 'string' || !ref.startsWith(PREFIXO)) return null
  const id = ref.slice(PREFIXO.length)
  return ehUuid(id) ? id : null
}

/** Texto da cobrança no Asaas (aparece no app do banco e no recibo). */
export function descricaoDaPalestra(titulo: string): string {
  return `Inscrição na palestra ${titulo} · Agzap Academy`.slice(0, 500)
}

/** Inscrição para cobrar (só no servidor: tem o CPF). */
export interface DadosPagamentoPalestra {
  id: string
  status: StatusInscricaoPalestra
  nome: string
  whatsapp: string
  cpf: string | null
  valor: number | null
  ingresso: string | null
  titulo: string
  link_grupo: string | null
}

const segredo = () => String(useRuntimeConfig().academySegredo || '')

/** Lê a inscrição (id e chave do aparelho). Não achou: null. */
export async function dadosPagamentoPalestra(id: string, chave: string): Promise<DadosPagamentoPalestra | null> {
  try {
    return await chamarFuncaoSupabase<DadosPagamentoPalestra>('academy_palestra_pagamento_dados', {
      dados: { segredo: segredo(), id, chave }
    })
  } catch (falha) {
    const pg = erroDoSupabase(falha)
    if (pg?.message === 'inscricao_nao_encontrada' || pg?.message === 'dados_invalidos') return null
    throw falha
  }
}

/**
 * Confere no Asaas se a inscrição foi paga e, se foi, confirma no banco (gera
 * o ingresso). Pode repetir à vontade. Depois de confirmar, remove as outras
 * cobranças pendentes para a pessoa não pagar duas vezes.
 */
export async function conferirPagamentoPalestra(inscricaoId: string, jaListadas?: CobrancaAsaas[]): Promise<PagamentoPalestraPago | null> {
  const cobrancas = jaListadas ?? await listarCobrancas(refDaPalestra(inscricaoId))
  const paga = cobrancaPaga(cobrancas)
  if (!paga) return null

  let r: { ingresso: string, link_grupo: string | null }
  try {
    r = await chamarFuncaoSupabase('academy_palestra_confirmar_pagamento', {
      dados: {
        segredo: segredo(),
        inscricao: inscricaoId,
        valor_centavos: Math.round(paga.cobranca.value * 100),
        meio: paga.meio,
        ref: paga.cobranca.id
      }
    })
  } catch (erro) {
    const pg = erroDoSupabase(erro)
    if (pg?.message === 'inscricao_nao_encontrada') return null
    // Pago menos que o valor da inscrição: a equipe confere no painel.
    if (pg?.message === 'valor_divergente') {
      console.error('[palestra] valor pago menor que o da inscrição', inscricaoId, paga.cobranca.id)
      return null
    }
    console.error('[palestra] não confirmou o pagamento', inscricaoId, pg?.message ?? (erro as Error)?.message)
    throw erro
  }

  for (const c of cobrancas) {
    if (c.status === 'PENDING' && c.id !== paga.cobranca.id) await removerPendente(c)
  }
  return { pago: true, ingresso: r.ingresso, link_grupo: r.link_grupo ?? null }
}

/**
 * Pix da inscrição (QR Code e copia e cola). Já pago: devolve o ingresso. Pix
 * pendente com outro valor (a equipe mudou o preço) sai e um novo é gerado.
 * Se o Asaas falhar, volta sem Pix (a tela oferece tentar de novo).
 */
export async function prepararPixPalestra(d: {
  inscricaoId: string
  nome: string
  cpf: string
  whatsapp: string
  valor: number
  titulo: string
}): Promise<PagamentoPalestraPago | { pago: false, pix: CobrancaPix | null }> {
  const ref = refDaPalestra(d.inscricaoId)
  try {
    const [cliente, cobrancas] = await Promise.all([
      garantirCliente({ nome: d.nome, cpf: d.cpf, whatsapp: d.whatsapp, cep: '', rua: '', numero: '', complemento: '', bairro: '' }),
      listarCobrancas(ref)
    ])
    const pago = await conferirPagamentoPalestra(d.inscricaoId, cobrancas)
    if (pago) return pago

    const centavos = Math.round(d.valor * 100)
    const validas: CobrancaAsaas[] = []
    for (const c of cobrancas) {
      if (c.billingType === 'PIX' && c.status === 'PENDING' && Math.round(c.value * 100) !== centavos) await removerPendente(c)
      else validas.push(c)
    }
    const pix = await obterPix({ inscricaoId: ref, cliente, valor: d.valor, curso: null, cobrancas: validas, descricao: descricaoDaPalestra(d.titulo) })
    return { pago: false, pix }
  } catch (falha) {
    console.error('[palestra] o Asaas não gerou o Pix:', erroAsaas(falha))
    return { pago: false, pix: null }
  }
}
