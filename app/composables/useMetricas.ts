export type Periodo = 'hoje' | '7d' | '30d'

export interface Metricas {
  visitantes: number
  comecaram: number
  enviaram: number
  sem_inscricao: number
  pararam_no_formulario: number
  inscricoes: number
  matriculas: number
  pre_matriculas: number
  aguardando: number
  aguardando_valor: number
  confirmados: number
  confirmados_valor: number
  pendentes_total: number
  pendentes_valor: number
  origens: { origem: string, visitantes: number, inscritos: number }[]
  cursos: { curso: string, inscricoes: number, confirmados: number }[]
  por_dia: { dia: string, visitantes: number, inscricoes: number }[]
  /** R$ de matrículas com pagamento confirmado no período (pela data da confirmação). */
  vendas_confirmado: number
  /** R$ de matrículas feitas no período que ainda aguardam pagamento. */
  vendas_aguardando: number
  /** R$ por dia (mesmos dias de por_dia): confirmado no dia da confirmação, aguardando no dia da inscrição. */
  vendas_por_dia: { dia: string, confirmado: number, aguardando: number }[]
}

export const PERIODOS: { valor: Periodo, rotulo: string, comparacao: string }[] = [
  { valor: 'hoje', rotulo: 'Hoje', comparacao: 'vs. ontem' },
  { valor: '7d', rotulo: '7 dias', comparacao: 'vs. 7 dias antes' },
  { valor: '30d', rotulo: '30 dias', comparacao: 'vs. 30 dias antes' }
]

const DIAS: Record<Periodo, number> = { hoje: 1, '7d': 7, '30d': 30 }
const DIA_MS = 24 * 60 * 60 * 1000

/** Meia-noite de hoje no horário de Brasília (sem horário de verão desde 2019). */
function meiaNoiteDeHoje(agora: Date): Date {
  const dia = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(agora) // AAAA-MM-DD
  return new Date(`${dia}T00:00:00-03:00`)
}

/**
 * Período atual (de meia-noite até agora) e o anterior do mesmo tamanho,
 * para comparar "até esta hora": hoje até 14h contra ontem até 14h.
 */
export function intervalos(periodo: Periodo, agora = new Date()) {
  const dias = DIAS[periodo]
  const inicio = new Date(meiaNoiteDeHoje(agora).getTime() - (dias - 1) * DIA_MS)
  const desloca = dias * DIA_MS
  return {
    atual: { inicio, fim: agora },
    anterior: { inicio: new Date(inicio.getTime() - desloca), fim: new Date(agora.getTime() - desloca) }
  }
}

/** Números do dashboard (função academy_metricas, só para a equipe). */
export function useMetricas(periodo: Ref<Periodo>) {
  const supabase = useSupabase()
  const atual = ref<Metricas | null>(null)
  const anterior = ref<Metricas | null>(null)
  const carregando = ref(true)
  const erro = ref(false)
  let pedido = 0

  async function buscar(inicio: Date, fim: Date) {
    const { data, error } = await supabase.rpc('academy_metricas', { inicio: inicio.toISOString(), fim: fim.toISOString() })
    if (error) throw error
    return data as Metricas
  }

  async function carregar() {
    const meu = ++pedido
    carregando.value = true
    erro.value = false
    const faixa = intervalos(periodo.value)
    try {
      const [a, b] = await Promise.all([
        buscar(faixa.atual.inicio, faixa.atual.fim),
        buscar(faixa.anterior.inicio, faixa.anterior.fim)
      ])
      if (meu !== pedido) return
      atual.value = a
      anterior.value = b
    } catch {
      if (meu !== pedido) return
      erro.value = true
    } finally {
      if (meu === pedido) carregando.value = false
    }
  }

  watch(periodo, carregar)

  return { atual, anterior, carregando, erro, carregar }
}
