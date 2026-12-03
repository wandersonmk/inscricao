<script setup lang="ts">
// Tela depois de salvar (<InscricaoConfirmacao />), no formato de recibo.
// Pré-matrícula: encerra aqui. Matrícula: mostra curso, valor e o pagamento.
// Com o Asaas (Pix e cartão), a tela confere sozinha e, quando o pagamento
// cai, troca para a de parabéns e boas-vindas (<InscricaoBoasVindas />).
const props = defineProps<{
  resultado: ResultadoEnvio
  /** Parcelas sem juros do curso escolhido (vem da página). */
  parcelas?: number | null
  /** Curso escolhido (dados da turma na tela de boas-vindas). */
  curso?: CursoPublico | null
  /** Aberta pelo link de pagamento que a equipe enviou (/pagar/:id). */
  link?: boolean
}>()

const primeiroNome = props.resultado.nome.trim().split(/\s+/)[0] ?? ''

const matricula = computed(() => props.resultado.tipo === 'matricula')
const pago = ref(props.resultado.status === 'pagamento_confirmado')
const meioPago = ref<MeioPagamento | null>(null)
const parcelasPagas = ref<number | null>(null)
const totalPago = ref<number | null>(null)

/** Máximo de parcelas no cartão (do Asaas, quando ligado; senão, do curso). */
const opcoesCartao = props.resultado.cartao?.opcoes ?? []
const maxCartao = opcoesCartao.length
const textoCartao = opcoesCartao.length
  ? textoParcelas({ parcelas: opcoesCartao.filter(o => !o.juros).length, parcelasMax: opcoesCartao.length })
  : textoParcelas({ parcelas: props.parcelas ?? null, parcelasMax: props.curso?.parcelasMax, valor: props.curso?.valor })

/** Pagamento online pelo Asaas (Pix e/ou cartão). Sem ele, vale o link e a chave do curso. */
const online = matricula.value && !pago.value && (props.resultado.pix !== null || props.resultado.cartao !== null)
const aba = ref<'pix' | 'cartao'>(props.resultado.pix ? 'pix' : 'cartao')
const duasFormas = props.resultado.pix !== null && props.resultado.cartao !== null

function aoPagar(situacao: SituacaoPagamento) {
  meioPago.value = situacao.meio
  parcelasPagas.value = situacao.parcelas
  totalPago.value = situacao.total
  pago.value = true
  const suave = !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  window.scrollTo({ top: 0, behavior: suave ? 'smooth' : 'auto' })
}

const conferir = online ? useConferirPagamento(props.resultado.id, aoPagar) : null

// Confete: pedacinhos que saem do ícone e caem (só com animação ligada).
const CORES = ['#7c3aed', '#c026d3', '#a78bfa', '#f472b6', '#38bdf8', '#34d399']
const confete = Array.from({ length: 22 }, (_, i) => {
  const angulo = (i / 22) * Math.PI * 2
  const distancia = 90 + ((i * 37) % 60)
  return {
    x: `${Math.round(Math.cos(angulo) * distancia)}px`,
    y: `${Math.round(Math.sin(angulo) * distancia * 0.7 - 30)}px`,
    giro: `${(i * 47) % 360}deg`,
    cor: CORES[i % CORES.length],
    atraso: `${(i % 5) * 40}ms`,
    largura: i % 3 === 0 ? '10px' : '7px'
  }
})

const etapas = [
  { rotulo: 'Dados enviados', icone: 'fa-check', estado: 'feito' },
  { rotulo: 'Pagamento', icone: 'fa-credit-card', estado: 'atual' },
  { rotulo: 'Matrícula confirmada', icone: 'fa-graduation-cap', estado: 'depois' }
] as const
</script>

