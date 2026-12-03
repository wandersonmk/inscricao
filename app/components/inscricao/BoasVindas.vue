<script setup lang="ts">
import { APP } from '~/constants/app'
import type { DadosComprovante } from '~/utils/comprovante'

// Parabéns e boas-vindas quando o pagamento da matrícula é aprovado
// (<InscricaoBoasVindas :inscricao-id :nome :curso-nome :valor :curso :whatsapp :meio :parcelas />).
// Mostra só fatos: curso, dados da turma cadastrados no painel e o local.
// Embaixo, o comprovante de inscrição para baixar e mandar para a equipe.
const props = defineProps<{
  /** Id da inscrição (o número do comprovante sai dele). */
  inscricaoId: string
  nome: string
  cursoNome: string | null
  valor: number | null
  /** Curso escolhido na matrícula (para os dados da turma). */
  curso?: CursoPublico | null
  /** WhatsApp da equipe cadastrado no curso. */
  whatsapp?: string | null
  /** Como foi pago (Pix ou cartão). */
  meio?: MeioPagamento | null
  /** Parcelas no cartão. */
  parcelas?: number | null
}>()

const primeiroNome = computed(() => props.nome.trim().split(/\s+/)[0] || props.nome)

const formaPaga = computed(() => {
  if (props.meio === 'pix') return 'Pix · aprovado'
  if (props.meio === 'cartao') return props.parcelas && props.parcelas > 1 ? `Cartão em ${props.parcelas}x · aprovado` : 'Cartão · aprovado'
  return 'Aprovado'
})
const dicaComprovante = computed(() => {
  if (props.meio === 'cartao') return 'A compra aparece na fatura do seu cartão.'
  if (props.meio === 'pix') return 'O comprovante do Pix fica no app do seu banco.'
  return 'O comprovante fica no app do seu banco ou na fatura do cartão.'
})

