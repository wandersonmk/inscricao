<script setup lang="ts">
// Respostas por hora do dia (0h a 23h, horário de Brasília), em colunas.
// Passe o mouse para ver o número; a hora de pico fica escrita embaixo.
// Os números também ficam numa tabela escondida, para leitor de tela.
const props = withDefaults(defineProps<{
  horas: { hora: number, total: number }[]
  carregando?: boolean
  erro?: boolean
}>(), { carregando: false, erro: false })

const emit = defineEmits<{ 'tentar-de-novo': [] }>()

const lista = computed(() => Array.from({ length: 24 }, (_, hora) => ({
  hora,
  total: props.horas.find(h => h.hora === hora)?.total ?? 0
})))
const maior = computed(() => Math.max(0, ...lista.value.map(h => h.total)))
const pico = computed(() => {
  if (!maior.value) return null
  return lista.value.find(h => h.total === maior.value) ?? null
})
const ativo = ref<number | null>(null)

function quantas(n: number) {
  return `${n} ${n === 1 ? 'resposta' : 'respostas'}`
}
</script>

<template>
  <div>
    <div v-if="carregando" class="h-40 rounded-xl bg-muted motion-safe:animate-pulse" />
    <p v-else-if="erro" class="py-6 text-center text-sm text-muted-foreground">
      Não carregou.
      <button type="button" class="underline underline-offset-2" @click="emit('tentar-de-novo')">Tentar de novo</button>
    </p>
    <p v-else-if="!maior" class="py-6 text-center text-sm text-muted-foreground">Nenhuma resposta no período.</p>
    <figure v-else class="min-w-0">
      <div class="relative">
        <!-- Dica da coluna ativa -->
        <p class="mb-2 h-5 text-xs text-muted-foreground" aria-hidden="true">
          <template v-if="ativo !== null">
            <span class="text-foreground">{{ ativo }}h às {{ ativo + 1 }}h</span> · {{ quantas(lista[ativo]?.total ?? 0) }}
          </template>
          <template v-else-if="pico">
            Mais respostas entre <span class="text-foreground">{{ pico.hora }}h e {{ pico.hora + 1 }}h</span> ({{ quantas(pico.total) }})
          </template>
        </p>
        <div class="flex h-32 items-end gap-[2px] border-b border-border" aria-hidden="true" @pointerleave="ativo = null">
          <div
            v-for="h in lista"
            :key="h.hora"
            class="flex h-full min-w-0 flex-1 cursor-default items-end"
            :title="`${h.hora}h: ${quantas(h.total)}`"
            @pointerenter="ativo = h.hora"
          >
            <div
              class="w-full rounded-t-[4px] transition-[height,opacity] duration-500"
              :class="[
                h.total ? 'bg-gradient-to-t from-violet-600 to-fuchsia-500 dark:from-violet-500 dark:to-fuchsia-400' : 'bg-transparent',
                ativo !== null && ativo !== h.hora ? 'opacity-50' : ''
              ]"
              :style="{ height: h.total ? `${Math.max(4, (h.total / maior) * 100)}%` : '0' }"
            />
          </div>
        </div>
        <div class="mt-1.5 flex text-[10px] tabular-nums text-muted-foreground" aria-hidden="true">
          <span v-for="h in lista" :key="h.hora" class="flex-1 text-center">{{ h.hora % 3 === 0 ? `${h.hora}h` : '' }}</span>
        </div>
      </div>
      <table class="sr-only">
        <caption>Respostas por hora do dia</caption>
        <thead><tr><th scope="col">Hora</th><th scope="col">Respostas</th></tr></thead>
        <tbody>
          <tr v-for="h in lista" :key="h.hora"><td>{{ h.hora }}h</td><td>{{ h.total }}</td></tr>
        </tbody>
      </table>
    </figure>
  </div>
</template>
