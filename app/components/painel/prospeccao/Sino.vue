<script setup lang="ts">
// Sininho do follow-up (<PainelProspeccaoSino />), na barra do painel e na
// página Prospecção: contador e a lista dos contatos amarelos e vermelhos
// (os vermelhos primeiro), cada um com link que abre o contato. Os dois
// sininhos leem o mesmo estado (useFollowUp): uma consulta só.
// Abre e fecha no clique; Esc ou clique fora fecham e o foco volta ao botão.
const props = withDefaults(defineProps<{
  /** Lado em que a lista abre no computador (no celular ocupa a largura da tela). */
  alinhar?: 'direita' | 'esquerda'
}>(), { alinhar: 'direita' })

const { itens, total, carregando, erro, atualizar, acompanhar } = useFollowUp()
acompanhar()

const aberto = ref(false)
const raiz = ref<HTMLElement | null>(null)
const botao = ref<HTMLButtonElement | null>(null)
const painel = ref<HTMLElement | null>(null)
const idPainel = useId()

const rotulo = computed(() => (total.value
  ? `Follow-up: ${textoContatosParaLigar(total.value)}`
  : 'Follow-up: nenhum contato para ligar agora'))

async function abrir() {
  aberto.value = true
  void atualizar()
  await nextTick()
  painel.value?.focus()
}

function fechar(devolverFoco = true) {
  if (!aberto.value) return
  aberto.value = false
  if (devolverFoco) botao.value?.focus()
}

function aoTeclar(e: KeyboardEvent) {
  if (e.key === 'Escape' && aberto.value) {
    e.stopPropagation()
    fechar()
  }
}

function aoClicarFora(e: PointerEvent) {
  if (aberto.value && raiz.value && !raiz.value.contains(e.target as Node)) fechar(false)
}

// Foco saiu do sininho (Tab para fora): fecha.
function aoSairFoco(e: FocusEvent) {
  const destino = e.relatedTarget as Node | null
  if (destino && raiz.value && !raiz.value.contains(destino)) fechar(false)
}

onMounted(() => document.addEventListener('pointerdown', aoClicarFora))
onBeforeUnmount(() => document.removeEventListener('pointerdown', aoClicarFora))
// Trocou de página (clicou num contato): fecha.
const rota = useRoute()
watch(() => rota.fullPath, () => fechar(false))

const quantos = computed(() => (total.value > itens.value.length ? `Os ${itens.value.length} mais urgentes de ${total.value}` : null))
</script>

