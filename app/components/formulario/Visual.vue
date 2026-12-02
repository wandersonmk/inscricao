<script setup lang="ts">
// O formulário como a pessoa vê (<FormularioVisual :formulario v-model:respostas
// :erros @enviar @toque />): título, descrição, campos e botão de enviar.
// Usado na página pública /f/<codigo> e na prévia do editor do painel.
// Fica dentro de <FormularioMoldura> (cor de destaque).
type Dados = Pick<FormularioPublico, 'titulo' | 'descricao' | 'campos' | 'aparencia'>

const props = withDefaults(defineProps<{
  formulario: Dados
  erros?: Record<string, string>
  enviando?: boolean
  /** Aviso geral acima do botão (falha no envio, campos a conferir). */
  erroGeral?: string
  /** Prefixo dos ids dos campos (a prévia usa outro). */
  prefixo?: string
  /** h1 na página pública; h2 na prévia do painel. */
  tagTitulo?: 'h1' | 'h2'
}>(), { erros: () => ({}), enviando: false, erroGeral: '', prefixo: 'campo', tagTitulo: 'h1' })

const respostas = defineModel<Record<string, unknown>>('respostas', { required: true })
const emit = defineEmits<{ enviar: [], toque: [] }>()

const textoBotao = computed(() => props.formulario.aparencia.botao || APARENCIA_PADRAO.botao)
const temObrigatorio = computed(() => props.formulario.campos.some(c => c.obrigatorio))

function atualizar(id: string, valor: unknown) {
  respostas.value = { ...respostas.value, [id]: valor }
}

let tocou = false
function aoTocar() {
  if (tocou) return
  tocou = true
  emit('toque')
}

/** Leva o foco (e a tela) para o primeiro campo com erro. */
function focarPrimeiroErro() {
  const campo = props.formulario.campos.find(c => props.erros[c.id])
  if (!campo || !import.meta.client) return
  const bloco = document.getElementById(`${props.prefixo}-${campo.id}-bloco`)
  bloco?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' })
  bloco?.querySelector<HTMLElement>('input, select, textarea')?.focus({ preventScroll: true })
}
defineExpose({ focarPrimeiroErro })
</script>

<template>
  <form novalidate class="text-slate-900" @submit.prevent="emit('enviar')" @focusin="aoTocar" @change="aoTocar">
    <header class="mb-7">
      <component :is="tagTitulo" class="text-[26px] font-semibold leading-tight tracking-tight text-slate-950 sm:text-[30px]">
        {{ formulario.titulo }}
      </component>
      <p v-if="formulario.descricao" class="mt-3 whitespace-pre-line text-[17px] leading-relaxed text-slate-600">{{ formulario.descricao }}</p>
      <p v-if="temObrigatorio" class="mt-4 text-sm text-slate-500">
        Campos com <span class="text-red-600" aria-hidden="true">*</span><span class="sr-only">asterisco</span> são obrigatórios.
      </p>
    </header>

    <div class="space-y-7">
      <FormularioCampo
        v-for="campo in formulario.campos"
        :key="campo.id"
        :campo="campo"
        :prefixo="prefixo"
        :model-value="respostas[campo.id]"
        :erro="erros[campo.id]"
        @update:model-value="atualizar(campo.id, $event)"
      />
    </div>

    <p
      v-if="erroGeral"
      class="mt-7 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[15px] leading-snug text-red-800"
      role="alert"
    >
      <i class="fa-solid fa-circle-exclamation mt-[3px] shrink-0" aria-hidden="true" />
      <span>{{ erroGeral }}</span>
    </p>

    <button
      type="submit"
      class="mt-8 flex h-14 w-full items-center justify-center gap-2.5 rounded-xl bg-[color:var(--cor-forte)] bg-[image:var(--degrade)] px-6 text-lg text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.18),0_10px_24px_-10px_var(--cor)] transition-[filter,transform] hover:brightness-110 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[color:var(--cor-suave)] active:scale-[0.99] disabled:cursor-wait disabled:opacity-80"
      :disabled="enviando"
      :aria-busy="enviando || undefined"
    >
      <span v-if="enviando" class="h-5 w-5 animate-spin rounded-full border-2 border-white border-t-transparent" aria-hidden="true" />
      {{ enviando ? 'Enviando...' : textoBotao }}
      <i v-if="!enviando" class="fa-solid fa-arrow-right text-base" aria-hidden="true" />
    </button>
  </form>
</template>
