<script setup lang="ts">
// Criar palestra com IA (<PainelPalestrasCriarIA @gerado />): a pessoa conta
// como é a palestra numa frase, a IA (Claude) monta título, descrição e os
// campos para captar na inscrição (POST /api/ia/palestra). Não salva: emite
// `gerado` com o rascunho e o cadastro abre preenchido para a equipe conferir
// data, hora e local. Fica dentro da gaveta "Criar com IA" dos cursos.
const emit = defineEmits<{ gerado: [rascunho: RascunhoPalestra] }>()

const MAX_TEXTO = 2000
const SUGESTOES = [
  'Palestra gratuita sobre IA no dia a dia, 18/12 às 19h na escola, 40 vagas',
  'Palestra online sobre como criar aplicativos sem programar, quero saber a profissão de quem se inscreve',
  'Workshop rápido de ChatGPT para pequenos negócios, sábado 9h, perguntar o ramo da empresa'
]

const { enviar } = useApiPainel()
const { porcentagem, ativo: trabalhando, iniciar, concluir, cancelar } = useProgressoIA(8000)
const idCampo = useId()

const texto = ref('')
const erro = ref('')
const semClaude = ref(false)
const campo = ref<HTMLTextAreaElement | null>(null)

async function gerar(pedido = texto.value) {
  const t = pedido.trim().slice(0, MAX_TEXTO)
  if (t.length < 3 || trabalhando.value) return
  texto.value = t
  erro.value = ''
  semClaude.value = false
  iniciar()
  try {
    const r = await enviar<RascunhoPalestra>('/api/ia/palestra', { pedido: t })
    await concluir()
    emit('gerado', r)
  } catch (e) {
    cancelar()
    semClaude.value = (e as { statusCode?: number })?.statusCode === 412
    erro.value = mensagemDoErro(e, 'Não consegui montar a palestra agora. Tente de novo.')
  }
}

function aoTeclar(e: KeyboardEvent) {
  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && !e.isComposing) {
    e.preventDefault()
    void gerar()
  }
}

onMounted(() => nextTick(() => campo.value?.focus()))
</script>

<template>
  <div class="mx-auto w-full max-w-2xl space-y-5 px-4 py-6 sm:px-5">
    <div class="flex items-start gap-3">
      <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-500/10 text-violet-600 dark:text-violet-300" aria-hidden="true">
        <i class="fa-solid fa-microphone-lines" />
      </span>
      <div>
        <h3 class="text-[15px] font-medium">Conte como é a palestra</h3>
        <p class="mt-0.5 text-sm text-muted-foreground">
          Tema, data, hora, local, vagas e o que você quer saber de quem se inscreve. A IA monta o título, a descrição e os campos; você confere tudo antes de salvar.
        </p>
      </div>
    </div>

    <form class="space-y-3" @submit.prevent="gerar()">
      <label :for="idCampo" class="sr-only">Descrição da palestra</label>
      <textarea
        :id="idCampo"
        ref="campo"
        v-model="texto"
        rows="5"
        :maxlength="MAX_TEXTO"
        :disabled="trabalhando"
        placeholder="Ex.: Palestra gratuita sobre IA para quem trabalha no comércio, dia 18/12 às 19h na escola, 40 vagas. Quero saber a profissão e se a pessoa já usa IA."
        class="w-full resize-y rounded-xl border border-border bg-background px-3.5 py-3 text-sm leading-relaxed placeholder:text-muted-foreground/70 focus-visible:border-violet-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500/20 disabled:opacity-60"
        @keydown="aoTeclar"
      />

      <div v-if="!trabalhando && !texto.trim()" class="flex flex-wrap gap-1.5">
        <button
          v-for="s in SUGESTOES"
          :key="s"
          type="button"
          class="rounded-full border border-violet-500/25 bg-violet-500/[0.06] px-3 py-1.5 text-left text-[13px] text-violet-800 transition-[background-color,transform] hover:bg-violet-500/[0.12] active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 dark:text-violet-200"
          @click="texto = s"
        >
          {{ s }}
        </button>
      </div>

      <PainelProgressoIA
        v-if="trabalhando"
        :porcentagem="porcentagem"
        :frases="['Lendo o seu pedido', 'Escrevendo título e descrição', 'Escolhendo o que captar', 'Conferindo data e local', 'Revisando tudo']"
      />

      <p v-if="erro" role="alert" class="rounded-lg bg-rose-500/10 px-3 py-2 text-sm text-rose-800 ring-1 ring-inset ring-rose-500/25 dark:text-rose-200">
        <i class="fa-solid fa-triangle-exclamation mr-1 text-xs" aria-hidden="true" />{{ erro }}
        <NuxtLink v-if="semClaude" to="/painel/configuracoes" class="ml-1 underline underline-offset-2">Conectar em Configurações</NuxtLink>
      </p>

      <div class="flex flex-wrap items-center justify-between gap-3">
        <span class="text-[11px] text-muted-foreground"><kbd class="font-sans">Ctrl+Enter</kbd> também monta</span>
        <AppButton
          type="submit"
          class="bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white hover:brightness-110"
          :disabled="texto.trim().length < 3"
          :loading="trabalhando"
        >
          <i v-if="!trabalhando" class="fa-solid fa-wand-magic-sparkles text-xs" aria-hidden="true" />
          Montar palestra
        </AppButton>
      </div>
    </form>

    <p class="rounded-xl bg-muted/50 px-4 py-3 text-xs leading-relaxed text-muted-foreground">
      <i class="fa-solid fa-circle-info mr-1 text-violet-600 dark:text-violet-300" aria-hidden="true" />
      Na inscrição, a pessoa informa nome e WhatsApp primeiro (já fica salvo como “começou”), responde aos campos e recebe um ingresso com QR Code para baixar no celular.
    </p>
  </div>
</template>
