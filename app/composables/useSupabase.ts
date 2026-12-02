import { createClient, type SupabaseClient } from '@supabase/supabase-js'

let cliente: SupabaseClient | null = null

/**
 * Cliente do Supabase para o painel (só no navegador). É o mesmo projeto do
 * Agzap; a equipe entra com a conta dela e o RLS libera só as tabelas academy_.
 * Fica fora das páginas públicas, que falam com o banco pelo servidor.
 */
export function useSupabase(): SupabaseClient {
  if (import.meta.server) throw new Error('useSupabase só roda no navegador')
  if (!cliente) {
    const { supabaseUrl, supabaseKey } = useRuntimeConfig().public
    cliente = createClient(supabaseUrl, supabaseKey, {
      auth: { persistSession: true, autoRefreshToken: true, storageKey: 'agzap-academy-painel' }
    })
  }
  return cliente
}
