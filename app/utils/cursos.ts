// Regras e textos de um curso no painel (lista e janela "Visualizar curso").
import { VALOR_MINIMO_ASAAS } from '#shared/utils/cartao'

/** Por que a matrícula marcada como aberta ainda não aparece no site. */
export function pendenciaMatricula(curso: Curso): string {
  if (!curso.matricula_aberta) return ''
  if (curso.valor === null) return 'Falta o valor'
  // Abaixo do mínimo o Asaas não gera Pix nem cartão: o site não abre a matrícula.
  if (Number(curso.valor) < VALOR_MINIMO_ASAAS) return 'Valor abaixo de R$ 5,00: sem Pix e cartão'
  // O site cobra pelo Asaas: o link da InfinitePay é só reserva (opcional).
  return ''
}

/** Matrícula aberta, completa e sem estar oculto: dá para se matricular pelo site. */
export function cursoNoSite(curso: Curso): boolean {
  return !curso.oculto && curso.matricula_aberta && !pendenciaMatricula(curso)
}

export interface DetalheCurso { icone: string, rotulo: string, texto: string }

/** Detalhes da turma com ícone (só o que estiver preenchido). */
export function detalhesDaTurma(curso: Curso): DetalheCurso[] {
  const carga = [curso.carga_horas && `${curso.carga_horas} horas`, curso.encontros && `${curso.encontros} encontros`].filter(Boolean).join(' · ')
  return [
    carga && { icone: 'fa-hourglass-half', rotulo: 'Carga horária', texto: carga },
    curso.inicio && { icone: 'fa-calendar', rotulo: 'Início', texto: `${formatarDia(curso.inicio)} (${formatarDiaSemana(curso.inicio).toLowerCase()})` },
    curso.agenda && { icone: 'fa-calendar-check', rotulo: 'Dias', texto: curso.agenda },
    curso.horario && { icone: 'fa-clock', rotulo: 'Horário', texto: curso.horario },
    curso.professor && { icone: 'fa-chalkboard-user', rotulo: 'Professor', texto: curso.professor },
    curso.nivel && { icone: 'fa-signal', rotulo: 'Nível', texto: curso.nivel }
  ].filter(Boolean) as DetalheCurso[]
}

/** "12h · 4 encontros · início 19/01" (linha curta do cartão). */
export function resumoDaTurma(curso: Curso): string {
  return [
    curso.carga_horas && `${curso.carga_horas}h`,
    curso.encontros && `${curso.encontros} encontros`,
    curso.inicio && `início ${formatarDia(curso.inicio).slice(0, 5)}`,
    curso.horario
  ].filter(Boolean).join(' · ')
}

/** Endereço completo do link de matrícula de um curso (já abre com ele escolhido). */
export function linkDaMatricula(curso: Curso): string {
  return new URL(`/matricula?curso=${curso.id}`, window.location.origin).toString()
}
