// Conta as visitas às páginas públicas (o painel da equipe não entra).
// O banco ignora a mesma página do mesmo visitante por 30 min; aqui também
// só manda uma vez por página em cada visita.
export default defineNuxtPlugin((nuxtApp) => {
  const enviadas = new Set<string>()

  function contar(caminho: string) {
    if (caminho === '/painel' || caminho.startsWith('/painel/') || enviadas.has(caminho)) return
    enviadas.add(caminho)
    registrarEvento('visita', caminho)
  }

  const router = useRouter()
  nuxtApp.hook('app:mounted', () => contar(router.currentRoute.value.path))
  router.afterEach((para, _de, falha) => {
    if (!falha) contar(para.path)
  })
})
