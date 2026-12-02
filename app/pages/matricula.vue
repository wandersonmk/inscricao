<script setup lang="ts">
// Matrícula no formato de checkout (referência: Stripe Checkout): resumo do
// curso de um lado e o formulário em etapas do outro. No celular, o resumo
// fica em cima e "o que acontece depois" embaixo.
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
  <!-- Fundo levemente tingido: os cartões se destacam, como no "Como funciona" do início. -->
  <div class="min-h-full border-t border-slate-900/[0.04] bg-gradient-to-b from-slate-50/60 via-slate-50/80 to-violet-50/50">
    <div class="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-12 lg:py-16">
      <div v-if="resultado" class="mx-auto max-w-xl">
        <InscricaoConfirmacao :resultado="resultado" :parcelas="cursoAtual?.parcelas" :curso="cursoAtual" />
      </div>

      <!-- Não carregou a lista de cursos -->
      <div v-else-if="error" class="cartao-site mx-auto max-w-xl p-8 text-center">
        <p class="text-sm text-slate-600">Não conseguimos carregar os cursos agora.</p>
        <AppButton class="mt-4" variant="outline" :loading="status === 'pending'" @click="refresh()">
          Tentar de novo
        </AppButton>
      </div>

      <!-- Nenhum curso com matrícula aberta -->
      <div v-else-if="!abertos.length" class="cartao-site mx-auto max-w-xl p-8 text-center">
        <span class="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-violet-50 text-violet-600 ring-1 ring-inset ring-violet-600/10">
          <i class="fa-regular fa-calendar" aria-hidden="true" />
        </span>
        <p class="mt-4 font-medium">No momento não há turmas com matrícula aberta.</p>
        <template v-if="temPre">
          <p class="mt-2 text-sm text-slate-500">Faça uma pré-matrícula e conte qual curso você quer fazer.</p>
          <NuxtLink to="/pre-matricula" class="botao-site mt-6 h-12 w-full rounded-xl">Fazer pré-matrícula</NuxtLink>
        </template>
        <p v-else class="mt-2 text-sm text-slate-500">Volte em breve para ver as próximas turmas.</p>
      </div>

      <div v-else class="grid gap-8 lg:grid-cols-[minmax(0,0.82fr)_minmax(0,1.18fr)] lg:gap-16">
        <aside class="lg:sticky lg:top-28 lg:self-start">
          <AppSelo tom="marca" forma="pilula" icone="fa-solid fa-graduation-cap">Matrícula</AppSelo>
          <h1 class="mt-4 text-3xl font-medium tracking-[-0.025em] text-slate-950 sm:text-4xl">Faça sua matrícula</h1>
          <p class="mt-3 text-slate-600">Leva uns 2 minutos. No final, você paga com Pix ou cartão.</p>
          <InscricaoResumo :curso="cursoAtual" class="mt-6" />
          <InscricaoProximosPassos class="cartao-site mt-8 hidden p-6 lg:block" />
        </aside>

        <div>
          <InscricaoAssistente
            tipo="matricula"
            :cursos="abertos"
            :curso-inicial="cursoDoLink"
            @curso="cursoAtual = $event"
            @enviado="resultado = $event"
            @curso-indisponivel="refresh()"
          />
          <p v-if="temPre" class="mt-6 text-center text-sm text-slate-500">
            Não encontrou o curso que procura?
            <NuxtLink to="/pre-matricula" class="text-violet-700 underline-offset-2 hover:underline">Faça uma pré-matrícula</NuxtLink>
          </p>
          <InscricaoProximosPassos class="cartao-site mt-8 p-6 lg:hidden" />
        </div>
      </div>
    </div>
  </div>
</template>
