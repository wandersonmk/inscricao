/**
 * Chama uma função do banco (RPC do Supabase) com a chave pública.
 * Visitante só alcança as funções liberadas para anon (cursos do site,
 * inscrição, eventos, formulários públicos, assistente público); as que
 * mexem em dados internos pedem o segredo do servidor (academySegredo) ou o
 * login da equipe (`token`, o JWT da pessoa no painel). As tabelas não são
 * lidas por essa chave.
 */
export async function chamarFuncaoSupabase<T>(nome: string, corpo: Record<string, unknown> = {}, token?: string): Promise<T> {
  const { supabaseUrl, supabaseKey } = useRuntimeConfig().public
  return await $fetch<T>(`${supabaseUrl}/rest/v1/rpc/${nome}`, {
    method: 'POST',
    body: corpo,
    headers: token ? { apikey: supabaseKey, authorization: `Bearer ${token}` } : { apikey: supabaseKey },
    timeout: 15000
  })
}

/**
 * Lê ou altera uma tabela pelo PostgREST com o login da pessoa (o RLS do
 * banco decide o que ela pode). `caminho` é o da API REST, ex.:
 * "academy_formularios?id=eq.<id>&select=*".
 */
export async function tabelaSupabase<T>(
  caminho: string,
  token: string,
  opcoes: { method?: 'GET' | 'PATCH' | 'POST' | 'DELETE', body?: Record<string, unknown> | Record<string, unknown>[] } = {}
): Promise<T> {
  const { supabaseUrl, supabaseKey } = useRuntimeConfig().public
  return await $fetch<T>(`${supabaseUrl}/rest/v1/${caminho}`, {
    method: opcoes.method ?? 'GET',
    body: opcoes.body,
    headers: { apikey: supabaseKey, authorization: `Bearer ${token}`, prefer: 'return=representation' },
    timeout: 15000
  })
}

/** Erro devolvido pelo Supabase (PostgREST) quando a função recusa os dados. */
export function erroDoSupabase(erro: unknown): { message?: string, details?: string } | undefined {
  return (erro as { data?: { message?: string, details?: string } })?.data
}
