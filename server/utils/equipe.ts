import type { H3Event } from 'h3'
import { chamarFuncaoSupabase } from './supabase'

/**
 * Rotas do painel que passam pelo servidor (IA, chave do Claude): o painel
 * manda o login da pessoa (Authorization: Bearer <JWT do Supabase>) e aqui
 * conferimos que ela é da equipe. Devolve o token para as chamadas seguintes
 * irem ao banco em nome dela (o RLS continua valendo).
 */
export async function exigirEquipe(event: H3Event): Promise<string> {
  const cabecalho = getHeader(event, 'authorization') ?? ''
  const token = cabecalho.startsWith('Bearer ') ? cabecalho.slice(7).trim() : ''
  if (!token) throw createError({ statusCode: 401, statusMessage: 'Entre no painel de novo.' })

  const ehEquipe = await chamarFuncaoSupabase<boolean>('academy_eh_equipe', {}, token).catch(() => false)
  if (ehEquipe !== true) throw createError({ statusCode: 403, statusMessage: 'Sem acesso ao painel da Academy.' })
  return token
}

/** Login da equipe, se veio (para rotas públicas que aceitam um modo de teste do painel). */
export async function equipeOpcional(event: H3Event): Promise<string | null> {
  if (!getHeader(event, 'authorization')) return null
  return await exigirEquipe(event).catch(() => null)
}
