/**
 * Resposta do assistente em HTML seguro: escapa tudo e só depois troca o
 * pouco de Markdown que ele usa (links, **negrito**, listas com "- ").
 * Links: só http(s) ou caminhos do próprio site. Link de mapa vira o botão
 * "Abrir no mapa" (estilo em assets/css/tailwind.css).
 */
function escapar(texto: string): string {
  return texto.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')
}

/** Link de mapa (Google Maps, Waze, Apple Maps): vira o botão "Abrir no mapa". */
const LINK_MAPA = /^https?:\/\/(?:(?:www\.|maps\.)?google\.[a-z.]{2,8}\/maps|maps\.google\.[a-z.]{2,8}\/|maps\.app\.goo\.gl\/|goo\.gl\/maps|(?:www\.)?waze\.com\/|maps\.apple\.com\/)/i

function botaoMapa(url: string): string {
  return `<a class="botao-mapa" href="${url}" target="_blank" rel="noopener">`
    + '<span class="icone-mapa" aria-hidden="true"><i class="fa-solid fa-location-dot"></i></span>'
    + 'Abrir no mapa<span class="sr-only"> (abre em outra aba)</span>'
    + '<i class="seta-mapa fa-solid fa-arrow-up-right-from-square" aria-hidden="true"></i></a>'
}

function enfeitar(linha: string): string {
  return linha
    .replace(/\[([^\]]{1,200})\]\(((?:https?:\/\/|\/)[^\s)]{1,500})\)/g, (_, texto: string, url: string) => {
      if (LINK_MAPA.test(url)) return botaoMapa(url)
      const externo = /^https?:\/\//.test(url)
      return `<a href="${url}"${externo ? ' target="_blank" rel="noopener"' : ''}>${texto}</a>`
    })
    .replace(/(^|[\s(])(https?:\/\/[^\s<)]{4,500})/g, (_, antes: string, bruto: string) => {
      // Ponto final colado no link fica fora dele.
      const url = bruto.replace(/[.,!?:]+$/, '')
      const sobra = bruto.slice(url.length)
      if (LINK_MAPA.test(url)) return `${antes}${botaoMapa(url)}${sobra}`
      return `${antes}<a href="${url}" target="_blank" rel="noopener">${url.replace(/^https?:\/\//, '').slice(0, 60)}</a>${sobra}`
    })
    .replace(/\*\*([^*]{1,300})\*\*/g, '<strong>$1</strong>')
}

/**
 * Linha que só apresenta o mapa ("Mapa: <link>", "Veja no mapa: <link>"):
 * fica só o botão, sem o rótulo repetindo o que ele já diz.
 */
const ROTULO_MAPA = /^(?:📍\s*)?(?:(?:veja|ver|abra|abrir|acesse|confira)\s+(?:no|o)\s+)?(?:link\s+(?:do|para\s+o)\s+)?(?:mapa|google\s+maps|localiza[çc][ãa]o|como\s+chegar)[\s:\-–—.,!]*$/i

function linhaComMapa(html: string): string {
  if (!html.includes('class="botao-mapa"')) return html
  const resto = html.replace(/<a class="botao-mapa"[\s\S]*?<\/a>/g, '').replace(/<[^>]+>/g, '').trim()
  if (resto && !ROTULO_MAPA.test(resto)) return html
  return (html.match(/<a class="botao-mapa"[\s\S]*?<\/a>/g) ?? []).join(' ')
}

/** Só as mensagens válidas de uma conversa salva (o jsonb do banco pode ter qualquer coisa). */
export function limparMensagensAssistente(lista: unknown): { role: 'user' | 'assistant', content: string }[] {
  if (!Array.isArray(lista)) return []
  return lista.filter((m): m is { role: 'user' | 'assistant', content: string } =>
    !!m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
}

/** Pedaço de uma resposta do assistente: texto (balão) ou o cartão de um curso. */
export type ParteResposta = { tipo: 'texto', texto: string } | { tipo: 'curso', id: string }

const MARCADOR = /\[\[\s*curso\s*:\s*([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\s*\]\]/gi

/** Texto entre cartões, sem o "- " que sobra quando o marcador vem como item de lista. */
function limparTrecho(trecho: string): string {
  return trecho
    .replace(/(^|\n)[ \t]*(?:[-*•]|\d+[.)])[ \t]*$/, '$1')
    .replace(/^[ \t]*[:;,.]?[ \t]*\n/, '')
    .trim()
}

/**
 * Separa a resposta em balões de texto e cartões de curso. O assistente marca
 * cada curso com uma linha [[curso:<id>]] (veja server/utils/assistente.ts);
 * a tela troca o marcador pelo cartão com os dados reais do curso.
 * Enquanto a resposta chega, um marcador pela metade no fim fica escondido.
 */
export function partesDaResposta(texto: string): ParteResposta[] {
  const partes: ParteResposta[] = []
  const vistos = new Set<string>()
  // Marcador ainda chegando ("[[cur", "[[curso:3e6d..."): some até fechar.
  const completo = texto.replace(/\[\[[^\]\n]{0,60}\]?$/, '')
  let inicio = 0
  for (const m of completo.matchAll(MARCADOR)) {
    const antes = limparTrecho(completo.slice(inicio, m.index))
    if (antes) partes.push({ tipo: 'texto', texto: antes })
    const id = m[1]!.toLowerCase()
    if (!vistos.has(id)) {
      vistos.add(id)
      partes.push({ tipo: 'curso', id })
    }
    inicio = m.index + m[0].length
  }
  const resto = limparTrecho(completo.slice(inicio))
  if (resto) partes.push({ tipo: 'texto', texto: resto })
  return partes
}

export function htmlDoChat(texto: string): string {
  const linhas = escapar(texto.trim()).split('\n')
  const partes: string[] = []
  let lista: string[] = []
  const fecharLista = () => {
    if (lista.length) partes.push(`<ul>${lista.map(i => `<li>${i}</li>`).join('')}</ul>`)
    lista = []
  }
  for (const bruta of linhas) {
    const linha = bruta.trim()
    const item = linha.match(/^(?:[-*•]|\d+[.)])\s+(.*)$/)
    if (item) {
      lista.push(enfeitar(item[1]!))
      continue
    }
    fecharLista()
    if (linha) partes.push(`<p>${linhaComMapa(enfeitar(linha.replace(/^#{1,6}\s+/, '')))}</p>`)
  }
  fecharLista()
  return partes.join('')
}
