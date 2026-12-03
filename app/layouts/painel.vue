<script setup lang="ts">
import { APP } from '~/constants/app'

useHead({ meta: [{ name: 'robots', content: 'noindex, nofollow' }] })

const { membro, sair } = useEquipe()
const { tema } = useTemaPainel()
const rota = useRoute()
const saindo = ref(false)
const menuAberto = ref(false)

const links = [
  { para: '/painel', rotulo: 'Dashboard', icone: 'fa-chart-line' },
  { para: '/painel/inscricoes', rotulo: 'Inscrições', icone: 'fa-users' },
  { para: '/painel/turmas', rotulo: 'Turmas', icone: 'fa-chalkboard-user' },
  { para: '/painel/cursos', rotulo: 'Cursos', icone: 'fa-book-open' },
  { para: '/painel/palestras', rotulo: 'Palestras', icone: 'fa-microphone-lines' },
  { para: '/painel/verificar', rotulo: 'Verificar ingresso', icone: 'fa-qrcode' },
  { para: '/painel/formularios', rotulo: 'Formulários', icone: 'fa-clipboard-list' },
  { para: '/painel/leads', rotulo: 'Leads', icone: 'fa-address-book' },
  { para: '/painel/prospeccao', rotulo: 'Prospecção', icone: 'fa-bullseye' },
  { para: '/painel/email-marketing', rotulo: 'E-mail marketing', icone: 'fa-envelope-open-text' },
  { para: '/painel/assistente', rotulo: 'Assistente', icone: 'fa-comments' }
]

// Follow-up da Prospecção: o mesmo número do sininho (amarelos + vermelhos)
// no selo do menu. Atualiza a cada 5 minutos enquanto o painel está aberto.
const followUp = useFollowUp()
followUp.acompanhar()
// Inscrições: matrículas aguardando pagamento há mais de 1 dia (selo vermelho).
const parados = usePagamentosParados()
parados.acompanhar()
/** Fica separado, no fim do menu. */
const linkConfiguracoes = { para: '/painel/configuracoes', rotulo: 'Configurações', icone: 'fa-gear' }

function ativo(para: string) {
  if (para === '/painel') return rota.path === '/painel'
  if (para === '/painel/inscricoes') return rota.path.startsWith('/painel/inscric')
  return rota.path.startsWith(para)
}

/** Onde a pessoa está, para o cabeçalho (computador). */
const secao = computed(() => {
  const link = [...links, linkConfiguracoes].find(l => ativo(l.para))
  if (!link) return null
  const sub = rota.path.startsWith('/painel/inscricao/')
    ? 'Ficha da inscrição'
    : /^\/painel\/formularios\/.+/.test(rota.path)
      ? 'Formulário'
      : /^\/painel\/palestras\/.+/.test(rota.path) ? 'Palestra' : null
  return { ...link, sub }
})

// Celular: fecha o menu ao trocar de página ou com Esc.
watch(() => rota.fullPath, () => { menuAberto.value = false })
function aoTeclar(e: KeyboardEvent) {
  if (e.key === 'Escape') menuAberto.value = false
}
onMounted(() => window.addEventListener('keydown', aoTeclar))
onBeforeUnmount(() => window.removeEventListener('keydown', aoTeclar))

async function aoSair() {
  saindo.value = true
  await sair()
}
</script>

