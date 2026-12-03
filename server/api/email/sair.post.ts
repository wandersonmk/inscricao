import { emailDoLinkSair } from '../../utils/emailSair'

// POST /api/email/sair: tira o e-mail da lista de envios. Vem do botão da
// página /sair-emails (corpo { e, t }) e do "cancelar inscrição" do próprio
// programa de e-mail (um clique, com e/t no endereço).
export default defineEventHandler(async (event) => {
  const consulta = getQuery(event)
  const corpo = await readBody<Record<string, unknown> | null>(event).catch(() => null)
  const email = emailDoLinkSair(corpo?.e ?? consulta.e, corpo?.t ?? consulta.t)
  if (!email) throw createError({ statusCode: 400, statusMessage: 'Este link não é válido.' })

  const { academySegredo } = useRuntimeConfig()
  try {
    await chamarFuncaoSupabase('academy_email_descadastrar', { dados: { segredo: academySegredo, email } })
  } catch (erro) {
    // Só a mensagem: o erro completo traz o pedido (com o segredo).
    console.error('[api/email/sair] não descadastrou:', erroDoSupabase(erro)?.message ?? (erro as Error)?.message)
    throw createError({ statusCode: 502, statusMessage: 'Não foi possível concluir agora. Tente de novo.' })
  }
  return { ok: true }
})
