// Matrículas que chegaram ao pagamento e não pagaram há mais de 1 dia: o
// número do selo vermelho do menu (Inscrições) e do aviso da lista. Um estado
// só (useState); conta de novo a cada 5 minutos, ao voltar para a aba e
// quando a lista muda.
//
//   const { total, atualizar, acompanhar } = usePagamentosParados()
//   acompanhar() // no setup: liga a atualização automática enquanto montado

/** Depois de quantas horas sem pagar a matrícula pede atenção. */
export const HORAS_PAGAMENTO_PARADO = 24

/** Momento (ISO) antes do qual a matrícula sem pagamento pede atenção. */
export function limitePagamentoParado(): string {
  return new Date(Date.now() - HORAS_PAGAMENTO_PARADO * 3_600_000).toISOString()
}

/** Matrícula aguardando pagamento há mais de 1 dia? */
export function pagamentoParado(l: { tipo: string, status: string, criada_em: string }): boolean {
  return l.tipo === 'matricula' && l.status === 'aguardando_pagamento' && l.criada_em < limitePagamentoParado()
}

/** "há 1 dia", "há 3 dias". */
export function tempoSemPagar(criadaEm: string): string {
  const dias = Math.max(1, Math.floor((Date.now() - new Date(criadaEm).getTime()) / 86_400_000))
  return dias === 1 ? 'há 1 dia' : `há ${dias} dias`
}

const INTERVALO_MS = 5 * 60_000
let emAndamento: Promise<void> | null = null
let usuarios = 0
let relogio: ReturnType<typeof setInterval> | undefined
let aoVoltar: (() => void) | null = null

export function usePagamentosParados() {
  const total = useState<number>('pagamentos-parados-total', () => 0)

  async function contar() {
    const { count, error } = await useSupabase()
      .from('academy_inscricoes')
      .select('id', { count: 'exact', head: true })
      .eq('tipo', 'matricula')
      .eq('status', 'aguardando_pagamento')
      .lt('criada_em', limitePagamentoParado())
    if (!error) total.value = count ?? 0
  }

  /** Conta de novo (se já tem uma contagem indo, espera por ela). */
  function atualizar(): Promise<void> {
    emAndamento ??= contar().finally(() => { emAndamento = null })
    return emAndamento
  }

  /** Liga a contagem a cada 5 minutos (uma só para o painel) enquanto o componente estiver montado. */
  function acompanhar() {
    onMounted(() => {
      usuarios++
      void atualizar()
      if (usuarios > 1) return
      relogio = setInterval(() => { if (!document.hidden) void atualizar() }, INTERVALO_MS)
      aoVoltar = () => { if (!document.hidden) void atualizar() }
      document.addEventListener('visibilitychange', aoVoltar)
    })
    onBeforeUnmount(() => {
      usuarios = Math.max(0, usuarios - 1)
      if (usuarios > 0) return
      clearInterval(relogio)
      if (aoVoltar) document.removeEventListener('visibilitychange', aoVoltar)
      aoVoltar = null
    })
  }

  return { total, atualizar, acompanhar }
}
