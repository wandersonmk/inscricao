import { emailRecuperacao, PASSOS_RECUPERACAO } from '../../utils/emails'
import { enviarEmailBrevo } from '../../utils/brevo'
import { linkSairEmails } from '../../utils/emailSair'

// POST /api/email/teste { passo }: manda um e-mail do fluxo, com dados de
// exemplo, para o e-mail de quem está logado no painel. Nunca para outro
// endereço: o destino sai do login, não do pedido.
export default defineEventHandler(async (event) => {
  const token = await exigirEquipe(event)
  const corpo = await readBody<{ passo?: unknown } | null>(event)
  const passo = Number(corpo?.passo)
  if (!PASSOS_RECUPERACAO.some(p => p.passo === passo)) {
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
  const email = emailRecuperacao(passo, {
    nome: 'Maria da Silva',
    curso: 'IA na Prática',
    link: `${site}/matricula`,
    // Link de verdade (assinado) para o seu próprio e-mail: dá para testar a página de saída.
    linkSair: linkSairEmails(site, destino),
    site
  })
  await enviarEmailBrevo({
    para: { email: destino },
    assunto: `[Teste] ${email.assunto}`,
    html: email.html,
    texto: email.texto,
    etiqueta: `teste-recuperacao-${passo}`
  })
  return { enviado: true, para: destino }
})
