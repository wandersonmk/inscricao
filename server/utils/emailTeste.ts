import type { H3Event } from 'h3'
import { emailValido } from '#shared/utils/inscricao'

/**
 * Para onde vai um e-mail de teste do painel: o endereço que a equipe digitou
 * (`para`), ou, se ficou em branco, o e-mail do login de quem pediu.
 */
export async function destinoDoTeste(event: H3Event, token: string, para: unknown): Promise<string> {
  const digitado = typeof para === 'string' ? para.trim().toLowerCase() : ''
  if (digitado) {
    if (digitado.length > 254 || !emailValido(digitado)) {
      throw createError({ statusCode: 400, statusMessage: 'Confira o e-mail do teste. Exemplo: maria@gmail.com.' })
    }
    return digitado
  }
  const { supabaseUrl, supabaseKey } = useRuntimeConfig(event).public
  const usuario = await $fetch<{ email?: string }>(`${supabaseUrl}/auth/v1/user`, {
    headers: { apikey: supabaseKey, authorization: `Bearer ${token}` },
    timeout: 10000
  }).catch(() => null)
  const destino = usuario?.email?.trim()
  if (!destino) throw createError({ statusCode: 400, statusMessage: 'Digite o e-mail que vai receber o teste.' })
  return destino
}
