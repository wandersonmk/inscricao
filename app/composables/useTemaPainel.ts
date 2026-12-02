export type TemaPainel = 'claro' | 'escuro'

/**
 * Onde a escolha fica guardada no navegador. O script do <head> em
 * nuxt.config.ts lê a mesma chave para o painel já abrir no tema certo,
 * sem piscar.
 */
export const CHAVE_TEMA_PAINEL = 'academy-painel-tema'

function temaSalvo(): TemaPainel {
  if (import.meta.server) return 'escuro'
  try {
    return localStorage.getItem(CHAVE_TEMA_PAINEL) === 'claro' ? 'claro' : 'escuro'
  } catch {
    return 'escuro'
  }
}

/**
 * Tema do painel da equipe (claro ou escuro; começa no escuro). O site
 * público fica sempre no escuro: quem decide a classe do <html> é o app.vue.
 */
export function useTemaPainel() {
  const tema = useState<TemaPainel>('painel-tema', temaSalvo)

  function alternar() {
    tema.value = tema.value === 'escuro' ? 'claro' : 'escuro'
    try {
      localStorage.setItem(CHAVE_TEMA_PAINEL, tema.value)
    } catch {
      // Navegador sem armazenamento (aba anônima bloqueada): vale só nesta visita.
    }
  }

  return { tema, alternar }
}
