<script setup lang="ts">
// Tela depois de salvar (<InscricaoConfirmacao />), no formato de recibo.
// Pré-matrícula: encerra aqui. Matrícula: mostra curso, valor e o pagamento.
// Com o Pix da Woovi, a tela confere sozinha e, quando o Pix cai, troca para
// a de parabéns e boas-vindas (<InscricaoBoasVindas />).
const props = defineProps<{
  resultado: ResultadoEnvio
  /** Parcelas sem juros do curso escolhido (vem da página). */
  parcelas?: number | null
  /** Curso escolhido (dados da turma na tela de boas-vindas). */
  curso?: CursoPublico | null
}>()

const matricula = computed(() => props.resultado.tipo === 'matricula')
const pago = ref(props.resultado.status === 'pagamento_confirmado')

function aoPagar() {
  pago.value = true
  const suave = !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  window.scrollTo({ top: 0, behavior: suave ? 'smooth' : 'auto' })
}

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
    :nome="props.resultado.nome"
    :curso-nome="props.resultado.cursoNome"
    :valor="props.resultado.valor"
    :curso="props.curso"
    :whatsapp="props.resultado.whatsappComprovante"
  />
  <div v-else class="cartao cartao-site relative overflow-hidden">
    <div class="px-6 pb-8 pt-10 text-center sm:px-10">
      <!-- Ícone com confete -->
      <div class="relative mx-auto h-16 w-16">
        <span
          v-for="(p, i) in confete"
          :key="i"
          class="confete absolute left-1/2 top-1/2 h-2 rounded-sm"
          :style="{ '--x': p.x, '--y': p.y, '--giro': p.giro, '--atraso': p.atraso, background: p.cor, width: p.largura }"
          aria-hidden="true"
        />
        <span
          class="icone relative flex h-16 w-16 items-center justify-center rounded-full text-2xl text-white"
          :class="matricula ? 'bg-violet-600 shadow-[0_8px_24px_-6px_rgb(124_58_237/0.6)]' : 'bg-emerald-500 shadow-[0_8px_24px_-6px_rgb(16_185_129/0.6)]'"
        >
          <span class="anel absolute inset-0 rounded-full" :class="matricula ? 'bg-violet-500' : 'bg-emerald-500'" aria-hidden="true" />
          <i class="fa-solid fa-check relative" aria-hidden="true" />
        </span>
      </div>

      <div class="mt-6 flex justify-center">
        <AppSelo v-if="matricula" tom="aviso" ponto pulsar forma="pilula">Aguardando pagamento</AppSelo>
        <AppSelo v-else tom="sucesso" ponto forma="pilula">Recebida</AppSelo>
      </div>
      <h1 class="mt-3 text-2xl font-medium tracking-[-0.02em] text-slate-950 sm:text-3xl">
        {{ matricula ? 'Dados recebidos!' : 'Pré-matrícula recebida!' }}
      </h1>
      <p class="mx-auto mt-2 max-w-md text-slate-600">
        {{ !matricula
          ? 'Obrigado pelo interesse. A nossa equipe vai falar com você pelo WhatsApp.'
          : props.resultado.pix
            ? 'Pague com Pix e sua matrícula é confirmada na hora.'
            : 'Falta o pagamento para confirmar sua matrícula.' }}
      </p>

      <!-- Onde a pessoa está -->
      <ol v-if="matricula" class="mx-auto mt-8 flex max-w-sm items-start text-[11px] sm:text-xs" aria-label="Andamento da matrícula">
        <template v-for="(e, i) in etapas" :key="e.rotulo">
          <li class="flex w-20 flex-col items-center gap-1.5 sm:w-24" :aria-current="e.estado === 'atual' ? 'step' : undefined">
            <span
              class="flex h-7 w-7 items-center justify-center rounded-full"
              :class="{
                'bg-emerald-500 text-white': e.estado === 'feito',
                'passo-atual bg-violet-600 text-white': e.estado === 'atual',
                'bg-white text-slate-400 ring-1 ring-inset ring-slate-300': e.estado === 'depois'
              }"
            >
              <i class="fa-solid text-[11px]" :class="e.icone" aria-hidden="true" />
            </span>
            <span :class="e.estado === 'atual' ? 'font-medium text-violet-700' : 'text-slate-500'">{{ e.rotulo }}</span>
          </li>
          <li
            v-if="i < etapas.length - 1"
            class="mt-3.5 h-px flex-1"
            :class="i === 0 ? 'bg-gradient-to-r from-emerald-400 to-violet-400' : 'bg-slate-200'"
            aria-hidden="true"
          />
        </template>
      </ol>
    </div>

    <!-- Recibo -->
    <div class="border-t border-dashed border-slate-200 bg-slate-50/70 px-6 py-6 sm:px-10">
      <dl class="space-y-3 text-sm">
        <div class="flex items-start justify-between gap-6">
          <dt class="shrink-0 text-slate-500">{{ matricula ? 'Curso' : 'Curso de interesse' }}</dt>
          <dd class="break-words text-right font-medium text-slate-900">{{ props.resultado.cursoNome || props.resultado.cursoSugerido }}</dd>
        </div>
        <template v-if="matricula">
          <div class="flex items-center justify-between gap-6">
            <dt class="text-slate-500">Forma de pagamento</dt>
            <dd class="text-right text-slate-700">
              Pix ou cartão de crédito
              <span v-if="props.parcelas && props.parcelas > 1" class="block text-xs text-violet-700">cartão em até {{ props.parcelas }}x sem juros</span>
            </dd>
          </div>
          <div class="flex items-center justify-between gap-6 border-t border-slate-900/[0.06] pt-3">
            <dt class="text-slate-700">Total</dt>
            <dd class="text-2xl font-medium tracking-tight text-slate-950 tabular-nums">{{ formatarMoeda(props.resultado.valor) }}</dd>
          </div>
        </template>
      </dl>

      <!-- Pix pela Woovi: QR Code + copia e cola, confirma sozinho. Cartão pela InfinitePay. -->
      <template v-if="matricula && props.resultado.pix">
        <InscricaoPixWoovi
          class="mt-6"
          :inscricao-id="props.resultado.id"
          :pix="props.resultado.pix"
          :valor="props.resultado.valor"
          @pago="aoPagar"
        />
        <template v-if="props.resultado.linkPagamento">
          <div class="my-6 flex items-center gap-3 text-xs text-slate-400" aria-hidden="true">
            <span class="h-px flex-1 bg-slate-200" />
            ou pague no cartão de crédito
            <span class="h-px flex-1 bg-slate-200" />
          </div>
          <a
            :href="props.resultado.linkPagamento"
            target="_blank"
            rel="noopener"
            class="inline-flex h-12 w-full items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-white px-4 text-[15px] text-slate-800 ring-1 ring-inset ring-slate-900/10 transition-colors hover:bg-slate-50"
          >
            <i class="fa-regular fa-credit-card text-sm text-slate-500" aria-hidden="true" />
            Pagar no cartão<template v-if="props.parcelas && props.parcelas > 1"> em até {{ props.parcelas }}x sem juros</template>
          </a>
          <p class="mt-2.5 text-center text-xs leading-relaxed text-slate-500">
            O cartão abre em outra aba, no link seguro da InfinitePay. Depois de pagar, a equipe confere e confirma sua matrícula.
          </p>
        </template>
      </template>

      <template v-else-if="matricula">
        <a
          v-if="props.resultado.linkPagamento"
          :href="props.resultado.linkPagamento"
          target="_blank"
          rel="noopener"
          class="botao-site mt-6 h-14 w-full whitespace-nowrap rounded-xl px-4 text-[15px] sm:text-base"
        >
          <i class="fa-solid fa-lock text-sm" aria-hidden="true" />
          Pagar via Pix ou cartão de crédito
        </a>
        <div class="mt-4 flex flex-col items-center gap-2.5">
          <AppPagamentos />
          <p class="text-center text-xs leading-relaxed text-slate-500">
            O pagamento abre em outra aba, no link seguro da InfinitePay. Depois de pagar, a equipe confere e confirma sua matrícula.
          </p>
        </div>

        <!-- Pix direto (quando o curso tem chave) -->
        <template v-if="props.resultado.chavePix">
          <div class="my-6 flex items-center gap-3 text-xs text-slate-400" aria-hidden="true">
            <span class="h-px flex-1 bg-slate-200" />
            ou pague direto pelo Pix
            <span class="h-px flex-1 bg-slate-200" />
          </div>
          <InscricaoPagamentoPix
            :chave="props.resultado.chavePix"
            :titular="props.resultado.pixTitular"
            :whatsapp="props.resultado.whatsappComprovante"
            :valor="props.resultado.valor"
            :curso="props.resultado.cursoNome"
            :nome="props.resultado.nome"
          />
        </template>
      </template>

      <NuxtLink
        v-else
        to="/"
        class="mt-6 inline-flex h-12 w-full items-center justify-center rounded-xl bg-white text-[15px] text-slate-700 ring-1 ring-inset ring-slate-900/10 transition-colors hover:bg-slate-50"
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
