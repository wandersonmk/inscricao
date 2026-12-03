import { conteudoDaCampanha, emailCampanha } from '../../utils/emails'

// POST /api/email/campanha-previa: como fica a campanha que a equipe está
// escrevendo, com o nome de exemplo "Maria". Não salva nem envia nada.
export default defineEventHandler(async (event) => {
  await exigirEquipe(event)
  const corpo = await readBody<Record<string, unknown> | null>(event)
  const site = getRequestURL(event).origin
  const email = emailCampanha(conteudoDaCampanha(corpo), { nome: 'Maria da Silva', linkSair: `${site}/sair-emails`, site })
  return { assunto: email.assunto, previa: email.previa, html: email.html }
})
