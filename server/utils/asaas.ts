/**
 * Pagamento da matrícula pelo Asaas (Pix e cartão de crédito), API v3.
 * Documentação: https://docs.asaas.com (índice para leitura em /llms.txt).
 *
 * - Toda cobrança leva o id da matrícula em `externalReference`: o servidor
 *   acha as cobranças de uma matrícula no próprio Asaas, sem guardar nada.
 *   Palestra paga: "palestra:<id da inscrição>" (veja utils/pagamentoPalestra).
 * - Confirmar no banco só depois de ver a cobrança paga no próprio Asaas
 *   (nunca pelo que chega no webhook ou no navegador).
 * - Clientes criados aqui levam `externalReference` "agzap-academy" e as
 *   notificações desligadas (o Asaas cobra por SMS e WhatsApp).
 * - Cartão: a pessoa escolhe as parcelas na nossa tela e paga na fatura do
 *   Asaas (invoiceUrl). Os dados do cartão nunca passam por este servidor.
 */
import { createHmac, timingSafeEqual } from 'node:crypto'

interface Lista<T> {
  data: T[]
  hasMore: boolean
}

interface ClienteAsaas {
  id: string
  externalReference?: string | null
  deleted?: boolean
}

export interface CobrancaAsaas {
  id: string
  customer: string
  status: string
  billingType: string
  value: number
  externalReference: string | null
  /** Id do parcelamento (só em cobrança parcelada). */
  installment: string | null
  installmentNumber?: number | null
  invoiceUrl: string
  deleted?: boolean
}

interface ParcelamentoAsaas {
  id: string
  /** Valor total do parcelamento. */
  value: number
  installmentCount: number
  deleted?: boolean
}

/** Pago: CONFIRMED (cartão aprovado ou Pix compensando) ou RECEIVED (dinheiro na conta). */
const PAGO = new Set(['CONFIRMED', 'RECEIVED'])
const REF_CLIENTE = 'agzap-academy'
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function ehUuid(texto: unknown): texto is string {
  return typeof texto === 'string' && UUID.test(texto)
}

function configAsaas() {
  const config = useRuntimeConfig()
  return {
    chave: String(config.asaasApiKey || '').trim(),
    url: String(config.asaasApiUrl || 'https://api.asaas.com/v3').trim().replace(/\/+$/, ''),
    segredo: String(config.academySegredo || '')
  }
}

/**
 * Com a chave do Asaas E o segredo do servidor, a matrícula é paga pelo Asaas.
 * Sem o segredo não dá para confirmar no banco, então nem cobra.
 */
export function asaasAtivo(): boolean {
  const { chave, segredo } = configAsaas()
  return chave !== '' && segredo !== ''
}

async function chamarAsaas<T>(caminho: string, opcoes: {
  method?: 'GET' | 'POST' | 'DELETE'
  body?: Record<string, unknown>
  query?: Record<string, string | number>
  /** Em ms (padrão 15 s). Cartão digitado: o Asaas pede pelo menos 60 s. */
  timeout?: number
} = {}): Promise<T> {
  const { chave, url } = configAsaas()
  return await $fetch<T>(`${url}${caminho}`, {
    method: opcoes.method ?? 'GET',
    body: opcoes.body,
    query: opcoes.query,
    // O Asaas exige User-Agent nas contas criadas depois de 13/06/2024.
    headers: { 'access_token': chave, 'User-Agent': 'agzap-academy/1.0', 'Accept': 'application/json' },
    timeout: opcoes.timeout ?? 15000,
    // Só consulta repete sozinha: um POST de cartão repetido pode cobrar duas vezes.
    retry: (opcoes.method ?? 'GET') === 'GET' ? 1 : 0
  })
}

/** Erro do Asaas resumido para o log (sem os dados da pessoa). */
export function erroAsaas(falha: unknown) {
  const f = falha as { statusCode?: number, data?: { errors?: { code?: string, description?: string }[] }, message?: string }
  return { status: f?.statusCode, erros: f?.data?.errors?.map(e => `${e.code}: ${e.description}`) ?? f?.message ?? String(falha) }
}

