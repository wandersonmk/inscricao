<script setup lang="ts">
// Tela depois de salvar (<InscricaoConfirmacao />).
// Pré-matrícula: encerra aqui. Matrícula: mostra curso, valor e o pagamento.
const props = defineProps<{ resultado: ResultadoEnvio }>()

const matricula = computed(() => props.resultado.tipo === 'matricula')
</script>

<template>
  <div class="flex flex-col items-center text-center">
    <template v-if="!matricula">
      <span class="flex h-16 w-16 items-center justify-center rounded-full bg-green-500/15 text-2xl text-green-400">
        <i class="fa-solid fa-check" aria-hidden="true" />
      </span>
      <h1 class="mt-6 text-2xl font-semibold">Pré-matrícula recebida!</h1>
      <p class="mt-3 max-w-md text-sm text-muted-foreground">
        Nossa equipe poderá falar com você pelo WhatsApp.
      </p>
      <div class="mt-8 w-full rounded-2xl border border-border bg-card px-5 py-4 text-left">
        <p class="text-xs text-muted-foreground">Curso de interesse</p>
        <p class="mt-1 break-words">{{ props.resultado.cursoNome || props.resultado.cursoSugerido }}</p>
      </div>
    </template>

    <template v-else>
      <span class="flex h-16 w-16 items-center justify-center rounded-full bg-amber-500/15 text-2xl text-amber-300">
        <i class="fa-solid fa-hourglass-half" aria-hidden="true" />
      </span>
      <h1 class="mt-6 text-2xl font-semibold">Dados recebidos</h1>
      <p class="mt-3 max-w-md text-base text-muted-foreground">
        Falta o pagamento para confirmar sua matrícula.
      </p>

      <div class="mt-8 w-full divide-y divide-border rounded-2xl border border-border bg-card text-left">
        <div class="px-5 py-4">
          <p class="text-xs text-muted-foreground">Curso</p>
          <p class="mt-1 break-words">{{ props.resultado.cursoNome }}</p>
        </div>
        <div class="flex items-center justify-between gap-4 px-5 py-4">
          <p class="text-sm text-muted-foreground">Valor</p>
          <p class="text-xl font-medium">{{ formatarMoeda(props.resultado.valor) }}</p>
        </div>
      </div>

      <AppButton
        v-if="props.resultado.linkPagamento"
        :to="props.resultado.linkPagamento"
        target="_blank"
        rel="noopener"
        size="lg"
        block
        class="mt-6"
      >
        <i class="fa-solid fa-credit-card" aria-hidden="true" />
        Pagar via Pix ou cartão de crédito
      </AppButton>
      <p class="mt-4 text-xs text-muted-foreground">
        O pagamento abre em outra aba. Depois de pagar, a equipe confere e confirma sua matrícula.
      </p>
    </template>
  </div>
</template>
