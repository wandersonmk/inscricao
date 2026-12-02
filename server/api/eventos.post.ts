// POST /api/eventos: visita ou "começou a preencher", para o dashboard.
// O "enviou" não vem daqui: quem registra é o /api/inscricoes, depois de salvar.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export default defineEventHandler(async (event) => {
  const corpo = await readBody<Record<string, unknown> | null>(event).catch(() => null)
  const visitante = String(corpo?.visitante ?? '')
  const evento = corpo?.evento
  if (!UUID.test(visitante) || (evento !== 'visita' && evento !== 'inicio')) {
    throw createError({ statusCode: 400, statusMessage: 'Evento inválido' })
  }

  try {
    await chamarFuncaoSupabase('academy_registrar_evento', {
      dados: {
        visitante,
        evento,
        pagina: String(corpo?.pagina ?? '').slice(0, 100),
        origem: String(corpo?.origem ?? '').slice(0, 60)
      }
    })
  } catch (erro) {
    // Contagem não é crítica: registra no log e segue.
    console.error('[api/eventos] não registrou:', erroDoSupabase(erro) ?? erro)
  }
  setResponseStatus(event, 204)
  return null
})
