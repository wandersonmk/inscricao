// WhatsApp pela API do Agzap (POST <agzapApiUrl>/send), com o token da
// instância (NUXT_AGZAP_TOKEN, só no servidor). Usado pelo painel para mandar
// mensagens de texto (link de pagamento, prospecção, leads etc.).

interface RespostaAgzap { success?: boolean, message?: string }

/**
 * Envia um texto para o número (só com DDD, ou já com o 55). Dá erro com a
 * mensagem pronta para a tela (statusMessage) se o Agzap recusar.
 */
export async function enviarWhatsAppAgzap(numero: string, texto: string, origem: string): Promise<void> {
  const { agzapToken, agzapApiUrl } = useRuntimeConfig()
  if (!agzapToken) throw createError({ statusCode: 503, statusMessage: 'O envio pelo Agzap ainda não foi configurado (falta o token da instância).' })
  const d = numero.replace(/\D/g, '')
  if (d.length < 10 || d.length > 13) throw createError({ statusCode: 400, statusMessage: 'Número de WhatsApp inválido.' })
  const completo = d.length <= 11 ? `55${d}` : d

  let resposta: RespostaAgzap | null = null
  try {
    resposta = await $fetch<RespostaAgzap>(`${agzapApiUrl}/send`, {
      method: 'POST',
      body: { token: agzapToken, number: completo, type: 'text', message: texto },
      timeout: 30000
    })
  } catch (erro) {
    // O Agzap devolve { success:false, message } com status 4xx/5xx.
    const dados = (erro as { data?: RespostaAgzap })?.data
    const status = (erro as { statusCode?: number })?.statusCode
    console.error(`[${origem}] Agzap recusou:`, status ?? 'sem resposta', dados?.message ?? '')
    throw createError({ statusCode: 502, statusMessage: dados?.message ? `O Agzap não enviou: ${String(dados.message).slice(0, 200)}` : 'Não foi possível enviar pelo Agzap. Tente de novo.' })
  }
  if (resposta?.success !== true) {
    throw createError({ statusCode: 502, statusMessage: resposta?.message ? `O Agzap não enviou: ${String(resposta.message).slice(0, 200)}` : 'O Agzap não confirmou o envio.' })
  }
}
