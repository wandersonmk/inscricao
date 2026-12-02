<script setup lang="ts">
// Detalhes da turma (<InscricaoCursoDetalhes :curso />): carga horária,
// início, dias e horário. Só aparece o que o curso tiver preenchido.
// variante="lista": versão enxuta e de leitura fácil (resumo da matrícula).
const props = withDefaults(defineProps<{
  curso: CursoPublico
  /** 2: em duas colunas a partir do tablet (cartões largos). */
  colunas?: 1 | 2
  /** icones: com ícone em caixinha (página inicial); lista: compacta, letra maior. */
  variante?: 'icones' | 'lista'
}>(), { colunas: 2, variante: 'icones' })

const itens = computed(() => {
  const c = props.curso
  const lista: { icone: string, rotulo: string, valor: string }[] = []
  const carga = [c.cargaHoras && `${c.cargaHoras} horas`, c.encontros && `${c.encontros} encontros`].filter(Boolean).join(' · ')
  if (carga) lista.push({ icone: 'fa-solid fa-hourglass-half', rotulo: 'Carga horária', valor: carga })
  if (c.inicio) {
    lista.push({ icone: 'fa-regular fa-calendar', rotulo: 'Início', valor: `${formatarDiaMes(c.inicio)} (${formatarDiaSemana(c.inicio).toLowerCase()})` })
  }
  if (c.agenda) lista.push({ icone: 'fa-regular fa-calendar-check', rotulo: 'Dias', valor: c.agenda })
  if (c.horario) lista.push({ icone: 'fa-regular fa-clock', rotulo: 'Horário', valor: c.horario })
  return lista
})
</script>

<template>
  <dl v-if="itens.length && props.variante === 'lista'" class="space-y-2">
    <div v-for="item in itens" :key="item.rotulo" class="flex items-start gap-2.5">
      <i :class="item.icone" class="mt-[3px] w-4 shrink-0 text-center text-[13px] text-violet-600" aria-hidden="true" />
      <div class="min-w-0">
        <dt class="text-[13px] leading-snug text-slate-600">{{ item.rotulo }}</dt>
        <dd class="text-sm leading-snug text-slate-900">{{ item.valor }}</dd>
      </div>
    </div>
  </dl>
  <dl v-else-if="itens.length" class="grid gap-x-5 gap-y-3.5" :class="props.colunas === 2 ? 'sm:grid-cols-2' : ''">
    <div v-for="item in itens" :key="item.rotulo" class="flex items-start gap-3">
      <span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-violet-50 text-violet-600 ring-1 ring-inset ring-violet-600/10" aria-hidden="true">
        <i :class="item.icone" class="text-[12px]" />
      </span>
      <div class="min-w-0">
        <dt class="text-[11px] uppercase tracking-[0.1em] text-slate-400">{{ item.rotulo }}</dt>
        <dd class="mt-0.5 text-sm leading-snug text-slate-800">{{ item.valor }}</dd>
      </div>
    </div>
  </dl>
</template>
