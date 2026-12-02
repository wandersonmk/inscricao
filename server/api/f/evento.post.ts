import { dispositivoDoAcesso, localDoAcesso } from '../../utils/acesso'

// POST /api/f/evento: visita ou "começou a preencher" de um formulário, para
// o dashboard. Falha aqui nunca atrapalha quem está preenchendo.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export default defineEventHandler(async (event) => {
  const corpo = await readBody<Record<string, unknown> | null>(event).catch(() => null)
  const formulario = String(corpo?.formulario ?? '')
  const visitante = String(corpo?.visitante ?? '')
  const evento = corpo?.evento
  if (!UUID.test(formulario) || !UUID.test(visitante) || (evento !== 'visita' && evento !== 'inicio')) {
    throw createError({ statusCode: 400, statusMessage: 'Evento inválido' })
  }
  const local = localDoAcesso(event)
  await chamarFuncaoSupabase('academy_formulario_evento', {
    dados: {
      formulario,
      visitante,
      evento,
      origem: String(corpo?.origem ?? '').slice(0, 60),
      dispositivo: dispositivoDoAcesso(event),
      ...local
    }
  }).catch(erro => console.error('[api/f/evento] não registrou:', erroDoSupabase(erro) ?? erro))
  setResponseStatus(event, 204)
  return null
})
