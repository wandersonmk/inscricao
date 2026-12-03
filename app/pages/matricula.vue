<script setup lang="ts">
// Matrícula no formato de checkout, com o formulário em primeiro lugar e
// visível sem rolar. Computador: formulário à esquerda e um resumo menor do
// curso ao lado. Celular: uma linha com curso e valor em cima (abre os
// detalhes ao tocar), o formulário e, por último, "o que acontece depois".
// Curso com grade em PDF: bloco "Grade do curso" com o botão de baixar (no
// celular, logo abaixo da linha do curso; no computador, abaixo do resumo).
useHead({ title: 'Matrícula' })

const rota = useRoute()
const { data: cursos, error, status, refresh } = await useCursosPublicos()
const abertos = computed(() => cursos.value.filter(curso => curso.aceitaMatricula))
const temPre = computed(() => cursos.value.some(curso => curso.aceitaPreMatricula))
/** /matricula?curso=... (botões da página inicial). */
const cursoDoLink = typeof rota.query.curso === 'string' ? rota.query.curso : null
const resultado = ref<ResultadoEnvio | null>(null)

// Mesmo curso que o formulário marca de início: o do link ou o único aberto.
const cursoAtual = ref<CursoPublico | null>(
  abertos.value.find(c => c.id === cursoDoLink) ?? (abertos.value.length === 1 ? abertos.value[0]! : null)
)
</script>

<template>
  <!-- Fundo com luzes de cor passando atrás dos cartões (InscricaoFundo). -->
  <div class="relative isolate min-h-full border-t border-slate-900/[0.04]">
    <InscricaoFundo />
    <div class="mx-auto w-full max-w-5xl px-4 pb-10 pt-4 sm:px-6 sm:pt-6 lg:pb-14 lg:pt-8">
      <div v-if="resultado" class="mx-auto max-w-[620px]">
        <InscricaoConfirmacao :resultado="resultado" :parcelas="cursoAtual?.parcelas" :curso="cursoAtual" />
      </div>

      <!-- Não carregou a lista de cursos -->
      <div v-else-if="error" class="cartao-site mx-auto max-w-xl p-8 text-center">
        <p class="text-[15px] text-slate-700">Não conseguimos carregar os cursos agora.</p>
        <AppButton class="mt-4" variant="outline" :loading="status === 'pending'" @click="refresh()">
          Tentar de novo
        </AppButton>
      </div>

      <!-- Nenhum curso com matrícula aberta -->
      <div v-else-if="!abertos.length" class="cartao-site mx-auto max-w-xl p-8 text-center">
        <span class="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-violet-50 text-violet-600 ring-1 ring-inset ring-violet-600/10">
          <i class="fa-regular fa-calendar" aria-hidden="true" />
        </span>
        <p class="mt-4 font-medium text-slate-950">No momento não há turmas com matrícula aberta.</p>
        <template v-if="temPre">
          <p class="mt-2 text-[15px] text-slate-700">Faça uma pré-matrícula e conte qual curso você quer fazer.</p>
          <NuxtLink to="/pre-matricula" class="botao-site mt-6 h-12 w-full rounded-xl">Fazer pré-matrícula</NuxtLink>
        </template>
        <p v-else class="mt-2 text-[15px] text-slate-700">Volte em breve para ver as próximas turmas.</p>
      </div>

      <template v-else>
        <div class="mb-4 sm:mb-5">
          <h1 class="text-2xl font-medium leading-tight tracking-[-0.02em] text-slate-950 sm:text-[28px]">Faça sua matrícula</h1>
          <p class="mt-1 hidden text-[15px] text-slate-600 sm:block">Leva uns 2 minutos. No final, você paga com Pix ou cartão.</p>
        </div>

        <div class="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start lg:gap-8 xl:grid-cols-[minmax(0,1fr)_380px]">
          <div class="min-w-0">
            <!-- Celular: curso e valor numa linha só -->
            <InscricaoResumo modo="linha" :curso="cursoAtual" class="mb-3 lg:hidden" />
            <InscricaoGradeCurso modo="linha" :curso="cursoAtual" class="mb-3 lg:hidden" />
            <InscricaoAssistente
              tipo="matricula"
              :cursos="abertos"
              :curso-inicial="cursoDoLink"
              @curso="cursoAtual = $event"
              @enviado="resultado = $event"
              @curso-indisponivel="refresh()"
            />
          </div>

          <aside class="space-y-3 lg:sticky lg:top-24" aria-label="Resumo da matrícula">
            <InscricaoResumo :curso="cursoAtual" class="hidden lg:block" />
            <InscricaoGradeCurso :curso="cursoAtual" class="hidden lg:block" />
            <InscricaoProximosPassos class="cartao-site cartao-tinta p-4" />
            <p v-if="temPre" class="px-1 text-center text-sm leading-snug text-slate-700 lg:text-left">
              Não encontrou o curso que procura?
              <NuxtLink to="/pre-matricula" class="text-violet-700 underline underline-offset-4 hover:text-violet-800">Faça uma pré-matrícula</NuxtLink>
            </p>
          </aside>
        </div>
      </template>
    </div>
  </div>
</template>
