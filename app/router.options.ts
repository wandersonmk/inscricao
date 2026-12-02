import type { RouterConfig } from '@nuxt/schema'

// Rolagem entre páginas.
// - Abrir ou recarregar: sempre no topo (mesmo com "#seção" no endereço ou
//   depois de ter rolado a página). O script do nuxt.config tira o "#".
// - Link para uma seção da mesma página (#como-funciona): desce até ela.
// - Outra página: topo; voltar/avançar: onde a pessoa estava.
const ALTURA_DO_CABECALHO = 72

export default <RouterConfig>{
  scrollBehavior(to, from, salvo) {
    if (!from.matched.length) return { left: 0, top: 0 }

    if (to.path === from.path) {
      if (to.hash && to.hash !== from.hash) return { el: to.hash, top: ALTURA_DO_CABECALHO, behavior: 'smooth' }
      return false
    }

    // Espera a página nova aparecer para rolar (senão rola a página antiga).
    const nuxtApp = useNuxtApp()
    return new Promise((resolve) => {
      nuxtApp.hooks.hookOnce('page:finish', () => {
        setTimeout(() => resolve(salvo ?? (to.hash ? { el: to.hash, top: ALTURA_DO_CABECALHO } : { left: 0, top: 0 })), 0)
      })
    })
  }
}
