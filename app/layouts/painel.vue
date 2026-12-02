<script setup lang="ts">
import { APP } from '~/constants/app'

useHead({ meta: [{ name: 'robots', content: 'noindex, nofollow' }] })

const { membro, sair } = useEquipe()
const rota = useRoute()
const saindo = ref(false)

const links = [
  { para: '/painel', rotulo: 'Inscrições', icone: 'fa-users' },
  { para: '/painel/cursos', rotulo: 'Cursos', icone: 'fa-book-open' }
]

function ativo(para: string) {
  return para === '/painel'
    ? rota.path === '/painel' || rota.path.startsWith('/painel/inscricao')
    : rota.path.startsWith(para)
}

async function aoSair() {
  saindo.value = true
  await sair()
}
</script>

<template>
  <div class="flex min-h-screen flex-col bg-background">
    <header class="sticky top-0 z-30 border-b border-border bg-card/95 backdrop-blur">
      <div class="flex h-14 items-center gap-2 px-3 sm:gap-3 sm:px-6">
        <NuxtLink to="/painel" class="flex items-center gap-2 pr-1">
          <span class="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/15 text-primary">
            <i class="fa-solid fa-graduation-cap text-sm" aria-hidden="true" />
          </span>
          <span class="hidden text-sm font-medium lg:inline">{{ APP.nome }}</span>
        </NuxtLink>

        <nav class="flex items-center gap-1">
          <NuxtLink
            v-for="link in links"
            :key="link.para"
            :to="link.para"
            class="flex h-9 items-center gap-2 rounded-lg px-3 text-sm transition-colors"
            :class="ativo(link.para) ? 'bg-primary/15 text-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground'"
          >
            <i class="fa-solid text-xs" :class="link.icone" aria-hidden="true" />
            {{ link.rotulo }}
          </NuxtLink>
        </nav>

        <div class="ml-auto flex min-w-0 items-center gap-2">
          <span class="hidden truncate text-xs text-muted-foreground md:inline">{{ membro?.email }}</span>
          <AppButton variant="ghost" size="sm" :loading="saindo" aria-label="Sair" @click="aoSair">
            <i v-if="!saindo" class="fa-solid fa-arrow-right-from-bracket" aria-hidden="true" />
            <span class="hidden sm:inline">Sair</span>
          </AppButton>
        </div>
      </div>
    </header>

    <main class="flex-1 px-3 py-5 sm:px-6 sm:py-6">
      <slot />
    </main>
  </div>
</template>
