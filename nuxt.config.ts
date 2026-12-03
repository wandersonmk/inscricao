// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: false },
  modules: ['@nuxtjs/tailwindcss'],
  // O módulo procura o CSS em assets/ na raiz; no Nuxt 4 ele fica em app/assets.
  tailwindcss: {
    cssPath: '~/assets/css/tailwind.css'
  },
  // Inter servida pelo próprio site (sem Google Fonts). Só o site público usa
  // (classe font-marca no layout); o navegador só baixa onde aparece.
  css: ['@fontsource-variable/inter/index.css'],
  nitro: {
    // Vercel: a IA (Claude) pode levar alguns segundos; o assistente do site
    // responde aos pedaços (streaming).
    vercel: {
      functions: { maxDuration: 60, supportsResponseStreaming: true }
    }
  },
  routeRules: {
    // Painel da equipe: login guardado no navegador, então sem SSR.
    '/painel': { ssr: false },
    '/painel/**': { ssr: false }
  },
  runtimeConfig: {
    // Só no servidor (nunca vão para o navegador). Na Vercel:
    // NUXT_ASAAS_API_KEY, NUXT_ASAAS_API_URL, NUXT_ASAAS_WEBHOOK_TOKEN e
    // NUXT_ACADEMY_SEGREDO. Sem a chave (ou sem o segredo), a matrícula segue
    // com o link de pagamento e a chave Pix do curso.
    asaasApiKey: '',
    asaasApiUrl: 'https://api.asaas.com/v3',
    asaasWebhookToken: '',
    academySegredo: '',
    // Envio de WhatsApp pela API do Agzap (Prospecção): token da instância
    // (NUXT_AGZAP_TOKEN). Sem ele, o botão "Enviar mensagem" avisa que falta configurar.
    agzapToken: '',
    agzapApiUrl: 'https://app.agzap.com.br',
    // E-mail marketing pela Brevo: chave da API (NUXT_BREVO_API_KEY), só no
    // servidor. Sem ela, a página do painel mostra o que falta configurar.
    brevoApiKey: '',
    brevoApiUrl: 'https://api.brevo.com/v3',
    // Quem assina os e-mails (remetente do domínio autenticado na Brevo) e
    // para onde vão as respostas (caixa que a equipe já usa).
    emailRemetente: 'contato@agzapacademy.com.br',
    emailRemetenteNome: 'Agzap Academy',
    emailResposta: 'contato@agzap.com.br',
    // Endereço do site nos links dos e-mails enviados sozinhos (fluxos).
    siteUrl: 'https://inscricao.agzapacademy.com.br',
    // Máximo de e-mails por dia somando fluxos e campanhas (NUXT_EMAIL_LIMITE_DIARIO).
    // O plano gratuito da Brevo envia 300 por dia; fica uma folga para os fluxos.
    emailLimiteDiario: 250,
    public: {
      // Supabase do Agzap (tabelas academy_*). A chave publicável é pública
      // por natureza (vai para o navegador); o acesso é travado por RLS.
      supabaseUrl: 'https://qiqfbfbgxychkqgmkdmb.supabase.co',
      supabaseKey: 'sb_publishable_LQr3VSygvrY_HvpJcG85BQ_pl3y_VIV'
    }
  },
  app: {
    head: {
      // A classe do tema (dark/light) é do app.vue: público sempre claro,
      // painel conforme a escolha da equipe.
      htmlAttrs: { lang: 'pt-BR' },
      script: [
        {
          // Roda antes de pintar a página: o painel (que não tem SSR) já abre
          // no tema salvo, sem piscar. Mesma chave de useTemaPainel.ts.
          innerHTML: "(function(){var c=document.documentElement.classList,p=location.pathname,escuro=false;try{escuro=(p==='/painel'||p.indexOf('/painel/')===0)&&localStorage.getItem('academy-painel-tema')!=='claro'}catch(e){}c.add(escuro?'dark':'light');c.remove(escuro?'light':'dark')})()"
        },
        {
          // Abrir ou recarregar o site começa sempre no topo: tira o "#seção"
          // do endereço antes do navegador pular para ela e não restaura a
          // rolagem antiga. Junto com app/router.options.ts.
          innerHTML: "(function(){try{if('scrollRestoration' in history)history.scrollRestoration='manual';if(location.hash)history.replaceState(history.state,'',location.pathname+location.search)}catch(e){}})()"
        }
      ],
      link: [
        { rel: 'icon', type: 'image/x-icon', href: '/favicon.ico' },
        { rel: 'apple-touch-icon', href: '/marca/apple-touch-icon.png' },
        {
          rel: 'stylesheet',
          href: 'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css',
          crossorigin: 'anonymous'
        }
      ]
    }
  }
})
