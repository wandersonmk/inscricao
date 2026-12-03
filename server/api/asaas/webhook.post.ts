// POST /api/asaas/webhook — aviso do Asaas de que uma cobrança foi paga
// (eventos PAYMENT_CONFIRMED e PAYMENT_RECEIVED). Cadastre esta URL no painel
// do Asaas com o mesmo token de NUXT_ASAAS_WEBHOOK_TOKEN.
//
// O corpo é só um aviso: o servidor consulta a cobrança no próprio Asaas e só
// então confirma a matrícula (ou a inscrição da palestra paga, quando a
// referência começa com "palestra:"). Responde 200 para tudo que não é desta
// Academy (a conta tem outras cobranças); erro nosso responde 5xx e o Asaas
// tenta de novo.
import { conferirPagamentoPalestra, inscricaoDaRef } from '../../utils/pagamentoPalestra'

const EVENTOS = new Set(['PAYMENT_CONFIRMED', 'PAYMENT_RECEIVED'])

export default defineEventHandler(async (event) => {
  const esperado = String(useRuntimeConfig().asaasWebhookToken || '')
  const recebido = getHeader(event, 'asaas-access-token') ?? ''
  if (!esperado || !textosIguais(recebido, esperado)) {
    throw createError({ statusCode: 401, statusMessage: 'Token inválido' })
  }

  const corpo = await readBody<{ event?: string, payment?: { externalReference?: string | null } } | null>(event).catch(() => null)
  const ref = corpo?.payment?.externalReference
  if (!asaasAtivo() || !EVENTOS.has(String(corpo?.event))) {
    return { ok: true }
  }
  const palestra = inscricaoDaRef(ref)
  if (!palestra && !ehUuid(ref)) {
    return { ok: true }
  }

  try {
    if (palestra) await conferirPagamentoPalestra(palestra)
    else await conferirPagamento(ref as string)
  } catch (falha) {
    console.error('[api/asaas/webhook] não conferiu agora:', erroAsaas(falha))
    throw createError({ statusCode: 502, statusMessage: 'Tente de novo' })
  }
  return { ok: true }
})
