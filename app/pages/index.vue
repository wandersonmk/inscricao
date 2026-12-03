<script setup lang="ts">
// Página inicial (referência: Stripe). Texto à esquerda e o cartão da turma à
// direita, como um resumo de compra. Depois: como funciona, dúvidas e chamada final.
// A pré-matrícula só aparece quando algum curso estiver aberto para ela.
// As palestras com inscrição no ar entram junto das turmas abertas (cartão
// verde, depois dos cursos); o "Palestras" do menu desce até a primeira.
import { APP } from '~/constants/app'
import { tomDaTurma } from '~/constants/turmas'

useHead({ title: 'Inscrições' })

const [{ data: cursos, error, status, refresh }, { data: palestras }] = await Promise.all([useCursosPublicos(), usePalestrasPublicas()])
const palestrasAbertas = computed(() => palestras.value.filter(p => p.situacao === 'aberta'))
const abertos = computed(() => cursos.value.filter(c => c.aceitaMatricula))
const comPre = computed(() => cursos.value.filter(c => c.aceitaPreMatricula))
/** Um curso só: ele vira o destaque e os botões já levam direto para ele. */
const destaque = computed(() => (abertos.value.length === 1 ? abertos.value[0]! : null))
const linkPrincipal = computed(() => (destaque.value ? `/matricula?curso=${destaque.value.id}` : '/matricula'))
/** Turmas lotadas (todas as vagas pagas): continuam à mostra, no fim, com "Turma lotada". */
const lotados = computed(() => cursos.value.filter(c => !c.aceitaMatricula && !c.matriculasEncerradas && turmaLotada(c)))
/** Matrícula fechada pela equipe: o curso segue à mostra com "Matrículas encerradas". */
const encerrados = computed(() => cursos.value.filter(c => c.matriculasEncerradas))
/** O que aparece nos cartões: as abertas primeiro, depois as lotadas e as encerradas. */
const vitrine = computed(() => [...abertos.value, ...lotados.value, ...encerrados.value])
/** Várias turmas (ou alguma palestra): cartões lado a lado no topo. */
const variasTurmas = computed(() => vitrine.value.length > 1 || palestras.value.length > 0)
/** Cartões no topo: cursos e palestras. */
const totalCartoes = computed(() => vitrine.value.length + palestras.value.length)
/** 3 ou mais: os cartões ficam em 3 colunas no computador. */
const tresColunas = computed(() => totalCartoes.value >= 3)
/** Seção "Turmas abertas" com os detalhes: só com mais de um curso no topo. */
const secaoTurmas = computed(() => variasTurmas.value && vitrine.value.length > 0)
/** 3 ou mais cursos: a seção de detalhes fica com 3 colunas no computador. */
const tresColunasDetalhes = computed(() => vitrine.value.length >= 3)
/** Disponíveis agora (cursos e palestras com inscrição aberta). */
const disponiveis = computed(() => abertos.value.length + palestrasAbertas.value.length)

// As seções alternam fundo tingido e branco, com ou sem "Turmas abertas".
const FUNDO_TINGIDO = 'border-y border-slate-900/[0.06] bg-gradient-to-b from-slate-50 via-slate-50 to-violet-50/60'
const FUNDO_BRANCO = 'bg-white'
const fundoComo = computed(() => (secaoTurmas.value ? FUNDO_BRANCO : FUNDO_TINGIDO))
const fundoLocal = computed(() => (secaoTurmas.value ? FUNDO_TINGIDO : FUNDO_BRANCO))
const fundoDuvidas = fundoComo

