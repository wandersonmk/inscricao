import { MODELO_CLAUDE, chaveClaude, esquecerChaveClaude, falhaClaude, novoClienteClaude } from '../../utils/claude'
import { exigirEquipe } from '../../utils/equipe'
// POST /api/ia/testar (equipe): confere se a chave guardada ainda funciona
// e anota o resultado (aparece em Configurações › Integrações).
export default defineEventHandler(async (event) => {
  const token = await exigirEquipe(event)
  esquecerChaveClaude()
  const chave = await chaveClaude()
  if (!chave) return { ok: false, mensagem: 'Nenhuma chave ligada. Cole a chave da API do Claude para conectar.' }

  let ok = true
  let mensagem = 'Conexão funcionando.'
  try {
    await novoClienteClaude(chave).models.retrieve(MODELO_CLAUDE)
  } catch (erro) {
    ok = false
    try {
      falhaClaude(erro, 'api/ia/testar')
    } catch (traduzido) {
      mensagem = (traduzido as { statusMessage?: string }).statusMessage ?? 'Não foi possível falar com o Claude.'
    }
  }

  await chamarFuncaoSupabase('academy_claude_teste', { dados: { ok } }, token)
    .catch(falha => console.error('[api/ia/testar] não anotou o teste:', erroDoSupabase(falha) ?? falha))
  return { ok, mensagem }
})
