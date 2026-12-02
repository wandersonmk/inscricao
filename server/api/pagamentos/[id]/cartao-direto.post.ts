// POST /api/pagamentos/:id/cartao-direto — cartão digitado no nosso site
// (checkout transparente). O valor, o cliente e as parcelas vêm do passe
// assinado na matrícula; CPF, CEP e telefone vêm do banco. O cartão vai direto
// ao Asaas e NUNCA é guardado nem escrito em log (PCI-DSS).
import { lerValidade, planoCartao, validarCartaoDigitado } from '#shared/utils/cartao'
import type { CartaoDigitado, PedidoCartaoDireto, RespostaCartaoDireto } from '#shared/types/academy'
import { asaasAtivo, conferirPagamento, ehUuid, errosDoAsaas, lerCartao, pagarComCartao } from '../../../utils/asaas'
import type { CobrancaAsaas } from '../../../utils/asaas'
import { dadosDoPagamento, hashDoIp, ipDoPagador } from '../../../utils/pagamento'
import { chamarFuncaoSupabase, erroDoSupabase } from '../../../utils/supabase'

/** Por hora: tentativas por matrícula e por aparelho (trava robôs que testam cartões). */
const LIMITE_MATRICULA = 6
const LIMITE_IP = 12

export default defineEventHandler(async (event): Promise<RespostaCartaoDireto> => {
  const id = getRouterParam(event, 'id')
  if (!ehUuid(id)) throw createError({ statusCode: 400, statusMessage: 'Matrícula inválida' })
  if (!asaasAtivo()) throw createError({ statusCode: 404, statusMessage: 'Pagamento online desligado' })
  setResponseHeader(event, 'Cache-Control', 'no-store')

  const corpo = await readBody<Partial<PedidoCartaoDireto> | null>(event).catch(() => null)
  const passe = lerCartao(corpo?.token, id)
  const parcelas = Number(corpo?.parcelas)
  const opcao = passe ? planoCartao(passe.v, passe.s, passe.p).find(o => o.parcelas === parcelas) : undefined
  if (!passe || !opcao) throw createError({ statusCode: 400, statusMessage: 'Pedido inválido' })

  const c = corpo?.cartao
  const cartao: CartaoDigitado = {
    numero: String(c?.numero ?? '').slice(0, 40),
    nome: String(c?.nome ?? '').slice(0, 120),
    validade: String(c?.validade ?? '').slice(0, 10),
    cvv: String(c?.cvv ?? '').slice(0, 8),
    email: String(c?.email ?? '').slice(0, 200),
    cpfTitular: String(c?.cpfTitular ?? '').slice(0, 20)
  }
  const outroTitular = cartao.cpfTitular.replace(/\D/g, '') !== ''
  const erros = validarCartaoDigitado(cartao, outroTitular)
  if (Object.keys(erros).length) {
    throw createError({ statusCode: 400, statusMessage: 'Confira os dados do cartão', data: { erros } })
  }
  const validade = lerValidade(cartao.validade)!

  // Já pago (outra aba, Pix, tentativa anterior que demorou): não cobra de novo.
  const antes = await conferirPagamento(id).catch(() => null)
  if (antes?.status === 'pago') return { pago: antes }

  const d = await dadosDoPagamento(id).catch(() => null)
  if (!d || d.status !== 'aguardando_pagamento') {
    throw createError({ statusCode: 409, statusMessage: 'Esta matrícula não está aguardando pagamento' })
  }

  // Limite de tentativas (sem guardar o IP nem nada do cartão).
  const ip = ipDoPagador(event)
  const segredo = String(useRuntimeConfig().academySegredo || '')
  const tentativas = await chamarFuncaoSupabase<{ por_inscricao: number, por_ip: number }>('academy_tentativa_cartao', {
    dados: { segredo, inscricao: id, ip_hash: hashDoIp(ip) }
  }).catch((falha) => {
    console.error('[api/pagamentos/cartao-direto] não contou a tentativa:', erroDoSupabase(falha) ?? 'erro')
    return null
  })
  if (tentativas && (tentativas.por_inscricao > LIMITE_MATRICULA || tentativas.por_ip > LIMITE_IP)) {
    throw createError({ statusCode: 429, statusMessage: 'Muitas tentativas com cartão. Aguarde uns minutos ou pague com Pix.' })
  }

  let cobranca: CobrancaAsaas
  try {
    cobranca = await pagarComCartao({
      inscricaoId: id,
      cliente: passe.c,
      valorCentavos: Math.round(opcao.total * 100),
      parcelas,
      curso: passe.n,
      cartao: {
        nome: cartao.nome.trim().replace(/\s+/g, ' '),
        numero: cartao.numero.replace(/\D/g, ''),
        mes: validade.mes,
        ano: validade.ano,
        cvv: cartao.cvv.replace(/\D/g, '')
      },
      titular: {
        nome: outroTitular ? cartao.nome.trim().replace(/\s+/g, ' ') : d.nome,
        email: cartao.email.trim(),
        cpf: outroTitular ? cartao.cpfTitular : (d.cpf ?? ''),
        cep: d.cep ?? '',
        numero: d.numero ?? '',
        complemento: d.complemento ?? '',
        telefone: d.whatsapp
      },
      ip
    })
  } catch (falha) {
    const { status, erros: errosAsaas } = errosDoAsaas(falha)
    // Só os códigos vão para o log; nunca o corpo do pedido.
    console.warn('[api/pagamentos/cartao-direto] recusado:', status, errosAsaas.map(e => e.code))
    if (status === 400 && errosAsaas.length) {
      if (errosAsaas.some(e => e.code === 'invalid_creditCard')) {
        throw createError({ statusCode: 402, statusMessage: 'O cartão não foi aprovado. Confira os dados ou use outro cartão.' })
      }
      throw createError({ statusCode: 400, statusMessage: errosAsaas[0]!.description.slice(0, 200) || 'Confira os dados do cartão' })
    }
    // Sem resposta (demorou ou caiu): pode ter passado. Confere antes de dizer que falhou.
    const depois = await conferirPagamento(id).catch(() => null)
    if (depois?.status === 'pago') return { pago: depois }
    throw createError({ statusCode: 504, statusMessage: 'O cartão demorou a responder. Aguarde um instante: se passar, esta tela confirma sozinha.' })
  }

  if (cobranca.status === 'CONFIRMED' || cobranca.status === 'RECEIVED') {
    const situacao = await conferirPagamento(id).catch(() => null)
    if (situacao?.status === 'pago') return { pago: situacao }
  }
  // Em análise de risco (ou ainda processando): a tela segue conferindo.
  return { analise: true }
})
