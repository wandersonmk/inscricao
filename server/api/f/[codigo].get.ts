import type { FormularioPublico } from '#shared/types/formularios'
import { CODIGO_FORMULARIO, normalizarAparencia, normalizarCampos } from '#shared/utils/formularios'

// GET /api/f/<codigo>: o formulário do link curto (só se estiver ativo).
export default defineEventHandler(async (event): Promise<FormularioPublico> => {
  setHeader(event, 'cache-control', 'no-store')
  const codigo = String(getRouterParam(event, 'codigo') ?? '').toLowerCase()
  if (!CODIGO_FORMULARIO.test(codigo)) throw createError({ statusCode: 404, statusMessage: 'Formulário não encontrado' })

  const f = await chamarFuncaoSupabase<FormularioPublico | null>('academy_formulario_publico', { codigo }).catch((erro) => {
    console.error('[api/f] não leu o formulário:', erroDoSupabase(erro) ?? erro)
    throw createError({ statusCode: 503, statusMessage: 'Não foi possível abrir o formulário agora' })
  })
  if (!f) throw createError({ statusCode: 404, statusMessage: 'Formulário não encontrado' })
  return { ...f, campos: normalizarCampos(f.campos), aparencia: normalizarAparencia(f.aparencia) }
})
