import { createHash } from 'node:crypto'
import { mesmoPrimeiroNome, validarContatoPalestra, whatsappDaPalestra } from '#shared/utils/palestras'
import { chamarFuncaoSupabase, erroDoSupabase } from '../../utils/supabase'

// POST /api/p/recuperar: "Já me inscrevi" na página da palestra. A pessoa
// fechou a página ou trocou de aparelho: com o WhatsApp e o primeiro nome
// usados na inscrição, o ingresso volta (quem só sabe o telefone de alguém não
// pega o ingresso). Funciona mesmo com a palestra lotada ou encerrada.

const CODIGO = /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/

/** Tentativas por aparelho (por instância do servidor; o bastante para travar chute). */
const LIMITE = 12
const JANELA_MS = 10 * 60_000
const tentativas = new Map<string, number[]>()

function contarTentativa(chave: string): number {
  const agora = Date.now()
  const lista = (tentativas.get(chave) ?? []).filter(t => agora - t < JANELA_MS)
  lista.push(agora)
  tentativas.set(chave, lista)
  if (tentativas.size > 5000) tentativas.clear()
  return lista.length
}

export default defineEventHandler(async (event): Promise<{ ingresso: string }> => {
  const corpo = await readBody<Record<string, unknown> | null>(event).catch(() => null)
  const codigo = String(corpo?.codigo ?? '').trim().toLowerCase()
  if (!CODIGO.test(codigo)) throw createError({ statusCode: 400, statusMessage: 'Recarregue a página e tente de novo.' })
  const erros = validarContatoPalestra(corpo?.nome, corpo?.whatsapp)
  if (erros.nome || erros.whatsapp) {
    throw createError({ statusCode: 400, statusMessage: 'Confira seu nome e o WhatsApp com DDD.', data: { erros } })
  }

  const { academySegredo } = useRuntimeConfig()
  if (!academySegredo) throw createError({ statusCode: 503, statusMessage: 'Não foi possível buscar agora. Tente de novo em instantes.' })
  const ip = getRequestIP(event, { xForwardedFor: true })?.split(',')[0]?.trim() ?? ''
  const chave = createHash('sha256').update(`${ip}:${academySegredo}`).digest('hex').slice(0, 32)
  if (contarTentativa(chave) > LIMITE) {
    throw createError({ statusCode: 429, statusMessage: 'Muitas tentativas seguidas. Aguarde uns minutos e tente de novo.' })
  }
  setResponseHeader(event, 'Cache-Control', 'no-store')

  let r: { status: string, nome: string, ingresso: string | null } | null
  try {
    r = await chamarFuncaoSupabase('academy_palestra_recuperar', {
      dados: { segredo: academySegredo, codigo, whatsapp: whatsappDaPalestra(corpo?.whatsapp) }
    })
  } catch (erro) {
    // Só a mensagem: o erro completo traz o pedido (com o segredo).
    console.error('[api/p/recuperar] não buscou:', erroDoSupabase(erro)?.message ?? (erro as Error)?.message)
    throw createError({ statusCode: 503, statusMessage: 'Não foi possível buscar agora. Tente de novo em instantes.' })
  }

  // Mesma resposta para "não tem" e "nome diferente": não revela quem se inscreveu.
  if (!r || !mesmoPrimeiroNome(corpo?.nome, r.nome)) {
    throw createError({ statusCode: 404, statusMessage: 'Não achamos um ingresso com esse nome e WhatsApp nesta palestra. Confira os dados usados na inscrição.' })
  }
  if (r.status === 'aguardando_pagamento') {
    throw createError({ statusCode: 409, statusMessage: 'Sua inscrição está esperando o pagamento. Faça a inscrição com o mesmo nome e WhatsApp para pagar e receber o ingresso.' })
  }
  if (r.status !== 'concluida' || !r.ingresso) {
    throw createError({ statusCode: 409, statusMessage: 'Sua inscrição não foi até o fim. Faça a inscrição com o mesmo nome e WhatsApp para receber o ingresso.' })
  }
  return { ingresso: r.ingresso }
})
