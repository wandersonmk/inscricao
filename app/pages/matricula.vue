<script setup lang="ts">
useHead({ title: 'Matrícula' })

const { data: cursos, error, status, refresh } = await useFetch<CursoPublico[]>('/api/cursos', { default: () => [] })
const abertos = computed(() => cursos.value.filter(curso => curso.aceitaMatricula))
const resultado = ref<ResultadoEnvio | null>(null)
</script>

<template>
  <div class="mx-auto w-full max-w-xl px-4 py-10 sm:py-14">
    <InscricaoConfirmacao v-if="resultado" :resultado="resultado" />

    <template v-else>
      <p class="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-xs text-primary">
        <i class="fa-solid fa-user-graduate" aria-hidden="true" />
        Matrícula
      </p>
      <h1 class="mt-4 text-2xl font-semibold sm:text-3xl">Faça sua matrícula</h1>
      <p class="mt-3 text-sm leading-relaxed text-muted-foreground">
        Escolha o curso, confira o valor e preencha seus dados. Na próxima etapa você poderá pagar via Pix ou cartão de crédito.
      </p>

      <!-- Não carregou a lista de cursos -->
      <div v-if="error" class="mt-8 rounded-2xl border border-border bg-card p-6 text-center">
        <p class="text-sm text-muted-foreground">Não conseguimos carregar os cursos agora.</p>
        <AppButton class="mt-4" variant="outline" :loading="status === 'pending'" @click="refresh()">
          Tentar de novo
        </AppButton>
      </div>

      <!-- Nenhum curso com matrícula aberta -->
      <div v-else-if="!abertos.length" class="mt-8 rounded-2xl border border-border bg-card p-6 text-center">
        <span class="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-primary/15 text-primary">
          <i class="fa-solid fa-calendar-xmark" aria-hidden="true" />
        </span>
        <p class="mt-4 font-medium">No momento não há turmas com matrícula aberta.</p>
        <p class="mt-2 text-sm text-muted-foreground">
          Faça uma pré-matrícula e conte qual curso você quer fazer.
        </p>
        <AppButton to="/pre-matricula" size="lg" block class="mt-6">
          Fazer pré-matrícula
        </AppButton>
      </div>

      <InscricaoFormulario
        v-else
        class="mt-8"
        tipo="matricula"
        :cursos="abertos"
        @enviado="resultado = $event"
        @curso-indisponivel="refresh()"
      />
    </template>
  </div>
</template>
