// Copia um texto para a área de transferência (link do site, chave Pix).
// Navegador sem acesso à área de transferência: copia por um campo escondido.
export function useCopiar() {
  function copiarPeloCampo(texto: string) {
    const campo = document.createElement('textarea')
    campo.value = texto
    campo.setAttribute('readonly', '')
    campo.style.position = 'fixed'
    campo.style.opacity = '0'
    document.body.appendChild(campo)
    campo.select()
    const ok = document.execCommand('copy')
    campo.remove()
    return ok
  }

  /** true se copiou. */
  async function copiar(texto: string): Promise<boolean> {
    try {
      await navigator.clipboard.writeText(texto)
      return true
    }
    catch {
      try {
        return copiarPeloCampo(texto)
      }
      catch {
        return false
      }
    }
  }

  return { copiar }
}
