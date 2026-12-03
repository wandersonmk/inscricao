import { createHash } from 'node:crypto'
import type { InicioInscricaoPalestra, StatusInscricaoPalestra } from '#shared/types/palestras'
import { limparNomePalestra, mesmoPrimeiroNome, validarContatoPalestra, whatsappDaPalestra } from '#shared/utils/palestras'
import { dispositivoDoAcesso } from '../../utils/acesso'
import { chamarFuncaoSupabase, erroDoSupabase } from '../../utils/supabase'

// POST /api/p/iniciar: primeiro passo da inscrição numa palestra (nome e
// WhatsApp). Já grava a inscrição como "iniciada": se a pessoa parar aqui, o
// painel mostra que ela começou e desistiu. Devolve a chave para continuar
// (fica só no navegador dela). Mesma palestra + mesmo WhatsApp = mesma
// inscrição; se já estava concluída, devolve o ingresso para o mesmo
// navegador ou para quem digitou o mesmo primeiro nome (recuperar o ingresso).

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

export default defineEventHandler(async (event): Promise<InicioInscricaoPalestra> => {
  const corpo = await readBody<Record<string, unknown> | null>(event).catch(() => null)
  const palestra = String(corpo?.palestra ?? '')
  const visitante = String(corpo?.visitante ?? '')
  const chave = String(corpo?.chave ?? '')
  if (!UUID.test(palestra)) throw createError({ statusCode: 400, statusMessage: 'Recarregue a página e tente de novo.' })
  const erros = validarContatoPalestra(corpo?.nome, corpo?.whatsapp)
  if (erros.nome || erros.whatsapp) {
    throw createError({ statusCode: 400, statusMessage: 'Confira seu nome e o WhatsApp com DDD.', data: { erros } })
  }

  const { academySegredo } = useRuntimeConfig()
  if (!academySegredo) throw createError({ statusCode: 503, statusMessage: 'As inscrições não estão disponíveis agora. Tente de novo em instantes.' })
  const ip = getRequestIP(event, { xForwardedFor: true }) ?? ''
  const ipHash = ip ? createHash('sha256').update(`${ip}:${academySegredo}`).digest('hex').slice(0, 32) : null

  try {
    const r = await chamarFuncaoSupabase<{ id?: string, chave?: string, status: StatusInscricaoPalestra, ingresso?: string, outro_aparelho?: boolean, nome?: string }>(
      'academy_palestra_iniciar', {
        dados: {
          segredo: academySegredo,
          palestra,
          nome: limparNomePalestra(corpo?.nome),
          whatsapp: whatsappDaPalestra(corpo?.whatsapp),
          visitante: UUID.test(visitante) ? visitante : null,
          chave: UUID.test(chave) ? chave : null,
          ip_hash: ipHash,
          origem: String(corpo?.origem ?? '').slice(0, 60),
          utm: utmLimpo(corpo?.utm),
          dispositivo: dispositivoDoAcesso(event)
        }
      })
    // Já inscrito em outro aparelho: com o mesmo primeiro nome, o ingresso volta
    // (a pessoa fechou a página ou trocou de celular). Senão, só o aviso.
    if (r.outro_aparelho) {
      return mesmoPrimeiroNome(corpo?.nome, r.nome) && r.ingresso
        ? { status: 'concluida', ingresso: r.ingresso }
        : { status: 'concluida', outroAparelho: true }
    }
    return { id: r.id, chave: r.chave, status: r.status, ingresso: r.ingresso ?? null }
  } catch (erro) {
    const motivo = erroDoSupabase(erro)?.message
    if (motivo === 'palestra_indisponivel') throw createError({ statusCode: 410, statusMessage: 'As inscrições para esta palestra estão encerradas.' })
    if (motivo === 'palestra_lotada') throw createError({ statusCode: 409, statusMessage: 'As vagas desta palestra acabaram.' })
    if (motivo === 'muitas_tentativas') throw createError({ statusCode: 429, statusMessage: 'Muitas tentativas seguidas. Tente de novo daqui a pouco.' })
    if (motivo === 'dados_invalidos') throw createError({ statusCode: 400, statusMessage: 'Confira seu nome e o WhatsApp com DDD.' })
    if (motivo === 'tente_de_novo') throw createError({ statusCode: 503, statusMessage: 'Não deu para continuar agora. Tente de novo.' })
    // Só a mensagem: o erro completo traz o pedido (com o segredo).
    console.error('[api/p/iniciar] não salvou:', motivo ?? (erro as Error)?.message)
    throw createError({ statusCode: 503, statusMessage: 'Não deu para continuar agora. Confira sua internet e tente de novo.' })
  }
})
