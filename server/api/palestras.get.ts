import type { PalestraVitrine } from '#shared/types/palestras'
import { chamarFuncaoSupabase, erroDoSupabase } from '../utils/supabase'

// GET /api/palestras: palestras com inscrição no ar para o início do site
// (junto das turmas abertas), da mais próxima para a mais distante. Se der
// erro, volta vazio: o início continua mostrando os cursos.
export default defineEventHandler(async (event): Promise<PalestraVitrine[]> => {
  setHeader(event, 'cache-control', 'no-store')
  const { academySegredo } = useRuntimeConfig()
  if (!academySegredo) return []
  try {
    const lista = await chamarFuncaoSupabase<PalestraVitrine[] | null>('academy_palestras_vitrine', {
      dados: { segredo: academySegredo }
    })
    return (lista ?? []).map(p => ({
      ...p,
      valor: p.valor === null ? null : Number(p.valor),
      palestrantes: Array.isArray(p.palestrantes) ? p.palestrantes : []
    }))
  } catch (erro) {
    // Só a mensagem: o erro completo traz o pedido (com o segredo).
    console.error('[api/palestras] não leu as palestras:', erroDoSupabase(erro)?.message ?? (erro as Error)?.message)
    return []
  }
})
