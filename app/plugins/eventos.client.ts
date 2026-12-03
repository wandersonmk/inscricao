// Conta as visitas às páginas públicas do site de inscrição. Ficam de fora:
// o painel da equipe, os formulários (/f/…, contados à parte em
// academy_formulario_eventos), o link de pagamento (/pagar/…, de quem já se
// matriculou) e as palestras (/p/…, contadas pelas inscrições no painel
// Palestras). O banco ignora a mesma página do mesmo visitante por 30 min;
// aqui também só manda uma vez por página em cada visita.
const FORA_DA_CONTAGEM = ['/painel', '/f/', '/pagar/', '/p/']

export default defineNuxtPlugin((nuxtApp) => {
  const enviadas = new Set<string>()

  function contar(caminho: string) {
    if (FORA_DA_CONTAGEM.some(p => caminho === p || caminho.startsWith(p.endsWith('/') ? p : `${p}/`)) || enviadas.has(caminho)) return
    enviadas.add(caminho)
    registrarEvento('visita', caminho)
  }

  const router = useRouter()
  nuxtApp.hook('app:mounted', () => contar(router.currentRoute.value.path))
  router.afterEach((para, _de, falha) => {
    if (!falha) contar(para.path)
  })
})
