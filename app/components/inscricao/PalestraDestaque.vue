<script setup lang="ts">
// Uma palestra entre as turmas abertas do início (<InscricaoPalestraDestaque
// :palestra />): o mesmo formato do cartão de curso (<InscricaoTurmaDestaque>),
// mas com fundo verde em degradê, ícone de microfone e o selo "Palestra" para
// diferenciar. Mostra quando e onde, quem vai falar (nome e "quem é"), se é
// gratuita ou o valor, "Ver informações" (abre tudo sobre a palestra por cima
// da página, com o botão de inscrição) e o botão que leva ao link (/p/<codigo>).
const props = defineProps<{
  palestra: PalestraVitrine
}>()

/** Inscrições encerradas pela equipe: continua à mostra, sem inscrever. */
const encerrada = computed(() => props.palestra.situacao === 'encerrada')
/** Sem inscrição (vagas esgotadas ou inscrições encerradas): cartão apagado, sem botão. */
const lotada = computed(() => encerrada.value || props.palestra.situacao === 'lotada')
const gratuita = computed(() => props.palestra.valor === null)
const ultimas = computed(() => !lotada.value && props.palestra.vagas_restantes !== null && props.palestra.vagas_restantes <= 10)

const DIA = new Intl.DateTimeFormat('pt-BR', { weekday: 'short', day: 'numeric', month: 'long', timeZone: 'America/Sao_Paulo' })
const detalhes = computed(() => {
  const p = props.palestra
  const dia = DIA.format(new Date(p.data_hora))
  return [
    { icone: 'fa-regular fa-calendar', texto: dia.charAt(0).toUpperCase() + dia.slice(1) },
    { icone: 'fa-regular fa-clock', texto: horarioDaPalestra(p) },
    p.local && { icone: 'fa-solid fa-location-dot', texto: p.local }
  ].filter(d => d && d.texto) as { icone: string, texto: string }[]
})

/** Quem vai falar: os do cadastro (com "quem é") ou, sem eles, o texto da palestra. */
const palestrantes = computed<PalestranteInfo[]>(() => {
  const p = props.palestra
  if (p.palestrantes.length) return p.palestrantes
  return p.palestrante ? [{ nome: p.palestrante, sobre: null }] : []
})
/** Até 3 no cartão; o resto vira "e mais N". */
const visiveis = computed(() => palestrantes.value.slice(0, 3))
const restantes = computed(() => palestrantes.value.length - visiveis.value.length)

/** Card com tudo sobre a palestra. */
const vendo = ref(false)

const iniciais = (nome: string) => nome.trim().split(/\s+/).filter(Boolean).slice(0, 2).map(p => p[0]!.toUpperCase()).join('')
</script>

