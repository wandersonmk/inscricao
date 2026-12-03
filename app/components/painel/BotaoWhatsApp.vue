<script setup lang="ts">
/**
 * Botão verde do WhatsApp. Abre a janela de mensagem (<PainelEnviarWhatsApp>):
 * envia pelo Agzap, com o texto pronto quando vier `texto`, e tem "Conversar
 * no WhatsApp" como segunda opção. Com `direto`, só abre a conversa (nova aba).
 * Sem `rotulo`, só o ícone.
 */
const props = defineProps<{
  numero: string
  nome?: string
  rotulo?: string
  texto?: string
  /** Mensagem pronta oferecida como atalho (a janela abre em branco). */
  sugestao?: string
  rotuloSugestao?: string
  direto?: boolean
  /** Contato da Prospecção: o envio entra no histórico dele. */
  prospeccao?: { contatoId: string, atendenteId?: string | null }
}>()
const emit = defineEmits<{ enviada: [texto: string] }>()
defineOptions({ inheritAttrs: false })

const aberto = ref(false)
/** A janela só é montada depois do primeiro clique (listas longas). */
const montada = ref(false)
function abrir() {
  montada.value = true
  aberto.value = true
}

const primeiro = computed(() => props.nome?.split(' ')[0] ?? '')
const titulo = computed(() => props.direto
  ? (primeiro.value ? `Chamar ${primeiro.value} no WhatsApp` : 'Chamar no WhatsApp')
  : (primeiro.value ? `Enviar mensagem para ${primeiro.value}` : 'Enviar mensagem no WhatsApp'))
const CLASSE = 'inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-green-600 text-white transition-colors hover:bg-green-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-500 focus-visible:ring-offset-2 focus-visible:ring-offset-background'
</script>

<template>
  <a
    v-if="direto"
    v-bind="$attrs"
    :href="linkWhatsApp(numero, texto)"
    target="_blank"
    rel="noopener"
    :title="titulo"
    :aria-label="rotulo ? undefined : titulo"
    :class="[CLASSE, rotulo ? 'h-9 px-3 text-sm' : 'h-9 w-9']"
    @click.stop
  >
    <i class="fa-brands fa-whatsapp text-base" aria-hidden="true" />
    <span v-if="rotulo">{{ rotulo }}</span>
  </a>
  <button
    v-else
    v-bind="$attrs"
    type="button"
    aria-haspopup="dialog"
    :title="titulo"
    :aria-label="rotulo ? undefined : titulo"
    :class="[CLASSE, rotulo ? 'h-9 px-3 text-sm' : 'h-9 w-9']"
    @click.stop="abrir"
  >
    <i class="fa-brands fa-whatsapp text-base" aria-hidden="true" />
    <span v-if="rotulo">{{ rotulo }}</span>
  </button>
  <PainelEnviarWhatsApp
    v-if="montada && !direto"
    v-model="aberto"
    :numero="numero"
    :nome="nome"
    :texto="texto"
    :sugestao="sugestao"
    :rotulo-sugestao="rotuloSugestao"
    :prospeccao="prospeccao"
    @enviada="emit('enviada', $event)"
  />
</template>
