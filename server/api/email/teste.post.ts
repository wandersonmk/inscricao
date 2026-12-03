import { emailDeExemplo, PASSOS_DO_FLUXO, type FluxoEmail } from '../../utils/emails'
import { enviarEmailBrevo } from '../../utils/brevo'
import { linkSairEmails } from '../../utils/emailSair'

// POST /api/email/teste { fluxo, passo }: manda um e-mail de fluxo, com dados
// de exemplo, para o e-mail de quem está logado no painel. Nunca para outro
// endereço: o destino sai do login, não do pedido.
export default defineEventHandler(async (event) => {
  const token = await exigirEquipe(event)
  const corpo = await readBody<{ fluxo?: unknown, passo?: unknown } | null>(event)
  const fluxo = String(corpo?.fluxo ?? 'recuperacao') as FluxoEmail
  const passo = Number(corpo?.passo)
  if (!(fluxo in PASSOS_DO_FLUXO) || !Number.isInteger(passo) || passo < 1 || passo > PASSOS_DO_FLUXO[fluxo]) {
    throw createError({ statusCode: 400, statusMessage: 'E-mail não encontrado.' })
  }

  const { supabaseUrl, supabaseKey } = useRuntimeConfig().public
  const usuario = await $fetch<{ email?: string }>(`${supabaseUrl}/auth/v1/user`, {
    headers: { apikey: supabaseKey, authorization: `Bearer ${token}` },
    timeout: 10000
  }).catch(() => null)
  const destino = usuario?.email?.trim()
  if (!destino) throw createError({ statusCode: 400, statusMessage: 'Não achamos o e-mail do seu login.' })

  const site = getRequestURL(event).origin
  // Link de sair de verdade (assinado) para o seu próprio e-mail: dá para testar a página de saída.
  const email = emailDeExemplo(fluxo, passo, site, linkSairEmails(site, destino))
  await enviarEmailBrevo({
    para: { email: destino },
    assunto: `[Teste] ${email.assunto}`,
    html: email.html,
    texto: email.texto,
    etiqueta: `teste-${fluxo}-${passo}`
  })
  return { enviado: true, para: destino }
})
