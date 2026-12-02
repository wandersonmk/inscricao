// Confere sozinho se a matrícula foi paga (Pix ou cartão pelo Asaas): a cada
// 4 s com a tela aberta, 15 s em segundo plano e na hora em que a pessoa volta
// para a aba (do app do banco ou da fatura do cartão). Pago: chama aoPagar uma vez.
export function useConferirPagamento(inscricaoId: string, aoPagar: (situacao: SituacaoPagamento) => void) {
  const pago = ref(false)
  let proxima: ReturnType<typeof setTimeout> | undefined
  let consultando = false
  let ligado = false

  function agendar() {
    clearTimeout(proxima)
    if (!ligado || pago.value) return
    proxima = setTimeout(verificar, document.visibilityState === 'visible' ? 4000 : 15000)
  }

  async function verificar() {
    clearTimeout(proxima)
    if (!ligado || consultando || pago.value) return
    consultando = true
    try {
      const r = await $fetch<SituacaoPagamento>(`/api/pagamentos/${inscricaoId}`)
      if (r.status === 'pago') avisarPago(r)
    } catch {
      // Sem resposta agora: tenta de novo na próxima volta.
    } finally {
      consultando = false
    }
    agendar()
  }

  /** Também usado quando o servidor já responde que está pago (ex.: ao abrir o cartão). */
  function avisarPago(situacao: SituacaoPagamento) {
    if (pago.value) return
    pago.value = true
    clearTimeout(proxima)
    aoPagar(situacao)
  }

  function aoVoltar() {
    if (document.visibilityState === 'visible') verificar()
  }

  onMounted(() => {
    ligado = true
    agendar()
    document.addEventListener('visibilitychange', aoVoltar)
    window.addEventListener('focus', aoVoltar)
  })
  onBeforeUnmount(() => {
    ligado = false
    clearTimeout(proxima)
    document.removeEventListener('visibilitychange', aoVoltar)
    window.removeEventListener('focus', aoVoltar)
  })

  return { pago, verificar, avisarPago }
}
