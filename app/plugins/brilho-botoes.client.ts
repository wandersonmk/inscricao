// Faixa de luz dos botões do site público (.botao-site): passa em UM botão
// por vez, sorteado entre os que estão visíveis na tela, a cada 1,6 a 3,4 s.
// Nunca repete o mesmo em seguida (quando há mais de um). Assim os botões não
// piscam todos juntos. Parado com "reduzir movimento", com a aba escondida e
// nos botões desativados. A animação está em assets/css/tailwind.css.
export default defineNuxtPlugin(() => {
  const reduzir = window.matchMedia('(prefers-reduced-motion: reduce)')
  const DURACAO = 1300
  let ultimo: HTMLElement | null = null

  function naTela(el: HTMLElement) {
    const r = el.getBoundingClientRect()
    return r.width > 0 && r.height > 0 && r.bottom > 0 && r.right > 0
      && r.top < window.innerHeight && r.left < window.innerWidth
  }

  function brilhar() {
    if (!document.hidden && !reduzir.matches) {
      const visiveis = [...document.querySelectorAll<HTMLElement>('.botao-site')]
        .filter(el => !(el as HTMLButtonElement).disabled && naTela(el))
      const opcoes = visiveis.length > 1 ? visiveis.filter(el => el !== ultimo) : visiveis
      const el = opcoes[Math.floor(Math.random() * opcoes.length)]
      if (el) {
        el.classList.remove('brilhando')
        void el.offsetWidth // recomeça a animação se a classe ainda estava lá
        el.classList.add('brilhando')
        setTimeout(() => el.classList.remove('brilhando'), DURACAO + 100)
        ultimo = el
      }
    }
    setTimeout(brilhar, 1600 + Math.random() * 1800)
  }

  setTimeout(brilhar, 1200)
})
