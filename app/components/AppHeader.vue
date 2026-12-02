<script setup lang="ts">
import { APP } from '~/constants/app'

// Início: atalhos da página e o botão de matrícula (só com turma aberta).
// Nas outras páginas: volta para o início.
const rota = useRoute()
const noInicio = computed(() => rota.path === '/')

const { data: cursos } = await useCursosPublicos()
const abertos = computed(() => cursos.value.filter(c => c.aceitaMatricula))
const linkMatricula = computed(() => (abertos.value.length === 1 ? `/matricula?curso=${abertos.value[0]!.id}` : '/matricula'))
</script>

<template>
  <header class="sticky top-0 z-30 border-b border-slate-900/[0.06] bg-white/80 backdrop-blur-lg backdrop-saturate-150">
    <div class="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-4 px-4 sm:h-[72px] sm:px-6">
      <NuxtLink to="/" class="block h-10 shrink-0 transition-opacity hover:opacity-80 sm:h-12" :aria-label="`${APP.nome}, página inicial`">
        <AppLogo class="block h-full" />
      </NuxtLink>

      <!-- Os atalhos descem devagar até a seção (plugins/rolagem-suave). -->
      <nav v-if="noInicio" class="flex items-center gap-1 text-sm text-slate-600" aria-label="Atalhos">
        <a href="#" class="atalho hidden md:block">Início</a>
        <a href="#como-funciona" class="atalho hidden md:block">Como funciona</a>
        <a href="#local" class="atalho hidden md:block">Local das aulas</a>
        <a href="#duvidas" class="atalho hidden md:block">Dúvidas</a>
        <NuxtLink
          v-if="abertos.length"
          :to="linkMatricula"
          class="ml-2 inline-flex h-9 items-center gap-1.5 rounded-full bg-slate-900 px-4 text-sm text-white transition-[background-color,transform] duration-200 ease-out hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2 motion-safe:active:scale-[0.97]"
        >
          Matricular-se
          <i class="fa-solid fa-chevron-right text-[10px]" aria-hidden="true" />
        </NuxtLink>
      </nav>

      <NuxtLink
        v-else
        to="/"
        class="group inline-flex items-center gap-2 rounded-md px-2 py-2 text-sm text-slate-600 transition-colors hover:text-slate-900"
      >
        <i class="fa-solid fa-arrow-left text-xs transition-transform group-hover:-translate-x-0.5" aria-hidden="true" />
        <span>Voltar<span class="hidden sm:inline"> ao início</span></span>
      </NuxtLink>
    </div>
  </header>
</template>

<style scoped>
.atalho {
  @apply rounded-md px-3 py-2 transition-[color,background-color] duration-200 hover:bg-slate-900/[0.04] hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500;
}
</style>
