import type { PagamentoPalestraPago } from '#shared/types/palestras'
import { abrirCartao, asaasAtivo, erroAsaas, garantirCliente } from '../../../utils/asaas'
import { conferirPagamentoPalestra, dadosPagamentoPalestra, descricaoDaPalestra, refDaPalestra } from '../../../utils/pagamentoPalestra'

// POST /api/p/pagamento/cartao: pagar a palestra no cartão. Devolve o endereço
// da fatura segura do Asaas, onde a pessoa digita o cartão (nada do cartão
// passa por aqui). O valor vem do banco (nunca do navegador). Se já foi pago,
// devolve o ingresso em vez de cobrar de novo.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export default defineEventHandler(async (event): Promise<{ url: string } | PagamentoPalestraPago> => {
  const corpo = await readBody<Record<string, unknown> | null>(event).catch(() => null)
  const id = String(corpo?.id ?? '')
  const chave = String(corpo?.chave ?? '')
  if (!UUID.test(id) || !UUID.test(chave)) {
    throw createError({ statusCode: 400, statusMessage: 'Recarregue a página e tente de novo.' })
  }
  if (!asaasAtivo()) {
    throw createError({ statusCode: 503, statusMessage: 'O pagamento online está fora do ar agora. Tente de novo em instantes.' })
  }
  setResponseHeader(event, 'Cache-Control', 'no-store')

  const d = await dadosPagamentoPalestra(id, chave).catch((falha) => {
    console.error('[api/p/pagamento/cartao] não leu a inscrição:', (falha as Error)?.message)
    throw createError({ statusCode: 502, statusMessage: 'Não foi possível abrir o pagamento agora. Tente de novo.' })
  })
  if (!d) throw createError({ statusCode: 404, statusMessage: 'Não achamos a sua inscrição. Confira seu nome e WhatsApp e continue de novo.' })
  if (d.status === 'concluida' && d.ingresso) return { pago: true, ingresso: d.ingresso, link_grupo: d.link_grupo }
  if (d.status !== 'aguardando_pagamento' || d.valor === null || !d.cpf) {
    throw createError({ statusCode: 409, statusMessage: 'Termine a inscrição antes de pagar.' })
  }

  try {
    const pago = await conferirPagamentoPalestra(id)
    if (pago) return pago

    const cliente = await garantirCliente({ nome: d.nome, cpf: d.cpf, whatsapp: d.whatsapp, cep: '', rua: '', numero: '', complemento: '', bairro: '' })
    const url = await abrirCartao({
      inscricaoId: refDaPalestra(id),
      cliente,
      valorCentavos: Math.round(Number(d.valor) * 100),
      curso: null,
      parcelas: 1,
      descricao: descricaoDaPalestra(d.titulo)
    })
    if (!/^https:\/\//.test(url)) throw new Error('fatura sem endereço')
    return { url }
  } catch (falha) {
    console.error('[api/p/pagamento/cartao] não abriu a fatura:', erroAsaas(falha))
    throw createError({ statusCode: 502, statusMessage: 'Não foi possível abrir o pagamento com cartão agora. Tente de novo ou pague com Pix.' })
  }
})
