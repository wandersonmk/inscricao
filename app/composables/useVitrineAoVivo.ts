import type { RealtimeChannel, SupabaseClient } from '@supabase/supabase-js'

/**
 * Site público em tempo real: quando a equipe muda um curso ou uma palestra
 * no painel (encerra matrículas, oculta, troca valor ou data), o banco manda
 * o aviso "mudou" no canal `academy-vitrine` e a página busca a lista de novo
 * na hora, sem recarregar.
 *
 * O aviso não traz dado nenhum: a lista vem sempre do servidor (/api/cursos e
 * /api/palestras). Chamar uma vez, no layout do site.
 */
const CANAL = 'academy-vitrine'
const ESPERA_MS = 300

export function useVitrineAoVivo() {
  const nuxt = useNuxtApp()
  let cliente: SupabaseClient | null = null
  let canal: RealtimeChannel | null = null
  let espera: ReturnType<typeof setTimeout> | undefined
  let jaConectou = false
  let ativo = false

  /** Busca de novo o que estiver na tela: cursos, palestras e a palestra aberta. */
  function atualizar() {
    clearTimeout(espera)
    espera = setTimeout(() => {
      const palestraAberta = Object.keys(nuxt.payload.data).filter(chave => chave.startsWith('palestra-'))
      void refreshNuxtData(['cursos-publicos', 'palestras-publicas', ...palestraAberta])
    }, ESPERA_MS)
  }

  function aoVoltar() {
    if (!document.hidden) atualizar()
  }

  onMounted(async () => {
    ativo = true
    // Quem volta para a aba vê a lista do momento, mesmo se a conexão caiu.
    document.addEventListener('visibilitychange', aoVoltar)
    try {
      // Carrega depois da página: não pesa na abertura do site.
      const { createClient } = await import('@supabase/supabase-js')
      if (!ativo) return
      const { supabaseUrl, supabaseKey } = useRuntimeConfig().public
      // Cliente só para ouvir o canal, sem login e sem guardar sessão.
      cliente = createClient(supabaseUrl, supabaseKey, {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'agzap-academy-vitrine' }
      })
      canal = cliente.channel(CANAL, { config: { private: true } })
      canal
        .on('broadcast', { event: 'mudou' }, atualizar)
        .subscribe((estado) => {
          if (estado !== 'SUBSCRIBED') return
          // Reconectou: pode ter perdido um aviso enquanto estava fora.
          if (jaConectou) atualizar()
          jaConectou = true
        })
    } catch {
      // Sem tempo real a página continua funcionando com a lista carregada.
    }
  })

  onBeforeUnmount(() => {
    ativo = false
    clearTimeout(espera)
    document.removeEventListener('visibilitychange', aoVoltar)
    if (cliente && canal) void cliente.removeChannel(canal)
    canal = null
    cliente = null
  })
}
