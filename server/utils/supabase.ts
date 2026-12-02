/**
 * Chama uma função do banco (RPC do Supabase) com a chave pública.
 * Visitante só alcança as funções academy_cursos_site (e a antiga
 * academy_cursos_publicos, sem uso), academy_enviar_inscricao,
 * academy_registrar_evento e academy_confirmar_pagamento (esta só com o
 * segredo do servidor; a antiga academy_confirmar_pix, da Woovi, ficou sem
 * uso); as tabelas não são lidas por essa chave.
 */
export async function chamarFuncaoSupabase<T>(nome: string, corpo: Record<string, unknown> = {}): Promise<T> {
  const { supabaseUrl, supabaseKey } = useRuntimeConfig().public
  return await $fetch<T>(`${supabaseUrl}/rest/v1/rpc/${nome}`, {
    method: 'POST',
    body: corpo,
    headers: { apikey: supabaseKey },
    timeout: 15000
  })
}

/** Erro devolvido pelo Supabase (PostgREST) quando a função recusa os dados. */
export function erroDoSupabase(erro: unknown): { message?: string, details?: string } | undefined {
  return (erro as { data?: { message?: string, details?: string } })?.data
}
