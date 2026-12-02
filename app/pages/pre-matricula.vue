<script setup lang="ts">
// A pré-matrícula só fica aberta quando algum curso aceita pré-matrícula
// (marcado no painel, em Cursos). Sem nenhum, a página avisa e aponta a matrícula.
useHead({ title: 'Pré-matrícula' })

const { data: cursos, error, status, refresh } = await useCursosPublicos()
const comPre = computed(() => cursos.value.filter(curso => curso.aceitaPreMatricula))
const temMatricula = computed(() => cursos.value.some(curso => curso.aceitaMatricula))
const resultado = ref<ResultadoEnvio | null>(null)
</script>

<template>
  <!-- Fundo levemente tingido: os cartões se destacam, como no "Como funciona" do início. -->
  <div class="min-h-full border-t border-slate-900/[0.04] bg-gradient-to-b from-slate-50/60 via-slate-50/80 to-violet-50/50">
    <div class="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-12 lg:py-16">
      <div v-if="resultado" class="mx-auto max-w-xl">
        <InscricaoConfirmacao :resultado="resultado" />
      </div>

      <div v-else-if="error" class="cartao-site mx-auto max-w-xl p-8 text-center">
        <p class="text-sm text-slate-600">Não conseguimos carregar os cursos agora.</p>
        <AppButton class="mt-4" variant="outline" :loading="status === 'pending'" @click="refresh()">
          Tentar de novo
        </AppButton>
      </div>

      <div v-else-if="!comPre.length" class="cartao-site mx-auto max-w-xl p-8 text-center">
        <span class="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-violet-50 text-violet-600 ring-1 ring-inset ring-violet-600/10">
          <i class="fa-regular fa-lightbulb" aria-hidden="true" />
        </span>
        <h1 class="mt-4 font-medium">A pré-matrícula não está aberta no momento.</h1>
        <template v-if="temMatricula">
          <p class="mt-2 text-sm text-slate-500">Já tem turma com matrícula aberta.</p>
          <NuxtLink to="/matricula" class="botao-site group mt-6 h-12 w-full rounded-xl">
            Fazer matrícula
            <i class="fa-solid fa-arrow-right text-sm transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
          </NuxtLink>
        </template>
        <p v-else class="mt-2 text-sm text-slate-500">Volte em breve para ver as próximas turmas.</p>
      </div>

      <div v-else class="grid gap-8 lg:grid-cols-[minmax(0,0.82fr)_minmax(0,1.18fr)] lg:gap-16">
        <aside class="lg:sticky lg:top-28 lg:self-start">
          <div class="flex flex-wrap items-center gap-2">
            <AppSelo tom="marca" forma="pilula" icone="fa-regular fa-lightbulb">Pré-matrícula</AppSelo>
            <AppSelo tom="sucesso" forma="pilula">Sem pagamento agora</AppSelo>
          </div>
          <h1 class="mt-4 text-3xl font-medium tracking-[-0.025em] text-slate-950 sm:text-4xl">Deixe seu interesse</h1>
          <p class="mt-3 text-slate-600">Conte o que você quer aprender. A equipe fala com você pelo WhatsApp.</p>
          <InscricaoProximosPassos tipo="pre_matricula" class="cartao-site mt-8 hidden p-6 lg:block" />
        </aside>

        <div>
          <InscricaoAssistente
            tipo="pre_matricula"
            :cursos="comPre"
            @enviado="resultado = $event"
            @curso-indisponivel="refresh()"
          />
          <InscricaoProximosPassos tipo="pre_matricula" class="cartao-site mt-8 p-6 lg:hidden" />
        </div>
      </div>
    </div>
  </div>
</template>
