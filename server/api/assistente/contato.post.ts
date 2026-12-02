import { createHash } from 'node:crypto'
import { lerContato } from '../../utils/assistente'
import { chamarFuncaoSupabase, erroDoSupabase } from '../../utils/supabase'
import type { PedidoContatoAssistente } from '#shared/types/assistente'

// POST /api/assistente/contato: nome e WhatsApp pedidos antes da primeira
// pergunta no site. Grava o lead (mesmo navegador + mesmo WhatsApp = mesmo
// lead) com a página onde a pessoa estava. As conversas se ligam a ele
// depois, em POST /api/assistente. O teste do painel não passa por aqui.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export default defineEventHandler(async (event) => {
  const corpo = await readBody<Partial<PedidoContatoAssistente> | null>(event).catch(() => null)
  const visitante = String(corpo?.visitante ?? '')
  const contato = lerContato(corpo)
  if (!UUID.test(visitante)) throw createError({ statusCode: 400, statusMessage: 'Recarregue a página e tente de novo.' })
  if (!contato) throw createError({ statusCode: 400, statusMessage: 'Confira seu nome e o WhatsApp com DDD.' })

  const { academySegredo } = useRuntimeConfig()
  if (!academySegredo) throw createError({ statusCode: 503, statusMessage: 'O assistente não está disponível agora.' })
  const ip = getRequestIP(event, { xForwardedFor: true }) ?? ''
  const ipHash = ip ? createHash('sha256').update(`${ip}:${academySegredo}`).digest('hex').slice(0, 32) : null

  try {
    const r = await chamarFuncaoSupabase<{ id: string }>('academy_assistente_salvar_lead', {
      dados: {
        segredo: academySegredo,
        visitante,
        nome: contato.nome,
        whatsapp: contato.whatsapp,
        pagina: String(corpo?.pagina ?? '').slice(0, 100),
        ip_hash: ipHash
      }
    })
    return { ok: true, id: r.id }
  } catch (erro) {
    const motivo = erroDoSupabase(erro)?.message
    if (motivo === 'assistente_desligado') throw createError({ statusCode: 403, statusMessage: 'O assistente está desligado.' })
    if (motivo === 'muitos_contatos') throw createError({ statusCode: 429, statusMessage: 'Muitas tentativas seguidas. Tente de novo daqui a pouco.' })
    if (motivo === 'dados_invalidos') throw createError({ statusCode: 400, statusMessage: 'Confira seu nome e o WhatsApp com DDD.' })
    console.error('[api/assistente/contato] não salvou:', motivo ?? erro)
    throw createError({ statusCode: 503, statusMessage: 'Não deu para continuar agora. Tente de novo em instantes.' })
  }
})
