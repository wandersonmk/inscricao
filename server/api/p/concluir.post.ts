import type { ConclusaoPalestra } from '#shared/types/palestras'
import { chamarFuncaoSupabase, erroDoSupabase } from '../../utils/supabase'

// POST /api/p/concluir: termina a inscrição na palestra (id e chave do
// primeiro passo + as respostas dos campos extras). O banco confere cada
// resposta e gera o código do ingresso (vai no QR Code). Repetir não duplica.
// Devolve também o link do grupo da palestra (botão "Entrar no grupo").

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export default defineEventHandler(async (event): Promise<ConclusaoPalestra> => {
  const corpo = await readBody<Record<string, unknown> | null>(event).catch(() => null)
  const id = String(corpo?.id ?? '')
  const chave = String(corpo?.chave ?? '')
  const respostas = corpo?.respostas ?? {}
  if (!UUID.test(id) || !UUID.test(chave) || typeof respostas !== 'object' || Array.isArray(respostas)) {
    throw createError({ statusCode: 400, statusMessage: 'Recarregue a página e tente de novo.' })
  }

  const { academySegredo } = useRuntimeConfig()
  if (!academySegredo) throw createError({ statusCode: 503, statusMessage: 'As inscrições não estão disponíveis agora. Tente de novo em instantes.' })

  try {
    const r = await chamarFuncaoSupabase<{ ingresso: string, link_grupo?: string | null }>('academy_palestra_concluir', {
      dados: { segredo: academySegredo, id, chave, respostas }
    })
    return { ingresso: r.ingresso, link_grupo: r.link_grupo || null }
  } catch (erro) {
    const pg = erroDoSupabase(erro)
    if (pg?.message === 'campo_obrigatorio' || pg?.message === 'campo_invalido') {
      const mensagem = pg.message === 'campo_obrigatorio' ? 'Preencha este campo.' : 'Confira esta resposta.'
      throw createError({ statusCode: 400, statusMessage: 'Confira as respostas', data: { erros: { [pg.details ?? '']: mensagem } } })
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
})
