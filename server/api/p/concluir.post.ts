import type { ConclusaoPalestra } from '#shared/types/palestras'
import { asaasAtivo } from '../../utils/asaas'
import { prepararPixPalestra } from '../../utils/pagamentoPalestra'
import { chamarFuncaoSupabase, erroDoSupabase } from '../../utils/supabase'

// POST /api/p/concluir: termina a inscrição na palestra (id e chave do
// primeiro passo + as respostas dos campos extras). O banco confere cada
// resposta e gera o código do ingresso (vai no QR Code). Repetir não duplica.
// Devolve também o link do grupo da palestra (botão "Entrar no grupo").
// Palestra paga: vem também o CPF; o banco deixa a inscrição esperando o
// pagamento e aqui sai o Pix do Asaas (o ingresso só depois de pago).

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

interface Resultado {
  ingresso?: string
  link_grupo?: string | null
  /** Palestra paga: falta pagar. */
  pagar?: boolean
  valor?: number
  titulo?: string
  nome?: string
  whatsapp?: string
  cpf?: string
}

export default defineEventHandler(async (event): Promise<ConclusaoPalestra> => {
  const corpo = await readBody<Record<string, unknown> | null>(event).catch(() => null)
  const id = String(corpo?.id ?? '')
  const chave = String(corpo?.chave ?? '')
  const respostas = corpo?.respostas ?? {}
  const cpf = String(corpo?.cpf ?? '').replace(/\D/g, '').slice(0, 11)
  if (!UUID.test(id) || !UUID.test(chave) || typeof respostas !== 'object' || Array.isArray(respostas)) {
    throw createError({ statusCode: 400, statusMessage: 'Recarregue a página e tente de novo.' })
  }
  // CPF só existe na palestra paga; se veio, tem que ser válido.
  if (cpf && !cpfValido(cpf)) {
    throw createError({ statusCode: 400, statusMessage: 'Confira o CPF', data: { erros: { cpf: 'Confira o CPF: algum número parece estar errado.' } } })
  }

  const { academySegredo } = useRuntimeConfig()
  if (!academySegredo) throw createError({ statusCode: 503, statusMessage: 'As inscrições não estão disponíveis agora. Tente de novo em instantes.' })

  let r: Resultado
  try {
    r = await chamarFuncaoSupabase<Resultado>('academy_palestra_concluir', {
      dados: { segredo: academySegredo, id, chave, respostas, cpf: cpf || undefined }
    })
  } catch (erro) {
    const pg = erroDoSupabase(erro)
    if (pg?.message === 'campo_obrigatorio' || pg?.message === 'campo_invalido') {
      const mensagem = pg.message === 'campo_obrigatorio' ? 'Preencha este campo.' : 'Confira esta resposta.'
      throw createError({ statusCode: 400, statusMessage: 'Confira as respostas', data: { erros: { [pg.details ?? '']: mensagem } } })
    }
    if (pg?.message === 'cpf_invalido') {
      throw createError({ statusCode: 400, statusMessage: 'Informe o CPF', data: { erros: { cpf: 'Informe o seu CPF (só os 11 números).' } } })
    }
    if (pg?.message === 'inscricao_nao_encontrada') {
      throw createError({ statusCode: 404, statusMessage: 'Não achamos o começo da sua inscrição. Confira seu nome e WhatsApp e continue de novo.' })
    }
    if (pg?.message === 'palestra_indisponivel') throw createError({ statusCode: 410, statusMessage: 'As inscrições para esta palestra estão encerradas.' })
    if (pg?.message === 'palestra_lotada') throw createError({ statusCode: 409, statusMessage: 'As vagas desta palestra acabaram.' })
    // Só a mensagem: o erro completo traz o pedido (com o segredo).
    console.error('[api/p/concluir] não salvou:', pg?.message ?? (erro as Error)?.message)
    throw createError({ statusCode: 502, statusMessage: 'Não foi possível confirmar agora. Tente de novo.' })
  }

  if (!r.pagar) return { ingresso: String(r.ingresso), link_grupo: r.link_grupo || null }

  // Palestra paga: as respostas já estão salvas; agora o Pix.
  if (!asaasAtivo()) {
    throw createError({ statusCode: 503, statusMessage: 'O pagamento online está fora do ar agora. Tente de novo em instantes ou fale com a equipe.' })
  }
  const valor = Number(r.valor)
  const online = await prepararPixPalestra({
    inscricaoId: id,
    nome: String(r.nome ?? ''),
    cpf: String(r.cpf ?? cpf),
    whatsapp: String(r.whatsapp ?? ''),
    valor,
    titulo: String(r.titulo ?? '')
  })
  setResponseHeader(event, 'Cache-Control', 'no-store')
  return { pagamento: online.pago ? online : { pago: false, valor, pix: online.pix } }
})
