// GET /api/pagamentos/:id — a tela da matrícula pergunta, de tempos em tempos,
// se o Pix já caiu. O servidor consulta a própria Woovi e, se estiver pago,
// confirma a matrícula no banco (o webhook faz o mesmo se a pessoa fechar a tela).
export default defineEventHandler(async (event): Promise<{ status: StatusPagamentoPix }> => {
  const id = getRouterParam(event, 'id')
  if (!ehUuid(id)) {
    throw createError({ statusCode: 400, statusMessage: 'Matrícula inválida' })
  }
  if (!wooviAtivo()) {
    throw createError({ statusCode: 404, statusMessage: 'Pix pela Woovi desligado' })
  }
  setResponseHeader(event, 'Cache-Control', 'no-store')

  let cobranca
  try {
    cobranca = await consultarCobrancaPix(id)
  } catch (falha) {
    console.error('[api/pagamentos] a Woovi não respondeu:', (falha as { data?: unknown })?.data ?? falha)
    throw createError({ statusCode: 502, statusMessage: 'Não foi possível consultar agora' })
  }
  if (!cobranca) {
    throw createError({ statusCode: 404, statusMessage: 'Cobrança não encontrada' })
  }

  if (cobranca.status === 'COMPLETED') {
    try {
      if (await confirmarSePago(id, cobranca)) return { status: 'pago' }
    } catch {
      throw createError({ statusCode: 502, statusMessage: 'Não foi possível confirmar agora' })
    }
    return { status: 'aguardando' }
  }
  return { status: cobranca.status === 'EXPIRED' ? 'expirado' : 'aguardando' }
})