<template>
  <InscricaoBoasVindas
    v-if="matricula && pago"
    :inscricao-id="props.resultado.id"
    :nome="props.resultado.nome"
    :curso-nome="props.resultado.cursoNome"
    :valor="totalPago ?? props.resultado.valor"
    :curso="props.curso"
    :whatsapp="props.resultado.whatsappComprovante"
    :meio="meioPago"
    :parcelas="parcelasPagas"
  />
  <div v-else class="cartao cartao-site relative overflow-hidden">
    <div class="px-5 pb-5 pt-7 text-center sm:px-8">
      <!-- Ícone com confete -->
      <div class="relative mx-auto h-12 w-12">
        <span
          v-for="(p, i) in confete"
          :key="i"
          class="confete absolute left-1/2 top-1/2 h-2 rounded-sm"
          :style="{ '--x': p.x, '--y': p.y, '--giro': p.giro, '--atraso': p.atraso, background: p.cor, width: p.largura }"
          aria-hidden="true"
        />
        <span
          class="icone relative flex h-12 w-12 items-center justify-center rounded-full text-xl text-white"
          :class="matricula ? 'bg-violet-600 shadow-[0_8px_24px_-6px_rgb(124_58_237/0.6)]' : 'bg-emerald-500 shadow-[0_8px_24px_-6px_rgb(16_185_129/0.6)]'"
        >
          <span class="anel absolute inset-0 rounded-full" :class="matricula ? 'bg-violet-500' : 'bg-emerald-500'" aria-hidden="true" />
          <i class="fa-solid fa-check relative" aria-hidden="true" />
        </span>
      </div>

      <div v-if="!matricula" class="mt-4 flex justify-center">
        <AppSelo tom="sucesso" ponto forma="pilula">Recebida</AppSelo>
      </div>
      <h1 class="mt-4 text-2xl font-medium leading-tight tracking-[-0.02em] text-slate-950">
        {{ !matricula ? 'Pré-matrícula recebida!' : props.link ? `Olá, ${primeiroNome}!` : 'Dados recebidos!' }}
      </h1>
      <p class="mx-auto mt-1.5 max-w-md text-[15px] leading-snug text-slate-700">
        {{ !matricula
          ? 'Obrigado pelo interesse. A nossa equipe vai falar com você pelo WhatsApp.'
          : props.link
            ? 'Este é o pagamento da sua matrícula. Assim que ele chegar, ela é confirmada aqui mesmo.'
            : online
              ? 'Agora falta só o pagamento. Assim que ele chegar, sua matrícula é confirmada aqui mesmo.'
              : 'Falta o pagamento para confirmar sua matrícula.' }}
      </p>

      <!-- Onde a pessoa está -->
      <ol v-if="matricula" class="mx-auto mt-5 flex max-w-sm items-start text-[13px]" aria-label="Andamento da matrícula">
        <template v-for="(e, i) in etapas" :key="e.rotulo">
          <li class="flex w-20 flex-col items-center gap-1.5 sm:w-24" :aria-current="e.estado === 'atual' ? 'step' : undefined">
            <span
              class="flex h-7 w-7 items-center justify-center rounded-full"
              :class="{
                'bg-emerald-600 text-white': e.estado === 'feito',
                'passo-atual bg-violet-600 text-white': e.estado === 'atual',
                'bg-white text-slate-500 ring-1 ring-inset ring-slate-400': e.estado === 'depois'
              }"
            >
              <i class="fa-solid text-[11px]" :class="e.icone" aria-hidden="true" />
            </span>
            <span class="leading-snug" :class="e.estado === 'atual' ? 'font-medium text-violet-800' : 'text-slate-600'">
              {{ e.rotulo }}<span v-if="e.estado === 'atual'" class="sr-only"> (agora)</span>
            </span>
          </li>
          <li
            v-if="i < etapas.length - 1"
            class="mt-3.5 h-px flex-1"
            :class="i === 0 ? 'bg-gradient-to-r from-emerald-500 to-violet-500' : 'bg-slate-300'"
            aria-hidden="true"
          />
        </template>
      </ol>
    </div>

    <!-- Recibo e pagamento -->
    <div class="border-t border-dashed border-slate-200 bg-slate-50/70 px-5 py-5 sm:px-8">
      <dl class="space-y-2.5 text-[15px]">
        <div class="flex items-start justify-between gap-6">
          <dt class="shrink-0 text-slate-600">{{ matricula ? 'Curso' : 'Curso de interesse' }}</dt>
          <dd class="break-words text-right font-medium text-slate-950">{{ props.resultado.cursoNome || props.resultado.cursoSugerido }}</dd>
        </div>
        <template v-if="matricula">
          <div v-if="!online" class="flex items-center justify-between gap-6">
            <dt class="text-slate-600">Forma de pagamento</dt>
            <dd class="text-right text-slate-800">
              Pix ou cartão de crédito
              <span v-if="textoCartao" class="block text-[13px] text-violet-700">cartão em até {{ textoCartao }}</span>
            </dd>
          </div>
          <div class="flex items-center justify-between gap-6 border-t border-slate-900/[0.08] pt-2.5">
            <dt class="text-slate-800">Valor a pagar</dt>
            <dd class="text-2xl font-medium tracking-tight text-slate-950 tabular-nums">{{ formatarMoeda(props.resultado.valor) }}</dd>
          </div>
        </template>
      </dl>

      <!-- Asaas: Pix (QR Code + copia e cola) ou cartão (fatura segura). Confirma sozinho. -->
      <div v-if="online" class="mt-5">
        <template v-if="duasFormas">
          <p id="rotulo-forma" class="mb-2 text-[15px] font-medium text-slate-950">Como você quer pagar?</p>
          <div role="tablist" aria-labelledby="rotulo-forma" class="grid grid-cols-2 gap-2.5">
            <button
              id="aba-pix"
              type="button"
              role="tab"
              aria-controls="painel-pagamento"
              :aria-selected="aba === 'pix'"
              class="relative flex min-h-[56px] flex-col items-center justify-center rounded-xl border bg-white px-2 py-2 text-center transition-[border-color,box-shadow,background-color] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-violet-500/20"
              :class="aba === 'pix' ? 'border-violet-600 bg-violet-50/50 shadow-[0_0_0_1px_theme(colors.violet.600)]' : 'border-slate-300 hover:border-slate-400'"
              @click="aba = 'pix'"
            >
              <i v-if="aba === 'pix'" class="fa-solid fa-circle-check absolute right-2 top-2 text-xs text-violet-600" aria-hidden="true" />
              <span class="flex items-center gap-1.5 text-[15px] text-slate-950">
                <i class="fa-brands fa-pix text-teal-600" aria-hidden="true" />
                Pix
              </span>
              <span class="text-[13px] text-slate-600">confirma na hora</span>
            </button>
            <button
              id="aba-cartao"
              type="button"
              role="tab"
              aria-controls="painel-pagamento"
              :aria-selected="aba === 'cartao'"
              class="relative flex min-h-[56px] flex-col items-center justify-center rounded-xl border bg-white px-2 py-2 text-center transition-[border-color,box-shadow,background-color] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-violet-500/20"
              :class="aba === 'cartao' ? 'border-violet-600 bg-violet-50/50 shadow-[0_0_0_1px_theme(colors.violet.600)]' : 'border-slate-300 hover:border-slate-400'"
              @click="aba = 'cartao'"
            >
              <i v-if="aba === 'cartao'" class="fa-solid fa-circle-check absolute right-2 top-2 text-xs text-violet-600" aria-hidden="true" />
              <span class="flex items-center gap-1.5 text-[15px] text-slate-950">
                <i class="fa-regular fa-credit-card text-slate-600" aria-hidden="true" />
                Cartão
              </span>
              <span class="text-[13px] text-slate-600">{{ maxCartao > 1 ? `em até ${maxCartao}x` : 'de crédito' }}</span>
            </button>
          </div>
        </template>

        <div
          id="painel-pagamento"
          :role="duasFormas ? 'tabpanel' : undefined"
          :aria-labelledby="duasFormas ? (aba === 'pix' ? 'aba-pix' : 'aba-cartao') : undefined"
          class="rounded-xl bg-white p-4 text-left ring-1 ring-inset ring-slate-900/10 sm:p-5"
          :class="duasFormas ? 'mt-2.5' : ''"
        >
          <InscricaoPixAsaas
            v-if="props.resultado.pix"
            v-show="aba === 'pix'"
            :pix="props.resultado.pix"
            :valor="props.resultado.valor"
          />
          <InscricaoCartaoAsaas
            v-if="props.resultado.cartao"
            v-show="aba === 'cartao'"
            :inscricao-id="props.resultado.id"
            :cartao="props.resultado.cartao"
            :valor="props.resultado.valor"
            @pago="(s) => conferir ? conferir.avisarPago(s) : aoPagar(s)"
          />
        </div>
        <p class="mt-3 flex items-center justify-center gap-1.5 text-[13px] text-slate-600">
          <i class="fa-solid fa-shield-halved text-[11px] text-emerald-600" aria-hidden="true" />
          Pagamento processado com segurança pelo Asaas.
        </p>
      </div>

      <template v-else-if="matricula">
        <!-- Reserva: só quando o Asaas não respondeu na hora da matrícula -->
        <template v-if="props.resultado.linkPagamento">
          <a
            :href="props.resultado.linkPagamento"
            target="_blank"
            rel="noopener"
            class="botao-site botao-escuro mt-5 h-12 w-full whitespace-nowrap rounded-xl px-4"
          >
            <i class="fa-solid fa-lock text-sm" aria-hidden="true" />
            Pagar via Pix ou cartão de crédito
          </a>
          <div class="mt-3 flex flex-col items-center gap-2.5">
            <AppPagamentos />
            <p class="text-center text-[13px] leading-relaxed text-slate-600">
              O pagamento abre em outra aba, no link seguro da InfinitePay. Depois de pagar, a equipe confere e confirma sua matrícula.
            </p>
          </div>
        </template>
        <p
          v-else-if="!props.resultado.chavePix"
          class="mt-5 rounded-xl bg-white px-4 py-3 text-[15px] leading-relaxed text-slate-700 ring-1 ring-inset ring-slate-900/10"
        >
          Sua matrícula está salva. A equipe vai chamar você no WhatsApp para combinar o pagamento.
        </p>

        <!-- Pix direto (quando o curso tem chave) -->
        <template v-if="props.resultado.chavePix">
          <div v-if="props.resultado.linkPagamento" class="my-5 flex items-center gap-3 text-[13px] text-slate-600" aria-hidden="true">
            <span class="h-px flex-1 bg-slate-300" />
            ou pague direto pelo Pix
            <span class="h-px flex-1 bg-slate-300" />
          </div>
          <InscricaoPagamentoPix
            :chave="props.resultado.chavePix"
            :titular="props.resultado.pixTitular"
            :whatsapp="props.resultado.whatsappComprovante"
            :valor="props.resultado.valor"
            :curso="props.resultado.cursoNome"
            :nome="props.resultado.nome"
            :class="props.resultado.linkPagamento ? '' : 'mt-5'"
          />
        </template>
      </template>

      <NuxtLink
        v-else
        to="/"
        class="mt-5 inline-flex h-12 w-full items-center justify-center rounded-xl bg-white text-[15px] text-slate-800 ring-1 ring-inset ring-slate-900/15 transition-colors hover:bg-slate-50"
      >
        Voltar para o início
      </NuxtLink>
    </div>
  </div>
