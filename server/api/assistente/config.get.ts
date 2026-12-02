import type { AssistentePublico } from '#shared/types/assistente'

// GET /api/assistente/config: se o botão do assistente aparece no site, com
// nome, saudação e sugestões de pergunta.
export default defineEventHandler(async (event): Promise<AssistentePublico> => {
  setHeader(event, 'cache-control', 'no-store')
  try {
    const r = await chamarFuncaoSupabase<AssistentePublico | null>('academy_assistente_publico')
    if (!r) return { ativo: false, nome: '', saudacao: '', sugestoes: [] }
    return {
      ativo: r.ativo === true,
      nome: r.nome,
      saudacao: r.saudacao,
      sugestoes: Array.isArray(r.sugestoes) ? r.sugestoes.filter(s => typeof s === 'string').slice(0, 6) : []
    }
  } catch (erro) {
    console.error('[api/assistente/config] não leu:', erroDoSupabase(erro) ?? erro)
    return { ativo: false, nome: '', saudacao: '', sugestoes: [] }
  }
})
