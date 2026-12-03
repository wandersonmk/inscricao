import { emailDeExemplo, PASSOS_DO_FLUXO, type FluxoEmail } from '../../utils/emails'

// GET /api/email/previa?fluxo=recuperacao&passo=1: como fica um e-mail de
// fluxo, com dados de exemplo. Só para a equipe ver no painel.
export default defineEventHandler(async (event) => {
  await exigirEquipe(event)
  setHeader(event, 'cache-control', 'no-store')
  const consulta = getQuery(event)
  const fluxo = String(consulta.fluxo ?? 'recuperacao') as FluxoEmail
  const passo = Number(consulta.passo)
  if (!(fluxo in PASSOS_DO_FLUXO) || !Number.isInteger(passo) || passo < 1 || passo > PASSOS_DO_FLUXO[fluxo]) {
    throw createError({ statusCode: 400, statusMessage: 'E-mail não encontrado.' })
  }
  const site = getRequestURL(event).origin
  const email = emailDeExemplo(fluxo, passo, site, `${site}/sair-emails`)
  return { fluxo, passo, assunto: email.assunto, previa: email.previa, html: email.html }
})
