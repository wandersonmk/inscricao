// Vagas de uma turma no site: quantas restam e em que situação está.
// Cada pagamento confirmado ocupa uma vaga. Sem limite de vagas: null.

/** Até quantas vagas restantes a turma aparece como "últimas vagas". */
export const POUCAS_VAGAS = 5

export interface SituacaoVagas {
  tipo: 'livre' | 'poucas' | 'lotada'
  total: number
  restantes: number
  ocupadas: number
  /** Ex.: "Restam 8 vagas", "Últimas 3 vagas", "Última vaga", "Turma esgotada". */
  texto: string
}

export function situacaoVagas(curso: { vagas: number | null, vagasRestantes: number | null }): SituacaoVagas | null {
  if (curso.vagas === null || curso.vagas <= 0) return null
  const total = curso.vagas
  const restantes = Math.max(0, Math.min(total, curso.vagasRestantes ?? total))
  const ocupadas = total - restantes
  if (restantes === 0) return { tipo: 'lotada', total, restantes, ocupadas, texto: 'Turma esgotada' }
  if (restantes === 1) return { tipo: 'poucas', total, restantes, ocupadas, texto: 'Última vaga' }
  if (restantes <= POUCAS_VAGAS) return { tipo: 'poucas', total, restantes, ocupadas, texto: `Últimas ${restantes} vagas` }
  return { tipo: 'livre', total, restantes, ocupadas, texto: `Restam ${restantes} vagas` }
}

/** Turma com limite de vagas e todas preenchidas. */
export function turmaLotada(curso: { vagas: number | null, vagasRestantes: number | null }): boolean {
  return situacaoVagas(curso)?.tipo === 'lotada'
}