<template>
  <div class="min-h-screen bg-background">
    <!-- Fundo escuro atrás do menu (celular) -->
    <Transition name="fundo">
      <div v-if="menuAberto" class="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm lg:hidden" aria-hidden="true" @click="menuAberto = false" />
    </Transition>

    <!-- Menu lateral -->
    <aside
      class="fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-border bg-card transition-[transform,visibility] duration-200 ease-out lg:visible lg:translate-x-0 lg:shadow-none"
      :class="menuAberto ? 'visible translate-x-0 shadow-2xl' : 'invisible -translate-x-full'"
      aria-label="Menu do painel"
    >
      <div class="flex h-14 shrink-0 items-center gap-2.5 border-b border-border px-4 lg:h-16">
        <!-- Logo: cores originais no claro; branca no escuro (as letras são escuras). -->
        <NuxtLink to="/painel" class="flex min-w-0 items-center rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50" :aria-label="`${APP.nome}: início do painel`">
          <img
            src="/marca/logo-login.webp"
            :alt="APP.nome"
            width="400"
            height="170"
            decoding="async"
            draggable="false"
            class="block h-10 w-auto select-none dark:brightness-0 dark:invert"
          >
        </NuxtLink>
        <button
          type="button"
          class="ml-auto flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground lg:hidden"
          aria-label="Fechar menu"
          @click="menuAberto = false"
        >
          <i class="fa-solid fa-xmark" aria-hidden="true" />
        </button>
      </div>

      <nav class="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        <p class="px-3 pb-2 text-[11px] uppercase tracking-wider text-muted-foreground/80">Menu</p>
        <NuxtLink
          v-for="link in links"
          :key="link.para"
          :to="link.para"
          class="group flex h-10 items-center gap-3 rounded-lg px-3 text-sm transition-colors"
          :class="ativo(link.para)
            ? 'bg-gradient-to-r from-violet-500/[0.14] to-fuchsia-500/[0.06] text-violet-700 ring-1 ring-inset ring-violet-500/15 dark:from-violet-500/25 dark:to-fuchsia-500/10 dark:text-violet-100 dark:ring-violet-400/20'
            : 'text-muted-foreground hover:bg-muted hover:text-foreground'"
          :aria-current="ativo(link.para) ? 'page' : undefined"
        >
          <i
            class="fa-solid w-4 text-center text-[13px]"
            :class="[link.icone, ativo(link.para) ? 'text-violet-600 dark:text-violet-300' : '']"
            aria-hidden="true"
          />
          {{ link.rotulo }}
          <!-- Prospecção: contatos que pedem atenção (selo vermelho, some no zero). -->
          <template v-if="link.para === '/painel/prospeccao' && followUp.total.value > 0">
            <span
              class="ml-auto inline-flex h-5 min-w-[1.25rem] items-center justify-center rounded-full bg-red-600 px-1.5 text-[11px] font-medium leading-none text-white tabular-nums"
              aria-hidden="true"
            >{{ contadorCurto(followUp.total.value) }}</span>
            <span class="sr-only">({{ textoContatosParaLigar(followUp.total.value) }})</span>
          </template>
          <!-- Inscrições: quem chegou ao pagamento e não pagou há mais de 1 dia. -->
          <template v-if="link.para === '/painel/inscricoes' && parados.total.value > 0">
            <span
              class="ml-auto inline-flex h-5 min-w-[1.25rem] items-center justify-center rounded-full bg-red-600 px-1.5 text-[11px] font-medium leading-none text-white tabular-nums"
              aria-hidden="true"
            >{{ contadorCurto(parados.total.value) }}</span>
            <span class="sr-only">({{ parados.total.value }} aguardando pagamento há mais de 1 dia)</span>
          </template>
        </NuxtLink>

        <p class="px-3 pb-2 pt-5 text-[11px] uppercase tracking-wider text-muted-foreground/80">Sistema</p>
        <NuxtLink
          :to="linkConfiguracoes.para"
          class="group flex h-10 items-center gap-3 rounded-lg px-3 text-sm transition-colors"
          :class="ativo(linkConfiguracoes.para)
            ? 'bg-gradient-to-r from-violet-500/[0.14] to-fuchsia-500/[0.06] text-violet-700 ring-1 ring-inset ring-violet-500/15 dark:from-violet-500/25 dark:to-fuchsia-500/10 dark:text-violet-100 dark:ring-violet-400/20'
            : 'text-muted-foreground hover:bg-muted hover:text-foreground'"
          :aria-current="ativo(linkConfiguracoes.para) ? 'page' : undefined"
        >
          <i
            class="fa-solid w-4 text-center text-[13px]"
            :class="[linkConfiguracoes.icone, ativo(linkConfiguracoes.para) ? 'text-violet-600 dark:text-violet-300' : '']"
            aria-hidden="true"
          />
          {{ linkConfiguracoes.rotulo }}
        </NuxtLink>
      </nav>

      <div class="shrink-0 space-y-1 border-t border-border p-3">
        <div class="flex h-10 items-center justify-between gap-2 pl-3">
          <span class="text-sm text-muted-foreground">{{ tema === 'escuro' ? 'Tema escuro' : 'Tema claro' }}</span>
          <PainelTemaBotao />
        </div>
        <div class="flex items-center gap-2 rounded-lg bg-muted/60 p-2 pl-3">
          <span class="min-w-0 flex-1 truncate text-xs text-muted-foreground" :title="membro?.email">{{ membro?.email }}</span>
          <AppButton variant="ghost" size="sm" :loading="saindo" aria-label="Sair" title="Sair" @click="aoSair">
            <i v-if="!saindo" class="fa-solid fa-arrow-right-from-bracket" aria-hidden="true" />
          </AppButton>
        </div>
      </div>
    </aside>

    <div class="relative lg:pl-64">
      <!-- Luz em degradê no topo (só enfeite) -->
      <div class="luz pointer-events-none absolute inset-x-0 top-0 h-[28rem]" aria-hidden="true" />

      <!-- Cabeçalho: onde estou + abrir e copiar o link do site -->
      <header class="sticky top-0 z-30 border-b border-border/80 bg-background/70 backdrop-blur-xl">
        <div class="flex h-14 items-center gap-2 px-3 sm:px-6 lg:h-16">
          <button
            type="button"
            class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground lg:hidden"
            aria-label="Abrir menu"
            :aria-expanded="menuAberto"
            @click="menuAberto = true"
          >
            <i class="fa-solid fa-bars" aria-hidden="true" />
          </button>
          <NuxtLink to="/painel" class="flex min-w-0 items-center lg:hidden" :aria-label="`${APP.nome}: início do painel`">
            <img
              src="/marca/logo-login.webp"
              :alt="APP.nome"
              width="400"
              height="170"
              decoding="async"
              draggable="false"
              class="block h-8 w-auto select-none dark:brightness-0 dark:invert"
            >
          </NuxtLink>

          <!-- Computador: onde estou -->
          <nav v-if="secao" aria-label="Onde você está" class="hidden min-w-0 items-center gap-2.5 text-sm lg:flex">
            <span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-muted text-violet-600 dark:text-violet-300">
              <i class="fa-solid text-[13px]" :class="secao.icone" aria-hidden="true" />
            </span>
            <NuxtLink v-if="secao.sub" :to="secao.para" class="text-muted-foreground transition-colors hover:text-foreground">{{ secao.rotulo }}</NuxtLink>
            <span v-else aria-current="page">{{ secao.rotulo }}</span>
            <template v-if="secao.sub">
              <i class="fa-solid fa-chevron-right text-[9px] text-muted-foreground/70" aria-hidden="true" />
              <span class="truncate" aria-current="page">{{ secao.sub }}</span>
            </template>
          </nav>

          <div class="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2">
            <!-- Follow-up da Prospecção (contatos para ligar): também no celular. -->
            <PainelProspeccaoSino />
            <!-- Verificar ingresso (QR Code): sempre à mão, também no celular. A área de toque passa de 44px. -->
            <NuxtLink
              to="/painel/verificar"
              class="relative inline-flex h-9 w-9 items-center justify-center gap-2 rounded-lg border text-sm font-normal shadow-sm transition-colors after:absolute after:-inset-1 after:content-[''] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 xl:w-auto xl:px-3.5"
              :class="ativo('/painel/verificar')
                ? 'border-violet-400 bg-violet-100 text-violet-800 dark:border-violet-400/50 dark:bg-violet-500/25 dark:text-violet-50'
                : 'border-violet-300/70 bg-violet-50 text-violet-800 hover:border-violet-400 hover:bg-violet-100 dark:border-violet-500/40 dark:bg-violet-500/10 dark:text-violet-100 dark:hover:bg-violet-500/20'"
              aria-label="Verificar ingresso (QR Code)"
              title="Verificar ingresso (QR Code)"
              :aria-current="ativo('/painel/verificar') ? 'page' : undefined"
            >
              <i class="fa-solid fa-qrcode text-[15px] text-violet-600 dark:text-violet-300" aria-hidden="true" />
              <span class="hidden xl:inline" aria-hidden="true">Verificar ingresso</span>
            </NuxtLink>
            <a
              href="/"
              target="_blank"
              rel="noopener"
              class="inline-flex h-9 w-9 items-center justify-center gap-2 rounded-lg border border-border bg-card/80 text-sm font-normal text-foreground shadow-sm transition-colors hover:border-violet-300 hover:bg-violet-50 hover:text-violet-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 dark:hover:border-violet-500/40 dark:hover:bg-violet-500/10 dark:hover:text-violet-100 sm:w-auto sm:px-3.5"
              aria-label="Abrir o site de inscrição (abre em outra aba)"
              title="Abrir o site de inscrição"
            >
              <i class="fa-solid fa-arrow-up-right-from-square text-[13px] text-violet-600 dark:text-violet-300" aria-hidden="true" />
              <span class="hidden sm:inline lg:hidden" aria-hidden="true">Abrir o site</span>
              <span class="hidden lg:inline" aria-hidden="true">Abrir o site de inscrição</span>
            </a>
            <PainelCopiarLink />
            <span class="lg:hidden"><PainelTemaBotao /></span>
          </div>
        </div>
      </header>

      <main class="relative px-3 py-5 sm:px-6 sm:py-6">
        <slot />
      </main>
    </div>
  </div>
</template>

<style scoped>
.fundo-enter-active,
.fundo-leave-active {
  transition: opacity 0.2s ease;
}
.fundo-enter-from,
.fundo-leave-to {
  opacity: 0;
}

/* Luz violeta e fúcsia atrás do topo das páginas (claro e escuro). */
.luz {
  background:
    radial-gradient(46rem 18rem at 78% -4rem, rgb(139 92 246 / 0.13), transparent 70%),
    radial-gradient(34rem 16rem at 8% -6rem, rgb(217 70 239 / 0.08), transparent 70%);
}
</style>
