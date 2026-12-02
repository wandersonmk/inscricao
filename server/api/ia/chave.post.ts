import { MODELO_CLAUDE, esquecerChaveClaude, falhaClaude, novoClienteClaude } from '../../utils/claude'
import { exigirEquipe } from '../../utils/equipe'
import Anthropic from '@anthropic-ai/sdk'

// POST /api/ia/chave (equipe): testa a chave na API do Claude e, se ela for
// aceita, guarda no Vault. A chave nunca volta para o navegador; o painel só
// vê os 4 últimos caracteres.
export default defineEventHandler(async (event) => {
  const token = await exigirEquipe(event)
  const corpo = await readBody<{ chave?: unknown } | null>(event).catch(() => null)
  const chave = String(corpo?.chave ?? '').trim()
  if (!/^sk-ant-[\w-]+$/.test(chave) || chave.length < 30 || chave.length > 400) {
    throw createError({ statusCode: 400, statusMessage: 'Cole a chave completa da API do Claude (começa com sk-ant-).' })
  }

  try {
    await novoClienteClaude(chave).models.retrieve(MODELO_CLAUDE)
  } catch (erro) {
    if (erro instanceof Anthropic.AuthenticationError || erro instanceof Anthropic.PermissionDeniedError) {
      throw createError({ statusCode: 400, statusMessage: 'O Claude não aceitou esta chave. Confira se copiou inteira e se ela está ativa.' })
    }
    falhaClaude(erro, 'api/ia/chave')
  }

  try {
    const r = await chamarFuncaoSupabase<{ final: string }>('academy_claude_salvar', { dados: { chave } }, token)
    esquecerChaveClaude()
    return { final: r.final }
  } catch (erro) {
    console.error('[api/ia/chave] não salvou:', erroDoSupabase(erro) ?? erro)
    throw createError({ statusCode: 502, statusMessage: 'Não foi possível salvar a chave agora. Tente de novo.' })
  }
})