<template>
  <div ref="raiz" class="relative" @keydown="aoTeclar" @focusout="aoSairFoco">
    <button
      ref="botao"
      type="button"
      class="relative inline-flex h-9 w-9 items-center justify-center rounded-lg border bg-card/80 text-sm shadow-sm transition-colors after:absolute after:-inset-1 after:content-[''] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
      :class="aberto
        ? 'border-violet-400 bg-violet-50 text-violet-800 dark:border-violet-400/50 dark:bg-violet-500/20 dark:text-violet-50'
        : 'border-border text-foreground hover:border-violet-300 hover:bg-violet-50 hover:text-violet-800 dark:hover:border-violet-500/40 dark:hover:bg-violet-500/10 dark:hover:text-violet-100'"
      :aria-label="rotulo"
      :title="rotulo"
      :aria-expanded="aberto"
      :aria-controls="idPainel"
      @click="aberto ? fechar() : abrir()"
    >
      <i class="fa-solid fa-bell text-[14px]" :class="total ? 'text-violet-600 dark:text-violet-300' : 'text-muted-foreground'" aria-hidden="true" />
      <span
        v-if="total"
        class="absolute -right-1.5 -top-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-medium leading-none text-white ring-2 ring-background tabular-nums"
        aria-hidden="true"
      >{{ contadorCurto(total) }}</span>
    </button>

    <Transition name="sino">
      <section
        v-if="aberto"
        :id="idPainel"
        ref="painel"
        tabindex="-1"
        :aria-label="rotulo"
        class="fixed inset-x-3 top-16 z-40 flex max-h-[min(32rem,calc(100dvh_-_5rem))] flex-col overflow-hidden rounded-2xl border border-border bg-card text-card-foreground shadow-2xl focus:outline-none sm:absolute sm:inset-x-auto sm:top-full sm:mt-2 sm:w-96"
        :class="props.alinhar === 'direita' ? 'sm:right-0' : 'sm:left-0'"
      >
        <header class="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
          <div class="min-w-0">
            <h2 class="text-sm font-medium">Follow-up</h2>
            <p class="text-xs text-muted-foreground">Contatos para ligar: urgentes e próximos</p>
          </div>
          <button
            type="button"
            class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
            aria-label="Atualizar o follow-up"
            title="Atualizar"
            :disabled="carregando"
            @click="atualizar()"
          >
            <i class="fa-solid fa-rotate-right text-xs" :class="{ 'motion-safe:animate-spin': carregando }" aria-hidden="true" />
          </button>
        </header>

        <div class="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          <p v-if="erro && !itens.length" role="alert" class="px-4 py-6 text-center text-sm text-muted-foreground">
            Não carregou.
            <button type="button" class="underline underline-offset-2" @click="atualizar()">Tentar de novo</button>
          </p>
          <div v-else-if="carregando && !itens.length" class="space-y-2 p-4" aria-hidden="true">
            <div v-for="n in 3" :key="n" class="h-12 rounded-xl bg-muted motion-safe:animate-pulse" />
          </div>
          <div v-else-if="!itens.length" class="px-4 py-8 text-center">
            <span class="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
              <i class="fa-solid fa-check" aria-hidden="true" />
            </span>
            <p class="mt-2 text-sm text-muted-foreground">Nenhum contato urgente ou próximo. Tudo em dia.</p>
          </div>
          <ul v-else class="divide-y divide-border">
            <li v-for="item in itens" :key="item.id">
              <NuxtLink
                :to="{ path: '/painel/prospeccao', query: { contato: item.id } }"
                class="flex items-start gap-3 px-4 py-3 transition-colors hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-violet-500"
              >
                <PainelAvatar :nome="nomeDoContato(item)" tamanho="sm" />
                <span class="min-w-0 flex-1">
                  <span class="block truncate text-sm">{{ nomeDoContato(item) }}</span>
                  <span class="block truncate text-xs text-muted-foreground">
                    {{ item.curso || 'Sem curso definido' }} · {{ textoDoRetorno(item.retorno_em, item.retorno_mes) }}
                  </span>
                  <span class="mt-1 block"><PainelProspeccaoPrazo :retorno="item.retorno_em" :so-mes="item.retorno_mes" /></span>
                </span>
                <i class="fa-solid fa-chevron-right mt-2 text-[10px] text-muted-foreground" aria-hidden="true" />
              </NuxtLink>
            </li>
          </ul>
        </div>

        <footer class="flex items-center justify-between gap-3 border-t border-border bg-muted/30 px-4 py-2.5 text-xs">
          <span class="text-muted-foreground">{{ quantos ?? (total ? textoContatosParaLigar(total) : '') }}</span>
          <NuxtLink
            :to="{ path: '/painel/prospeccao', query: { aba: 'follow-up' } }"
            class="inline-flex min-h-[2.25rem] items-center gap-1.5 rounded-lg px-2 text-violet-700 transition-colors hover:bg-violet-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 dark:text-violet-300 dark:hover:bg-violet-500/10"
          >
            Ver o follow-up <i class="fa-solid fa-arrow-right text-[10px]" aria-hidden="true" />
          </NuxtLink>
        </footer>
      </section>
    </Transition>
  </div>
</template>

<style scoped>
.sino-enter-active,
.sino-leave-active {
  transition: opacity 0.15s ease, transform 0.15s ease;
}
.sino-enter-from,
.sino-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}
@media (prefers-reduced-motion: reduce) {
  .sino-enter-active,
  .sino-leave-active {
    transition: none;
  }
}
</style>
