<script setup lang="ts">
import type { NuxtError } from '#app'

const props = defineProps<{ error: NuxtError }>()

const naoEncontrada = computed(() => props.error.statusCode === 404)

// A página de erro substitui o app.vue inteiro, então o tema vem daqui.
useHead({
  title: () => (naoEncontrada.value ? 'Página não encontrada' : 'Erro'),
  htmlAttrs: { class: 'light' }
})

function voltar() {
  clearError({ redirect: '/' })
}
</script>

<template>
  <div class="flex min-h-screen items-center justify-center bg-background p-4 font-marca">
    <div class="w-full max-w-md text-center">
      <p class="text-7xl font-semibold text-primary">
        {{ props.error.statusCode || 500 }}
      </p>
      <h1 class="mt-4 text-xl font-semibold">
        {{ naoEncontrada ? 'Página não encontrada' : 'Ocorreu um erro' }}
      </h1>
      <p class="mt-2 text-sm text-muted-foreground">
        {{ naoEncontrada ? 'O endereço que você abriu não existe.' : 'Algo deu errado. Tente de novo em instantes.' }}
      </p>
      <AppButton class="mt-8" block @click="voltar">
        Voltar para o início
      </AppButton>
    </div>
  </div>
</template>
