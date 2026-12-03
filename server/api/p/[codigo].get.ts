import type { PalestraPublica } from '#shared/types/palestras'
import { CODIGO_FORMULARIO, normalizarAparencia } from '#shared/utils/formularios'
import { camposDaPalestra } from '#shared/utils/palestras'
import { chamarFuncaoSupabase, erroDoSupabase } from '../../utils/supabase'

// GET /api/p/<codigo>: a palestra do link curto, com a situação para o
// público (aberta, lotada, encerrada ou fechada). Lida com o segredo do
// servidor (academy_palestra_publica).
export default defineEventHandler(async (event): Promise<PalestraPublica> => {
  setHeader(event, 'cache-control', 'no-store')
  const codigo = String(getRouterParam(event, 'codigo') ?? '').toLowerCase()
  if (!CODIGO_FORMULARIO.test(codigo)) throw createError({ statusCode: 404, statusMessage: 'Palestra não encontrada' })

  const { academySegredo } = useRuntimeConfig()
  if (!academySegredo) throw createError({ statusCode: 503, statusMessage: 'Não foi possível abrir a palestra agora' })

  const p = await chamarFuncaoSupabase<PalestraPublica | null>('academy_palestra_publica', {
    dados: { segredo: academySegredo, codigo }
  }).catch((erro) => {
    // Só a mensagem: o erro completo traz o pedido (com o segredo).
    console.error('[api/p] não leu a palestra:', erroDoSupabase(erro)?.message ?? (erro as Error)?.message)
    throw createError({ statusCode: 503, statusMessage: 'Não foi possível abrir a palestra agora' })
  })
  if (!p) throw createError({ statusCode: 404, statusMessage: 'Palestra não encontrada' })
  return { ...p, campos: camposDaPalestra(p.campos), aparencia: normalizarAparencia(p.aparencia) }
})
