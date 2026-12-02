<script setup lang="ts">
import type { ConfigAssistente } from '#shared/types/assistente'

/**
 * Aba "Geral" do Assistente: ligar/desligar, nome, saudação, WhatsApp da
 * equipe, sugestões de pergunta e instruções extras. À direita, a prévia de
 * como a janela aparece no site (com o que está no formulário) e dicas.
 */
const props = defineProps<{
  config: ConfigAssistente
  /** Claude conectado e ligado (Configurações): sem ele o botão não aparece no site. */
  claudeLigado: boolean
}>()
const emit = defineEmits<{ salvo: [config: ConfigAssistente] }>()

const supabase = useSupabase()

const MAX_SUGESTOES = 6
const LIMITE = { nome: 60, saudacao: 500, sugestao: 120, instrucoes: 8000 }
const COLUNAS = 'ativo, nome, saudacao, instrucoes, sugestoes, whatsapp, atualizado_em'

interface Sugestao { id: number, texto: string }
interface Formulario {
  ativo: boolean
  nome: string
  saudacao: string
  /** Com a máscara (XX) XXXXX-XXXX; vai para o banco só com os números. */
  whatsapp: string
  sugestoes: Sugestao[]
  instrucoes: string
}

let proximoId = 0

/** Número salvo só com DDD; se vier com o 55 na frente, tira para a máscara. */
function digitosLocais(numero: string | null | undefined): string {
  const d = (numero ?? '').replace(/\D/g, '')
  return d.length > 11 && d.startsWith('55') ? d.slice(2) : d
}

function paraFormulario(c: ConfigAssistente): Formulario {
  return {
    ativo: c.ativo,
    nome: c.nome,
    saudacao: c.saudacao,
    whatsapp: formatarTelefone(digitosLocais(c.whatsapp)),
    sugestoes: c.sugestoes.map(texto => ({ id: ++proximoId, texto })),
    instrucoes: c.instrucoes
  }
}

const form = reactive<Formulario>(paraFormulario(props.config))

/** O que vai para o banco (sem a data). */
function dadosDe(f: Formulario) {
  return {
    ativo: f.ativo,
    nome: f.nome.trim(),
    saudacao: f.saudacao.trim(),
    whatsapp: f.whatsapp.replace(/\D/g, '') || null,
    sugestoes: f.sugestoes.map(s => s.texto.trim()).filter(Boolean),
    instrucoes: f.instrucoes.trim()
  }
}

/** O mesmo formato, a partir do que está salvo (para saber se mudou algo). */
function dadosSalvos(c: ConfigAssistente) {
  return {
    ativo: c.ativo,
    nome: c.nome.trim(),
    saudacao: c.saudacao.trim(),
    whatsapp: digitosLocais(c.whatsapp) || null,
    sugestoes: c.sugestoes.map(s => s.trim()).filter(Boolean),
    instrucoes: c.instrucoes.trim()
  }
}

const alterado = computed(() => JSON.stringify(dadosDe(form)) !== JSON.stringify(dadosSalvos(props.config)))

// Depois de salvar, o pai manda a configuração nova: o formulário acompanha.
watch(() => props.config, (c) => { Object.assign(form, paraFormulario(c)) })

// ---- Validação ----------------------------------------------------------------
const tentou = ref(false)

const erros = computed(() => {
  const d = dadosDe(form)
  const e: { nome?: string, saudacao?: string, whatsapp?: string, instrucoes?: string, sugestoes: Record<number, string> } = { sugestoes: {} }

  if (d.nome.length < 2) e.nome = 'Escreva o nome do assistente (pelo menos 2 letras).'
  else if (d.nome.length > LIMITE.nome) e.nome = `Use no máximo ${LIMITE.nome} caracteres.`

  if (d.saudacao.length < 2) e.saudacao = 'Escreva a mensagem de boas-vindas.'
  else if (d.saudacao.length > LIMITE.saudacao) e.saudacao = `Use no máximo ${LIMITE.saudacao} caracteres.`

  const numero = d.whatsapp ?? ''
  if (numero && (numero.length < 10 || numero.length > 11)) e.whatsapp = 'Número incompleto: DDD + número, ex.: (11) 91234-5678.'

  if (d.instrucoes.length > LIMITE.instrucoes) e.instrucoes = `Use no máximo ${LIMITE.instrucoes.toLocaleString('pt-BR')} caracteres.`

  const vistas = new Set<string>()
  for (const s of form.sugestoes) {
    const texto = s.texto.trim()
    if (!texto) continue
    const chave = texto.toLocaleLowerCase('pt-BR')
    if (texto.length > LIMITE.sugestao) e.sugestoes[s.id] = `Use no máximo ${LIMITE.sugestao} caracteres.`
    else if (vistas.has(chave)) e.sugestoes[s.id] = 'Esta pergunta já está na lista.'
    vistas.add(chave)
  }
  return e
})

