// Registro anônimo de visitas para o dashboard do painel.
// Cada navegador ganha um código aleatório (sem nome, telefone ou e-mail).
// Falha aqui nunca atrapalha a pessoa: tudo é silencioso.

export type EventoPublico = 'visita' | 'inicio'

const CHAVE_VISITANTE = 'academy-visitante'
const CHAVE_ORIGEM = 'academy-origem'

/** Sites conhecidos -> nome curto que aparece no dashboard. */
const ORIGENS: [RegExp, string][] = [
  [/(^|\.)instagram\.com$/, 'instagram'],
  [/(^|\.)facebook\.com$|(^|\.)fb\.com$/, 'facebook'],
  [/(^|\.)whatsapp\.com$|^wa\.me$/, 'whatsapp'],
  [/(^|\.)google\.[a-z.]+$/, 'google'],
  [/(^|\.)youtube\.com$|^youtu\.be$/, 'youtube'],
  [/(^|\.)tiktok\.com$/, 'tiktok'],
  [/(^|\.)linkedin\.com$|^lnkd\.in$/, 'linkedin'],
  [/(^|\.)t\.co$|(^|\.)x\.com$|(^|\.)twitter\.com$/, 'x']
]

function novoId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  const b = crypto.getRandomValues(new Uint8Array(16))
  b[6] = (b[6]! & 0x0f) | 0x40
  b[8] = (b[8]! & 0x3f) | 0x80
  const h = Array.from(b, x => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}

/** Código deste navegador (criado na primeira visita). */
export function visitanteId(): string {
  try {
    let id = localStorage.getItem(CHAVE_VISITANTE)
    if (!id) {
      id = novoId()
      localStorage.setItem(CHAVE_VISITANTE, id)
    }
    return id
  } catch {
    return novoId()
  }
}

/**
 * De onde a pessoa veio, guardado na primeira página da visita:
 * ?origem=instagram ou ?utm_source=... no link > site de onde clicou > "direto".
 */
export function origemDaVisita(): string {
  try {
    const salva = sessionStorage.getItem(CHAVE_ORIGEM)
    if (salva) return salva
  } catch { /* sem armazenamento: calcula de novo */ }

  const busca = new URLSearchParams(location.search)
  let origem = (busca.get('origem') || busca.get('utm_source') || '').trim().toLowerCase().slice(0, 60)
  if (!origem && document.referrer) {
    try {
      const host = new URL(document.referrer).hostname.replace(/^(www|m|l|lm|web)\./, '')
      if (host !== location.hostname) origem = ORIGENS.find(([re]) => re.test(host))?.[1] ?? host.slice(0, 60)
    } catch { /* referrer estranho: fica direto */ }
  }
  origem ||= 'direto'
  try {
    sessionStorage.setItem(CHAVE_ORIGEM, origem)
  } catch { /* ok */ }
  return origem
}

/** Manda o evento sem esperar resposta (continua mesmo se a página fechar). */
export function registrarEvento(evento: EventoPublico, pagina = location.pathname) {
  try {
    void fetch('/api/eventos', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ visitante: visitanteId(), evento, pagina, origem: origemDaVisita() }),
      keepalive: true
    }).catch(() => {})
  } catch { /* navegador antigo: sem registro */ }
}
