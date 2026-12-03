/**
 * Envia um e-mail pela Brevo (API de e-mails transacionais).
 * Sai pelo remetente do domínio autenticado; quem responder cai no e-mail de
 * resposta da equipe. A chave fica só no servidor (NUXT_BREVO_API_KEY).
 */
export async function enviarEmailBrevo(opcoes: {
  para: { email: string, nome?: string }
  assunto: string
  html: string
  texto?: string
  /** Etiqueta para separar os envios nos relatórios da Brevo (ex.: "recuperacao-1"). */
  etiqueta?: string
  /** Link de descadastro: vira o "cancelar inscrição" do próprio programa de e-mail. */
  linkSair?: string
}): Promise<{ id: string | null }> {
  const { brevoApiKey, brevoApiUrl, emailRemetente, emailRemetenteNome, emailResposta } = useRuntimeConfig()
  if (!brevoApiKey) {
    throw createError({ statusCode: 503, statusMessage: 'O envio de e-mails ainda não foi configurado.' })
  }
  try {
    const r = await $fetch<{ messageId?: string }>(`${brevoApiUrl}/smtp/email`, {
      method: 'POST',
      headers: { 'api-key': brevoApiKey, accept: 'application/json' },
      body: {
        sender: { name: emailRemetenteNome, email: emailRemetente },
        to: [opcoes.para.nome ? { email: opcoes.para.email, name: opcoes.para.nome } : { email: opcoes.para.email }],
        ...(emailResposta ? { replyTo: { email: emailResposta, name: emailRemetenteNome } } : {}),
        subject: opcoes.assunto,
        htmlContent: opcoes.html,
        ...(opcoes.texto ? { textContent: opcoes.texto } : {}),
        ...(opcoes.etiqueta ? { tags: [opcoes.etiqueta] } : {}),
        ...(opcoes.linkSair
          ? {
              headers: {
                'List-Unsubscribe': `<${opcoes.linkSair.replace('/sair-emails?', '/api/email/sair?')}>`,
                'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click'
              }
            }
          : {})
      },
      timeout: 15000
    })
    return { id: r?.messageId ?? null }
  } catch (falha) {
    const f = falha as { statusCode?: number, data?: { code?: string, message?: string } }
    // Só o código e o motivo: o erro completo traz o pedido (com a chave).
    console.error('[brevo] não enviou:', f.statusCode, f.data?.code, f.data?.message)
    throw createError({
      statusCode: 502,
      statusMessage: f.statusCode === 401 || f.statusCode === 403
        ? 'A Brevo recusou a chave. Confira a chave da API na Vercel.'
        : 'A Brevo não aceitou o envio agora. Tente de novo em instantes.'
    })
  }
}
