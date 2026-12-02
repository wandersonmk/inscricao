<script setup lang="ts">
import { APP } from '~/constants/app'

// Os links que a escola compartilha são /pre-matricula e /matricula.
// Esta página só aponta para os dois.
const caminhos = [
  {
    para: '/pre-matricula',
    icone: 'fa-lightbulb',
    titulo: 'Ainda estou escolhendo',
    texto: 'Conte qual curso você gostaria de fazer. A equipe pode falar com você pelo WhatsApp.',
    acao: 'Fazer pré-matrícula'
  },
  {
    para: '/matricula',
    icone: 'fa-user-graduate',
    titulo: 'Já escolhi minha turma',
    texto: 'Escolha o curso, confira o valor, preencha seus dados e siga para o pagamento.',
    acao: 'Fazer matrícula'
  }
]
</script>

<template>
  <div class="mx-auto w-full max-w-4xl px-4 py-14 sm:px-6 sm:py-20">
    <div class="text-center">
      <h1 class="text-3xl font-semibold tracking-tight sm:text-4xl">{{ APP.nome }}</h1>
      <p class="mx-auto mt-3 max-w-lg text-sm text-muted-foreground sm:text-base">
        Escolha como você quer começar.
      </p>
    </div>

    <div class="mt-10 grid gap-4 sm:grid-cols-2">
      <NuxtLink
        v-for="caminho in caminhos"
        :key="caminho.para"
        :to="caminho.para"
        class="group flex flex-col rounded-2xl border border-border bg-card p-6 transition-colors hover:border-primary/50"
      >
        <span class="flex h-11 w-11 items-center justify-center rounded-lg bg-primary/15 text-primary">
          <i class="fa-solid" :class="caminho.icone" aria-hidden="true" />
        </span>
        <h2 class="mt-5 text-lg font-medium">{{ caminho.titulo }}</h2>
        <p class="mt-2 flex-1 text-sm text-muted-foreground">{{ caminho.texto }}</p>
        <span class="mt-6 inline-flex items-center gap-2 text-sm text-primary">
          {{ caminho.acao }}
          <i class="fa-solid fa-arrow-right text-xs transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
        </span>
      </NuxtLink>
    </div>
  </div>
</template>
