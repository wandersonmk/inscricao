<script setup lang="ts">
// Quando e onde é a palestra (<PalestraInfo :palestra />), na página pública:
// dia (com o dia da semana), horário, local com "Abrir no mapa", quem vai
// falar (cada palestrante com o "quem é") e as vagas que restam. Fica dentro
// de <FormularioMoldura> (cor da palestra).
const props = withDefaults(defineProps<{
  palestra: Pick<PalestraPublica, 'data_hora' | 'duracao_min' | 'local' | 'endereco' | 'link_mapa' | 'palestrante'> & {
    vagas_restantes?: number | null
    palestrantes?: PalestranteInfo[]
  }
  /** Esconde as vagas (ex.: depois de inscrito). */
  semVagas?: boolean
}>(), { semVagas: false })

const horario = computed(() => horarioDaPalestra(props.palestra))
const duracao = computed(() => textoDuracao(props.palestra.duracao_min))
const vagas = computed(() => (props.semVagas ? null : props.palestra.vagas_restantes ?? null))
/** Do cadastro (com "quem é"); sem eles, o texto de "palestrante". */
const palestrantes = computed<PalestranteInfo[]>(() => {
  const lista = props.palestra.palestrantes ?? []
  if (lista.length) return lista
  return props.palestra.palestrante ? [{ nome: props.palestra.palestrante, sobre: null }] : []
})
</script>

<template>
  <ul class="space-y-3 text-[16px] text-slate-700 sm:text-[17px]">
    <li class="flex items-start gap-3">
      <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[color:var(--cor-fundo)] text-[color:var(--cor-forte)]" aria-hidden="true">
        <i class="fa-regular fa-calendar text-[16px]" />
      </span>
      <span class="min-w-0 pt-0.5">
        <span class="block text-slate-950">{{ diaDaPalestra(palestra.data_hora) }}</span>
        <span class="block text-[15px] text-slate-600">{{ horario }}<template v-if="duracao"> · {{ duracao }}</template></span>
      </span>
    </li>
    <li v-if="palestra.local || palestra.endereco" class="flex items-start gap-3">
      <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[color:var(--cor-fundo)] text-[color:var(--cor-forte)]" aria-hidden="true">
        <i class="fa-solid fa-location-dot text-[16px]" />
      </span>
      <span class="min-w-0 pt-0.5">
        <span v-if="palestra.local" class="block text-slate-950">{{ palestra.local }}</span>
        <span v-if="palestra.endereco" class="block text-[15px] text-slate-600">{{ palestra.endereco }}</span>
        <a
          v-if="palestra.link_mapa"
          :href="palestra.link_mapa"
          target="_blank"
          rel="noopener"
          class="mt-1.5 inline-flex items-center gap-1.5 rounded-lg text-[15px] text-[color:var(--cor-forte)] underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--cor-suave)]"
        >
          <i class="fa-solid fa-map-location-dot text-[14px]" aria-hidden="true" />
          Abrir no mapa
        </a>
      </span>
    </li>
    <li v-if="palestrantes.length" class="flex items-start gap-3">
      <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[color:var(--cor-fundo)] text-[color:var(--cor-forte)]" aria-hidden="true">
        <i class="fa-solid fa-microphone-lines text-[16px]" />
      </span>
      <span class="min-w-0 pt-0.5">
        <span class="block text-[15px] text-slate-600">{{ palestrantes.length === 1 ? 'Com' : 'Palestrantes' }}</span>
        <span v-for="p in palestrantes" :key="p.nome" class="mt-0.5 block first:mt-0">
          <span class="block text-slate-950">{{ p.nome }}</span>
          <span v-if="p.sobre" class="block text-[15px] leading-snug text-slate-600">{{ p.sobre }}</span>
        </span>
      </span>
    </li>
    <li v-if="vagas !== null && vagas <= 30" class="flex items-start gap-3">
      <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700" aria-hidden="true">
        <i class="fa-solid fa-user-group text-[15px]" />
      </span>
      <span class="pt-2 text-slate-950">{{ vagas === 1 ? 'Resta 1 vaga' : `Restam ${vagas} vagas` }}</span>
    </li>
  </ul>
</template>
