// GET /api/pagamentos/:id/link — dados da tela de pagamento do link enviado
// pela equipe (/pagar/:id): curso, valor, Pix e cartão. O código da matrícula
// (UUID) é o que libera; nunca devolve CPF nem endereço.
import { cobraPeloAsaas, dadosDoPagamento, prepararPagamentoOnline } from '../../../utils/pagamento'
import type { DadosPagamento } from '../../../utils/pagamento'

export default defineEventHandler(async (event): Promise<ResultadoEnvio> => {
  const id = getRouterParam(event, 'id')
  if (!ehUuid(id)) {
    throw createError({ statusCode: 404, statusMessage: 'Link de pagamento inválido' })
  }
  setResponseHeader(event, 'Cache-Control', 'no-store')
  setResponseHeader(event, 'X-Robots-Tag', 'noindex')

  let d: DadosPagamento | null
  try {
    d = await dadosDoPagamento(id)
  } catch (falha) {
    console.error('[api/pagamentos/link] não leu a matrícula:', erroDoSupabase(falha) ?? falha)
    throw createError({ statusCode: 503, statusMessage: 'Não foi possível abrir o pagamento agora' })
  }
  if (!d) {
    throw createError({ statusCode: 404, statusMessage: 'Link de pagamento inválido' })
  }
  if (d.status !== 'aguardando_pagamento' && d.status !== 'pagamento_confirmado') {
    throw createError({ statusCode: 410, statusMessage: 'Esta matrícula não está mais aguardando pagamento' })
  }

  const valor = d.valor === null ? null : Number(d.valor)
  let status = d.status
  let pix: CobrancaPix | null = null
  let cartao: OpcaoCartao | null = null
  if (status === 'aguardando_pagamento' && cobraPeloAsaas(valor)) {
    const online = await prepararPagamentoOnline({
      inscricaoId: d.id,
      cursoId: d.curso_id,
      cursoNome: d.curso_nome,
      valor: valor!,
      pessoa: {
        nome: d.nome,
        cpf: d.cpf ?? '',
        whatsapp: d.whatsapp,
        cep: d.cep ?? '',
        rua: d.rua ?? '',
        numero: d.numero ?? '',
        complemento: d.complemento ?? '',
        bairro: d.bairro ?? ''
      }
    })
    if (online.pago) status = 'pagamento_confirmado'
    pix = online.pix
    cartao = online.cartao
  }

  return {
    id: d.id,
    tipo: 'matricula',
    status,
    cursoNome: d.curso_nome,
    cursoSugerido: d.curso_sugerido,
    valor,
    linkPagamento: d.link_pagamento,
    nome: d.nome,
    chavePix: d.chave_pix,
    pixTitular: d.pix_titular,
    whatsappComprovante: d.whatsapp_comprovante,
    pix,
    cartao
  }
})
