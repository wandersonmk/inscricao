// GET /api/cursos: cursos do site público, com os detalhes da turma.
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

export default defineEventHandler(async (event): Promise<CursoPublico[]> => {
  setHeader(event, 'cache-control', 'no-store')
  const linhas = await chamarFuncaoSupabase<LinhaCurso[]>('academy_cursos_site')
  return linhas.map(linha => ({
    id: linha.id,
    nome: linha.nome,
    valor: linha.valor === null ? null : Number(linha.valor),
    aceitaMatricula: linha.aceita_matricula,
    aceitaPreMatricula: linha.aceita_pre_matricula,
    subtitulo: linha.subtitulo,
    cargaHoras: linha.carga_horas,
    encontros: linha.encontros,
    inicio: linha.inicio,
    agenda: linha.agenda,
    horario: linha.horario,
    nivel: linha.nivel,
    professor: linha.professor,
    parcelas: linha.parcelas
  }))
})
