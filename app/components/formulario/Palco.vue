<script setup lang="ts">
import { APP } from '~/constants/app'

// Moldura da página do formulário (<FormularioPalco :cor :cor2>): cores de
// destaque (a 2ª faz o degradê), fundo animado, logo pequeno no alto e o
// conteúdo no meio da tela. Com `contido`, cabe numa caixa (prévia do painel).
withDefaults(defineProps<{
  cor?: string | null
  cor2?: string | null
  contido?: boolean
}>(), { cor: null, cor2: null, contido: false })
</script>

<template>
  <FormularioMoldura :cor="cor" :cor2="cor2" class="relative isolate text-slate-900" :class="contido ? 'overflow-hidden' : ''">
    <FormularioFundo :contido="contido" />
    <div class="relative flex flex-col" :class="contido ? 'min-h-[36rem]' : 'min-h-dvh'">
      <header class="flex justify-center px-4" :class="contido ? 'pt-4' : 'pt-5 sm:pt-7'">
        <img
          src="/marca/logo-login.webp"
          :alt="contido ? '' : APP.nome"
          width="400"
          height="170"
          decoding="async"
          draggable="false"
          class="block w-auto select-none"
          :class="contido ? 'h-7' : 'h-9 sm:h-10'"
        >
      </header>
      <!-- No celular, o cartão fica mais para cima: com o teclado aberto, o
           botão de continuar continua à vista. -->
      <main class="flex flex-1 justify-center" :class="contido ? 'items-center px-3 py-4' : 'items-start px-4 pb-8 pt-4 sm:items-center sm:py-10'">
        <!-- Celular: a largura da tela; computador: um pouco mais largo. -->
        <div class="w-full" :class="contido ? '' : 'max-w-[640px] lg:max-w-[760px]'">
          <slot />
        </div>
      </main>
      <footer v-if="$slots.rodape" class="px-4 pb-5 text-center text-xs text-slate-500">
        <slot name="rodape" />
      </footer>
    </div>
  </FormularioMoldura>
</template>