const soDigitos = (texto: string) => texto.replace(/\D/g, '')
const centavos = (valor: number) => Math.round(valor * 100)

/** Data de hoje (mais alguns dias) em São Paulo, "AAAA-MM-DD". */
function dataSaoPaulo(diasAFrente = 0): string {
  const d = new Date(Date.now() + diasAFrente * 86_400_000)
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d)
}

function descricao(curso: string | null): string {
  return `Matrícula ${curso ?? 'Agzap Academy'} · Agzap Academy`.slice(0, 500)
}

/**
 * Cliente do Asaas da pessoa (pelo CPF). Usa o que a Academy já criou; senão
 * cria um com as notificações desligadas.
 */
export async function garantirCliente(p: {
  nome: string
  cpf: string
  whatsapp: string
  cep: string
  rua: string
  numero: string
  complemento: string
  bairro: string
}): Promise<string> {
  const cpf = soDigitos(p.cpf)
  const existentes = await chamarAsaas<Lista<ClienteAsaas>>('/customers', { query: { cpfCnpj: cpf, limit: 20 } })
  const ativos = existentes.data.filter(c => !c.deleted)
  const daAcademy = ativos.find(c => c.externalReference === REF_CLIENTE)
  if (daAcademy) return daAcademy.id

  const base = { name: p.nome.trim().replace(/\s+/g, ' '), cpfCnpj: cpf, externalReference: REF_CLIENTE, notificationDisabled: true }
  try {
    const criado = await chamarAsaas<ClienteAsaas>('/customers', {
      method: 'POST',
      body: {
        ...base,
        // Vazio não vai (a palestra paga só tem nome, CPF e WhatsApp).
        mobilePhone: soDigitos(p.whatsapp) || undefined,
        postalCode: soDigitos(p.cep) || undefined,
        address: p.rua.trim() || undefined,
        addressNumber: p.numero.trim() || undefined,
        complement: p.complemento.trim() || undefined,
        province: p.bairro.trim() || undefined
      }
    })
    return criado.id
  } catch (falha) {
    // Telefone ou endereço recusado: tenta só com nome e CPF.
    console.warn('[asaas] cliente recusado com endereço, tentando só com nome e CPF:', erroAsaas(falha))
    try {
      return (await chamarAsaas<ClienteAsaas>('/customers', { method: 'POST', body: base })).id
    } catch (falha2) {
      // A conta pode não aceitar CPF repetido: usa o cadastro que já existe.
      if (ativos[0]) return ativos[0].id
      throw falha2
    }
  }
}

/** Cobranças desta matrícula no Asaas (só as que não foram removidas). */
export async function listarCobrancas(inscricaoId: string): Promise<CobrancaAsaas[]> {
  const r = await chamarAsaas<Lista<CobrancaAsaas>>('/payments', { query: { externalReference: inscricaoId, limit: 100 } })
  return r.data.filter(c => c.externalReference === inscricaoId && !c.deleted)
}

/** "2026-12-05 23:59:59" (horário de Brasília) já passou ou passa em 5 minutos? Sem data: não venceu. */
function qrPixVencido(expira: string | undefined): boolean {
  const m = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})/.exec(expira ?? '')
  if (!m) return false
  const fim = new Date(`${m[1]}T${m[2]}-03:00`).getTime()
  return Number.isFinite(fim) && fim < Date.now() + 5 * 60_000
}

