// Páginas do painel: só a equipe logada. Quem não está logado vai para o login
// e volta para a página pedida depois de entrar.
export default defineNuxtRouteMiddleware(async (to) => {
  if (import.meta.server) return
  const membro = await useEquipe().carregar()
  if (!membro) {
    return navigateTo({ path: '/painel/login', query: to.fullPath === '/painel' ? {} : { voltar: to.fullPath } })
  }
})
