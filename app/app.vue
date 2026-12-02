<script setup lang="ts">
import { APP } from '~/constants/app'

// Título da aba: "Inscrição · Academy". Página sem título mostra só o nome.
useHead({
  titleTemplate: (titulo) => (titulo ? `${titulo} · ${APP.nome}` : APP.nome)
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
