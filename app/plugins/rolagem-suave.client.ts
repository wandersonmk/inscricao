// Links para uma seção da mesma página (href="#como-funciona", "#" = topo):
// desce devagar até ela, descontando o cabeçalho fixo. Quem pede menos
// movimento no aparelho vai direto. O endereço não ganha "#".
export default defineNuxtPlugin(() => {
  document.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    const link = (e.target as Element | null)?.closest?.('a[href^="#"]') as HTMLAnchorElement | null
    if (!link) return

    const id = decodeURIComponent(link.getAttribute('href')!.slice(1))
    const alvo = id ? document.getElementById(id) : null
    if (id && !alvo) return
    e.preventDefault()

    const cabecalho = document.querySelector<HTMLElement>('header.sticky')
    const folga = (cabecalho?.offsetHeight ?? 0) + 8
    const topo = alvo ? alvo.getBoundingClientRect().top + window.scrollY - folga : 0
    const semMovimento = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    window.scrollTo({ top: Math.max(0, topo), behavior: semMovimento ? 'auto' : 'smooth' })

    // O foco vai junto (teclado e leitor de tela), sem dar outro pulo na tela.
    if (alvo) {
      if (!alvo.hasAttribute('tabindex')) alvo.setAttribute('tabindex', '-1')
      alvo.focus({ preventScroll: true })
    }
  })
})
