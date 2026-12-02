/**
 * Rotas do servidor usadas pelo painel (IA, chave do Claude): vão com o login
 * da pessoa (Authorization: Bearer), que o servidor confere antes de agir.
 */
export function useApiPainel() {
  async function cabecalhos(): Promise<Record<string, string>> {
    const { data } = await useSupabase().auth.getSession()
    const token = data.session?.access_token
    return token ? { authorization: `Bearer ${token}` } : {}
  }

  async function enviar<T>(url: string, corpo: Record<string, unknown> = {}): Promise<T> {
    return await $fetch<T>(url, { method: 'POST', body: corpo, headers: await cabecalhos() })
  }

  return { cabecalhos, enviar }
}

/** Mensagem que o servidor mandou (statusMessage) ou um texto padrão. */
export function mensagemDoErro(erro: unknown, padrao = 'Algo deu errado. Tente de novo.'): string {
  const e = erro as { data?: { statusMessage?: string, message?: string }, statusMessage?: string }
  const texto = e?.data?.statusMessage || e?.statusMessage || ''
  // Mensagens técnicas em inglês (falha de rede etc.) viram o texto padrão.
  return texto && !/^(fetch|failed|internal|bad gateway|service)/i.test(texto) ? texto : padrao
}
