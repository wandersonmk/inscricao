import type { SituacaoEmail } from '#shared/types/email'

// GET /api/email/situacao: como está a conta da Brevo (conta, remetentes,
// domínios e os envios dos últimos 30 dias). Só para a equipe. A chave fica
// no servidor (NUXT_BREVO_API_KEY) e nunca vai para o navegador.

interface ContaBrevo { companyName?: string, plan?: { type?: string, credits?: number }[] }
interface RemetentesBrevo { senders?: { name?: string, email?: string, active?: boolean }[] }
interface DominiosBrevo { domains?: { domain_name?: string, authenticated?: boolean }[] }
interface RelatorioBrevo {
  requests?: number, delivered?: number, uniqueOpens?: number, uniqueClicks?: number
  hardBounces?: number, softBounces?: number, unsubscribed?: number
}

const NOMES_DO_PLANO: Record<string, string> = {
  free: 'Gratuito', payAsYouGo: 'Créditos avulsos', subscription: 'Assinatura', unlimited: 'Ilimitado', sms: 'SMS'
}

export default defineEventHandler(async (event): Promise<SituacaoEmail> => {
  await exigirEquipe(event)
  setHeader(event, 'cache-control', 'no-store')

  const { brevoApiKey, brevoApiUrl } = useRuntimeConfig()
  const vazio: SituacaoEmail = { conectado: false, erro: null, conta: null, remetentes: [], dominios: [], envios: null }
  if (!brevoApiKey) return vazio

  const ler = <T>(caminho: string) => $fetch<T>(`${brevoApiUrl}${caminho}`, {
    headers: { 'api-key': brevoApiKey, accept: 'application/json' },
    timeout: 12000
  })

  let conta: ContaBrevo
  try {
    conta = await ler<ContaBrevo>('/account')
  } catch (falha) {
    const codigo = (falha as { statusCode?: number })?.statusCode
    console.error('[api/email/situacao] a Brevo não respondeu:', codigo ?? (falha as Error)?.message)
    return {
      ...vazio,
      conectado: true,
      erro: codigo === 401 || codigo === 403
        ? 'A Brevo recusou a chave. Confira a chave da API nas configurações da Vercel.'
        : 'Não foi possível falar com a Brevo agora. Tente de novo em instantes.'
    }
  }

  // O resto é complemento: se um pedaço falhar, a página mostra o que veio.
  const [remetentes, dominios, relatorio] = await Promise.all([
    ler<RemetentesBrevo>('/senders').catch(() => null),
    ler<DominiosBrevo>('/senders/domains').catch(() => null),
    ler<RelatorioBrevo>('/smtp/statistics/aggregatedReport?days=30').catch(() => null)
  ])

  // Plano de e-mail: o primeiro que não é de SMS.
  const plano = (conta.plan ?? []).find(p => p.type !== 'sms') ?? null
  return {
    conectado: true,
    erro: null,
    conta: {
      empresa: conta.companyName ?? null,
      plano: plano?.type ? (NOMES_DO_PLANO[plano.type] ?? plano.type) : null,
      creditos: typeof plano?.credits === 'number' ? plano.credits : null
    },
    remetentes: (remetentes?.senders ?? []).map(r => ({ nome: r.name ?? '', email: r.email ?? '', ativo: r.active === true })),
    dominios: (dominios?.domains ?? []).map(d => ({ nome: d.domain_name ?? '', autenticado: d.authenticated === true })),
    envios: relatorio
      ? {
          enviados: relatorio.requests ?? 0,
          entregues: relatorio.delivered ?? 0,
          abertos: relatorio.uniqueOpens ?? 0,
          cliques: relatorio.uniqueClicks ?? 0,
          devolvidos: (relatorio.hardBounces ?? 0) + (relatorio.softBounces ?? 0),
          descadastros: relatorio.unsubscribed ?? 0
        }
      : null
  }
})