// Local das aulas: endereço, mapa e fotos das salas.
const enderecoCompleto = `${APP.local.endereco.replace(' · ', ' - ')}, ${APP.local.cidade.replace('/', ' - ')}, ${APP.local.cep}`
const linkMapa = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(enderecoCompleto)}`
const FOTOS = [
  { src: '/local/sala-1.webp', largura: 1200, altura: 540, alt: 'Sala de aula com mesas, cadeiras e projetor' },
  { src: '/local/sala-2.webp', largura: 1200, altura: 675, alt: 'Sala com mesa de reunião, cadeiras e TV na parede' },
  { src: '/local/sala-3.webp', largura: 1200, altura: 675, alt: 'Sala com mesa de reunião e o logotipo da Agzap Academy na TV' }
]
const { copiar } = useCopiar()
const enderecoCopiado = ref(false)
async function copiarEndereco() {
  if (!(await copiar(enderecoCompleto))) return
  enderecoCopiado.value = true
  setTimeout(() => { enderecoCopiado.value = false }, 2500)
}

/** Maior número de parcelas no cartão entre as turmas abertas. */
const maxParcelas = computed(() => Math.max(0, ...abertos.value.map(c => limitesParcelas(c).maximo)))
/** Todas as turmas com o mesmo parcelamento (sem juros e máximo). */
const parcelasIguais = computed(() => abertos.value.every(c => textoParcelas(c) === textoParcelas(abertos.value[0]!)))
const temJuros = computed(() => abertos.value.some(c => limitesParcelas(c).maximo > limitesParcelas(c).semJuros))

const numeros = [
  { valor: '2 min', rotulo: 'para preencher' },
  { valor: 'Sem papel', rotulo: 'tudo pela internet' },
  { valor: 'Pix ou cartão', rotulo: 'pagamento seguro' }
]

const passos = [
  { icone: 'fa-graduation-cap', titulo: 'Escolha o curso', texto: 'Veja a turma e o valor antes de começar.' },
  { icone: 'fa-pen-to-square', titulo: 'Preencha seus dados', texto: 'Uma pergunta por vez: nome, WhatsApp, CPF e endereço. Leva uns 2 minutos.' },
  { icone: 'fa-credit-card', titulo: 'Pague e pronto', texto: 'Pix ou cartão de crédito. Quando o pagamento cai, sua matrícula é confirmada na hora.' }
]

const duvidas = computed(() => [
  {
    pergunta: 'Quais são as formas de pagamento?',
    resposta: 'Pix ou cartão de crédito. Assim que você envia seus dados, aparece o Pix (QR Code e copia e cola) e o cartão de crédito, que você paga aqui mesmo no site, com segurança pelo Asaas. A matrícula é confirmada na hora em que o pagamento cai.'
  },
  ...(maxParcelas.value > 1
    ? [{
        pergunta: 'Posso parcelar?',
        resposta: (parcelasIguais.value && abertos.value[0]
          ? `Sim. No cartão de crédito, em até ${textoParcelas(abertos.value[0])}. No Pix, o pagamento é à vista.`
          : `Sim. No cartão de crédito, em até ${maxParcelas.value}x, conforme o curso (o parcelamento aparece em cada turma). No Pix, o pagamento é à vista.`)
          + (temJuros.value ? ' Nas parcelas com juros, o total inclui a taxa do cartão, e você vê o valor antes de pagar.' : '')
      }]
    : []),
  {
    pergunta: 'Onde são as aulas?',
    resposta: `Na Agzap Academy: ${APP.local.endereco}, ${APP.local.cidade} (CEP ${APP.local.cep}).`
  },
  {
    pergunta: 'Quando a minha matrícula fica confirmada?',
    resposta: 'Depois do pagamento, a equipe da Agzap Academy confere e confirma a sua matrícula. Qualquer novidade, falamos com você pelo WhatsApp que você informou.'
  },
  {
    pergunta: 'Por que vocês pedem CPF e endereço?',
    resposta: 'Eles são usados só para registrar a sua matrícula, e só a equipe da Academy tem acesso a esses dados.'
  },
  {
    pergunta: 'Errei um dado. E agora?',
    resposta: 'Antes de enviar, você confere tudo numa tela de revisão e pode alterar qualquer informação.'
  },
  ...(comPre.value.length
    ? [{
        pergunta: 'Ainda não decidi. Posso só deixar meu interesse?',
        resposta: 'Pode. Faça a pré-matrícula: você não paga nada agora e a equipe fala com você pelo WhatsApp.'
      }]
    : [])
])
</script>

<template>
  <div>
    <!-- ============ Topo ============ -->
    <!-- Uma turma: texto à esquerda e o cartão à direita. Várias: título no
         centro e as turmas lado a lado logo abaixo. -->
    <!-- Várias turmas: topo enxuto, para as turmas aparecerem logo, até em telas menores. -->
    <section
      class="mx-auto w-full px-4 pb-16 sm:px-6 lg:pb-24"
      :class="variasTurmas ? 'max-w-[90rem] pt-7 sm:pt-10 lg:pt-11' : 'grid max-w-7xl items-center gap-12 pt-10 sm:pt-16 lg:grid-cols-[1.1fr_0.9fr] lg:gap-16 lg:pt-20'"
    >
      <div :class="variasTurmas ? 'mx-auto max-w-4xl text-center' : 'text-center lg:text-left'">
        <!-- Selo de vidro com borda em degradê -->
        <NuxtLink
          v-if="abertos.length"
          :to="linkPrincipal"
          class="selo-topo surgir group inline-flex max-w-full items-center gap-2.5 rounded-full py-1 pl-1 pr-3.5 text-xs text-slate-600 transition-shadow"
        >
          <AppSelo tom="sucesso" ponto pulsar forma="pilula">Matrículas abertas</AppSelo>
          <span class="truncate">{{ destaque ? destaque.nome : `${abertos.length} turmas disponíveis` }}</span>
          <i class="fa-solid fa-arrow-right text-[10px] text-violet-500 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
        </NuxtLink>

        <h1
          class="surgir mt-5 text-balance text-[2rem] font-medium leading-[1.08] tracking-[-0.035em] text-slate-950 sm:text-[2.6rem] lg:text-[3.25rem]"
          style="--atraso: 60ms"
        >
          Sua matrícula na
          <span class="texto-marca">Agzap Academy</span>
          em poucos minutos
        </h1>
        <p
          class="surgir mx-auto mt-4 max-w-2xl text-pretty text-base leading-relaxed text-slate-600 sm:text-[17px]"
          :class="{ 'lg:mx-0': !variasTurmas }"
          style="--atraso: 120ms"
        >
          Escolha o curso, responda algumas perguntas rápidas e pague com Pix ou cartão de crédito. Sem fila e sem papelada.
        </p>

        <div
          v-if="abertos.length"
          class="surgir mt-7 flex flex-col items-stretch gap-3 sm:flex-row sm:items-center sm:justify-center"
          :class="{ 'lg:justify-start': !variasTurmas }"
          style="--atraso: 180ms"
        >
          <NuxtLink :to="linkPrincipal" class="botao-site botao-destaque group h-12 px-7 text-base">
            Começar minha matrícula
            <i class="fa-solid fa-arrow-right text-sm transition-transform group-hover:translate-x-1" aria-hidden="true" />
          </NuxtLink>
          <a href="#como-funciona" class="botao-vidro group h-12">
            Como funciona
            <i class="fa-solid fa-chevron-down text-[10px] text-violet-500 transition-transform group-hover:translate-y-0.5" aria-hidden="true" />
          </a>
        </div>

        <!-- Confiança, em uma linha (várias turmas; com uma turma ficam os números abaixo) -->
        <ul
          v-if="variasTurmas"
          class="surgir mx-auto mt-5 flex max-w-2xl flex-wrap items-center justify-center gap-x-6 gap-y-2 text-[13px] text-slate-500"
          style="--atraso: 240ms"
        >
          <li class="flex items-center gap-2"><i class="fa-solid fa-bolt text-[11px] text-violet-500" aria-hidden="true" />Leva uns 2 minutos</li>
          <li class="flex items-center gap-2"><i class="fa-solid fa-shield-halved text-[11px] text-violet-500" aria-hidden="true" />Pagamento seguro pelo Asaas</li>
          <li class="flex items-center gap-2"><i class="fa-solid fa-circle-check text-[11px] text-violet-500" aria-hidden="true" />Confirmação na hora</li>
        </ul>

        <dl v-if="!variasTurmas" class="surgir mx-auto mt-12 grid max-w-lg grid-cols-3 divide-x divide-slate-900/[0.07] lg:mx-0" style="--atraso: 240ms">
          <div v-for="n in numeros" :key="n.valor" class="px-3 first:pl-0 last:pr-0 sm:px-5">
            <dt class="sr-only">{{ n.rotulo }}</dt>
            <dd class="text-base font-medium tracking-tight text-slate-900 sm:text-lg">{{ n.valor }}</dd>
            <dd class="mt-0.5 text-xs text-slate-500">{{ n.rotulo }}</dd>
          </div>
        </dl>
      </div>

      <!-- Várias turmas: lado a lado, abaixo do título, cada uma com a sua cor.
           Quebra conforme a tela: 1 coluna no celular, 2 no tablet e 3 no
           computador; a última linha incompleta fica centralizada. -->
      <div
        v-if="variasTurmas"
        class="surgir mx-auto mt-9 w-full lg:mt-10"
        :class="tresColunas ? 'max-w-xl md:max-w-none' : 'max-w-xl md:max-w-5xl'"
        style="--atraso: 220ms"
      >
        <div class="mb-4 flex items-center gap-3 px-1">
          <h2 class="shrink-0 text-sm font-medium text-slate-700">{{ disponiveis ? 'Turmas abertas' : 'Turmas' }}</h2>
          <span class="h-px flex-1 bg-gradient-to-r from-slate-900/10 to-transparent" aria-hidden="true" />
          <AppSelo v-if="disponiveis" tom="sucesso" ponto>{{ disponiveis }} {{ disponiveis === 1 ? 'disponível' : 'disponíveis' }}</AppSelo>
          <AppSelo v-else tom="aviso">Todas esgotadas</AppSelo>
        </div>
        <div class="flex flex-wrap justify-center gap-5">
          <InscricaoTurmaDestaque
            v-for="(curso, i) in vitrine"
            :key="curso.id"
            :curso="curso"
            :tom="tomDaTurma(i)"
            class="w-full md:w-[calc((100%_-_1.25rem)/2)]"
            :class="{ 'lg:w-[calc((100%_-_2.5rem)/3)]': tresColunas }"
          />
          <!-- Palestras (cartão verde), depois dos cursos; a 1ª é o destino do "Palestras" do menu -->
          <InscricaoPalestraDestaque
            v-for="(p, i) in palestras"
            :id="i === 0 ? 'palestras' : undefined"
            :key="p.codigo"
            :palestra="p"
            class="w-full scroll-mt-28 md:w-[calc((100%_-_1.25rem)/2)]"
            :class="{ 'lg:w-[calc((100%_-_2.5rem)/3)]': tresColunas }"
          />
        </div>
        <div class="mt-4 flex flex-wrap items-center justify-between gap-3 px-1">
          <AppPagamentos />
          <a v-if="secaoTurmas" href="#turmas" class="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs text-violet-700 transition-colors hover:bg-violet-50">
            Ver detalhes das turmas
            <i class="fa-solid fa-chevron-down text-[9px]" aria-hidden="true" />
          </a>
        </div>
      </div>

      <!-- Uma turma (ou carregando, erro, nenhuma): cartão à direita, como no checkout -->
      <div v-else class="surgir relative mx-auto w-full max-w-md lg:max-w-none" style="--atraso: 160ms">
        <div class="aura" aria-hidden="true" />

        <div v-if="status === 'pending'" class="cartao-site relative h-[420px] motion-safe:animate-pulse" />

        <div v-else-if="error" class="cartao-site relative p-8 text-center">
          <p class="text-sm text-slate-600">Não conseguimos carregar as turmas agora.</p>
          <button type="button" class="mt-4 inline-flex h-10 items-center rounded-full px-5 text-sm text-slate-700 ring-1 ring-inset ring-slate-900/10 hover:bg-slate-50" @click="refresh()">
            Tentar de novo
          </button>
        </div>

        <div v-else-if="!abertos.length" class="cartao-site relative p-8 text-center">
          <span class="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-violet-50 text-violet-600 ring-1 ring-inset ring-violet-600/10">
            <i class="fa-regular fa-calendar" aria-hidden="true" />
          </span>
          <p class="mt-4 font-medium">No momento não há turmas com matrícula aberta.</p>
          <p class="mt-1 text-sm text-slate-500">
            {{ comPre.length ? 'Você já pode deixar seu interesse na pré-matrícula.' : 'Volte em breve para ver as próximas turmas.' }}
          </p>
          <NuxtLink v-if="comPre.length" to="/pre-matricula" class="botao-site mt-6 h-12 w-full rounded-xl">Fazer pré-matrícula</NuxtLink>
        </div>

        <InscricaoCursoCartao v-else-if="destaque" :curso="destaque" titulo-tag="h2" class="relative" />
      </div>
    </section>

    <!-- ============ Turmas abertas (só com várias turmas; fundo tingido) ============ -->
    <section v-if="secaoTurmas" id="turmas" class="scroll-mt-16 border-y border-slate-900/[0.06] bg-gradient-to-b from-slate-50 via-slate-50 to-violet-50/60" aria-labelledby="titulo-turmas">
      <div class="mx-auto w-full max-w-7xl px-4 py-20 sm:px-6 lg:py-28">
        <header class="mx-auto max-w-2xl text-center">
          <AppSelo tom="sucesso" ponto pulsar forma="pilula">Turmas abertas</AppSelo>
          <h2 id="titulo-turmas" class="mt-4 text-3xl font-medium tracking-[-0.025em] text-slate-950 sm:text-4xl">Escolha a sua turma</h2>
          <p class="mt-4 text-slate-600">Veja carga horária, datas e valor de cada curso antes de começar.</p>
        </header>
        <div class="mt-14 grid items-stretch gap-6" :class="vitrine.length > 1 ? ['md:grid-cols-2', { 'lg:grid-cols-3': tresColunasDetalhes }] : 'mx-auto max-w-xl'">
          <InscricaoCursoCartao
            v-for="(curso, i) in vitrine"
            :key="curso.id"
            :curso="curso"
            :tom="tomDaTurma(i)"
            :colunas-detalhes="tresColunasDetalhes ? 1 : 2"
            class="cartao-elevar"
          />
        </div>
      </div>
    </section>

    <!-- ============ Como funciona (tingido com uma turma; branco com várias) ============ -->
    <section id="como-funciona" class="scroll-mt-16" :class="fundoComo" aria-labelledby="titulo-como">
      <div class="mx-auto w-full max-w-7xl px-4 py-20 sm:px-6 lg:py-28">
        <header class="mx-auto max-w-2xl text-center">
          <AppSelo tom="marca" forma="pilula">Como funciona</AppSelo>
          <h2 id="titulo-como" class="mt-4 text-3xl font-medium tracking-[-0.025em] text-slate-950 sm:text-4xl">
            Da inscrição à matrícula confirmada em três passos
          </h2>
          <p class="mt-4 text-slate-600">Você faz tudo pelo celular ou pelo computador, no seu tempo.</p>
        </header>

        <ol class="mt-14 grid gap-6 md:grid-cols-3">
          <li v-for="(passo, i) in passos" :key="passo.titulo" class="cartao-site cartao-elevar relative p-7">
            <div class="flex items-center justify-between">
              <span class="flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-purple-500 text-white shadow-[0_6px_16px_-4px_rgb(124_58_237/0.55)]">
                <i class="fa-solid" :class="passo.icone" aria-hidden="true" />
              </span>
              <AppSelo>Passo {{ String(i + 1).padStart(2, '0') }}</AppSelo>
            </div>
            <h3 class="mt-7 text-lg font-medium tracking-tight text-slate-900">{{ passo.titulo }}</h3>
            <p class="mt-2 text-sm leading-relaxed text-slate-600">{{ passo.texto }}</p>
            <span
              v-if="i < passos.length - 1"
              class="absolute -right-[26px] top-1/2 z-10 hidden h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full bg-white text-violet-500 shadow-[0_0_0_1px_rgb(15_23_42/0.08),0_4px_10px_-2px_rgb(15_23_42/0.12)] md:flex"
              aria-hidden="true"
            >
              <i class="fa-solid fa-chevron-right text-[10px]" />
            </span>
          </li>
        </ol>

        <!-- Pré-matrícula (só com curso aberto para ela) -->
        <div v-if="comPre.length && abertos.length" class="cartao-site mt-6 flex flex-col items-center gap-5 p-6 text-center sm:flex-row sm:p-7 sm:text-left">
          <span class="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-600 ring-1 ring-inset ring-violet-600/10">
            <i class="fa-regular fa-lightbulb" aria-hidden="true" />
          </span>
          <div class="flex-1">
            <div class="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
              <h3 class="font-medium">Ainda está decidindo?</h3>
              <AppSelo tom="marca">Sem pagamento agora</AppSelo>
            </div>
            <p class="mt-1 text-sm text-slate-600">
              Deixe seu interesse em {{ comPre.map(c => c.nome).join(', ') }} e a equipe fala com você pelo WhatsApp.
            </p>
          </div>
          <NuxtLink
            to="/pre-matricula"
            class="inline-flex h-11 w-full shrink-0 items-center justify-center rounded-full bg-white px-5 text-sm text-slate-700 ring-1 ring-inset ring-slate-900/10 transition-colors hover:bg-slate-50 sm:w-auto"
          >Fazer pré-matrícula</NuxtLink>
        </div>
      </div>
    </section>

    <!-- ============ Local das aulas (alterna com "Como funciona") ============ -->
    <section id="local" class="scroll-mt-16" :class="fundoLocal" aria-labelledby="titulo-local">
      <div class="mx-auto w-full max-w-7xl px-4 py-20 sm:px-6 lg:py-28">
        <header class="mx-auto max-w-2xl text-center">
          <AppSelo tom="marca" forma="pilula" icone="fa-solid fa-location-dot">Local das aulas</AppSelo>
          <h2 id="titulo-local" class="mt-4 text-3xl font-medium tracking-[-0.025em] text-slate-950 sm:text-4xl">Aulas presenciais no Centro de Salto</h2>
          <p class="mt-4 text-slate-600">Veja onde fica a Agzap Academy e como são as nossas salas.</p>
        </header>

        <!-- Endereço -->
        <div class="cartao-site mx-auto mt-12 flex max-w-3xl flex-col gap-5 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div class="flex items-start gap-4">
            <span class="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-purple-500 text-white shadow-[0_6px_14px_-4px_rgb(124_58_237/0.55)]" aria-hidden="true">
              <i class="fa-solid fa-location-dot" />
            </span>
            <address class="not-italic">
              <p class="font-medium text-slate-900">{{ APP.local.endereco }}</p>
              <p class="mt-0.5 text-sm text-slate-500">{{ APP.local.cidade }} · CEP {{ APP.local.cep }}</p>
            </address>
          </div>
          <div class="flex flex-col gap-2 sm:flex-row sm:items-center">
            <a :href="linkMapa" target="_blank" rel="noopener" class="botao-site group h-11 px-5 text-sm">
              <i class="fa-solid fa-map-location-dot text-sm" aria-hidden="true" />
              Ver no mapa
            </a>
            <button
              type="button"
              class="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-white px-5 text-sm ring-1 ring-inset ring-slate-900/10 transition-colors hover:bg-slate-50"
              :class="enderecoCopiado ? 'text-emerald-700' : 'text-slate-700'"
              @click="copiarEndereco"
            >
              <i :class="enderecoCopiado ? 'fa-solid fa-check' : 'fa-regular fa-copy'" class="text-xs" aria-hidden="true" />
              {{ enderecoCopiado ? 'Endereço copiado!' : 'Copiar endereço' }}
            </button>
            <span class="sr-only" aria-live="polite">{{ enderecoCopiado ? 'Endereço copiado' : '' }}</span>
          </div>
        </div>

        <!-- Fotos das salas: lado a lado no computador; no celular, arrasta para o lado -->
        <ul class="-mx-4 mt-8 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-3 sm:mx-0 sm:grid sm:grid-cols-3 sm:gap-5 sm:overflow-visible sm:px-0 sm:pb-0" aria-label="Fotos das salas">
          <li v-for="foto in FOTOS" :key="foto.src" class="w-[84%] shrink-0 snap-center sm:w-auto">
            <figure class="cartao-site cartao-elevar overflow-hidden p-1.5">
              <img
                :src="foto.src"
                :width="foto.largura"
                :height="foto.altura"
                :alt="foto.alt"
                loading="lazy"
                decoding="async"
                class="aspect-[4/3] w-full rounded-xl object-cover"
              >
            </figure>
          </li>
        </ul>
      </div>
    </section>

    <!-- ============ Dúvidas (mesmo fundo de "Como funciona") ============ -->
    <section id="duvidas" class="scroll-mt-16" :class="fundoDuvidas" aria-labelledby="titulo-duvidas">
      <div class="mx-auto w-full max-w-7xl px-4 py-20 sm:px-6 lg:py-28">
        <header class="mx-auto max-w-2xl text-center">
          <AppSelo tom="marca" forma="pilula">Dúvidas</AppSelo>
          <h2 id="titulo-duvidas" class="mt-4 text-3xl font-medium tracking-[-0.025em] text-slate-950 sm:text-4xl">Perguntas frequentes</h2>
          <p class="mt-4 text-slate-600">O que as pessoas costumam perguntar antes de se matricular.</p>
        </header>

        <div class="mx-auto mt-14 max-w-3xl space-y-4">
          <details v-for="d in duvidas" :key="d.pergunta" class="duvida cartao-site group">
            <summary class="flex cursor-pointer list-none items-center justify-between gap-6 rounded-2xl px-5 py-5 text-left text-[15px] text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-violet-500 sm:px-6 [&::-webkit-details-marker]:hidden">
              {{ d.pergunta }}
              <span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-50 text-slate-500 ring-1 ring-inset ring-slate-900/10 transition-[transform,background-color,color] duration-200 group-open:rotate-45 group-open:bg-violet-600 group-open:text-white group-open:ring-violet-600">
                <i class="fa-solid fa-plus text-[11px]" aria-hidden="true" />
              </span>
            </summary>
            <p class="resposta -mt-1 px-5 pb-5 pr-16 text-sm leading-relaxed text-slate-600 sm:px-6 sm:pr-20">{{ d.resposta }}</p>
          </details>
        </div>
      </div>
    </section>

    <!-- ============ Chamada final ============ -->
    <section v-if="abertos.length" class="bg-white px-4 pb-24 sm:px-6">
      <div class="relative mx-auto w-full max-w-7xl overflow-hidden rounded-3xl bg-slate-950 px-6 py-14 text-center shadow-[0_0_0_1px_rgb(15_23_42/0.1),0_24px_48px_-12px_rgb(15_23_42/0.35),0_48px_96px_-32px_rgb(76_29_149/0.55)] sm:px-12 sm:py-16">
        <div class="pointer-events-none absolute inset-0 bg-[radial-gradient(55%_90%_at_50%_0%,theme(colors.violet.600/55%),transparent)]" aria-hidden="true" />
        <div class="grade-escura pointer-events-none absolute inset-0" aria-hidden="true" />
        <h2 class="relative text-3xl font-medium tracking-[-0.025em] text-white sm:text-4xl">Pronto para começar?</h2>
        <p class="relative mx-auto mt-3 max-w-md text-slate-300">
          Faça sua matrícula{{ destaque ? ` no ${destaque.nome}` : '' }} agora. Leva uns 2 minutos.
        </p>
        <NuxtLink
          :to="linkPrincipal"
          class="group relative mt-8 inline-flex h-12 items-center justify-center gap-2 rounded-full bg-white px-6 text-[15px] text-slate-900 shadow-lg shadow-violet-950/40 transition-transform hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950"
        >
          Começar minha matrícula
          <i class="fa-solid fa-arrow-right text-sm text-violet-600 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
        </NuxtLink>
      </div>
    </section>
  </div>
</template>

<style scoped>
/* Selo do topo: fundo branco e borda fina em degradê (violeta, fúcsia, azul). */
.selo-topo {
  border: 1px solid transparent;
  background:
    linear-gradient(#fff, #fff) padding-box,
    linear-gradient(90deg, rgb(167 139 250 / 0.7), rgb(240 171 252 / 0.7), rgb(125 211 252 / 0.7)) border-box;
  box-shadow: 0 1px 2px rgb(15 23 42 / 0.05), 0 8px 24px -12px rgb(124 58 237 / 0.35);
}
.selo-topo:hover {
  box-shadow: 0 1px 2px rgb(15 23 42 / 0.06), 0 10px 28px -10px rgb(124 58 237 / 0.5);
}

/* "Agzap Academy" no título: degradê que passa devagar pelas letras. */
.texto-marca {
  background-image: linear-gradient(90deg, #7c3aed, #a855f7, #d946ef, #a855f7, #7c3aed);
  background-size: 200% auto;
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
}

/* Botão principal: degradê do preto ao roxo (como todo .botao-site), um
   pouco maior, que puxa mais roxo no hover. */
.botao-destaque {
  background-image: linear-gradient(135deg, #0d0a14 0%, #2e1065 40%, #7c3aed 75%, #8b5cf6 100%);
  background-size: 160% 100%;
  background-position: 0% 50%;
  transition: background-position 0.5s ease, transform 0.2s ease-out, box-shadow 0.3s ease, filter 0.2s ease;
  box-shadow:
    inset 0 1px 0 rgb(255 255 255 / 0.22),
    0 1px 2px rgb(76 29 149 / 0.3),
    0 14px 30px -10px rgb(124 58 237 / 0.65);
}
.botao-destaque:hover {
  background-position: 100% 50%;
  box-shadow:
    inset 0 1px 0 rgb(255 255 255 / 0.25),
    0 1px 2px rgb(76 29 149 / 0.3),
    0 18px 40px -10px rgb(147 51 234 / 0.75);
}

/* Botão secundário de vidro: deixa ver o degradê do fundo. */
.botao-vidro {
  @apply inline-flex items-center justify-center gap-2 rounded-full bg-white/70 px-7 text-[15px] text-slate-700 ring-1 ring-inset ring-slate-900/10 backdrop-blur-md transition-[color,background-color,transform,box-shadow] duration-200 ease-out hover:bg-white hover:text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 motion-safe:active:scale-[0.97];
  box-shadow: 0 1px 2px rgb(15 23 42 / 0.05), 0 6px 16px -8px rgb(15 23 42 / 0.15);
}
/* Computador: acende com um halo violeta ao passar o mouse. */
@media (hover: hover) and (pointer: fine) {
  .botao-vidro:hover {
    box-shadow: 0 0 0 3px rgb(139 92 246 / 0.16), 0 1px 2px rgb(15 23 42 / 0.05), 0 10px 26px -8px rgb(124 58 237 / 0.45), 0 0 22px rgb(167 139 250 / 0.35);
  }
}

/* Dúvida aberta: contorno violeta e sombra um pouco maior. */
.duvida[open] {
  box-shadow:
    0 0 0 1px rgb(124 58 237 / 0.22),
    0 1px 2px rgb(15 23 42 / 0.06),
    0 10px 20px -6px rgb(15 23 42 / 0.10),
    0 32px 64px -16px rgb(76 29 149 / 0.3);
}

/* Luz colorida atrás do cartão da turma (gira devagar). */
.aura {
  position: absolute;
  inset: -12% -10%;
  border-radius: 48px;
  background:
    radial-gradient(40% 50% at 25% 25%, theme('colors.violet.400'), transparent 70%),
    radial-gradient(40% 50% at 80% 20%, theme('colors.fuchsia.300'), transparent 70%),
    radial-gradient(45% 50% at 75% 80%, theme('colors.sky.300'), transparent 70%),
    radial-gradient(40% 45% at 20% 85%, theme('colors.indigo.300'), transparent 70%);
  filter: blur(48px);
  opacity: 0.55;
  transform: rotate(-6deg);
}
.grade-escura {
  background-image:
    linear-gradient(to right, rgb(255 255 255 / 0.05) 1px, transparent 1px),
    linear-gradient(to bottom, rgb(255 255 255 / 0.05) 1px, transparent 1px);
  background-size: 48px 48px;
  mask-image: radial-gradient(ellipse 70% 80% at 50% 0%, black, transparent);
}

@media (prefers-reduced-motion: no-preference) {
  .surgir {
    animation: surgir 0.7s cubic-bezier(0.2, 0.7, 0.3, 1) both;
    animation-delay: var(--atraso, 0ms);
  }
  .aura {
    animation: girar 18s ease-in-out infinite alternate;
  }
  .texto-marca {
    animation: brilho-texto 9s linear infinite;
  }
  .duvida[open] .resposta {
    animation: surgir 0.3s ease-out;
  }
}
@keyframes surgir {
  from { opacity: 0; transform: translateY(14px); }
  to { opacity: 1; transform: translateY(0); }
}
@keyframes brilho-texto {
  to { background-position: 200% center; }
}
@keyframes girar {
  from { transform: rotate(-6deg) scale(1); }
  to { transform: rotate(4deg) scale(1.06); }
}
</style>
