// Tempos de espera dos fluxos de e-mail (guardados em minutos no banco).

export type UnidadeEspera = 'minutos' | 'horas' | 'dias'

export const MINUTOS_POR_UNIDADE: Record<UnidadeEspera, number> = { minutos: 1, horas: 60, dias: 1440 }

/** Minutos na maior unidade que dá número inteiro: 1440 vira 1 dia, 90 vira 90 minutos. */
export function partesDaEspera(minutos: number): { valor: number, unidade: UnidadeEspera } {
  if (minutos > 0 && minutos % 1440 === 0) return { valor: minutos / 1440, unidade: 'dias' }
  if (minutos > 0 && minutos % 60 === 0) return { valor: minutos / 60, unidade: 'horas' }
  return { valor: minutos, unidade: 'minutos' }
}

/** "1 hora", "3 dias", "90 minutos". */
export function esperaPorExtenso(minutos: number): string {
  const { valor, unidade } = partesDaEspera(minutos)
  const nome = valor === 1 ? unidade.slice(0, -1) : unidade
  return `${valor.toLocaleString('pt-BR')} ${nome}`
}

/** Texto do passo no cartão do fluxo: "1 hora depois", "Na hora", "2 dias antes da aula". */
export function quandoSaiOPasso(fluxo: string, passo: number, minutos: number): string {
  if (fluxo === 'boas_vindas' && passo === 2) return `${esperaPorExtenso(minutos)} antes da aula`
  if (minutos === 0) return 'Na hora'
  return `${esperaPorExtenso(minutos)} depois`
}
