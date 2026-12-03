// Prospecção no painel: textos, ícones e cores do resultado de cada ligação,
// as marcações rápidas da lista e o follow-up (cor pela proximidade da data
// de retorno). A situação (novo, em contato, convertido, descartado) e o
// interesse usam STATUS_LEAD e NIVEIS_INTERESSE, os mesmos dos formulários.
import type { NivelInteresse, StatusLead } from '#shared/types/formularios'
import type { ResultadoProspeccao } from '#shared/types/prospeccao'

export interface InfoResultado {
  rotulo: string
  icone: string
  /** Pílula (borda, fundo e texto). */
  classe: string
  /** Barra do gráfico. */
  barra: string
}

/** Resultado da ligação, na ordem em que aparece para marcar. */
export const RESULTADOS_PROSPECCAO: Record<ResultadoProspeccao, InfoResultado> = {
  contatado: { rotulo: 'Conversou', icone: 'fa-comments', classe: 'border-violet-500/30 bg-violet-500/10 text-violet-700 dark:text-violet-300', barra: 'bg-violet-500 dark:bg-violet-400' },
  nao_atendeu: { rotulo: 'Não atendeu', icone: 'fa-phone-slash', classe: 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300', barra: 'bg-amber-500 dark:bg-amber-400' },
  retornar: { rotulo: 'Pediu para retornar', icone: 'fa-clock-rotate-left', classe: 'border-indigo-500/30 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300', barra: 'bg-indigo-500 dark:bg-indigo-400' },
  sem_interesse: { rotulo: 'Sem interesse', icone: 'fa-thumbs-down', classe: 'border-slate-500/30 bg-slate-500/10 text-slate-600 dark:text-slate-300', barra: 'bg-slate-400 dark:bg-slate-500' },
  perdido: { rotulo: 'Lead perdido', icone: 'fa-user-xmark', classe: 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300', barra: 'bg-rose-500 dark:bg-rose-400' },
  fechou: { rotulo: 'Fechou matrícula', icone: 'fa-circle-check', classe: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300', barra: 'bg-emerald-600 dark:bg-emerald-500' }
}
export const LISTA_RESULTADOS = Object.keys(RESULTADOS_PROSPECCAO) as ResultadoProspeccao[]

/** Ninguém ligou ainda (sem resultado). */
export const A_CONTATAR: InfoResultado = {
  rotulo: 'A contatar',
  icone: 'fa-circle-dot',
  classe: 'border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300',
  barra: 'bg-sky-500 dark:bg-sky-400'
}

export function infoResultado(resultado: ResultadoProspeccao | null): InfoResultado {
  return resultado ? RESULTADOS_PROSPECCAO[resultado] : A_CONTATAR
}

/** Marcação rápida da lista: um resultado (e o interesse, se mudar). "abrir" abre o contato para escolher a data. */
export interface MarcacaoRapida {
  valor: string
  rotulo: string
  resultado: ResultadoProspeccao
  interesse?: NivelInteresse
  abrir?: boolean
}

export const MARCACOES_RAPIDAS: MarcacaoRapida[] = [
  { valor: 'contatado', rotulo: 'Conversou (lead contatado)', resultado: 'contatado' },
  { valor: 'interessado', rotulo: 'Altamente interessado', resultado: 'contatado', interesse: 'alto' },
  { valor: 'nao_atendeu', rotulo: 'Não atendeu', resultado: 'nao_atendeu' },
  { valor: 'retornar', rotulo: 'Pediu para retornar (escolher data)', resultado: 'retornar', abrir: true },
  { valor: 'sem_interesse', rotulo: 'Não tem mais interesse', resultado: 'sem_interesse' },
  { valor: 'perdido', rotulo: 'Lead perdido', resultado: 'perdido' },
  { valor: 'fechou', rotulo: 'Fechou matrícula', resultado: 'fechou' }
]

// ---- Follow-up -------------------------------------------------------------------
/**
 * Faixas da cor do follow-up, em dias até a data de retorno: até `urgente`
 * (ou vencida) = vermelho; até `perto` = amarelo; mais que isso = verde.
 */
export const FAIXAS_RETORNO = { urgente: 3, perto: 14 }

export type FaixaRetorno = 'urgente' | 'perto' | 'longe'

export const FAIXA_RETORNO_INFO: Record<FaixaRetorno, { rotulo: string, filtro: string, classe: string, ponto: string, borda: string }> = {
  urgente: { rotulo: 'Urgente', filtro: `Urgente (até ${FAIXAS_RETORNO.urgente} dias ou atrasado)`, classe: 'border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300', ponto: 'bg-red-500', borda: 'border-l-red-500' },
  perto: { rotulo: 'Perto', filtro: `Perto (${FAIXAS_RETORNO.urgente + 1} a ${FAIXAS_RETORNO.perto} dias)`, classe: 'border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300', ponto: 'bg-amber-500', borda: 'border-l-amber-500' },
  longe: { rotulo: 'Longe', filtro: `Longe (mais de ${FAIXAS_RETORNO.perto} dias)`, classe: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300', ponto: 'bg-emerald-500', borda: 'border-l-emerald-500' }
}
export const LISTA_FAIXAS: FaixaRetorno[] = ['urgente', 'perto', 'longe']

/** Fechou ou foi descartado (sem interesse, perdido): sai do follow-up. */
export function foraDoFollowUp(status: StatusLead): boolean {
  return status === 'convertido' || status === 'descartado'
}

/** "AAAA-MM-DD" mais n dias. */
export function diaMais(dia: string, n: number): string {
  const d = new Date(`${dia}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

function diasEntre(de: string, ate: string): number {
  return Math.round((Date.parse(`${ate}T12:00:00Z`) - Date.parse(`${de}T12:00:00Z`)) / 86_400_000)
}

function ultimoDiaDoMes(dia: string): string {
  const d = new Date(`${dia.slice(0, 8)}01T12:00:00Z`)
  d.setUTCMonth(d.getUTCMonth() + 1)
  d.setUTCDate(0)
  return d.toISOString().slice(0, 10)
}

export interface PrazoRetorno {
  faixa: FaixaRetorno
  /** Dias até a data (negativo = atrasado; 0 = hoje ou este mês). */
  dias: number
  /** "Ligar hoje", "Em 5 dias", "Atrasado 2 dias"... */
  texto: string
  icone: string
}

/**
 * Prazo da data de retorno, com a cor (faixa) e um texto. Só mês e ano: conta
 * a partir do dia 1º; dentro do mês é "Ligar este mês"; depois do mês, atrasado.
 */
export function prazoDoRetorno(retorno: string | null, soMes: boolean, hoje = hojeSaoPaulo()): PrazoRetorno | null {
  if (!retorno || !/^\d{4}-\d{2}-\d{2}$/.test(retorno)) return null
  let dias: number
  if (soMes && hoje >= retorno) {
    const fim = ultimoDiaDoMes(retorno)
    dias = hoje <= fim ? 0 : -diasEntre(fim, hoje)
  } else {
    dias = diasEntre(hoje, retorno)
  }
  const faixa: FaixaRetorno = dias <= FAIXAS_RETORNO.urgente ? 'urgente' : dias <= FAIXAS_RETORNO.perto ? 'perto' : 'longe'
  const plural = (n: number) => (n === 1 ? '1 dia' : `${n} dias`)
  const texto = dias < 0
    ? `Atrasado ${plural(-dias)}`
    : dias === 0
      ? (soMes ? 'Ligar este mês' : 'Ligar hoje')
      : dias === 1 ? 'Ligar amanhã' : `Em ${plural(dias)}`
  const icone = dias < 0 ? 'fa-triangle-exclamation' : faixa === 'urgente' ? 'fa-phone-volume' : faixa === 'perto' ? 'fa-clock' : 'fa-calendar-check'
  return { faixa, dias, texto, icone }
}

const MES_ANO = new Intl.DateTimeFormat('pt-BR', { month: 'long', timeZone: 'UTC' })

/** "janeiro/2027" (só mês) ou "15/01/2027". */
export function textoDoRetorno(retorno: string | null, soMes: boolean): string {
  if (!retorno) return ''
  if (!soMes) return formatarDia(retorno)
  const d = new Date(`${retorno}T12:00:00Z`)
  return Number.isNaN(d.getTime()) ? '' : `${MES_ANO.format(d)}/${d.getUTCFullYear()}`
}

/** Nome para mostrar (a planilha pode não ter). */
export function nomeDoContato(c: { nome: string | null }): string {
  return c.nome?.trim() || 'Sem nome'
}