const enderecoCompleto = `${APP.local.endereco.replace(' · ', ' - ')}, ${APP.local.cidade.replace('/', ' - ')}, ${APP.local.cep}`
const linkMapa = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(enderecoCompleto)}`

const turma = computed(() => {
  const c = props.curso
  const itens: { icone: string, rotulo: string, texto: string }[] = []
  if (c?.inicio) itens.push({ icone: 'fa-regular fa-calendar-check', rotulo: 'Primeiro encontro', texto: `${formatarDiaSemana(c.inicio)}, ${formatarDiaMes(c.inicio)}` })
  if (c?.agenda) itens.push({ icone: 'fa-regular fa-calendar', rotulo: 'Dias', texto: c.agenda })
  if (c?.horario) itens.push({ icone: 'fa-regular fa-clock', rotulo: 'Horário', texto: c.horario })
  const duracao = [c?.cargaHoras ? `${c.cargaHoras} horas` : '', c?.encontros ? `${c.encontros} encontros` : ''].filter(Boolean).join(' · ')
  if (duracao) itens.push({ icone: 'fa-solid fa-hourglass-half', rotulo: 'Duração', texto: duracao })
  if (c?.professor) itens.push({ icone: 'fa-solid fa-chalkboard-user', rotulo: 'Aulas com', texto: c.professor })
  itens.push({ icone: 'fa-solid fa-location-dot', rotulo: 'Local', texto: `${APP.local.endereco} · ${APP.local.cidade}` })
  return itens
})

const numero = numeroDaInscricao(props.inscricaoId)
const site = useRequestURL().host

/** Conversa com a equipe, pronta para anexar o comprovante. */
const linkEquipe = computed(() => {
  if (!props.whatsapp) return ''
  return linkWhatsApp(
    props.whatsapp,
    `Olá! Sou ${props.nome} e minha matrícula${props.cursoNome ? ` no ${props.cursoNome}` : ''} foi confirmada (inscrição nº ${numero}). Estou enviando o comprovante de inscrição para darmos andamento ao contrato.`
  )
})

const dadosComprovante = computed<DadosComprovante>(() => ({
  nome: props.nome.trim(),
  curso: props.cursoNome,
  turma: turma.value.filter(t => t.rotulo !== 'Local').map(({ rotulo, texto }) => ({ rotulo, texto })),
  local: enderecoCompleto,
  pagamento: formaPaga.value.replace(' · aprovado', ''),
  valor: props.valor,
  numero,
  emitidoEm: new Date(),
  whatsappEquipe: props.whatsapp ? formatarTelefone(props.whatsapp.replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '')) : null,
  site
}))

const passos = [
  { rotulo: 'Dados enviados', icone: 'fa-check' },
  { rotulo: 'Pagamento', icone: 'fa-check' },
  { rotulo: 'Matrícula confirmada', icone: 'fa-graduation-cap' }
]

// Confete maior que o da confirmação: sai do ícone para todos os lados.
const CORES = ['#ffffff', '#fde68a', '#f9a8d4', '#a5f3fc', '#c4b5fd', '#86efac']
const confete = Array.from({ length: 34 }, (_, i) => {
  const angulo = (i / 34) * Math.PI * 2
  const distancia = 120 + ((i * 41) % 90)
  return {
    x: `${Math.round(Math.cos(angulo) * distancia)}px`,
    y: `${Math.round(Math.sin(angulo) * distancia * 0.75 - 20)}px`,
    giro: `${(i * 53) % 360}deg`,
    cor: CORES[i % CORES.length],
    atraso: `${(i % 6) * 45}ms`,
    largura: i % 3 === 0 ? '11px' : '7px'
  }
})

// Leva o foco (e o leitor de tela) para o título ao aparecer.
const titulo = ref<HTMLElement | null>(null)
onMounted(() => titulo.value?.focus({ preventScroll: true }))
</script>

<template>
  <div class="boas-vindas cartao-site relative overflow-hidden">
    <!-- Topo em degradê: do preto ao roxo (pedido do dono, 02/12/2026) -->
    <div class="relative overflow-hidden bg-[linear-gradient(160deg,#000_0%,#2e1065_50%,#7c3aed_100%)] px-6 pb-10 pt-12 text-center text-white sm:px-10">
      <div class="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full bg-violet-400/25 blur-3xl" aria-hidden="true" />
      <div class="pointer-events-none absolute -bottom-24 -left-10 h-56 w-56 rounded-full bg-white/5 blur-3xl" aria-hidden="true" />

      <div class="relative mx-auto h-20 w-20">
        <span
          v-for="(p, i) in confete"
          :key="i"
          class="confete absolute left-1/2 top-1/2 h-2 rounded-sm"
          :style="{ '--x': p.x, '--y': p.y, '--giro': p.giro, '--atraso': p.atraso, background: p.cor, width: p.largura }"
          aria-hidden="true"
        />
        <span class="icone relative flex h-20 w-20 items-center justify-center rounded-full bg-white text-3xl text-violet-700 shadow-[0_12px_32px_-8px_rgb(46_16_101/0.6)]">
          <span class="anel absolute inset-0 rounded-full bg-white" aria-hidden="true" />
          <i class="fa-solid fa-graduation-cap relative" aria-hidden="true" />
        </span>
      </div>

      <p class="relative mt-7 inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs ring-1 ring-inset ring-white/30 backdrop-blur">
        <i class="fa-solid fa-circle-check text-[11px] text-emerald-300" aria-hidden="true" />
        Pagamento aprovado
      </p>
      <h1 ref="titulo" tabindex="-1" class="relative mt-3 text-3xl font-semibold tracking-[-0.025em] outline-none sm:text-4xl">
        Parabéns, {{ primeiroNome }}!
      </h1>
      <p class="relative mx-auto mt-3 max-w-md text-[15px] leading-relaxed text-white/85 [text-wrap:balance]">
        Sua matrícula<template v-if="props.cursoNome"> no <span class="text-white">{{ props.cursoNome }}</span></template> está confirmada.
        <span class="whitespace-nowrap">Boas-vindas</span> à {{ APP.nome }}!
      </p>
    </div>

    <!-- Andamento: tudo feito -->
    <ol class="mx-auto flex max-w-sm items-start px-6 pt-7 text-[11px] sm:text-xs" aria-label="Andamento da matrícula">
      <template v-for="(p, i) in passos" :key="p.rotulo">
        <li class="flex w-20 flex-col items-center gap-1.5 sm:w-24">
          <span class="flex h-7 w-7 items-center justify-center rounded-full bg-emerald-500 text-white">
            <i class="fa-solid text-[11px]" :class="p.icone" aria-hidden="true" />
          </span>
          <span :class="i === passos.length - 1 ? 'font-medium text-emerald-700' : 'text-slate-500'">{{ p.rotulo }}</span>
        </li>
        <li v-if="i < passos.length - 1" class="mt-3.5 h-px flex-1 bg-emerald-300" aria-hidden="true" />
      </template>
    </ol>

    <!-- Sua turma -->
    <section class="px-6 pb-7 pt-7 sm:px-10" aria-labelledby="titulo-turma">
      <h2 id="titulo-turma" class="text-sm font-medium text-slate-900">Sua turma</h2>
      <dl class="mt-4 grid gap-x-6 gap-y-4 sm:grid-cols-2">
        <div v-for="item in turma" :key="item.rotulo" class="flex items-start gap-3">
          <span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-violet-50 text-violet-600 ring-1 ring-inset ring-violet-600/10">
            <i class="text-[13px]" :class="item.icone" aria-hidden="true" />
          </span>
          <div class="min-w-0">
            <dt class="text-xs text-slate-500">{{ item.rotulo }}</dt>
            <dd class="text-sm text-slate-900">{{ item.texto }}</dd>
          </div>
        </div>
      </dl>
      <a :href="linkMapa" target="_blank" rel="noopener" class="mt-5 inline-flex items-center gap-2 text-sm text-violet-700 underline-offset-2 hover:underline">
        <i class="fa-solid fa-map-location-dot text-xs" aria-hidden="true" />
        Ver o local no mapa
      </a>
    </section>

    <!-- Recibo e próximos passos -->
    <div class="border-t border-dashed border-slate-200 bg-slate-50/70 px-6 py-6 sm:px-10">
      <dl class="space-y-3 text-sm">
        <div class="flex items-center justify-between gap-6">
          <dt class="text-slate-500">Pagamento</dt>
          <dd class="text-right text-slate-700">{{ formaPaga }}</dd>
        </div>
        <div class="flex items-center justify-between gap-6 border-t border-slate-900/[0.06] pt-3">
          <dt class="text-slate-700">Total pago</dt>
          <dd class="text-2xl font-medium tracking-tight text-slate-950 tabular-nums">{{ formatarMoeda(props.valor) }}</dd>
        </div>
      </dl>

      <p class="mt-3 flex gap-2.5 text-[13px] text-slate-500">
        <i class="fa-solid fa-receipt mt-0.5 w-4 text-center text-xs text-slate-400" aria-hidden="true" />
        {{ dicaComprovante }}
      </p>

      <InscricaoComprovante :dados="dadosComprovante" :link-whatsapp="linkEquipe" class="mt-6" />

      <NuxtLink
        to="/"
        class="mt-5 inline-flex h-12 w-full items-center justify-center rounded-xl bg-white text-[15px] text-slate-700 ring-1 ring-inset ring-slate-900/10 transition-colors hover:bg-slate-50"
      >
        Voltar para o início
      </NuxtLink>
    </div>
  </div>
</template>

<style scoped>
.boas-vindas {
  animation: subir 0.55s ease-out;
}
.icone {
  animation: aparecer 0.6s cubic-bezier(0.34, 1.56, 0.64, 1);
}
.anel {
  animation: onda 1.8s ease-out 0.35s 3;
  opacity: 0;
}
.confete {
  opacity: 0;
  animation: estourar 1.6s cubic-bezier(0.2, 0.7, 0.3, 1) var(--atraso) forwards;
}

@keyframes subir {
  from { opacity: 0; transform: translateY(14px) scale(0.98); }
  to { opacity: 1; transform: translateY(0) scale(1); }
}
@keyframes aparecer {
  from { transform: scale(0.3) rotate(-20deg); opacity: 0; }
  to { transform: scale(1) rotate(0); opacity: 1; }
}
@keyframes onda {
  0% { transform: scale(1); opacity: 0.5; }
  100% { transform: scale(2); opacity: 0; }
}
@keyframes estourar {
  0% { opacity: 1; transform: translate(-50%, -50%) rotate(0); }
  75% { opacity: 1; }
  100% { opacity: 0; transform: translate(calc(-50% + var(--x)), calc(-50% + var(--y) + 60px)) rotate(var(--giro)); }
}

@media (prefers-reduced-motion: reduce) {
  .boas-vindas,
  .icone,
  .anel {
    animation: none !important;
  }
  .confete {
    display: none;
  }
}
</style>
