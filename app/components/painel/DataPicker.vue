<script setup lang="ts">
// Campo de data do painel (<PainelDataPicker v-model="inicio" label="Início" />).
// O valor é "DD/MM/AAAA": dá para digitar ou escolher no calendário, que abre
// ao clicar no campo. O calendário vai para o <body> (não é cortado pela
// rolagem do modal) e funciona pelo teclado: setas, Page Up/Down, Enter e Esc.
const props = withDefaults(defineProps<{
  modelValue?: string
  label?: string
  erro?: string
  placeholder?: string
}>(), {
  modelValue: '',
  label: undefined,
  erro: undefined,
  placeholder: 'DD/MM/AAAA'
})
const emit = defineEmits<{ 'update:modelValue': [valor: string] }>()

const id = useId()
const idErro = `${id}-erro`
const idCalendario = `${id}-calendario`
const idTituloMes = `${id}-mes`

const caixa = ref<HTMLElement | null>(null)
const campo = ref<HTMLInputElement | null>(null)
const painel = ref<HTMLElement | null>(null)
const aberto = ref(false)
const posicao = ref({ top: 0, left: 0 })

const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro']
const SEMANA = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']
const SEMANA_LONGA = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado']
const LARGURA = 296
const ALTURA = 372

const dois = (n: number) => String(n).padStart(2, '0')
const paraTexto = (d: Date) => `${dois(d.getDate())}/${dois(d.getMonth() + 1)}/${d.getFullYear()}`
const chave = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`
const mesmoDia = (a: Date | null, b: Date | null) => !!a && !!b && chave(a) === chave(b)

/** "18/01/2027" -> Date (só se a data existir). */
function lerData(texto: string): Date | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(texto.trim())
  if (!m) return null
  const d = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]))
  return d.getDate() === Number(m[1]) && d.getMonth() === Number(m[2]) - 1 ? d : null
}

const selecionada = computed(() => lerData(props.modelValue))
const hoje = ref(new Date())
const mes = ref(new Date(hoje.value.getFullYear(), hoje.value.getMonth(), 1))
/** Dia com o foco do teclado no calendário. */
const foco = ref(new Date(hoje.value))

const tituloMes = computed(() => `${MESES[mes.value.getMonth()]} de ${mes.value.getFullYear()}`)

/** 6 semanas (42 dias) a partir do domingo antes do dia 1: altura sempre igual. */
const dias = computed(() => {
  const ano = mes.value.getFullYear()
  const m = mes.value.getMonth()
  const inicio = 1 - new Date(ano, m, 1).getDay()
  return Array.from({ length: 42 }, (_, i) => new Date(ano, m, inicio + i))
})

function posicionar() {
  const r = caixa.value?.getBoundingClientRect()
  if (!r) return
  const left = Math.max(8, Math.min(r.left, window.innerWidth - LARGURA - 8))
  let top = r.bottom + 6
  // Sem espaço embaixo: abre para cima.
  if (top + ALTURA > window.innerHeight - 8 && r.top - ALTURA - 6 > 8) top = r.top - ALTURA - 6
  posicao.value = { top, left }
}

function abrir(focarCalendario = false) {
  if (!aberto.value) {
    hoje.value = new Date()
    const base = selecionada.value ?? hoje.value
    mes.value = new Date(base.getFullYear(), base.getMonth(), 1)
    foco.value = new Date(base)
    posicionar()
    aberto.value = true
  }
  if (focarCalendario) focarDia()
}

function fechar(voltarAoCampo = false) {
  aberto.value = false
  if (voltarAoCampo) campo.value?.focus()
}

function focarDia() {
  nextTick(() => painel.value?.querySelector<HTMLButtonElement>(`[data-dia="${chave(foco.value)}"]`)?.focus())
}

function escolher(d: Date) {
  emit('update:modelValue', paraTexto(d))
  fechar(true)
}

function trocarMes(delta: number) {
  mes.value = new Date(mes.value.getFullYear(), mes.value.getMonth() + delta, 1)
  // Mantém o foco no mesmo dia do mês novo (ou no último dia, se não existir).
  const ultimo = new Date(mes.value.getFullYear(), mes.value.getMonth() + 1, 0).getDate()
  foco.value = new Date(mes.value.getFullYear(), mes.value.getMonth(), Math.min(foco.value.getDate(), ultimo))
}

function moverFoco(dias: number) {
  const novo = new Date(foco.value.getFullYear(), foco.value.getMonth(), foco.value.getDate() + dias)
  foco.value = novo
  if (novo.getMonth() !== mes.value.getMonth() || novo.getFullYear() !== mes.value.getFullYear()) {
    mes.value = new Date(novo.getFullYear(), novo.getMonth(), 1)
  }
  focarDia()
}

function aoDigitar(evento: Event) {
  const alvo = evento.target as HTMLInputElement
  const valor = formatarDataDigitada(alvo.value)
  if (valor !== alvo.value) alvo.value = valor
  emit('update:modelValue', valor)
  // Data completa digitada: o calendário acompanha.
  const d = lerData(valor)
  if (d && aberto.value) {
    mes.value = new Date(d.getFullYear(), d.getMonth(), 1)
    foco.value = d
  }
}

function teclarCampo(evento: KeyboardEvent) {
  if (evento.key === 'ArrowDown' || (evento.key === 'Enter' && !aberto.value)) {
    evento.preventDefault()
    abrir(true)
  }
  else if (evento.key === 'Escape' && aberto.value) {
    // Fecha só o calendário, não o modal.
    evento.stopPropagation()
    fechar()
  }
  else if (evento.key === 'Tab') fechar()
}

function teclarPainel(evento: KeyboardEvent) {
  const acoes: Record<string, () => void> = {
    ArrowLeft: () => moverFoco(-1),
    ArrowRight: () => moverFoco(1),
    ArrowUp: () => moverFoco(-7),
    ArrowDown: () => moverFoco(7),
    PageUp: () => { trocarMes(-1); focarDia() },
    PageDown: () => { trocarMes(1); focarDia() },
    Home: () => moverFoco(-foco.value.getDay()),
    End: () => moverFoco(6 - foco.value.getDay())
  }
  if (evento.key === 'Escape') {
    evento.preventDefault()
    evento.stopPropagation()
    fechar(true)
    return
  }
  const acao = acoes[evento.key]
  if (acao && (evento.target as HTMLElement).dataset.dia) {
    evento.preventDefault()
    acao()
  }
}

/** Clique fora do campo e do calendário fecha. */
function aoTocarFora(evento: PointerEvent) {
  const alvo = evento.target as Node
  if (caixa.value?.contains(alvo) || painel.value?.contains(alvo)) return
  fechar()
}

function ligar(ligado: boolean) {
  if (!import.meta.client) return
  const metodo = ligado ? 'addEventListener' : 'removeEventListener'
  document[metodo]('pointerdown', aoTocarFora as EventListener, true)
  window[metodo]('resize', posicionar)
  window[metodo]('scroll', posicionar, true)
}
watch(aberto, ligar)
onBeforeUnmount(() => ligar(false))

function rotuloDia(d: Date) {
  return `${SEMANA_LONGA[d.getDay()]}, ${d.getDate()} de ${MESES[d.getMonth()]!.toLowerCase()} de ${d.getFullYear()}`
}
</script>

<template>
  <div>
    <label v-if="props.label" :for="id" class="mb-1.5 block text-sm text-muted-foreground">{{ props.label }}</label>

    <div ref="caixa" class="relative">
      <input
        :id="id"
        ref="campo"
        :value="props.modelValue"
        type="text"
        inputmode="numeric"
        autocomplete="off"
        :placeholder="props.placeholder"
        :aria-invalid="props.erro ? true : undefined"
        :aria-describedby="props.erro ? idErro : undefined"
        aria-haspopup="dialog"
        :aria-expanded="aberto"
        :aria-controls="aberto ? idCalendario : undefined"
        class="h-11 w-full cursor-pointer rounded-lg border bg-secondary pl-3 pr-10 text-sm text-foreground transition-[border-color,box-shadow] placeholder:text-muted-foreground/60 focus-visible:outline-none"
        :class="props.erro
          ? 'border-destructive focus-visible:ring-2 focus-visible:ring-destructive/50'
          : (aberto ? 'border-violet-500 ring-2 ring-violet-500/30' : 'border-border focus-visible:ring-2 focus-visible:ring-primary/50')"
        @input="aoDigitar"
        @click="abrir()"
        @keydown="teclarCampo"
      >
      <button
        type="button"
        tabindex="-1"
        class="absolute inset-y-0 right-0 flex w-10 items-center justify-center rounded-r-lg transition-colors"
        :class="aberto ? 'text-violet-600 dark:text-violet-300' : 'text-muted-foreground hover:text-foreground'"
        :aria-label="aberto ? 'Fechar calendário' : 'Abrir calendário'"
        @click="aberto ? fechar(true) : abrir(true)"
      >
        <i class="fa-regular fa-calendar" aria-hidden="true" />
      </button>
    </div>

    <p v-if="props.erro" :id="idErro" class="mt-1.5 text-xs text-red-600 dark:text-red-400">{{ props.erro }}</p>

    <Teleport to="body">
      <Transition name="calendario">
        <div
          v-if="aberto"
          :id="idCalendario"
          ref="painel"
          role="dialog"
          aria-modal="false"
          :aria-labelledby="idTituloMes"
          class="fixed z-[60] rounded-2xl border border-border bg-card p-3 text-card-foreground shadow-[0_20px_50px_-12px_rgb(0_0_0/0.35)]"
          :style="{ top: `${posicao.top}px`, left: `${posicao.left}px`, width: `${LARGURA}px` }"
          @keydown="teclarPainel"
        >
          <!-- Mês e setas -->
          <div class="mb-2 flex items-center justify-between gap-2 px-1">
            <button
              type="button"
              class="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              aria-label="Mês anterior"
              @click="trocarMes(-1)"
            >
              <i class="fa-solid fa-chevron-left text-xs" aria-hidden="true" />
            </button>
            <p :id="idTituloMes" class="text-sm" aria-live="polite">{{ tituloMes }}</p>
            <button
              type="button"
              class="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              aria-label="Próximo mês"
              @click="trocarMes(1)"
            >
              <i class="fa-solid fa-chevron-right text-xs" aria-hidden="true" />
            </button>
          </div>

          <!-- Dias -->
          <div role="grid" :aria-labelledby="idTituloMes">
            <div role="row" class="grid grid-cols-7">
              <span
                v-for="(s, i) in SEMANA"
                :key="s"
                role="columnheader"
                :aria-label="SEMANA_LONGA[i]"
                class="flex h-7 items-center justify-center text-[11px] text-muted-foreground"
              >{{ s }}</span>
            </div>
            <div v-for="semana in 6" :key="semana" role="row" class="grid grid-cols-7 gap-0.5">
              <span v-for="d in dias.slice((semana - 1) * 7, semana * 7)" :key="chave(d)" role="gridcell" :aria-selected="mesmoDia(d, selecionada)">
                <button
                  type="button"
                  :data-dia="chave(d)"
                  :tabindex="mesmoDia(d, foco) ? 0 : -1"
                  :aria-label="rotuloDia(d)"
                  :aria-current="mesmoDia(d, hoje) ? 'date' : undefined"
                  class="flex h-9 w-full items-center justify-center rounded-lg text-sm tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500/60"
                  :class="mesmoDia(d, selecionada)
                    ? 'bg-violet-600 text-white shadow-sm hover:bg-violet-600'
                    : [
                      d.getMonth() === mes.getMonth() ? 'text-foreground hover:bg-muted' : 'text-muted-foreground/45 hover:bg-muted/60',
                      mesmoDia(d, hoje) ? 'ring-1 ring-inset ring-violet-500/60 text-violet-700 dark:text-violet-300' : ''
                    ]"
                  @click="escolher(d)"
                >
                  {{ d.getDate() }}
                </button>
              </span>
            </div>
          </div>

          <!-- Atalhos -->
          <div class="mt-2 flex items-center justify-between border-t border-border px-1 pt-2">
            <button
              type="button"
              class="rounded-lg px-2 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              @click="emit('update:modelValue', ''); fechar(true)"
            >
              Limpar
            </button>
            <button
              type="button"
              class="rounded-lg px-2 py-1.5 text-xs text-violet-700 transition-colors hover:bg-violet-500/10 dark:text-violet-300"
              @click="escolher(new Date())"
            >
              Hoje
            </button>
          </div>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>

<style scoped>
.calendario-enter-active,
.calendario-leave-active {
  transition: opacity 0.14s ease, transform 0.14s ease;
}
.calendario-enter-from,
.calendario-leave-to {
  opacity: 0;
  transform: translateY(-4px) scale(0.98);
}
</style>
