// GET /api/pagamentos/:id — a tela da matrícula pergunta, de tempos em tempos,
// se o pagamento já caiu (Pix ou cartão). O servidor consulta o próprio Asaas
// e, se estiver pago, confirma a matrícula no banco (o webhook faz o mesmo se
// a pessoa fechar a tela).
export default defineEventHandler(async (event): Promise<SituacaoPagamento> => {
  const id = getRouterParam(event, 'id')
  if (!ehUuid(id)) {
    throw createError({ statusCode: 400, statusMessage: 'Matrícula inválida' })
  }
  if (!asaasAtivo()) {
    throw createError({ statusCode: 404, statusMessage: 'Pagamento online desligado' })
  }
  setResponseHeader(event, 'Cache-Control', 'no-store')

  try {
    return await conferirPagamento(id)
  } catch (falha) {
    console.error('[api/pagamentos] não conferiu agora:', erroAsaas(falha))
    throw createError({ statusCode: 502, statusMessage: 'Não foi possível consultar agora' })
  }
})
