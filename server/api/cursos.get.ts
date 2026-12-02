import type { CursoPublico } from '#shared/types/academy'
import { carregarCursosPublicos } from '../utils/cursos'
// GET /api/cursos: cursos do site público, com os detalhes da turma.
export default defineEventHandler(async (event): Promise<CursoPublico[]> => {
  setHeader(event, 'cache-control', 'no-store')
  return await carregarCursosPublicos()
})