const temErro = computed(() => {
  const e = erros.value
  return !!(e.nome || e.saudacao || e.whatsapp || e.instrucoes || Object.keys(e.sugestoes).length)
})

/** Erro do campo, só depois da primeira tentativa de salvar. */
function erroDe(campo: 'nome' | 'saudacao' | 'whatsapp' | 'instrucoes'): string | undefined {
  return tentou.value ? erros.value[campo] : undefined
}

// ---- Sugestões ----------------------------------------------------------------
function adicionarSugestao() {
  if (form.sugestoes.length >= MAX_SUGESTOES) return
  const id = ++proximoId
  form.sugestoes.push({ id, texto: '' })
  nextTick(() => document.getElementById(`sugestao-${id}`)?.focus())
}

function removerSugestao(id: number) {
  form.sugestoes = form.sugestoes.filter(s => s.id !== id)
}

// ---- Salvar ---------------------------------------------------------------------
const formulario = ref<HTMLFormElement | null>(null)
const salvando = ref(false)
const erroSalvar = ref('')
const salvoAgora = ref(false)

watch(form, () => { if (alterado.value) salvoAgora.value = false }, { deep: true })

async function salvar() {
  tentou.value = true
  erroSalvar.value = ''
  if (temErro.value) {
    nextTick(() => formulario.value?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus())
    return
  }
  if (!alterado.value || salvando.value) return

  salvando.value = true
  const { data, error } = await supabase
    .from('academy_assistente')
    .update({ ...dadosDe(form), atualizado_em: new Date().toISOString() })
    .eq('id', true)
    .select(COLUNAS)
    .single()
  salvando.value = false

  if (error || !data) {
    erroSalvar.value = 'Não foi possível salvar. Tente de novo.'
    return
  }
  const linha = data as ConfigAssistente
  tentou.value = false
  salvoAgora.value = true
  emit('salvo', {
    ...linha,
    sugestoes: Array.isArray(linha.sugestoes) ? linha.sugestoes.filter((s): s is string => typeof s === 'string') : []
  })
}

// ---- Descartar e sair sem salvar --------------------------------------------------
/** 'descartar': voltar ao que está salvo; 'sair': ir para outra página. */
const confirmar = ref<'descartar' | 'sair' | null>(null)
const confirmarAberto = computed({
  get: () => confirmar.value !== null,
  set: (aberto) => { if (!aberto) confirmar.value = null }
})
let destino: string | null = null
let liberado = false

function descartar() {
  Object.assign(form, paraFormulario(props.config))
  tentou.value = false
  erroSalvar.value = ''
}

function confirmarAcao() {
  if (confirmar.value === 'descartar') {
    descartar()
    confirmar.value = null
    return
  }
  liberado = true
  confirmar.value = null
  if (destino) void navigateTo(destino)
}

onBeforeRouteLeave((para) => {
  if (liberado || !alterado.value) return true
  destino = para.fullPath
  confirmar.value = 'sair'
  return false
})

function aoFecharAba(evento: BeforeUnloadEvent) {
  if (!alterado.value) return
  evento.preventDefault()
  evento.returnValue = ''
}
onMounted(() => window.addEventListener('beforeunload', aoFecharAba))
onBeforeUnmount(() => window.removeEventListener('beforeunload', aoFecharAba))

