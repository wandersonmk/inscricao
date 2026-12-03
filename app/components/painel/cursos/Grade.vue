<script setup lang="ts">
// Grade do curso em PDF no cadastro do curso (<PainelCursosGrade />): escolher
// ou arrastar o arquivo, abrir, trocar e remover. O PDF sobe na hora para o
// bucket academy-grades, mas o link só vai para o curso ao salvar:
// - confirmar() (depois de salvar) apaga do bucket o PDF antigo, trocado ou removido;
// - fechar sem salvar apaga os PDFs enviados nesta edição.
const url = defineModel<string | null>({ default: null })
/** true enquanto o PDF sobe (o cadastro espera para salvar). */
const enviando = defineModel<boolean>('enviando', { default: false })

const props = defineProps<{
  /** Id do curso (no curso novo, o id que ele vai ganhar ao salvar). */
  cursoId: string
  /** Nome do curso (entra no nome do arquivo). */
  nomeCurso: string
  /** Link salvo no curso quando o cadastro abriu. */
  original: string | null
}>()

const { conferir, enviar, apagar } = useGradeCurso()
const id = useId()
const seletor = ref<HTMLInputElement | null>(null)
const erro = ref('')
/** Aviso para leitor de tela (enviado, removido...). */
const aviso = ref('')
const arrastando = ref(false)
/** Nome do arquivo que está subindo ou que subiu nesta edição. */
const nomeEscolhido = ref('')
/** PDFs enviados nesta edição e ainda não salvos no curso. */
const enviados = new Set<string>()
let desmontado = false

/** PDF diferente do salvo (novo ou trocado): só vale depois de salvar o curso. */
const novo = computed(() => !!url.value && url.value !== props.original)
const removido = computed(() => !url.value && !!props.original)

