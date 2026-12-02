<script lang="ts">
import type { AnaliseLead, NivelInteresse, StatusLead } from '#shared/types/formularios'

/** Situação do lead na equipe (lista de respostas e dashboard). */
export const STATUS_LEAD: Record<StatusLead, { rotulo: string, icone: string, classe: string, ponto: string }> = {
  novo: { rotulo: 'Novo', icone: 'fa-circle-dot', classe: 'border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300', ponto: 'bg-sky-500' },
  em_contato: { rotulo: 'Em contato', icone: 'fa-comments', classe: 'border-violet-500/30 bg-violet-500/10 text-violet-700 dark:text-violet-300', ponto: 'bg-violet-500' },
  convertido: { rotulo: 'Convertido', icone: 'fa-circle-check', classe: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300', ponto: 'bg-emerald-500' },
  descartado: { rotulo: 'Descartado', icone: 'fa-ban', classe: 'border-slate-500/30 bg-slate-500/10 text-slate-600 dark:text-slate-300', ponto: 'bg-slate-400' }
}
export const LISTA_STATUS_LEAD = Object.keys(STATUS_LEAD) as StatusLead[]

/** Nível de interesse que a IA deu (sempre com ícone e texto, nunca só cor). */
export const NIVEIS_INTERESSE: Record<NivelInteresse | 'sem_analise', { rotulo: string, curto: string, icone: string, classe: string, barra: string }> = {
  alto: { rotulo: 'Interesse alto', curto: 'Alto', icone: 'fa-fire', classe: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300', barra: 'bg-emerald-600 dark:bg-emerald-500' },
  medio: { rotulo: 'Interesse médio', curto: 'Médio', icone: 'fa-temperature-half', classe: 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300', barra: 'bg-amber-500 dark:bg-amber-400' },
  baixo: { rotulo: 'Interesse baixo', curto: 'Baixo', icone: 'fa-snowflake', classe: 'border-slate-500/30 bg-slate-500/10 text-slate-600 dark:text-slate-300', barra: 'bg-slate-400 dark:bg-slate-500' },
  sem_analise: { rotulo: 'Sem análise', curto: 'Sem análise', icone: 'fa-hourglass-half', classe: 'border-border bg-muted text-muted-foreground', barra: 'bg-muted-foreground/30' }
}
</script>

<script setup lang="ts">
// Selo do interesse do lead (<PainelFormulariosSelo :analise />): nível,
// nota de 0 a 100 e, com `resumo`, a frase da IA embaixo.
const props = withDefaults(defineProps<{
  analise: AnaliseLead | null
  resumo?: boolean
}>(), { resumo: false })

const nivel = computed(() => NIVEIS_INTERESSE[props.analise?.interesse ?? 'sem_analise'] ?? NIVEIS_INTERESSE.sem_analise)
</script>

<template>
  <div class="min-w-0">
    <span
      class="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px]"
      :class="nivel.classe"
      :title="analise ? `${nivel.rotulo}: nota ${analise.pontuacao} de 100` : 'Ainda não analisado pela IA'"
    >
      <i class="fa-solid text-[10px]" :class="nivel.icone" aria-hidden="true" />
      {{ analise ? nivel.curto : nivel.rotulo }}
      <span v-if="analise" class="tabular-nums opacity-80">· {{ analise.pontuacao }}</span>
      <span v-if="analise" class="sr-only">de 100</span>
    </span>
    <p v-if="resumo && analise?.resumo" class="mt-1 line-clamp-2 text-xs text-muted-foreground">{{ analise.resumo }}</p>
  </div>
</template>