// ---- Prévia ---------------------------------------------------------------------
const previa = computed(() => ({
  nome: form.nome.trim() || 'Assistente',
  saudacao: form.saudacao.trim() || 'Escreva a mensagem de boas-vindas.',
  sugestoes: form.sugestoes.map(s => s.texto.trim()).filter(Boolean)
}))

const situacaoNoSite = computed(() => {
  if (!form.ativo) return { texto: 'Desligado: o botão não aparece no site', classe: 'text-muted-foreground', ponto: 'bg-muted-foreground/50' }
  if (!props.claudeLigado) return { texto: 'Ligado, mas só aparece com o Claude ligado', classe: 'text-amber-700 dark:text-amber-300', ponto: 'bg-amber-500' }
  return { texto: 'Ligado: o botão aparece em todas as páginas do site', classe: 'text-emerald-700 dark:text-emerald-300', ponto: 'bg-emerald-500' }
})

const DICAS = [
  { icone: 'fa-solid fa-book', texto: 'Informações da escola (local, regras, dúvidas frequentes) vão na aba Conhecimento. Os cursos cadastrados, com valores, datas e vagas, já entram sozinhos.' },
  { icone: 'fa-solid fa-sliders', texto: 'Instruções extras mudam o jeito de responder: tom, o que evitar e quando chamar a equipe.' },
  { icone: 'fa-brands fa-whatsapp', texto: 'Com o WhatsApp da equipe, o assistente oferece o contato quando não souber responder.' },
  { icone: 'fa-solid fa-hand-pointer', texto: 'Sugestões curtas funcionam melhor: viram botões antes da primeira pergunta.' },
  { icone: 'fa-solid fa-flask', texto: 'Salvou? Confira na aba Testar antes de ligar no site.' }
]

const CAMPO = 'w-full rounded-lg border bg-secondary px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/60 focus-visible:outline-none focus-visible:ring-2'
function classeCampo(erro?: string) {
  return [CAMPO, erro ? 'border-destructive focus-visible:ring-destructive/50' : 'border-border focus-visible:ring-primary/50']
}
</script>

