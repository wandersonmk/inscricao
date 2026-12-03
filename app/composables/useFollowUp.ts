// Follow-up da Prospecção: contatos com data de retorno amarela ou vermelha
// (até FAIXAS_RETORNO.perto dias, inclusive atrasados), os mais urgentes
// primeiro. Um estado só (useState) para o sininho da barra, o sininho da
// página e o selo do menu: uma consulta (conta e traz até 10), refeita ao
// abrir o sininho, depois de registrar um contato e a cada 5 minutos.
//
//   const { itens, total, atualizar, acompanhar } = useFollowUp()
//   acompanhar() // no setup: liga a atualização automática enquanto montado
import type { NivelInteresse } from '#shared/types/formularios'

export interface ItemFollowUp {
  id: string
  nome: string | null
  whatsapp: string
  retorno_em: string
  retorno_mes: boolean
  interesse: NivelInteresse | null
  curso: string | null
}

const INTERVALO_MS = 5 * 60_000
/** Quantos aparecem na lista do sininho. */
const LIMITE = 10

// Fora do useState: só controlam a busca (o painel não tem SSR).
let emAndamento: Promise<void> | null = null
let usuarios = 0
let relogio: ReturnType<typeof setInterval> | undefined
let aoVoltar: (() => void) | null = null

export function useFollowUp() {
  const itens = useState<ItemFollowUp[]>('prospeccao-follow-up-itens', () => [])
  const total = useState<number>('prospeccao-follow-up-total', () => 0)
  const carregando = useState<boolean>('prospeccao-follow-up-carregando', () => false)
  const erro = useState<boolean>('prospeccao-follow-up-erro', () => false)
  const atualizadoEm = useState<number>('prospeccao-follow-up-atualizado', () => 0)

  async function buscar() {
    carregando.value = true
    const hoje = hojeSaoPaulo()
    const { data, error, count } = await useSupabase()
      .from('academy_prospeccao_contatos')
      .select('id, nome, whatsapp, retorno_em, retorno_mes, interesse, curso:academy_cursos(nome)', { count: 'exact' })
      .in('status', ['novo', 'em_contato'])
      .not('retorno_em', 'is', null)
      .lte('retorno_em', diaMais(hoje, FAIXAS_RETORNO.perto))
      .order('retorno_em', { ascending: true })
      .limit(LIMITE)
    carregando.value = false
    atualizadoEm.value = Date.now()
    if (error) {
      erro.value = true
      return
    }
    erro.value = false
    total.value = count ?? data?.length ?? 0
    itens.value = ((data ?? []) as unknown as (Omit<ItemFollowUp, 'curso'> & { curso: { nome: string } | null })[])
      .map(c => ({ ...c, curso: c.curso?.nome ?? null }))
  }

  /** Busca de novo (se já tem uma busca indo, espera por ela). */
  function atualizar(): Promise<void> {
    emAndamento ??= buscar().finally(() => { emAndamento = null })
    return emAndamento
  }

  /** Liga a atualização a cada 5 minutos (uma só para o painel inteiro) enquanto o componente estiver montado. */
  function acompanhar() {
    onMounted(() => {
      usuarios++
      if (usuarios === 1) {
        relogio = setInterval(() => { void atualizar() }, INTERVALO_MS)
        // Voltou para a aba depois de um tempo: atualiza na hora.
        aoVoltar = () => {
          if (document.visibilityState === 'visible' && Date.now() - atualizadoEm.value > 60_000) void atualizar()
        }
        document.addEventListener('visibilitychange', aoVoltar)
      }
      if (Date.now() - atualizadoEm.value > 60_000) void atualizar()
    })
    onBeforeUnmount(() => {
      usuarios = Math.max(0, usuarios - 1)
      if (usuarios === 0) {
        clearInterval(relogio)
        if (aoVoltar) document.removeEventListener('visibilitychange', aoVoltar)
        aoVoltar = null
      }
    })
  }

  return { itens, total, carregando, erro, atualizar, acompanhar }
}

/** "99+" acima de 99. */
export function contadorCurto(n: number): string {
  return n > 99 ? '99+' : String(n)
}

/** "3 contatos para ligar" (leitor de tela). */
export function textoContatosParaLigar(n: number): string {
  return n === 1 ? '1 contato para ligar' : `${n} contatos para ligar`
}
