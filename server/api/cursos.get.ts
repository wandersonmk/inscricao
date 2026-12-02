// GET /api/cursos: cursos dos formulários públicos.
interface LinhaCurso {
  id: string
  nome: string
  valor: number | null
  aceita_matricula: boolean
  aceita_pre_matricula: boolean
}

export default defineEventHandler(async (event): Promise<CursoPublico[]> => {
  setHeader(event, 'cache-control', 'no-store')
  const linhas = await chamarFuncaoSupabase<LinhaCurso[]>('academy_cursos_publicos')
  return linhas.map(linha => ({
    id: linha.id,
    nome: linha.nome,
    valor: linha.valor === null ? null : Number(linha.valor),
    aceitaMatricula: linha.aceita_matricula,
    aceitaPreMatricula: linha.aceita_pre_matricula
  }))
})
