import type { CursoPublico } from '#shared/types/academy'
import { VALOR_MINIMO_ASAAS } from '#shared/utils/cartao'
import { chamarFuncaoSupabase, erroDoSupabase } from './supabase'

/** Cursos do site público, com os detalhes da turma, parcelas e vagas (site e assistente). */
interface LinhaCurso {
  id: string
  nome: string
  valor: number | string | null
  aceita_matricula: boolean
  aceita_pre_matricula: boolean
  subtitulo: string | null
  carga_horas: number | null
  encontros: number | null
  inicio: string | null
  agenda: string | null
  horario: string | null
  nivel: string | null
  professor: string | null
  parcelas: number | null
}

export async function carregarCursosPublicos(): Promise<CursoPublico[]> {
  // O máximo de parcelas (com juros do aluno) vem de outra função; se ela
  // falhar, o site mostra só as parcelas sem juros.
  // Vagas: idem; se falhar, o site segue sem mostrar vagas (e sem fechar a turma).
  const [linhas, cartao, vagas] = await Promise.all([
    chamarFuncaoSupabase<LinhaCurso[]>('academy_cursos_site'),
    chamarFuncaoSupabase<{ id: string, parcelas_max: number | null }[]>('academy_cursos_cartao').catch((falha) => {
      console.error('[api/cursos] não leu o máximo de parcelas:', erroDoSupabase(falha) ?? falha)
      return []
    }),
    chamarFuncaoSupabase<{ id: string, vagas: number | null, restantes: number | null }[]>('academy_cursos_vagas').catch((falha) => {
      console.error('[api/cursos] não leu as vagas:', erroDoSupabase(falha) ?? falha)
      return []
    })
  ])
  const maximo = new Map(cartao.map(c => [c.id, c.parcelas_max]))
  const vagasDe = new Map(vagas.map(v => [v.id, v]))
  return linhas.map((linha) => {
    const vaga = vagasDe.get(linha.id)
    const restantes = vaga?.vagas == null ? null : (vaga.restantes ?? 0)
    const valor = linha.valor === null ? null : Number(linha.valor)
    return {
      id: linha.id,
      nome: linha.nome,
      valor,
      // Turma lotada não aceita matrícula nova (a pré-matrícula continua).
      // Valor abaixo do mínimo do Asaas também não: não daria para pagar.
      aceitaMatricula: linha.aceita_matricula && restantes !== 0 && valor !== null && valor >= VALOR_MINIMO_ASAAS,
      aceitaPreMatricula: linha.aceita_pre_matricula,
      subtitulo: linha.subtitulo,
      cargaHoras: linha.carga_horas,
      encontros: linha.encontros,
      inicio: linha.inicio,
      agenda: linha.agenda,
      horario: linha.horario,
      nivel: linha.nivel,
      professor: linha.professor,
      parcelas: linha.parcelas,
      parcelasMax: maximo.get(linha.id) ?? null,
      vagas: vaga?.vagas ?? null,
      vagasRestantes: restantes
    }
  })
}
