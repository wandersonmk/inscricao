<script setup lang="ts">
import { APP } from '~/constants/app'

// Título da aba: "Inscrição · Academy". Página sem título mostra só o nome.
useHead({
  titleTemplate: (titulo) => (titulo ? `${titulo} · ${APP.nome}` : APP.nome)
})

// Tema: o site público é sempre claro (o logo tem letras escuras); o painel
// segue a escolha da equipe (sol/lua no menu). O script do <head> em
// nuxt.config.ts faz o mesmo antes de a página aparecer, para não piscar.
const rota = useRoute()
const { tema } = useTemaPainel()
const escuro = computed(() => {
  const noPainel = rota.path === '/painel' || rota.path.startsWith('/painel/')
  return noPainel && tema.value === 'escuro'
})

useHead({
  htmlAttrs: { class: computed(() => (escuro.value ? 'dark' : 'light')) },
  meta: [{ key: 'theme-color', name: 'theme-color', content: computed(() => (escuro.value ? '#12101a' : '#ffffff')) }]
})
</script>

<template>
  <div>
    <NuxtRouteAnnouncer />
    <NuxtLayout>
      <NuxtPage />
    </NuxtLayout>
  </div>
</template>
