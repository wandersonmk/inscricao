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
  { para: '/painel/cursos', rotulo: 'Cursos', icone: 'fa-book-open' }
]

function ativo(para: string) {
  if (para === '/painel') return rota.path === '/painel'
  if (para === '/painel/inscricoes') return rota.path.startsWith('/painel/inscric')
  return rota.path.startsWith(para)
}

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
      <div class="flex h-16 shrink-0 items-center gap-2.5 px-4">
        <NuxtLink to="/painel" class="flex min-w-0 items-center gap-2.5">
          <span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-violet-600 text-white dark:bg-violet-500">
            <i class="fa-solid fa-graduation-cap text-sm" aria-hidden="true" />
          </span>
          <span class="min-w-0">
            <span class="block truncate text-sm font-medium">{{ APP.nome }}</span>
            <span class="block text-[11px] text-muted-foreground">Painel da equipe</span>
          </span>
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

      <nav class="flex-1 space-y-1 overflow-y-auto px-3 py-3">
        <NuxtLink
          v-for="link in links"
          :key="link.para"
          :to="link.para"
          class="flex h-10 items-center gap-3 rounded-lg px-3 text-sm transition-colors"
          :class="ativo(link.para)
            ? 'bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-200'
            : 'text-muted-foreground hover:bg-muted hover:text-foreground'"
          :aria-current="ativo(link.para) ? 'page' : undefined"
        >
          <i class="fa-solid w-4 text-center text-[13px]" :class="link.icone" aria-hidden="true" />
          {{ link.rotulo }}
        </NuxtLink>

        <div class="!my-3 border-t border-border" />

        <a
          href="/"
          target="_blank"
          rel="noopener"
          class="flex h-10 items-center gap-3 rounded-lg px-3 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <i class="fa-solid fa-arrow-up-right-from-square w-4 text-center text-[13px]" aria-hidden="true" />
          Abrir o site de inscrição
        </a>
        <PainelCopiarLink />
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

    <div class="lg:pl-64">
      <!-- Barra de cima (só no celular) -->
      <header class="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-border bg-card/95 px-3 backdrop-blur lg:hidden">
        <button
          type="button"
          class="flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
          aria-label="Abrir menu"
          :aria-expanded="menuAberto"
          @click="menuAberto = true"
        >
          <i class="fa-solid fa-bars" aria-hidden="true" />
        </button>
        <span class="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-600 text-white dark:bg-violet-500">
          <i class="fa-solid fa-graduation-cap text-xs" aria-hidden="true" />
        </span>
        <span class="truncate text-sm font-medium">{{ APP.nome }}</span>
        <span class="ml-auto"><PainelTemaBotao /></span>
      </header>

      <main class="px-3 py-5 sm:px-6 sm:py-6">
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
</style>
