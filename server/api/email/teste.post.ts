import { emailDeExemplo, PASSOS_DO_FLUXO, type FluxoEmail } from '../../utils/emails'
import { enviarEmailBrevo } from '../../utils/brevo'
import { linkSairEmails } from '../../utils/emailSair'
import { destinoDoTeste } from '../../utils/emailTeste'

// POST /api/email/teste { fluxo, passo, para? }: manda um e-mail de fluxo, com
// dados de exemplo, para o endereço que a equipe digitou (ou, em branco, para
// o e-mail de quem está logado no painel). Só a equipe chama.
export default defineEventHandler(async (event) => {
  const token = await exigirEquipe(event)
  const corpo = await readBody<{ fluxo?: unknown, passo?: unknown, para?: unknown } | null>(event)
  const fluxo = String(corpo?.fluxo ?? 'recuperacao') as FluxoEmail
  const passo = Number(corpo?.passo)
  if (!(fluxo in PASSOS_DO_FLUXO) || !Number.isInteger(passo) || passo < 1 || passo > PASSOS_DO_FLUXO[fluxo]) {
    throw createError({ statusCode: 400, statusMessage: 'E-mail não encontrado.' })
  }

  const destino = await destinoDoTeste(event, token, corpo?.para)

  const site = getRequestURL(event).origin
  // Link de sair de verdade (assinado) para o e-mail do teste: dá para testar a página de saída.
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