<template>
  <div class="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_400px]">
    <!-- Formulário -->
    <form ref="formulario" class="cartao-painel" novalidate @submit.prevent="salvar">
      <!-- Ligado / desligado -->
      <section class="flex flex-wrap items-center justify-between gap-4 border-b border-border p-5">
        <PainelSecaoTitulo
          icone="fa-power-off"
          titulo="Assistente no site"
          texto="Ligado, o botão “Tire suas dúvidas” aparece no canto de todas as páginas do site."
        />
        <PainelInterruptor v-model="form.ativo" :rotulo="form.ativo ? 'Ligado' : 'Desligado'" />
      </section>

      <!-- Identidade -->
      <section class="space-y-4 border-b border-border p-5">
        <PainelSecaoTitulo icone="fa-id-badge" titulo="Apresentação" texto="Como o assistente se chama e a primeira mensagem que a pessoa vê." />
        <div class="grid gap-4 lg:grid-cols-2">
          <AppInput
            id="assistente-nome"
            v-model="form.nome"
            label="Nome do assistente"
            placeholder="Ex.: Assistente da Academy"
            :maxlength="LIMITE.nome"
            :erro="erroDe('nome')"
          />
          <div>
            <AppInput
              id="assistente-whatsapp"
              v-model="form.whatsapp"
              label="WhatsApp da equipe (opcional)"
              placeholder="(00) 00000-0000"
              inputmode="tel"
              autocomplete="off"
              :formatar="formatarTelefone"
              :erro="erroDe('whatsapp')"
            />
            <p v-if="!erroDe('whatsapp')" class="mt-1.5 text-xs text-muted-foreground">Oferecido quando a pessoa quer falar com alguém ou o assistente não sabe responder.</p>
          </div>
        </div>
        <div>
          <div class="mb-1.5 flex items-center justify-between gap-2">
            <label for="assistente-saudacao" class="text-sm text-muted-foreground">Mensagem de boas-vindas</label>
            <span class="text-xs tabular-nums text-muted-foreground/80">{{ form.saudacao.length }}/{{ LIMITE.saudacao }}</span>
          </div>
          <textarea
            id="assistente-saudacao"
            v-model="form.saudacao"
            rows="3"
            :maxlength="LIMITE.saudacao"
            placeholder="Ex.: Oi! Sou o assistente da Agzap Academy. Posso tirar suas dúvidas sobre cursos, valores, datas e matrícula."
            :class="classeCampo(erroDe('saudacao'))"
            class="resize-y"
            :aria-invalid="erroDe('saudacao') ? true : undefined"
            :aria-describedby="erroDe('saudacao') ? 'assistente-saudacao-erro' : undefined"
          />
          <p v-if="erroDe('saudacao')" id="assistente-saudacao-erro" class="mt-1.5 text-xs text-red-600 dark:text-red-400">{{ erroDe('saudacao') }}</p>
        </div>
      </section>

      <!-- Sugestões -->
      <section class="space-y-4 border-b border-border p-5">
        <div class="flex flex-wrap items-start justify-between gap-3">
          <PainelSecaoTitulo
            icone="fa-hand-pointer"
            titulo="Sugestões de perguntas"
            :texto="`Botões que aparecem antes da primeira pergunta. Até ${MAX_SUGESTOES}, com até ${LIMITE.sugestao} caracteres cada.`"
          />
          <span class="rounded-full bg-muted px-2 py-0.5 text-xs tabular-nums text-muted-foreground">{{ form.sugestoes.length }}/{{ MAX_SUGESTOES }}</span>
        </div>

        <p v-if="!form.sugestoes.length" class="rounded-xl border border-dashed border-border px-4 py-5 text-center text-sm text-muted-foreground">
          Nenhuma sugestão. A conversa abre só com a mensagem de boas-vindas.
        </p>
        <ol v-else class="grid gap-3 lg:grid-cols-2">
          <li v-for="(s, i) in form.sugestoes" :key="s.id" class="flex items-start gap-2">
            <span class="mt-3 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-violet-500/10 text-[11px] tabular-nums text-violet-700 dark:text-violet-300" aria-hidden="true">{{ i + 1 }}</span>
            <AppInput
              :id="`sugestao-${s.id}`"
              v-model="s.texto"
              class="min-w-0 flex-1"
              :label="`Sugestão ${i + 1}`"
              ocultar-rotulo
              placeholder="Ex.: Quando começa a próxima turma?"
              :maxlength="LIMITE.sugestao"
              :erro="tentou ? erros.sugestoes[s.id] : undefined"
            />
            <button
              type="button"
              class="mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-red-500/10 hover:text-red-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 dark:hover:text-red-400"
              :aria-label="`Remover a sugestão ${i + 1}`"
              title="Remover"
              @click="removerSugestao(s.id)"
            >
              <i class="fa-regular fa-trash-can text-xs" aria-hidden="true" />
            </button>
          </li>
        </ol>

        <AppButton variant="outline" size="sm" :disabled="form.sugestoes.length >= MAX_SUGESTOES" @click="adicionarSugestao">
          <i class="fa-solid fa-plus text-xs" aria-hidden="true" />
          {{ form.sugestoes.length >= MAX_SUGESTOES ? `Máximo de ${MAX_SUGESTOES} sugestões` : 'Adicionar sugestão' }}
        </AppButton>
      </section>

      <!-- Instruções extras -->
      <section class="space-y-4 p-5">
        <PainelSecaoTitulo
          icone="fa-sliders"
          titulo="Instruções extras"
          texto="As regras principais já vêm prontas (falar só da Academy, não inventar valores, responder em português). Use este campo para acrescentar orientações da equipe."
        />
        <div>
          <div class="mb-1.5 flex items-center justify-between gap-2">
            <label for="assistente-instrucoes" class="text-sm text-muted-foreground">Orientações para o assistente (opcional)</label>
            <span
              class="text-xs tabular-nums"
              :class="form.instrucoes.length > LIMITE.instrucoes * 0.9 ? 'text-amber-700 dark:text-amber-300' : 'text-muted-foreground/80'"
            >{{ form.instrucoes.length.toLocaleString('pt-BR') }}/{{ LIMITE.instrucoes.toLocaleString('pt-BR') }}</span>
          </div>
          <textarea
            id="assistente-instrucoes"
            v-model="form.instrucoes"
            rows="12"
            :maxlength="LIMITE.instrucoes"
            placeholder="Ex.: Trate a pessoa por você e seja breve. Se perguntarem sobre bolsa ou desconto, diga que no momento não temos e explique o parcelamento. Para pedidos de certificado, passe o WhatsApp da equipe."
            :class="classeCampo(erroDe('instrucoes'))"
            class="min-h-[14rem] resize-y leading-relaxed"
            :aria-invalid="erroDe('instrucoes') ? true : undefined"
            :aria-describedby="erroDe('instrucoes') ? 'assistente-instrucoes-erro' : undefined"
          />
          <p v-if="erroDe('instrucoes')" id="assistente-instrucoes-erro" class="mt-1.5 text-xs text-red-600 dark:text-red-400">{{ erroDe('instrucoes') }}</p>
        </div>
      </section>

      <!-- Salvar (fica preso no fim da tela enquanto rola) -->
      <footer class="sticky bottom-0 z-10 flex flex-wrap items-center justify-between gap-3 rounded-b-2xl border-t border-border bg-card/95 px-5 py-3 backdrop-blur">
        <p class="text-xs" role="status">
          <span v-if="erroSalvar" class="text-red-600 dark:text-red-400">{{ erroSalvar }}</span>
          <span v-else-if="tentou && temErro" class="text-red-600 dark:text-red-400">Corrija os campos marcados em vermelho.</span>
          <span v-else-if="alterado" class="inline-flex items-center gap-1.5 text-amber-700 dark:text-amber-300">
            <span class="h-1.5 w-1.5 rounded-full bg-amber-500" aria-hidden="true" /> Alterações não salvas
          </span>
          <span v-else class="text-muted-foreground">Salvo em {{ formatarDataHora(config.atualizado_em) }}</span>
        </p>
        <div class="flex gap-2">
          <AppButton v-if="alterado" variant="ghost" :disabled="salvando" @click="confirmar = 'descartar'">Descartar</AppButton>
          <AppButton
            type="submit"
            :loading="salvando"
            :disabled="!alterado && !salvoAgora"
            :class="!alterado && salvoAgora ? '!bg-emerald-600 !text-white hover:!bg-emerald-600' : ''"
          >
            <i v-if="!salvando" class="fa-solid text-xs" :class="!alterado && salvoAgora ? 'fa-check' : 'fa-floppy-disk'" aria-hidden="true" />
            {{ salvando ? 'Salvando' : (!alterado && salvoAgora ? 'Salvo' : 'Salvar') }}
          </AppButton>
        </div>
      </footer>
    </form>

    <!-- Prévia e dicas -->
    <aside class="space-y-4 xl:sticky xl:top-24">
      <section class="cartao-painel overflow-hidden" aria-labelledby="titulo-previa">
        <header class="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
          <h2 id="titulo-previa" class="text-sm font-medium">Prévia no site</h2>
          <span class="text-[11px] text-muted-foreground">Muda enquanto você edita</span>
        </header>

        <div class="previa space-y-3 bg-muted/40 p-4">
          <p class="flex items-center gap-1.5 text-xs" :class="situacaoNoSite.classe">
            <span class="h-1.5 w-1.5 shrink-0 rounded-full" :class="situacaoNoSite.ponto" aria-hidden="true" />
            {{ situacaoNoSite.texto }}
          </p>

          <!-- Janela (igual à do site, em miniatura) -->
          <div class="overflow-hidden rounded-2xl bg-card shadow-lg ring-1 ring-black/5 transition-opacity dark:ring-white/10" :class="{ 'opacity-60': !form.ativo }" aria-hidden="true">
            <div class="flex items-center gap-2.5 bg-gradient-to-r from-violet-600 to-fuchsia-600 px-3.5 py-2.5 text-white">
              <span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/15 ring-1 ring-inset ring-white/25">
                <i class="fa-solid fa-graduation-cap text-xs" />
              </span>
              <div class="min-w-0 flex-1">
                <p class="truncate text-sm font-medium leading-5">{{ previa.nome }}</p>
                <p class="flex items-center gap-1.5 text-[11px] text-white/80">
                  <span class="h-1.5 w-1.5 rounded-full bg-emerald-300" />
                  Responde na hora, a qualquer momento
                </p>
              </div>
              <i class="fa-solid fa-xmark px-1 text-sm text-white/80" />
            </div>
            <div class="space-y-3 px-3.5 py-3.5">
              <div class="flex items-end gap-2">
                <span class="mb-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-violet-600 to-fuchsia-600 text-[10px] text-white">
                  <i class="fa-solid fa-graduation-cap" />
                </span>
                <p class="max-w-[85%] whitespace-pre-line break-words rounded-[1.1rem] rounded-bl-md bg-muted px-3 py-2 text-[13px] leading-snug" :class="{ 'italic text-muted-foreground': !form.saudacao.trim() }">
                  {{ previa.saudacao }}
                </p>
              </div>
              <div v-if="previa.sugestoes.length" class="flex flex-wrap gap-1.5">
                <span
                  v-for="(s, i) in previa.sugestoes"
                  :key="i"
                  class="max-w-full break-words rounded-full border border-violet-500/25 bg-violet-500/[0.06] px-2.5 py-1 text-[12px] text-violet-800 dark:text-violet-200"
                >{{ s }}</span>
              </div>
            </div>
            <div class="border-t border-border p-2.5">
              <div class="flex items-center gap-2 rounded-2xl border border-border bg-background px-3 py-1.5">
                <span class="flex-1 text-[13px] text-muted-foreground">Escreva sua dúvida…</span>
                <span class="flex h-7 w-7 items-center justify-center rounded-full bg-violet-600 text-white opacity-40">
                  <i class="fa-solid fa-arrow-up text-[11px]" />
                </span>
              </div>
            </div>
          </div>

          <!-- Botão flutuante -->
          <div class="flex justify-end" aria-hidden="true">
            <span
              class="inline-flex h-10 items-center gap-2 rounded-full bg-gradient-to-br from-violet-600 to-fuchsia-600 px-3.5 text-[13px] text-white shadow-[0_10px_24px_-10px_rgb(109_40_217/0.65)] transition-opacity"
              :class="{ 'opacity-40 grayscale': !form.ativo }"
            >
              <i class="fa-solid fa-comments text-sm" /> Tire suas dúvidas
            </span>
          </div>
        </div>
      </section>

      <section class="cartao-painel p-4" aria-labelledby="titulo-dicas">
        <h2 id="titulo-dicas" class="flex items-center gap-2 text-sm font-medium">
          <i class="fa-solid fa-lightbulb text-[13px] text-violet-600 dark:text-violet-300" aria-hidden="true" /> Dicas
        </h2>
        <ul class="mt-3 space-y-2.5">
          <li v-for="d in DICAS" :key="d.texto" class="flex items-start gap-2.5 text-sm text-muted-foreground">
            <i class="mt-0.5 w-4 shrink-0 text-center text-[12px] text-violet-600 dark:text-violet-300" :class="d.icone" aria-hidden="true" />
            <span>{{ d.texto }}</span>
          </li>
        </ul>
      </section>
    </aside>

    <!-- Descartar ou sair sem salvar -->
    <AppModal v-model="confirmarAberto" :titulo="confirmar === 'sair' ? 'Sair sem salvar?' : 'Descartar alterações?'" largura="sm">
      <p class="text-sm text-muted-foreground">
        {{ confirmar === 'sair'
          ? 'Você mudou a configuração do assistente e ainda não salvou. Se sair agora, as mudanças se perdem.'
          : 'O formulário volta ao que está salvo. As mudanças feitas agora se perdem.' }}
      </p>
      <template #rodape>
        <AppButton variant="ghost" @click="confirmar = null">{{ confirmar === 'sair' ? 'Continuar editando' : 'Cancelar' }}</AppButton>
        <AppButton variant="destructive" @click="confirmarAcao">{{ confirmar === 'sair' ? 'Sair sem salvar' : 'Descartar' }}</AppButton>
      </template>
    </AppModal>
  </div>
</template>

<style scoped>
/* Fundo da prévia: pontinhos discretos, como uma página atrás da janela. */
.previa {
  background-image: radial-gradient(hsl(var(--border)) 1px, transparent 1px);
  background-size: 14px 14px;
}
</style>
