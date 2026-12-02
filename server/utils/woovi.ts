/**
 * Pix pela Woovi (antiga OpenPix). Documentação: https://developers.woovi.com
 * e a especificação em https://api.woovi.com/api/openapi.json.
 *
 * - A cobrança usa o id da matrícula como correlationID: dá para consultar
 *   depois pelo mesmo id e repetir a criação não duplica (return_existing).
 * - Confirmar no banco só depois de ver "COMPLETED" na própria Woovi (nunca
 *   pelo que chega no webhook ou no navegador).
 */

interface CobrancaWoovi {
  status: 'ACTIVE' | 'COMPLETED' | 'EXPIRED'
  /** Em centavos. */
  value: number
  correlationID: string
  brCode?: string
  qrCodeImage?: string
  expiresDate?: string
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function ehUuid(texto: unknown): texto is string {
  return typeof texto === 'string' && UUID.test(texto)
}

function configWoovi() {
  const config = useRuntimeConfig()
  return {
    appId: String(config.wooviAppId || '').trim(),
    url: String(config.wooviApiUrl || 'https://api.woovi.com').trim().replace(/\/+$/, '')
  }
}

/** Com o AppID configurado, o Pix da matrícula é pela Woovi. */
export function wooviAtivo(): boolean {
  return configWoovi().appId !== ''
}

async function chamarWoovi<T>(caminho: string, opcoes: { method?: 'GET' | 'POST', body?: Record<string, unknown> } = {}): Promise<T> {
  const { appId, url } = configWoovi()
  return await $fetch<T>(`${url}${caminho}`, {
    method: opcoes.method ?? 'GET',
    body: opcoes.body,
    // A Woovi pede o AppID puro, sem "Bearer".
    headers: { Authorization: appId, Accept: 'application/json' },
    timeout: 15000
  })
}

/** Cria (ou devolve a que já existe) a cobrança Pix de uma matrícula. */
export async function criarCobrancaPix(dados: {
  inscricaoId: string
  valor: number
  nome: string
  cpf: string
  curso: string | null
}): Promise<CobrancaWoovi> {
  const curso = (dados.curso ?? 'Agzap Academy').slice(0, 100)
  const r = await chamarWoovi<{ charge: CobrancaWoovi }>('/api/v1/charge?return_existing=true', {
    method: 'POST',
    body: {
      correlationID: dados.inscricaoId,
      value: Math.round(dados.valor * 100),
      comment: `Matrícula ${curso}`.slice(0, 140),
      // 24 horas para pagar (o mínimo da Woovi é 5 minutos).
      expiresIn: 24 * 60 * 60,
      customer: { name: dados.nome, taxID: dados.cpf.replace(/\D/g, '') },
      additionalInfo: [{ key: 'Curso', value: curso }]
    }
  })
  return r.charge
}

/** Cobrança da matrícula (pelo correlationID). Sem cobrança: null. */
export async function consultarCobrancaPix(inscricaoId: string): Promise<CobrancaWoovi | null> {
  try {
    const r = await chamarWoovi<{ charge?: CobrancaWoovi }>(`/api/v1/charge/${encodeURIComponent(inscricaoId)}`)
    return r.charge ?? null
  } catch (erro) {
    if ((erro as { statusCode?: number })?.statusCode === 404) return null
    throw erro
  }
}

/**
 * Se a cobrança está paga, confirma a matrícula no banco (pode repetir).
 * Devolve true quando a matrícula está confirmada.
 */
export async function confirmarSePago(inscricaoId: string, cobranca: CobrancaWoovi): Promise<boolean> {
  if (cobranca.status !== 'COMPLETED' || cobranca.correlationID !== inscricaoId) return false
  const segredo = String(useRuntimeConfig().academySegredo || '')
  if (!segredo) {
    console.error('[woovi] pagamento aprovado, mas falta NUXT_ACADEMY_SEGREDO para confirmar a matrícula', inscricaoId)
    return false
  }
  try {
    await chamarFuncaoSupabase('academy_confirmar_pix', {
      dados: { segredo, inscricao: inscricaoId, valor_centavos: cobranca.value }
    })
    return true
  } catch (erro) {
    const pg = erroDoSupabase(erro)
    // Cobrança de outro sistema na mesma conta Woovi: não é desta Academy.
    if (pg?.message === 'inscricao_nao_encontrada') return false
    console.error('[woovi] não confirmou a matrícula', inscricaoId, pg ?? erro)
    throw erro
  }
}
