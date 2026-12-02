import type { EnvioFormulario } from '#shared/types/formularios'
import { dispositivoDoAcesso, localDoAcesso } from '../../utils/acesso'

// POST /api/f/responder: envia as respostas de um formulário (vira um lead).
// O banco confere cada campo; repetir o envio (mesma chaveEnvio) não duplica.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function utmLimpo(entrada: unknown): Record<string, string> | null {
  if (!entrada || typeof entrada !== 'object') return null
  const saida: Record<string, string> = {}
  for (const chave of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term']) {
    const valor = (entrada as Record<string, unknown>)[chave]
    if (typeof valor === 'string' && valor.trim()) saida[chave] = valor.trim().slice(0, 100)
  }
  return Object.keys(saida).length ? saida : null
}

export default defineEventHandler(async (event) => {
  const corpo = await readBody<Partial<EnvioFormulario> | null>(event).catch(() => null)
  const formulario = String(corpo?.formulario ?? '')
  const chaveEnvio = String(corpo?.chaveEnvio ?? '')
  if (!UUID.test(formulario) || !UUID.test(chaveEnvio) || !corpo?.respostas || typeof corpo.respostas !== 'object') {
    throw createError({ statusCode: 400, statusMessage: 'Envio inválido' })
  }
  const visitante = String(corpo.visitante ?? '')

  try {
    const r = await chamarFuncaoSupabase<{ id: string, ja_enviado: boolean }>('academy_formulario_responder', {
      dados: {
        formulario,
        chave_envio: chaveEnvio,
        respostas: corpo.respostas,
        visitante: UUID.test(visitante) ? visitante : null,
        origem: String(corpo.origem ?? '').slice(0, 60),
        utm: utmLimpo(corpo.utm),
        dispositivo: dispositivoDoAcesso(event),
        ...localDoAcesso(event)
      }
    })
    return { ok: true, jaEnviado: r.ja_enviado }
  } catch (erro) {
    const pg = erroDoSupabase(erro)
    if (pg?.message === 'campo_obrigatorio' || pg?.message === 'campo_invalido') {
      const mensagem = pg.message === 'campo_obrigatorio' ? 'Preencha este campo.' : 'Confira esta resposta.'
      throw createError({ statusCode: 400, statusMessage: 'Confira as respostas', data: { erros: { [pg.details ?? '']: mensagem } } })
    }
    if (pg?.message === 'formulario_indisponivel') {
      throw createError({ statusCode: 410, statusMessage: 'Este formulário não está mais recebendo respostas.' })
    }
    console.error('[api/f/responder] não salvou:', pg ?? erro)
    throw createError({ statusCode: 502, statusMessage: 'Não foi possível enviar agora. Tente de novo.' })
  }
})
