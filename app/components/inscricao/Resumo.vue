<script setup lang="ts">
// Resumo da matrícula (<InscricaoResumo :curso modo />), como o "resumo do
// pedido" de um checkout.
// - cartao: ao lado do formulário, no computador. Sem curso escolhido ainda,
//   mostra um aviso no lugar.
// - linha: em cima do formulário, no celular. Uma linha só (nome e valor) que
//   abre os detalhes ao tocar. Sem curso escolhido, não aparece.
const props = withDefaults(defineProps<{
  curso: CursoPublico | null
  modo?: 'cartao' | 'linha'
}>(), { modo: 'cartao' })

const aberto = ref(false)
const idDetalhes = useId()
const parcelas = computed(() => (props.curso ? textoParcelas(props.curso) : ''))
</script>

<template>
  <!-- Celular: linha compacta que abre os detalhes -->
  <div v-if="props.modo === 'linha' && props.curso" class="cartao-site cartao-tinta overflow-hidden">
    <button
      type="button"
      class="flex min-h-[56px] w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-violet-500"
      :aria-expanded="aberto"
      :aria-controls="idDetalhes"
      @click="aberto = !aberto"
    >
      <span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-violet-50 text-violet-700 ring-1 ring-inset ring-violet-600/15" aria-hidden="true">
        <i class="fa-solid fa-graduation-cap text-[13px]" />
      </span>
      <span class="min-w-0 flex-1">
        <span class="block break-words text-[15px] font-medium leading-snug text-slate-950">{{ props.curso.nome }}</span>
        <span class="flex items-center gap-1.5 text-[13px] text-violet-700">
          {{ aberto ? 'Esconder detalhes' : 'Ver detalhes do curso' }}
          <i class="fa-solid fa-chevron-down text-[9px] transition-transform duration-200" :class="{ 'rotate-180': aberto }" aria-hidden="true" />
        </span>
      </span>
      <span v-if="props.curso.valor !== null" class="shrink-0 text-lg font-medium tracking-tight text-slate-950 tabular-nums">{{ formatarMoeda(props.curso.valor) }}</span>
    </button>

    <div v-show="aberto" :id="idDetalhes" class="space-y-3 border-t border-slate-900/[0.07] px-4 py-3.5">
      <p v-if="props.curso.subtitulo" class="text-sm leading-snug text-slate-700">{{ props.curso.subtitulo }}</p>
      <InscricaoCursoDetalhes :curso="props.curso" variante="lista" />
      <p v-if="parcelas" class="text-sm leading-snug text-slate-800">
        Pague com Pix ou no cartão, <span class="text-violet-700">em até {{ parcelas }}</span>.
      </p>
      <AppPagamentos />
    </div>
  </div>

  <!-- Computador: cartão ao lado do formulário -->
  <div v-else-if="props.modo === 'cartao'" class="cartao-site cartao-tinta overflow-hidden">
    <Transition name="troca" mode="out-in">
      <div v-if="props.curso" :key="props.curso.id">
        <div class="px-4 pb-3 pt-4">
          <p class="text-[13px] text-slate-600">Seu curso</p>
          <p class="mt-0.5 break-words text-[15px] font-medium leading-snug text-slate-950">{{ props.curso.nome }}</p>
          <p v-if="props.curso.subtitulo" class="mt-0.5 text-[13px] leading-snug text-slate-600">{{ props.curso.subtitulo }}</p>
        </div>
        <InscricaoCursoDetalhes :curso="props.curso" variante="lista" class="border-t border-slate-900/[0.07] px-4 py-3" />
        <div v-if="props.curso.valor !== null" class="border-t border-dashed border-violet-200/70 bg-violet-50/40 px-4 py-3">
          <p class="flex items-baseline justify-between gap-4">
            <span class="text-sm text-slate-700">Total</span>
            <span class="text-xl font-medium tracking-tight text-slate-950 tabular-nums">{{ formatarMoeda(props.curso.valor) }}</span>
          </p>
          <p v-if="parcelas" class="text-right text-[13px] text-violet-700">ou até {{ parcelas }}</p>
        </div>
        <div class="flex flex-wrap items-center justify-between gap-2 border-t border-slate-900/[0.07] px-4 py-2.5">
          <AppPagamentos />
          <span class="flex items-center gap-1.5 text-xs text-slate-600">
            <i class="fa-solid fa-lock text-[10px]" aria-hidden="true" /> Asaas
          </span>
        </div>
      </div>

      <div v-else key="vazio" class="flex items-center gap-3 p-4">
        <span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-violet-600 to-fuchsia-500 text-white shadow-[0_6px_14px_-4px_rgb(124_58_237/0.55)]" aria-hidden="true">
          <i class="fa-solid fa-graduation-cap text-[13px]" />
        </span>
        <p class="text-sm leading-snug text-slate-700">Escolha o curso no primeiro passo para ver o valor aqui.</p>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.troca-enter-active,
.troca-leave-active {
  transition: opacity 0.2s ease;
}
.troca-enter-from,
.troca-leave-to {
  opacity: 0;
}
</style>