/** Pix pendente da matrícula (reaproveita o que já existe e ainda vale) com QR Code e copia e cola. */
export async function obterPix(d: {
  inscricaoId: string
  cliente: string
  valor: number
  curso: string | null
  cobrancas: CobrancaAsaas[]
  /** Texto da cobrança no Asaas (padrão: "Matrícula <curso> · Agzap Academy"). */
  descricao?: string
}): Promise<CobrancaPix> {
  let cobranca = d.cobrancas.find(c => c.billingType === 'PIX' && c.status === 'PENDING')
  if (!cobranca) {
    cobranca = await chamarAsaas<CobrancaAsaas>('/payments', {
      method: 'POST',
      body: {
        customer: d.cliente,
        billingType: 'PIX',
        value: d.valor,
        // Com chave Pix na conta, o QR Code vale até 12 meses depois do vencimento.
        dueDate: dataSaoPaulo(2),
        description: d.descricao ?? descricao(d.curso),
        externalReference: d.inscricaoId
      }
    })
  }
  const reaproveitada = d.cobrancas.some(c => c.id === cobranca!.id)
  type QrPix = { encodedImage?: string, payload: string, expirationDate?: string }
  let qr = await chamarAsaas<QrPix>(`/payments/${cobranca.id}/pixQrCode`)
  // Pix reaproveitado (a pessoa voltou pelo link dias depois): se o QR Code já
  // venceu ou vence nos próximos minutos, remove a cobrança antiga e gera uma nova.
  if (reaproveitada && qrPixVencido(qr.expirationDate)) {
    await removerPendente(cobranca)
    cobranca = await chamarAsaas<CobrancaAsaas>('/payments', {
      method: 'POST',
      body: {
        customer: d.cliente,
        billingType: 'PIX',
        value: d.valor,
        dueDate: dataSaoPaulo(2),
        description: d.descricao ?? descricao(d.curso),
        externalReference: d.inscricaoId
      }
    })
    qr = await chamarAsaas<QrPix>(`/payments/${cobranca.id}/pixQrCode`)
  }
  return {
    brCode: qr.payload,
    qrCode: qr.encodedImage ? `data:image/png;base64,${qr.encodedImage}` : null,
    // Sem chave Pix na conta, o QR Code só vale até 23:59 do dia; com chave,
    // vale por meses e não precisa aparecer na tela.
    expiraEm: null
  }
}

/** Remove a cobrança pendente (ou o parcelamento inteiro). Falha não atrapalha. */
export async function removerPendente(c: CobrancaAsaas): Promise<void> {
  const caminho = c.installment ? `/installments/${c.installment}` : `/payments/${c.id}`
  await chamarAsaas(caminho, { method: 'DELETE' }).catch(falha => console.warn('[asaas] não removeu cobrança pendente', c.id, erroAsaas(falha)))
}

/**
 * Fatura do cartão com o número de parcelas escolhido. Reaproveita a que já
 * existe com as mesmas parcelas; as pendentes com outro número são removidas.
 */
export async function abrirCartao(d: {
  inscricaoId: string
  cliente: string
  valorCentavos: number
  curso: string | null
  parcelas: number
  /** Texto da cobrança no Asaas (padrão: "Matrícula <curso> · Agzap Academy"). */
  descricao?: string
}): Promise<string> {
  const cobrancas = await listarCobrancas(d.inscricaoId)
  const cartoes = cobrancas.filter(c => c.billingType === 'CREDIT_CARD')

  // Agrupa por parcelamento (cobrança à vista = grupo de uma).
  const grupos = new Map<string, CobrancaAsaas[]>()
  for (const c of cartoes) {
    const chave = c.installment ?? c.id
    grupos.set(chave, [...(grupos.get(chave) ?? []), c])
  }
  for (const grupo of grupos.values()) {
    if (!grupo.every(c => c.status === 'PENDING')) continue
    if (grupo.length === d.parcelas) {
      const primeira = grupo.find(c => (c.installmentNumber ?? 1) === 1) ?? grupo[0]!
      return primeira.invoiceUrl
    }
    await removerPendente(grupo[0]!)
  }

  const valor = d.valorCentavos / 100
  const corpo: Record<string, unknown> = {
    customer: d.cliente,
    billingType: 'CREDIT_CARD',
    dueDate: dataSaoPaulo(2),
    description: d.descricao ?? descricao(d.curso),
    externalReference: d.inscricaoId
  }
  // Parcelado: só o total e o número de parcelas (o Asaas divide). Quando o
  // aluno paga os juros, o total já vem com a taxa (planoCartao).
  if (d.parcelas > 1) Object.assign(corpo, { installmentCount: d.parcelas, totalValue: valor })
  else corpo.value = valor

  const criada = await chamarAsaas<CobrancaAsaas>('/payments', { method: 'POST', body: corpo })
  return criada.invoiceUrl
}

