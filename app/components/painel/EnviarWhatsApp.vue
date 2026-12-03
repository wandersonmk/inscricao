<script setup lang="ts">
// Mensagem de WhatsApp para uma pessoa (<PainelEnviarWhatsApp v-model :numero
// :nome :texto />): a equipe confere ou escreve o texto e envia pelo Agzap
// (POST /api/whatsapp/enviar). "Conversar no WhatsApp" abre a conversa no
// WhatsApp de quem está usando, para quando o envio der problema.
// Com `prospeccao`, envia pela rota da Prospecção (grava no histórico do contato).
const aberto = defineModel<boolean>({ default: false })
const props = defineProps<{
  numero: string
  nome?: string
  /** Mensagem pronta (a pessoa pode ajustar antes de enviar). */
  texto?: string
  prospeccao?: { contatoId: string, atendenteId?: string | null }
}>()
const emit = defineEmits<{ enviada: [texto: string] }>()

const { enviar } = useApiPainel()
const mensagem = ref('')
const enviando = ref(false)
const erro = ref('')
/** Texto que já foi enviado (evita mandar a mesma mensagem duas vezes sem querer). */
const enviado = ref<string | null>(null)
const campo = ref<HTMLTextAreaElement | null>(null)
const idCampo = useId()

const primeiroNome = computed(() => props.nome?.trim().split(/\s+/)[0] ?? '')
const titulo = computed(() => (primeiroNome.value ? `Mensagem para ${primeiroNome.value}` : 'Mensagem de WhatsApp'))
const jaEnviada = computed(() => enviado.value !== null && enviado.value === mensagem.value.trim())

watch(aberto, (agora) => {
  if (!agora) return
  mensagem.value = props.texto ?? ''
  erro.value = ''
  enviado.value = null
  if (!props.texto) void nextTick(() => campo.value?.focus())
}, { immediate: true })

// Esc fecha só esta janela (ela pode estar por cima de outro modal).
function aoTeclar(e: KeyboardEvent) {
  if (e.key !== 'Escape' || !aberto.value) return
  e.stopPropagation()
  if (!enviando.value) aberto.value = false
}
onMounted(() => window.addEventListener('keydown', aoTeclar, true))
onBeforeUnmount(() => window.removeEventListener('keydown', aoTeclar, true))

async function enviarMensagem() {
  const texto = mensagem.value.trim()
  if (!texto || enviando.value || jaEnviada.value) return
  enviando.value = true
  erro.value = ''
  try {
    if (props.prospeccao) {
      await enviar('/api/prospeccao/enviar-mensagem', { contatoId: props.prospeccao.contatoId, texto, atendenteId: props.prospeccao.atendenteId ?? null })
    } else {
      await enviar('/api/whatsapp/enviar', { numero: props.numero, texto })
    }
    enviado.value = texto
    emit('enviada', texto)
  } catch (e) {
    erro.value = mensagemDoErro(e, 'Não foi possível enviar. Tente de novo.')
  } finally {
    enviando.value = false
  }
}
</script>

<template>
  <AppModal v-model="aberto" :titulo="titulo" largura="lg" :travado="enviando">
    <div class="space-y-3">
      <p class="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
        <i class="fa-brands fa-whatsapp text-green-600" aria-hidden="true" />
        <span>Vai para <span class="tabular-nums text-foreground">{{ formatarTelefone(props.numero) }}</span>, pelo WhatsApp do Agzap.</span>
      </p>
      <div>
        <label :for="idCampo" class="sr-only">Mensagem</label>
        <textarea
          :id="idCampo"
          ref="campo"
          v-model="mensagem"
          rows="12"
          maxlength="1500"
          placeholder="Escreva a mensagem..."
          class="w-full rounded-lg border border-border bg-secondary px-3 py-2.5 text-sm leading-relaxed placeholder:text-muted-foreground/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
        />
        <p class="mt-1 flex justify-between gap-3 text-[11px] text-muted-foreground">
          <span>*texto* entre asteriscos sai em negrito no WhatsApp.</span>
          <span class="tabular-nums">{{ mensagem.length }}/1500</span>
        </p>
      </div>
      <p v-if="erro" role="alert" class="rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-700 dark:text-red-300">
        {{ erro }} Se continuar, use “Conversar no WhatsApp”.
      </p>
      <p v-else-if="jaEnviada" role="status" class="flex items-center gap-2 rounded-lg bg-emerald-500/10 px-3 py-2 text-sm text-emerald-800 dark:text-emerald-200">
        <i class="fa-solid fa-check text-xs" aria-hidden="true" /> Mensagem enviada.
      </p>
    </div>

    <template #rodape>
      <a
        :href="linkWhatsApp(props.numero, mensagem.trim() || undefined)"
        target="_blank"
        rel="noopener"
        class="mr-auto inline-flex h-10 items-center gap-2 rounded-lg border border-green-600/40 px-3 text-sm text-green-700 transition-colors hover:bg-green-500/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-500 dark:text-green-300"
      >
        <i class="fa-brands fa-whatsapp text-base" aria-hidden="true" /> Conversar no WhatsApp
      </a>
      <AppButton variant="ghost" :disabled="enviando" @click="aberto = false">Fechar</AppButton>
      <AppButton :loading="enviando" :disabled="!mensagem.trim() || jaEnviada" @click="enviarMensagem">
        <i v-if="!enviando" class="fa-solid fa-paper-plane text-xs" aria-hidden="true" /> Enviar mensagem
      </AppButton>
    </template>
  </AppModal>
</template>
