// POST /api/pagamentos/:id/cartao — a pessoa escolheu as parcelas: devolve o
// endereço da fatura segura do Asaas, onde ela digita o cartão. O valor, o
// cliente e o máximo de parcelas vêm do passe assinado na matrícula (nunca do
// navegador). Se a matrícula já foi paga, avisa em vez de cobrar de novo.
import { planoCartao } from '#shared/utils/cartao'

export default defineEventHandler(async (event): Promise<{ url: string } | { pago: SituacaoPagamento }> => {
  const id = getRouterParam(event, 'id')
  if (!ehUuid(id)) {
    throw createError({ statusCode: 400, statusMessage: 'Matrícula inválida' })
  }
  if (!asaasAtivo()) {
    throw createError({ statusCode: 404, statusMessage: 'Pagamento online desligado' })
  }
  const corpo = await readBody<{ token?: unknown, parcelas?: unknown } | null>(event).catch(() => null)
  const passe = lerCartao(corpo?.token, id)
  const parcelas = Number(corpo?.parcelas)
  // Recalcula com o que o servidor assinou: o total (com ou sem a taxa) nunca vem do navegador.
  const opcao = passe ? planoCartao(passe.v, passe.s, passe.p).find(o => o.parcelas === parcelas) : undefined
  if (!passe || !opcao) {
    throw createError({ statusCode: 400, statusMessage: 'Pedido inválido' })
  }
  setResponseHeader(event, 'Cache-Control', 'no-store')

  try {
    const situacao = await conferirPagamento(id)
    if (situacao.status === 'pago') return { pago: situacao }

    const url = await abrirCartao({ inscricaoId: id, cliente: passe.c, valorCentavos: Math.round(opcao.total * 100), curso: passe.n, parcelas })
    if (!/^https:\/\//.test(url)) throw new Error('fatura sem endereço')
    return { url }
  } catch (falha) {
    console.error('[api/pagamentos/cartao] não abriu a fatura:', erroAsaas(falha))
    throw createError({ statusCode: 502, statusMessage: 'Não foi possível abrir o pagamento agora' })
  }
})
