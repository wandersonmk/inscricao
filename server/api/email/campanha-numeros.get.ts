// GET /api/email/campanha-numeros?id=<campanha>: aberturas e cliques de uma
// campanha, lidos da Brevo pela etiqueta do envio (campanha-<id>).
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export default defineEventHandler(async (event) => {
  await exigirEquipe(event)
  setHeader(event, 'cache-control', 'no-store')
  const id = String(getQuery(event).id ?? '')
  if (!UUID.test(id)) throw createError({ statusCode: 400, statusMessage: 'Campanha não encontrada.' })
  const { brevoApiKey, brevoApiUrl } = useRuntimeConfig()
  if (!brevoApiKey) throw createError({ statusCode: 503, statusMessage: 'O envio de e-mails ainda não foi configurado.' })
  try {
    const r = await $fetch<{
      delivered?: number, uniqueOpens?: number, uniqueClicks?: number, hardBounces?: number, softBounces?: number, unsubscribed?: number
    }>(`${brevoApiUrl}/smtp/statistics/aggregatedReport`, {
      query: { tag: `campanha-${id}`, days: 90 },
      headers: { 'api-key': brevoApiKey, accept: 'application/json' },
      timeout: 12000
    })
    return {
      entregues: r.delivered ?? 0,
      abertos: r.uniqueOpens ?? 0,
      cliques: r.uniqueClicks ?? 0,
      devolvidos: (r.hardBounces ?? 0) + (r.softBounces ?? 0)
    }
  } catch (falha) {
    console.error('[api/email/campanha-numeros] a Brevo não respondeu:', (falha as { statusCode?: number })?.statusCode)
    throw createError({ statusCode: 502, statusMessage: 'Não foi possível ler os resultados na Brevo agora.' })
  }
})
