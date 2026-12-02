// Progresso de uma chamada à IA que não diz quanto falta: a barra sobe rápido
// no começo e vai desacelerando até 92%; quando a resposta chega, enche de uma
// vez (100%) e só então a tela segue. Uso:
//   const ia = useProgressoIA()
//   ia.iniciar(); const r = await chamar(); await ia.concluir(); ...
//   (no erro: ia.cancelar())
export function useProgressoIA(tempoMedioMs = 9000) {
  const porcentagem = ref(0)
  const ativo = ref(false)
  let inicio = 0
  let relogio: ReturnType<typeof setInterval> | null = null

  function parar() {
    if (relogio) clearInterval(relogio)
    relogio = null
  }

  function iniciar() {
    parar()
    ativo.value = true
    porcentagem.value = 3
    inicio = Date.now()
    relogio = setInterval(() => {
      const passado = Date.now() - inicio
      const alvo = Math.round(92 * (1 - Math.exp(-passado / tempoMedioMs)))
      porcentagem.value = Math.max(porcentagem.value, Math.min(92, alvo))
    }, 180)
  }

  /** Enche até 100% e espera um instante, para a pessoa ver que terminou. */
  async function concluir(esperaMs = 550) {
    parar()
    porcentagem.value = 100
    await new Promise(resolver => setTimeout(resolver, esperaMs))
    ativo.value = false
  }

  function cancelar() {
    parar()
    ativo.value = false
    porcentagem.value = 0
  }

  onBeforeUnmount(parar)

  return { porcentagem: readonly(porcentagem), ativo: readonly(ativo), iniciar, concluir, cancelar }
}
