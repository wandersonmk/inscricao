<script setup lang="ts">
// "Resumo da IA" do formulário (aba Métricas): o que a IA leu nos números e
// nas respostas dos últimos 90 dias (resumo, destaques e recomendações).
// Fica salvo no formulário; o botão gera de novo.
const props = defineProps<{
  formularioId: string
  insights: InsightsFormulario | null
  em: string | null
}>()
const emit = defineEmits<{ gerado: [valor: { insights: InsightsFormulario, em: string }] }>()

const { enviar } = useApiPainel()
const gerando = ref(false)
const erro = ref('')

async function gerar() {
  gerando.value = true
  erro.value = ''
  try {
    const r = await enviar<{ insights: InsightsFormulario, em: string }>('/api/ia/insights', { formulario: props.formularioId })
    emit('gerado', r)
  } catch (e) {
    erro.value = mensagemDoErro(e, 'Não foi possível gerar o resumo agora. Tente de novo.')
  } finally {
    gerando.value = false
  }
}
</script>

<template>
  <section class="cartao-painel overflow-hidden" aria-labelledby="titulo-resumo-ia">
    <header class="flex flex-wrap items-start justify-between gap-3 border-b border-border px-4 py-3 sm:px-5">
      <div class="flex min-w-0 items-start gap-3">
        <span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-fuchsia-600 text-white shadow-[0_6px_14px_-8px_rgb(124_58_237/0.9)]">
          <i class="fa-solid fa-wand-magic-sparkles text-[13px]" aria-hidden="true" />
        </span>
        <div class="min-w-0">
          <h2 id="titulo-resumo-ia" class="text-[15px] font-medium">Resumo da IA</h2>
          <p class="mt-0.5 text-xs text-muted-foreground">
            Leitura das respostas e dos números dos últimos 90 dias.
            <template v-if="em"> Gerado em {{ formatarDataHora(em) }}.</template>
          </p>
        </div>
      </div>
      <AppButton :variant="insights ? 'outline' : 'primary'" size="sm" :loading="gerando" @click="gerar">
        <i v-if="!gerando" class="fa-solid text-xs" :class="insights ? 'fa-rotate' : 'fa-wand-magic-sparkles'" aria-hidden="true" />
        {{ insights ? 'Gerar de novo' : 'Gerar resumo' }}
      </AppButton>
    </header>

    <div class="p-4 sm:p-5">
      <p v-if="erro" class="mb-4 flex items-start gap-2 rounded-lg bg-rose-500/10 px-3 py-2 text-sm text-rose-800 dark:text-rose-200" role="alert">
        <i class="fa-solid fa-triangle-exclamation mt-0.5 text-xs" aria-hidden="true" />
        {{ erro }}
      </p>

      <div v-if="gerando && !insights" class="grid gap-4 lg:grid-cols-3">
        <div v-for="n in 3" :key="n" class="h-28 rounded-xl bg-muted motion-safe:animate-pulse" />
      </div>

      <p v-else-if="!insights" class="text-sm text-muted-foreground">
        A IA lê as respostas (e as análises de cada lead) e escreve quem são os interessados, o que mais querem e o que a equipe pode fazer.
        Para um resultado melhor, use antes "Analisar com IA" na aba Respostas.
      </p>

      <div v-else class="grid gap-5 lg:grid-cols-3" :class="{ 'opacity-60': gerando }" :aria-busy="gerando || undefined">
        <div>
          <h3 class="text-xs uppercase tracking-wider text-muted-foreground">Resumo</h3>
          <p class="mt-2 whitespace-pre-line text-sm leading-relaxed">{{ insights.resumo }}</p>
        </div>
        <div>
          <h3 class="text-xs uppercase tracking-wider text-muted-foreground">Destaques</h3>
          <ul class="mt-2 space-y-2 text-sm">
            <li v-for="(d, i) in insights.destaques" :key="i" class="flex items-start gap-2">
              <i class="fa-solid fa-circle-check mt-1 text-[11px] text-violet-600 dark:text-violet-300" aria-hidden="true" />
              <span>{{ d }}</span>
            </li>
          </ul>
        </div>
        <div>
          <h3 class="text-xs uppercase tracking-wider text-muted-foreground">Recomendações</h3>
          <ol class="mt-2 space-y-2 text-sm">
            <li v-for="(r, i) in insights.recomendacoes" :key="i" class="flex items-start gap-2">
              <span class="mt-px flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-violet-500/10 text-[11px] tabular-nums text-violet-700 dark:text-violet-300">{{ i + 1 }}</span>
              <span>{{ r }}</span>
            </li>
          </ol>
        </div>
      </div>
    </div>
  </section>
</template>
