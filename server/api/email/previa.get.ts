import { emailRecuperacao, PASSOS_RECUPERACAO } from '../../utils/emails'

// GET /api/email/previa?passo=1: como fica um e-mail do fluxo "inscrição não
// concluída", com dados de exemplo. Só para a equipe ver no painel.
export default defineEventHandler(async (event) => {
  await exigirEquipe(event)
  setHeader(event, 'cache-control', 'no-store')
  const passo = Number(getQuery(event).passo)
  if (!PASSOS_RECUPERACAO.some(p => p.passo === passo)) {
    throw createError({ statusCode: 400, statusMessage: 'E-mail não encontrado.' })
  }
  const site = getRequestURL(event).origin
  const email = emailRecuperacao(passo, {
    nome: 'Maria da Silva',
    curso: 'IA na Prática',
    link: `${site}/matricula`,
    linkSair: `${site}/sair-emails`,
    site
  })
  return { passo, assunto: email.assunto, previa: email.previa, html: email.html }
})