const nomeArquivo = computed(() => {
  if (!url.value) return ''
  if (novo.value && nomeEscolhido.value) return nomeEscolhido.value
  const ultimo = url.value.split(/[?#]/)[0]?.split('/').pop() ?? ''
  try {
    return decodeURIComponent(ultimo) || 'grade-do-curso.pdf'
  }
  catch {
    return ultimo
  }
})

function escolher() {
  if (!enviando.value) seletor.value?.click()
}

function aoEscolher(evento: Event) {
  const campo = evento.target as HTMLInputElement
  const arquivo = campo.files?.[0]
  // Limpa: escolher o mesmo arquivo de novo também conta.
  campo.value = ''
  if (arquivo) void receber(arquivo)
}

function aoArrastar(evento: DragEvent) {
  if (!evento.dataTransfer?.types.includes('Files')) return
  evento.preventDefault()
  evento.dataTransfer.dropEffect = enviando.value ? 'none' : 'copy'
  arrastando.value = !enviando.value
}

function aoSair(evento: DragEvent) {
  // Passar por cima de um elemento de dentro também dispara o "sair".
  const alvo = evento.currentTarget as HTMLElement
  if (!alvo.contains(evento.relatedTarget as Node | null)) arrastando.value = false
}

function aoSoltar(evento: DragEvent) {
  evento.preventDefault()
  arrastando.value = false
  if (enviando.value) return
  const arquivos = evento.dataTransfer?.files
  if (!arquivos?.length) return
  if (arquivos.length > 1) {
    erro.value = 'Solte um arquivo só: o PDF da grade.'
    return
  }
  void receber(arquivos[0]!)
}

async function receber(arquivo: File) {
  erro.value = conferir(arquivo)
  if (erro.value) return
  enviando.value = true
  aviso.value = ''
  const anterior = nomeEscolhido.value
  nomeEscolhido.value = arquivo.name
  try {
    const link = await enviar(arquivo, props.cursoId, props.nomeCurso)
    if (desmontado) {
      // Fechou o cadastro enquanto subia: o PDF não vai ser usado.
      void apagar(link)
      return
    }
    enviados.add(link)
    // O PDF anterior desta edição (ainda não salvo) já não serve.
    descartar(url.value)
    url.value = link
    aviso.value = 'PDF da grade enviado. Salve o curso para publicar.'
  }
  catch (falha) {
    if (desmontado) return
    nomeEscolhido.value = anterior
    erro.value = falha instanceof Error ? falha.message : 'Não foi possível enviar o PDF. Tente de novo.'
  }
  finally {
    if (!desmontado) enviando.value = false
  }
}

/** Apaga do bucket um PDF desta edição que não vai ser usado. */
function descartar(link: string | null) {
  if (!link || !enviados.has(link)) return
  enviados.delete(link)
  void apagar(link)
}

function remover() {
  erro.value = ''
  descartar(url.value)
  url.value = null
  aviso.value = props.original ? 'Grade removida. Salve o curso para tirar do site.' : 'Grade removida.'
}

/** Volta para o PDF salvo no curso. */
function desfazer() {
  erro.value = ''
  descartar(url.value)
  url.value = props.original
  nomeEscolhido.value = ''
  aviso.value = 'Grade salva de volta.'
}

/** Depois de salvar o curso: o PDF salvo fica; o antigo (trocado ou removido) sai do bucket. */
function confirmar() {
  enviados.clear()
  if (props.original && props.original !== url.value) void apagar(props.original)
}
defineExpose({ confirmar })

// Soltar o arquivo fora da área não pode abrir o PDF no lugar do painel.
function segurarArquivo(evento: DragEvent) {
  if (evento.dataTransfer?.types.includes('Files')) evento.preventDefault()
}
onMounted(() => {
  window.addEventListener('dragover', segurarArquivo)
  window.addEventListener('drop', segurarArquivo)
})

// Fechou sem salvar: os PDFs enviados nesta edição saem do bucket.
onBeforeUnmount(() => {
  desmontado = true
  window.removeEventListener('dragover', segurarArquivo)
  window.removeEventListener('drop', segurarArquivo)
  for (const link of enviados) void apagar(link)
  enviados.clear()
  enviando.value = false
})
</script>

<template>
  <div role="group" :aria-labelledby="`${id}-rotulo`">
    <p :id="`${id}-rotulo`" class="mb-1.5 text-sm text-muted-foreground">
      Grade do curso (PDF) <span class="text-xs">(opcional)</span>
    </p>
    <input
      ref="seletor"
      type="file"
      accept="application/pdf,.pdf"
      class="sr-only"
      tabindex="-1"
      aria-hidden="true"
      @change="aoEscolher"
    >

    <!-- Com PDF: nome, abrir, trocar e remover (soltar outro PDF aqui também troca) -->
    <div
      v-if="url"
      class="flex flex-wrap items-center gap-x-3 gap-y-2.5 rounded-xl border p-3 transition-colors"
      :class="arrastando ? 'border-violet-500 bg-violet-500/10' : 'border-border bg-muted/40'"
      @dragenter="aoArrastar"
      @dragover="aoArrastar"
      @dragleave="aoSair"
      @drop="aoSoltar"
    >
      <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-300" aria-hidden="true">
        <i class="fa-regular fa-file-pdf" />
      </span>
      <div class="min-w-0 flex-1">
        <p class="truncate text-sm" :title="nomeArquivo">{{ enviando ? `Enviando ${nomeEscolhido}…` : nomeArquivo }}</p>
        <p class="text-xs" :class="novo ? 'text-amber-700 dark:text-amber-300' : 'text-muted-foreground'">
          {{ novo ? 'PDF novo: salve o curso para publicar.' : 'Na matrícula, com o botão de baixar.' }}
          <button
            v-if="novo && props.original && !enviando"
            type="button"
            class="ml-1 text-muted-foreground underline underline-offset-2 hover:text-foreground"
            @click="desfazer"
          >
            Desfazer
          </button>
        </p>
      </div>
      <div class="flex shrink-0 flex-wrap gap-1.5">
        <AppButton :to="url" target="_blank" rel="noopener" variant="outline" size="sm" class="bg-card/80" :aria-label="`Abrir ${nomeArquivo} (abre em outra aba)`">
          <i class="fa-solid fa-arrow-up-right-from-square text-xs" aria-hidden="true" /> Abrir
        </AppButton>
        <AppButton variant="outline" size="sm" class="bg-card/80" :loading="enviando" @click="escolher">
          <i v-if="!enviando" class="fa-solid fa-arrows-rotate text-xs" aria-hidden="true" /> {{ enviando ? 'Enviando…' : 'Trocar' }}
        </AppButton>
        <AppButton variant="ghost" size="sm" class="hover:!text-red-600 dark:hover:!text-red-300" :disabled="enviando" @click="remover">
          <i class="fa-solid fa-trash text-xs" aria-hidden="true" /> Remover
        </AppButton>
      </div>
    </div>

    <!-- Sem PDF: arrastar e soltar ou escolher o arquivo -->
    <div
      v-else
      class="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed px-4 py-5 text-center transition-colors"
      :class="arrastando ? 'border-violet-500 bg-violet-500/10' : 'border-border bg-muted/30'"
      :aria-busy="enviando || undefined"
      @dragenter="aoArrastar"
      @dragover="aoArrastar"
      @dragleave="aoSair"
      @drop="aoSoltar"
    >
      <span class="flex h-10 w-10 items-center justify-center rounded-lg bg-violet-500/10 text-violet-600 dark:text-violet-300" aria-hidden="true">
        <i :class="enviando ? 'fa-solid fa-spinner fa-spin' : 'fa-regular fa-file-pdf'" />
      </span>
      <p v-if="enviando" class="max-w-full truncate text-sm">Enviando {{ nomeEscolhido }}…</p>
      <template v-else>
        <p class="text-sm">{{ arrastando ? 'Solte o PDF aqui' : 'Arraste o PDF para cá ou' }}</p>
        <AppButton variant="outline" size="sm" class="bg-card/80" @click="escolher">
          <i class="fa-solid fa-arrow-up-from-bracket text-xs" aria-hidden="true" /> Escolher arquivo
        </AppButton>
        <p class="text-xs text-muted-foreground">Só PDF, até 10 MB. Na matrícula aparece o botão para baixar a grade.</p>
      </template>
    </div>

    <p v-if="removido" class="mt-1.5 text-xs text-amber-700 dark:text-amber-300">
      A grade sai do site quando você salvar o curso.
      <button type="button" class="ml-1 text-muted-foreground underline underline-offset-2 hover:text-foreground" @click="desfazer">Desfazer</button>
    </p>
    <p v-if="erro" role="alert" class="mt-1.5 text-xs text-red-600 dark:text-red-400">{{ erro }}</p>
    <p class="sr-only" aria-live="polite">{{ aviso }}</p>
  </div>
</template>
