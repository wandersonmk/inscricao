<script setup lang="ts">
useHead({ title: 'Pré-matrícula' })

// Se a lista de cursos falhar, o formulário segue só com "Outro curso".
const { data: cursos, refresh } = await useFetch<CursoPublico[]>('/api/cursos', { default: () => [] })
const resultado = ref<ResultadoEnvio | null>(null)
</script>

<template>
  <div class="mx-auto w-full max-w-xl px-4 py-10 sm:py-14">
    <InscricaoConfirmacao v-if="resultado" :resultado="resultado" />

    <template v-else>
      <p class="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-xs text-primary">
        <i class="fa-solid fa-lightbulb" aria-hidden="true" />
        Pré-matrícula
      </p>
      <h1 class="mt-4 text-2xl font-semibold sm:text-3xl">Qual curso você gostaria de fazer?</h1>
      <p class="mt-3 text-sm leading-relaxed text-muted-foreground">
        Conte o que você quer aprender. Nossa equipe poderá falar com você pelo WhatsApp.
      </p>

      <InscricaoFormulario
        class="mt-8"
        tipo="pre_matricula"
        :cursos="cursos"
        @enviado="resultado = $event"
        @curso-indisponivel="refresh()"
      />
    </template>
  </div>
</template>