</template>

<style scoped>
.cartao {
  animation: subir 0.5s ease-out;
}
.icone {
  animation: aparecer 0.55s cubic-bezier(0.34, 1.56, 0.64, 1);
}
.anel {
  animation: onda 1.6s ease-out 0.3s 2;
  opacity: 0;
}
.confete {
  opacity: 0;
  animation: estourar 1.3s cubic-bezier(0.2, 0.7, 0.3, 1) var(--atraso) forwards;
}
.passo-atual {
  animation: chamar 1.8s ease-in-out infinite;
}

@keyframes subir {
  from { opacity: 0; transform: translateY(14px); }
  to { opacity: 1; transform: translateY(0); }
}
@keyframes aparecer {
  from { transform: scale(0.3); opacity: 0; }
  to { transform: scale(1); opacity: 1; }
}
@keyframes onda {
  0% { transform: scale(1); opacity: 0.45; }
  100% { transform: scale(1.9); opacity: 0; }
}
@keyframes estourar {
  0% { opacity: 1; transform: translate(-50%, -50%) rotate(0); }
  70% { opacity: 1; }
  100% { opacity: 0; transform: translate(calc(-50% + var(--x)), calc(-50% + var(--y) + 40px)) rotate(var(--giro)); }
}
@keyframes chamar {
  0%, 100% { box-shadow: 0 0 0 0 rgb(124 58 237 / 0.4); }
  50% { box-shadow: 0 0 0 7px rgb(124 58 237 / 0); }
}

@media (prefers-reduced-motion: reduce) {
  .cartao,
  .icone,
  .anel,
  .passo-atual {
    animation: none !important;
  }
  .confete {
    display: none;
  }
}
</style>
