<script setup lang="ts">
/** Abre a conversa com a pessoa no WhatsApp (nova aba). Sem `rotulo`, só o ícone. */
const props = defineProps<{
  numero: string
  nome?: string
  rotulo?: string
  texto?: string
}>()

const titulo = computed(() => (props.nome ? `Chamar ${props.nome.split(' ')[0]} no WhatsApp` : 'Chamar no WhatsApp'))
</script>

<template>
  <a
    :href="linkWhatsApp(numero, texto)"
    target="_blank"
    rel="noopener"
    :title="titulo"
    :aria-label="rotulo ? undefined : titulo"
    class="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-green-600 text-white transition-colors hover:bg-green-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-500 focus-visible:ring-offset-2 focus-visible:ring-offset-background"
    :class="rotulo ? 'h-9 px-3 text-sm' : 'h-9 w-9'"
    @click.stop
  >
    <i class="fa-brands fa-whatsapp text-base" aria-hidden="true" />
    <span v-if="rotulo">{{ rotulo }}</span>
  </a>
</template>
