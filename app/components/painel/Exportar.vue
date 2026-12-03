<script setup lang="ts">
// Botão "Exportar" do painel (<PainelExportar :montar />): abre um menu com
// Baixar PDF, Imprimir, Planilha do Excel e CSV. `montar(tipo)` devolve o
// relatório (o PDF pode ter menos colunas que a planilha); null cancela.
// A aba da impressão abre já no clique, senão o navegador bloqueia.
import type { Relatorio, TipoExportacao } from '~/utils/relatorios'

const props = withDefaults(defineProps<{
  montar: (tipo: TipoExportacao) => Promise<Relatorio | null> | Relatorio | null
  disabled?: boolean
  rotulo?: string
  opcoes?: TipoExportacao[]
  /** Classes a mais no botão (ex.: "h-11" ao lado de campos de filtro). */
  classeBotao?: string
}>(), {
  disabled: false,
  rotulo: 'Exportar',
  opcoes: () => ['pdf', 'imprimir', 'excel', 'csv'],
  classeBotao: ''
})
const emit = defineEmits<{ feito: [tipo: TipoExportacao, total: number] }>()

const ITENS: Record<TipoExportacao, { rotulo: string, texto: string, icone: string, cor: string }> = {
  pdf: { rotulo: 'Baixar PDF', texto: 'Relatório organizado para guardar ou enviar', icone: 'fa-regular fa-file-pdf', cor: 'bg-rose-500/10 text-rose-600 dark:text-rose-400' },
  imprimir: { rotulo: 'Imprimir', texto: 'Abre o PDF pronto para imprimir', icone: 'fa-solid fa-print', cor: 'bg-slate-500/10 text-slate-600 dark:text-slate-300' },
  excel: { rotulo: 'Planilha do Excel', texto: 'Arquivo .xlsx com todas as colunas', icone: 'fa-regular fa-file-excel', cor: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400' },
  csv: { rotulo: 'CSV', texto: 'Para importar em outros sistemas', icone: 'fa-solid fa-file-csv', cor: 'bg-violet-500/10 text-violet-600 dark:text-violet-300' }
}

const raiz = ref<HTMLElement | null>(null)
const menu = ref<HTMLElement | null>(null)
const aberto = ref(false)
const ocupado = ref<TipoExportacao | null>(null)
const erro = ref('')
const idMenu = useId()

const itens = computed(() => props.opcoes.map(tipo => ({ tipo, ...ITENS[tipo] })))

function botaoPrincipal(): HTMLButtonElement | null {
  return raiz.value?.querySelector<HTMLButtonElement>('button[aria-haspopup]') ?? null
}
function itensDoMenu(): HTMLButtonElement[] {
  return [...(menu.value?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? [])]
}

async function abrir() {
  if (props.disabled || ocupado.value) return
  aberto.value = true
  await nextTick()
  itensDoMenu()[0]?.focus()
}
function fechar(focarBotao = false) {
  aberto.value = false
  if (focarBotao) botaoPrincipal()?.focus()
}
function alternar() {
  if (aberto.value) fechar()
  else void abrir()
}

/** Setas sobem e descem no menu; Esc fecha; Tab sai. */
function teclar(evento: KeyboardEvent) {
  const lista = itensDoMenu()
  const atual = lista.indexOf(document.activeElement as HTMLButtonElement)
  if (evento.key === 'ArrowDown' || evento.key === 'ArrowUp') {
    evento.preventDefault()
    const passo = evento.key === 'ArrowDown' ? 1 : -1
    lista[(atual + passo + lista.length) % lista.length]?.focus()
  } else if (evento.key === 'Home' || evento.key === 'End') {
    evento.preventDefault()
    lista[evento.key === 'Home' ? 0 : lista.length - 1]?.focus()
  } else if (evento.key === 'Escape') {
    evento.preventDefault()
    fechar(true)
  } else if (evento.key === 'Tab') {
    fechar()
  }
}

function cliqueFora(evento: PointerEvent) {
  if (aberto.value && raiz.value && !raiz.value.contains(evento.target as Node)) fechar()
}
onMounted(() => document.addEventListener('pointerdown', cliqueFora))
onBeforeUnmount(() => document.removeEventListener('pointerdown', cliqueFora))

let tempoErro: ReturnType<typeof setTimeout> | undefined
onBeforeUnmount(() => clearTimeout(tempoErro))

async function escolher(tipo: TipoExportacao) {
  fechar(true)
  if (ocupado.value) return
  const janela = tipo === 'imprimir' ? abrirJanelaDeImpressao() : null
  ocupado.value = tipo
  erro.value = ''
  try {
    const relatorio = await props.montar(tipo)
    if (!relatorio) {
      janela?.close()
      return
    }
    await exportarRelatorio(tipo, relatorio, janela)
    emit('feito', tipo, relatorio.linhas.length)
  } catch (e) {
    janela?.close()
    console.warn('[exportar] falhou:', (e as Error)?.message)
    erro.value = 'Não foi possível exportar agora. Tente de novo.'
    clearTimeout(tempoErro)
    tempoErro = setTimeout(() => { erro.value = '' }, 6000)
  } finally {
    ocupado.value = null
  }
}

const textoOcupado = computed(() => (ocupado.value === 'imprimir' ? 'Preparando...' : ocupado.value ? 'Gerando...' : ''))
</script>

<template>
  <div ref="raiz" class="relative inline-flex">
    <AppButton
      variant="outline"
      size="sm"
      class="whitespace-nowrap bg-card/80"
      :class="classeBotao"
      aria-haspopup="menu"
      :aria-expanded="aberto"
      :aria-controls="aberto ? idMenu : undefined"
      :disabled="disabled || !!ocupado"
      :aria-busy="!!ocupado || undefined"
      @click="alternar"
      @keydown.down.prevent="abrir"
    >
      <span v-if="ocupado" class="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden="true" />
      <i v-else class="fa-solid fa-download text-xs text-violet-600 dark:text-violet-300" aria-hidden="true" />
      {{ ocupado ? textoOcupado : rotulo }}
      <i class="fa-solid fa-chevron-down text-[9px] text-muted-foreground transition-transform" :class="{ 'rotate-180': aberto }" aria-hidden="true" />
    </AppButton>

    <Transition
      enter-active-class="transition duration-150 ease-out"
      enter-from-class="opacity-0 -translate-y-1 scale-[0.98]"
      leave-active-class="transition duration-100 ease-in"
      leave-to-class="opacity-0 -translate-y-1 scale-[0.98]"
    >
      <div
        v-if="aberto"
        :id="idMenu"
        ref="menu"
        role="menu"
        :aria-label="rotulo"
        class="absolute right-0 top-full z-40 mt-2 w-72 origin-top-right rounded-xl border border-border bg-card p-1.5 text-left shadow-[0_18px_40px_-16px_rgb(15_23_42/0.35)]"
        @keydown="teclar"
      >
        <button
          v-for="item in itens"
          :key="item.tipo"
          type="button"
          role="menuitem"
          class="flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-muted focus-visible:bg-muted focus-visible:outline-none"
          @click="escolher(item.tipo)"
        >
          <span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg" :class="item.cor" aria-hidden="true">
            <i class="text-[15px]" :class="item.icone" />
          </span>
          <span class="min-w-0">
            <span class="block text-sm text-foreground">{{ item.rotulo }}</span>
            <span class="block text-xs text-muted-foreground">{{ item.texto }}</span>
          </span>
        </button>
      </div>
    </Transition>

    <p v-if="erro" role="alert" class="absolute right-0 top-full z-30 mt-2 w-64 rounded-lg border border-rose-500/30 bg-card px-3 py-2 text-xs text-rose-700 shadow-md dark:text-rose-300">
      {{ erro }}
    </p>
  </div>
</template>
