import { createHmac, timingSafeEqual } from 'node:crypto'

/**
 * Link "Não quero mais receber": leva o e-mail da pessoa e uma assinatura
 * feita com o segredo do servidor, para ninguém descadastrar outra pessoa
 * trocando o endereço no link.
 */
function assinatura(email: string): string {
  const { academySegredo } = useRuntimeConfig()
  return createHmac('sha256', `${academySegredo}:sair-emails`).update(email).digest('base64url').slice(0, 32)
}

export function linkSairEmails(site: string, email: string): string {
  const e = Buffer.from(email.trim().toLowerCase(), 'utf8').toString('base64url')
  return `${site.replace(/\/+$/, '')}/sair-emails?e=${e}&t=${assinatura(email.trim().toLowerCase())}`
}

/** Devolve o e-mail do link se a assinatura confere; senão, null. */
export function emailDoLinkSair(e: unknown, t: unknown): string | null {
  const { academySegredo } = useRuntimeConfig()
  if (!academySegredo || typeof e !== 'string' || typeof t !== 'string' || !e || e.length > 400) return null
  let email = ''
  try {
    email = Buffer.from(e, 'base64url').toString('utf8').trim().toLowerCase()
  } catch {
    return null
  }
  if (!email.includes('@') || email.length > 254) return null
  const certa = Buffer.from(assinatura(email))
  const veio = Buffer.from(t)
  return certa.length === veio.length && timingSafeEqual(certa, veio) ? email : null
}
