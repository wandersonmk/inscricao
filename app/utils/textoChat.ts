/**
 * Resposta do assistente em HTML seguro: escapa tudo e só depois troca o
 * pouco de Markdown que ele usa (links, **negrito**, listas com "- ").
 * Links: só http(s) ou caminhos do próprio site.
 */
function escapar(texto: string): string {
  return texto.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')
}

function enfeitar(linha: string): string {
  return linha
    .replace(/\[([^\]]{1,200})\]\(((?:https?:\/\/|\/)[^\s)]{1,500})\)/g, (_, texto: string, url: string) => {
      const externo = /^https?:\/\//.test(url)
      return `<a href="${url}"${externo ? ' target="_blank" rel="noopener"' : ''}>${texto}</a>`
    })
    .replace(/(^|[\s(])(https?:\/\/[^\s<)]{4,500})/g, (_, antes: string, url: string) => `${antes}<a href="${url}" target="_blank" rel="noopener">${url.replace(/^https?:\/\//, '').slice(0, 60)}</a>`)
    .replace(/\*\*([^*]{1,300})\*\*/g, '<strong>$1</strong>')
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
    if (linha) partes.push(`<p>${enfeitar(linha.replace(/^#{1,6}\s+/, ''))}</p>`)
  }
  fecharLista()
  return partes.join('')
}
