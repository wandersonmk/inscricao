import { conteudoDaCampanha, emailCampanha } from '../../utils/emails'
import { enviarEmailBrevo } from '../../utils/brevo'
import { linkSairEmails } from '../../utils/emailSair'
import { destinoDoTeste } from '../../utils/emailTeste'

// POST /api/email/campanha-teste: manda a campanha que está na tela para o
// endereço que a equipe digitou em `para` (em branco: o e-mail do login).
export default defineEventHandler(async (event) => {
  const token = await exigirEquipe(event)
  const corpo = await readBody<Record<string, unknown> | null>(event)
  const conteudo = conteudoDaCampanha(corpo)
  if (!conteudo.assunto.trim() || !conteudo.titulo.trim() || !conteudo.texto.trim()) {
    throw createError({ statusCode: 400, statusMessage: 'Preencha o assunto, o título e o texto antes de testar.' })
  }

  const destino = await destinoDoTeste(event, token, corpo?.para)

  const site = getRequestURL(event).origin
  const email = emailCampanha(conteudo, { nome: 'Maria da Silva', linkSair: linkSairEmails(site, destino), site })
  await enviarEmailBrevo({
    para: { email: destino },
    assunto: `[Teste] ${email.assunto}`,
    html: email.html,
    texto: email.texto,
    etiqueta: 'teste-campanha'
  })
  return { enviado: true, para: destino }
})
