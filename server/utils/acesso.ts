import type { H3Event } from 'h3'

/**
 * Localização aproximada do acesso, pelos cabeçalhos que a Vercel põe em cada
 * pedido (pelo IP). No Brasil vem o estado (SP) e a cidade. Em desenvolvimento
 * vem vazio. O banco prefere o DDD do WhatsApp quando houver.
 */
export function localDoAcesso(event: H3Event): { pais: string, uf: string, cidade: string } {
  const pais = (getHeader(event, 'x-vercel-ip-country') ?? '').toUpperCase().slice(0, 2)
  let cidade = getHeader(event, 'x-vercel-ip-city') ?? ''
  try {
    cidade = decodeURIComponent(cidade)
  } catch { /* cidade com código estranho: usa como veio */ }
  if (pais !== 'BR') return { pais, uf: '', cidade: '' }
  return { pais, uf: (getHeader(event, 'x-vercel-ip-country-region') ?? '').toUpperCase().slice(0, 2), cidade: cidade.slice(0, 80) }
}

/** Celular, tablet ou computador, pelo navegador. */
export function dispositivoDoAcesso(event: H3Event): 'celular' | 'tablet' | 'computador' {
  const ua = getHeader(event, 'user-agent') ?? ''
  if (/iPad|Tablet|PlayBook|Silk|Android(?!.*Mobile)/i.test(ua)) return 'tablet'
  if (/Mobi|iPhone|iPod|Android/i.test(ua)) return 'celular'
  return 'computador'
}