<template>
  <!-- Sem h-full: na fileira (flex-wrap) os cartões esticam juntos e ficam da mesma altura. -->
  <article
    class="palestra cartao-site relative flex flex-col overflow-hidden"
    :class="lotada ? 'esgotada' : 'cartao-elevar'"
  >
    <span class="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-emerald-500 via-emerald-400 to-teal-400" :class="{ 'opacity-40': lotada }" aria-hidden="true" />

    <div class="relative flex flex-1 flex-col px-5 pb-4 pt-[18px]">
      <!-- Ícone + título à esquerda; selos no canto direito -->
      <div class="flex items-center gap-3">
        <span
          class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-600 to-teal-500 text-white"
          :class="lotada ? 'opacity-50' : 'shadow-[0_6px_14px_-4px_rgb(5_150_105/0.55)]'"
          aria-hidden="true"
        >
          <i class="fa-solid fa-microphone-lines text-[15px]" />
        </span>
        <div class="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1">
          <h3 class="min-w-0 text-[17px] font-medium leading-tight tracking-[-0.015em] text-slate-950">{{ props.palestra.titulo }}</h3>
          <div class="ml-auto flex flex-wrap items-center justify-end gap-1.5">
            <AppSelo v-if="encerrada" tom="perigo" icone="fa-solid fa-lock">Inscrições encerradas</AppSelo>
            <AppSelo v-else-if="lotada" tom="perigo" icone="fa-solid fa-lock">Esgotada</AppSelo>
            <AppSelo v-else-if="ultimas" tom="aviso" ponto pulsar>Últimas vagas</AppSelo>
            <span class="selo-palestra inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium leading-none">
              <i class="fa-solid fa-microphone-lines text-[10px]" aria-hidden="true" />
              Palestra
            </span>
            <AppSelo v-if="gratuita" tom="sucesso" icone="fa-solid fa-gift">Gratuita</AppSelo>
          </div>
        </div>
      </div>

      <!-- Uma linha só: o texto inteiro aparece ao parar o mouse (title). -->
      <p v-if="props.palestra.descricao" class="mt-2.5 truncate text-sm text-slate-600" :title="props.palestra.descricao">{{ props.palestra.descricao }}</p>

      <!-- Quando e onde, em etiquetas -->
      <ul v-if="detalhes.length" class="mt-2.5 flex flex-wrap gap-1.5 text-xs text-slate-700">
        <li
          v-for="d in detalhes"
          :key="d.icone"
          class="inline-flex items-center gap-1.5 rounded-full bg-white/85 px-2.5 py-[3px] ring-1 ring-inset ring-emerald-900/10"
        >
          <i class="text-[11px] text-emerald-700" :class="d.icone" aria-hidden="true" />
          {{ d.texto }}
        </li>
      </ul>

      <!-- Quem vai falar -->
      <div v-if="visiveis.length" class="mt-3">
        <p class="text-[11px] uppercase tracking-[0.12em] text-emerald-800/70">{{ palestrantes.length === 1 ? 'Palestrante' : 'Palestrantes' }}</p>
        <ul class="mt-1.5 space-y-1.5">
          <li v-for="p in visiveis" :key="p.nome" class="flex items-center gap-2.5">
            <span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white text-[11px] text-emerald-800 ring-1 ring-emerald-900/10" aria-hidden="true">{{ iniciais(p.nome) }}</span>
            <span class="min-w-0">
              <span class="block truncate text-sm text-slate-900">{{ p.nome }}</span>
              <span v-if="p.sobre" class="block truncate text-xs text-slate-500" :title="p.sobre">{{ p.sobre }}</span>
            </span>
          </li>
        </ul>
        <p v-if="restantes > 0" class="mt-1 text-xs text-slate-500">e mais {{ restantes }} {{ restantes === 1 ? 'palestrante' : 'palestrantes' }}</p>
      </div>

      <!-- Valor e botão sempre no pé: alinhados entre os cartões lado a lado -->
      <div class="mt-auto pt-3">
        <div class="flex flex-wrap items-center justify-between gap-x-3 gap-y-2.5 border-t border-emerald-900/10 pt-3">
          <div class="min-w-0" :class="{ 'opacity-60': lotada }">
            <p class="text-[22px] font-medium leading-none tracking-[-0.025em] tabular-nums" :class="gratuita ? 'text-emerald-700' : 'text-slate-950'">
              {{ gratuita ? 'Gratuita' : formatarMoeda(props.palestra.valor!) }}
            </p>
            <p class="mt-1 text-xs text-slate-500">{{ gratuita ? 'Inscrição sem custo' : 'Inscrição · Pix ou cartão' }}</p>
          </div>

          <div class="ml-auto flex shrink-0 items-center gap-1">
            <button
              type="button"
              class="ver-info inline-flex h-10 items-center gap-1.5 rounded-full px-3 text-sm text-emerald-800 transition-[background-color,box-shadow] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
              aria-haspopup="dialog"
              :aria-label="`Ver informações da palestra ${props.palestra.titulo}`"
              @click="vendo = true"
            >
              <i class="fa-solid fa-circle-info text-[13px]" aria-hidden="true" />
              Ver informações
            </button>
            <NuxtLink
              v-if="!lotada"
              :to="`/p/${props.palestra.codigo}`"
              class="botao-palestra group h-10 shrink-0 gap-1.5 px-5 text-sm"
              :aria-label="`Inscrever-se na palestra ${props.palestra.titulo}`"
            >
              Inscrever-se
              <i class="fa-solid fa-arrow-right text-xs transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
            </NuxtLink>
          </div>
        </div>
        <p v-if="lotada" class="mt-2 text-xs text-slate-500">{{ encerrada ? 'As inscrições desta palestra estão encerradas.' : 'As vagas acabaram.' }}</p>
      </div>
    </div>

    <InscricaoPalestraInformacoes v-model="vendo" :palestra="props.palestra" />
  </article>
</template>

<style scoped>
/* Verde em degradê: diferencia a palestra dos cartões de curso. */
.palestra {
  background-image: linear-gradient(150deg, #d1fae5 0%, #ecfdf5 42%, #f0fdfa 100%);
  box-shadow:
    0 0 0 1px rgb(6 78 59 / 0.10),
    0 1px 2px rgb(15 23 42 / 0.06),
    0 8px 16px -6px rgb(15 23 42 / 0.10),
    0 28px 56px -16px rgb(5 150 105 / 0.28);
}
.palestra.cartao-elevar:hover {
  box-shadow:
    0 0 0 1px rgb(5 150 105 / 0.28),
    0 2px 4px rgb(15 23 42 / 0.06),
    0 14px 24px -8px rgb(15 23 42 / 0.12),
    0 40px 72px -20px rgb(5 150 105 / 0.4);
}
/* "Ver informações": fundo branco leve; acende no computador. */
.ver-info {
  background-color: rgb(255 255 255 / 0.6);
  box-shadow: inset 0 0 0 1px rgb(5 150 105 / 0.2);
}
@media (hover: hover) and (pointer: fine) {
  .ver-info:hover {
    background-color: #fff;
    box-shadow: inset 0 0 0 1px rgb(5 150 105 / 0.35), 0 0 0 3px rgb(16 185 129 / 0.14), 0 0 18px rgb(16 185 129 / 0.3);
  }
}
.selo-palestra {
  background-color: rgb(255 255 255 / 0.85);
  color: #065f46;
  box-shadow: inset 0 0 0 1px rgb(5 150 105 / 0.25);
}
/* Esgotada: o verde fica bem mais apagado. */
.esgotada {
  background-image: linear-gradient(150deg, #f1f5f9 0%, #f8fafc 100%);
}
</style>
