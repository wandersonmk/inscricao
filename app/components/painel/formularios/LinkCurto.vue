<script lang="ts">
/**
 * Endereço do site onde os formulários abrem. No painel no ar
 * (painel.<domínio>) troca para inscricao.<domínio>; no teste usa o mesmo.
 */
export function origemDosFormularios(): string {
  return import.meta.client ? window.location.origin.replace('//painel.', '//inscricao.') : ''
}
</script>

<script setup lang="ts">
// Link curto do formulário (<PainelFormulariosLinkCurto :codigo />): o
// endereço (abre em outra aba), botão de copiar e, opcional, o de abrir.
const props = withDefaults(defineProps<{
  codigo: string
  /** Esconde o texto do link (só os botões). */
  soBotoes?: boolean
  /** Desligado: o link aparece riscado (não abre para o público). */
  ativo?: boolean
  /** Início do caminho: "f" (formulários) ou "p" (palestras). */
  rota?: 'f' | 'p'
}>(), { soBotoes: false, ativo: true, rota: 'f' })

const link = computed(() => `${origemDosFormularios()}/${props.rota}/${props.codigo}`)
const textoLink = computed(() => link.value.replace(/^https?:\/\//, ''))

const { copiar: copiarTexto } = useCopiar()
const estado = ref<'parado' | 'copiado' | 'erro'>('parado')
let espera: ReturnType<typeof setTimeout> | undefined

async function copiar() {
  estado.value = (await copiarTexto(link.value)) ? 'copiado' : 'erro'
  clearTimeout(espera)
  espera = setTimeout(() => { estado.value = 'parado' }, 2200)
}
onBeforeUnmount(() => clearTimeout(espera))

const rotuloCopiar = computed(() => ({ parado: 'Copiar link', copiado: 'Link copiado!', erro: 'Não deu para copiar' }[estado.value]))
</script>

<template>
  <div class="flex min-w-0 items-center gap-1">
    <a
      v-if="!soBotoes"
      :href="link"
      target="_blank"
      rel="noopener"
      class="min-w-0 truncate rounded text-sm text-violet-700 underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 dark:text-violet-300"
      :class="{ 'text-muted-foreground line-through decoration-muted-foreground/60 dark:text-muted-foreground': !ativo }"
      :title="ativo ? `Abrir ${textoLink} (outra aba)` : `${rota === 'p' ? 'Palestra desligada' : 'Formulário desligado'}: o link não abre para o público`"
      @click.stop
    >{{ textoLink }}</a>
    <button
      type="button"
      class="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
      :class="estado === 'copiado'
        ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
        : estado === 'erro' ? 'bg-rose-500/10 text-rose-700 dark:text-rose-300' : 'text-muted-foreground hover:bg-muted hover:text-foreground'"
      :aria-label="rotuloCopiar"
      :title="rotuloCopiar"
      @click.stop="copiar"
    >
      <i class="text-[12px]" :class="estado === 'copiado' ? 'fa-solid fa-check' : estado === 'erro' ? 'fa-solid fa-triangle-exclamation' : 'fa-regular fa-copy'" aria-hidden="true" />
      <span v-if="estado !== 'parado'" aria-hidden="true">{{ estado === 'copiado' ? 'Copiado' : 'Erro' }}</span>
    </button>
    <span class="sr-only" aria-live="polite">{{ estado === 'copiado' ? 'Link copiado' : estado === 'erro' ? 'Não foi possível copiar o link' : '' }}</span>
  </div>
</template>
