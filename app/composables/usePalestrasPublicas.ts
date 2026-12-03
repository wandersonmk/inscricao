/**
 * Palestras do site público (GET /api/palestras), com a mesma chave em todo
 * lugar: o cabeçalho (link "Palestras") e o início dividem uma só busca.
 *
 * const { data: palestras } = await usePalestrasPublicas()
 */
export function usePalestrasPublicas() {
  return useFetch<PalestraVitrine[]>('/api/palestras', {
    key: 'palestras-publicas',
    default: () => []
  })
}