/**
 * Cartão digitado no nosso site (checkout transparente): cria a cobrança já com
 * o cartão e o Asaas processa na hora. Aprovado: volta a cobrança (CONFIRMED ou
 * em análise). Recusado: o Asaas responde 400 e nada fica salvo.
 * ATENÇÃO: os dados do cartão só passam por aqui em memória; nunca vão para log,
 * banco ou mensagem de erro (PCI-DSS).
 */
export async function pagarComCartao(d: {
  inscricaoId: string
  cliente: string
  valorCentavos: number
  parcelas: number
  curso: string | null
  cartao: { nome: string, numero: string, mes: string, ano: string, cvv: string }
  titular: { nome: string, email: string, cpf: string, cep: string, numero: string, complemento: string, telefone: string }
  ip: string
}): Promise<CobrancaAsaas> {
  const valor = d.valorCentavos / 100
  const corpo: Record<string, unknown> = {
    customer: d.cliente,
    billingType: 'CREDIT_CARD',
    dueDate: dataSaoPaulo(0),
    description: descricao(d.curso),
    externalReference: d.inscricaoId,
    creditCard: {
      holderName: d.cartao.nome,
      number: d.cartao.numero,
      expiryMonth: d.cartao.mes,
      expiryYear: d.cartao.ano,
      ccv: d.cartao.cvv
    },
    creditCardHolderInfo: {
      name: d.titular.nome,
      email: d.titular.email,
      cpfCnpj: soDigitos(d.titular.cpf),
      postalCode: soDigitos(d.titular.cep),
      addressNumber: d.titular.numero.trim().slice(0, 20) || 'S/N',
      addressComplement: d.titular.complemento.trim() || undefined,
      phone: soDigitos(d.titular.telefone),
      mobilePhone: soDigitos(d.titular.telefone)
    },
    remoteIp: d.ip
  }
  if (d.parcelas > 1) Object.assign(corpo, { installmentCount: d.parcelas, totalValue: valor })
  else corpo.value = valor
  return await chamarAsaas<CobrancaAsaas>('/payments', { method: 'POST', body: corpo, timeout: 55_000 })
}

/** Pedido recusado pelo Asaas (400) com a lista de erros, sem nada do cartão. */
export function errosDoAsaas(falha: unknown): { status?: number, erros: { code: string, description: string }[] } {
  const f = falha as { statusCode?: number, data?: { errors?: { code?: string, description?: string }[] } }
  return {
    status: f?.statusCode,
    erros: (f?.data?.errors ?? []).map(e => ({ code: String(e.code ?? ''), description: String(e.description ?? '') }))
  }
}

/** A cobrança paga da lista (Pix ou cartão), com o meio. Nenhuma: null. */
export function cobrancaPaga(cobrancas: CobrancaAsaas[]): { cobranca: CobrancaAsaas, meio: 'pix' | 'cartao' } | null {
  for (const c of cobrancas) {
    if (!PAGO.has(c.status)) continue
    if (c.billingType === 'PIX') return { cobranca: c, meio: 'pix' }
    if (c.billingType === 'CREDIT_CARD' || c.billingType === 'DEBIT_CARD') return { cobranca: c, meio: 'cartao' }
  }
  return null
}

/**
 * Confere no Asaas se a matrícula foi paga e, se foi, confirma no banco (pode
 * repetir à vontade). Depois de confirmar, remove as outras cobranças pendentes
 * para a pessoa não pagar duas vezes.
 */
