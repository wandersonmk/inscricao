// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: true },
  modules: ['@nuxtjs/tailwindcss'],
  // O módulo procura o CSS em assets/ na raiz; no Nuxt 4 ele fica em app/assets.
  tailwindcss: {
    cssPath: '~/assets/css/tailwind.css'
  },
  routeRules: {
    // Painel da equipe: login guardado no navegador, então sem SSR.
    '/painel': { ssr: false },
    '/painel/**': { ssr: false }
  },
  runtimeConfig: {
    public: {
      // Supabase do Agzap (tabelas academy_*). A chave publicável é pública
      // por natureza (vai para o navegador); o acesso é travado por RLS.
      supabaseUrl: 'https://qiqfbfbgxychkqgmkdmb.supabase.co',
      supabaseKey: 'sb_publishable_LQr3VSygvrY_HvpJcG85BQ_pl3y_VIV'
    }
  },
  app: {
    head: {
      // Tema escuro fixo, igual às telas públicas do Agzap. A classe vai no
      // <html> já no servidor, então a página não pisca clara ao carregar.
      htmlAttrs: { lang: 'pt-BR', class: 'dark' },
      meta: [{ name: 'theme-color', content: '#12101a' }],
      link: [
        { rel: 'icon', type: 'image/x-icon', href: '/favicon.ico' },
        {
          rel: 'stylesheet',
          href: 'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css',
          crossorigin: 'anonymous'
        }
      ]
    }
  }
})
