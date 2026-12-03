import type { PagamentoPalestra } from '#shared/types/palestras'
import { asaasAtivo, erroAsaas } from '../../../utils/asaas'
import { conferirPagamentoPalestra, dadosPagamentoPalestra, prepararPixPalestra } from '../../../utils/pagamentoPalestra'

// POST /api/p/pagamento: a tela do pagamento da palestra pergunta, de tempos
// em tempos, se o pagamento já caiu (id e chave do aparelho). O servidor
// consulta o próprio Asaas e, se estiver pago, confirma no banco e devolve o
// ingresso (o webhook faz o mesmo se a pessoa fechar a tela).
// Com `gerarPix`, devolve também o Pix (a pessoa voltou à página depois).

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export default defineEventHandler(async (event): Promise<PagamentoPalestra> => {
  const corpo = await readBody<Record<string, unknown> | null>(event).catch(() => null)
  const id = String(corpo?.id ?? '')
  const chave = String(corpo?.chave ?? '')
  if (!UUID.test(id) || !UUID.test(chave)) {
    throw createError({ statusCode: 400, statusMessage: 'Recarregue a página e tente de novo.' })
  }
  setResponseHeader(event, 'Cache-Control', 'no-store')

  const d = await dadosPagamentoPalestra(id, chave).catch((falha) => {
    console.error('[api/p/pagamento] não leu a inscrição:', (falha as Error)?.message)
    throw createError({ statusCode: 502, statusMessage: 'Não foi possível consultar agora' })
  })
  if (!d) throw createError({ statusCode: 404, statusMessage: 'Não achamos a sua inscrição. Confira seu nome e WhatsApp e continue de novo.' })
  if (d.status === 'concluida' && d.ingresso) return { pago: true, ingresso: d.ingresso, link_grupo: d.link_grupo }
  if (d.status !== 'aguardando_pagamento' || d.valor === null) {
    throw createError({ statusCode: 409, statusMessage: 'Termine a inscrição antes de pagar.' })
  }
  if (!asaasAtivo()) {
    throw createError({ statusCode: 503, statusMessage: 'O pagamento online está fora do ar agora. Tente de novo em instantes.' })
  }

  const valor = Number(d.valor)
  if (corpo?.gerarPix === true) {
    const online = await prepararPixPalestra({
      inscricaoId: id,
      nome: d.nome,
      cpf: d.cpf ?? '',
      whatsapp: d.whatsapp,
      valor,
      titulo: d.titulo
    })
    return online.pago ? online : { pago: false, valor, pix: online.pix }
  }

  try {
    return (await conferirPagamentoPalestra(id)) ?? { pago: false, valor }
  } catch (falha) {
    console.error('[api/p/pagamento] não conferiu agora:', erroAsaas(falha))
    throw createError({ statusCode: 502, statusMessage: 'Não foi possível consultar agora' })
  }
})
