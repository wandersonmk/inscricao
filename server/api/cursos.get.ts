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
  // O máximo de parcelas (com juros do aluno) vem de outra função; se ela
  // falhar, o site mostra só as parcelas sem juros.
  const [linhas, cartao] = await Promise.all([
    chamarFuncaoSupabase<LinhaCurso[]>('academy_cursos_site'),
    chamarFuncaoSupabase<{ id: string, parcelas_max: number | null }[]>('academy_cursos_cartao').catch((falha) => {
      console.error('[api/cursos] não leu o máximo de parcelas:', erroDoSupabase(falha) ?? falha)
      return []
    })
  ])
  const maximo = new Map(cartao.map(c => [c.id, c.parcelas_max]))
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
    parcelas: linha.parcelas,
    parcelasMax: maximo.get(linha.id) ?? null
  }))
})
