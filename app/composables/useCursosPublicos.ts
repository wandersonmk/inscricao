/**
 * Cursos do site público (GET /api/cursos), com a mesma chave em todo lugar:
 * o cabeçalho e a página dividem uma só busca.
 *
 * const { data: cursos, error, status, refresh } = await useCursosPublicos()
 */
export function useCursosPublicos() {
  return useFetch<CursoPublico[]>('/api/cursos', {
    key: 'cursos-publicos',
    default: () => []
  })
}