export async function conferirPagamento(inscricaoId: string, jaListadas?: CobrancaAsaas[]): Promise<SituacaoPagamento> {
  const aguardando: SituacaoPagamento = { status: 'aguardando', meio: null, parcelas: null, total: null }
  const cobrancas = jaListadas ?? await listarCobrancas(inscricaoId)
  const paga = cobrancas.find(c => PAGO.has(c.status))
  if (!paga) return aguardando

  const meio: MeioPagamento | null = paga.billingType === 'PIX'
    ? 'pix'
    : (paga.billingType === 'CREDIT_CARD' || paga.billingType === 'DEBIT_CARD') ? 'cartao' : null
  if (!meio) return aguardando

  // Parcelado: o valor que conta é o total do parcelamento.
  let valorCentavos = centavos(paga.value)
  let parcelas = 1
  let ref = paga.id
  if (paga.installment) {
    const plano = await chamarAsaas<ParcelamentoAsaas>(`/installments/${paga.installment}`)
    valorCentavos = centavos(plano.value)
    parcelas = plano.installmentCount
    ref = plano.id
  }

  const { segredo } = configAsaas()
  try {
    await chamarFuncaoSupabase('academy_confirmar_pagamento', {
      dados: { segredo, inscricao: inscricaoId, valor_centavos: valorCentavos, meio, ref }
    })
  } catch (erro) {
    const pg = erroDoSupabase(erro)
    // Cobrança de outro sistema na mesma conta: não é desta Academy.
    if (pg?.message === 'inscricao_nao_encontrada') return aguardando
    // Valor pago diferente do da matrícula: a equipe confere no painel.
    if (pg?.message === 'valor_divergente') {
      console.error('[asaas] valor pago diferente do da matrícula', inscricaoId, ref)
      return aguardando
    }
    console.error('[asaas] não confirmou a matrícula', inscricaoId, pg ?? erro)
    throw erro
  }

  const sobras = cobrancas.filter(c => c.status === 'PENDING' && c.id !== paga.id && (!paga.installment || c.installment !== paga.installment))
  const vistas = new Set<string>()
  for (const c of sobras) {
    const chave = c.installment ?? c.id
    if (vistas.has(chave)) continue
    vistas.add(chave)
    await removerPendente(c)
  }
  return { status: 'pago', meio, parcelas: meio === 'cartao' ? parcelas : null, total: valorCentavos / 100 }
}

// ---------------------------------------------------------------------------
// Passe do cartão: assinado pelo servidor na hora da matrícula e devolvido pela
// tela quando a pessoa escolhe as parcelas. Assim o valor, o cliente e as
// parcelas do curso nunca vêm do navegador.

interface DadosCartao {
  /** Matrícula. */
  i: string
  /** Cliente no Asaas. */
  c: string
  /** Valor do curso em centavos. */
  v: number
  /** Parcelas sem juros (por conta da escola). */
  s: number
  /** Máximo de parcelas. */
  p: number
  /** Nome do curso. */
  n: string | null
  /** Vale até (ms). */
  e: number
}

function assinatura(corpo: string): string {
  return createHmac('sha256', configAsaas().segredo).update(`cartao.${corpo}`).digest('base64url')
}

export function assinarCartao(d: Omit<DadosCartao, 'e'>): string {
  const corpo = Buffer.from(JSON.stringify({ ...d, e: Date.now() + 30 * 86_400_000 })).toString('base64url')
  return `${corpo}.${assinatura(corpo)}`
}

export function lerCartao(token: unknown, inscricaoId: string): DadosCartao | null {
  if (typeof token !== 'string' || token.length > 2000) return null
  const [corpo, assinado] = token.split('.')
  if (!corpo || !assinado) return null
  const esperado = Buffer.from(assinatura(corpo))
  const recebido = Buffer.from(assinado)
  if (esperado.length !== recebido.length || !timingSafeEqual(esperado, recebido)) return null
  try {
    const d = JSON.parse(Buffer.from(corpo, 'base64url').toString('utf8')) as DadosCartao
    if (d.i !== inscricaoId || !(d.e > Date.now()) || !Number.isInteger(d.v) || !Number.isInteger(d.s) || !Number.isInteger(d.p)) return null
    return d
  } catch {
    return null
  }
}

/** Compara textos sem vazar pelo tempo de resposta (token do webhook). */
export function textosIguais(a: string, b: string): boolean {
  const x = Buffer.from(a)
  const y = Buffer.from(b)
  return x.length === y.length && timingSafeEqual(x, y)
}
