import type { IngressoPalestra } from '#shared/types/palestras'
import { CODIGO_FORMULARIO, normalizarAparencia } from '#shared/utils/formularios'
import { CODIGO_INGRESSO } from '#shared/utils/palestras'
import { chamarFuncaoSupabase, erroDoSupabase } from '../../../utils/supabase'

// GET /api/p/ingresso/<codigo do ingresso>?codigo=<palestra>: o ingresso que o
// QR Code abre (nome, palestra e se a presença já foi marcada).
export default defineEventHandler(async (event): Promise<IngressoPalestra> => {
  setHeader(event, 'cache-control', 'no-store')
  const ingresso = String(getRouterParam(event, 'ingresso') ?? '').toUpperCase()
  const codigo = String(getQuery(event).codigo ?? '').toLowerCase()
  if (!CODIGO_INGRESSO.test(ingresso) || (codigo && !CODIGO_FORMULARIO.test(codigo))) {
    throw createError({ statusCode: 404, statusMessage: 'Ingresso não encontrado' })
  }

  const { academySegredo } = useRuntimeConfig()
  if (!academySegredo) throw createError({ statusCode: 503, statusMessage: 'Não foi possível abrir o ingresso agora' })

  const r = await chamarFuncaoSupabase<IngressoPalestra | null>('academy_palestra_ingresso', {
    dados: { segredo: academySegredo, ingresso, codigo: codigo || null }
  }).catch((erro) => {
    // Só a mensagem: o erro completo traz o pedido (com o segredo).
    console.error('[api/p/ingresso] não leu:', erroDoSupabase(erro)?.message ?? (erro as Error)?.message)
    throw createError({ statusCode: 503, statusMessage: 'Não foi possível abrir o ingresso agora' })
  })
  if (!r) throw createError({ statusCode: 404, statusMessage: 'Ingresso não encontrado' })
  return { ...r, palestra: { ...r.palestra, aparencia: normalizarAparencia(r.palestra.aparencia) } }
})
