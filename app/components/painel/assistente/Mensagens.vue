<script setup lang="ts">
// Mensagens de uma conversa do assistente em balões, para ler no painel
// (aba Conversas do Assistente e página Leads). As respostas mostram os
// cartões dos cursos como no site.
import type { CursoPublico } from '#shared/types/academy'
import type { MensagemAssistente } from '#shared/types/assistente'

withDefaults(defineProps<{
  mensagens: MensagemAssistente[]
  cursos: CursoPublico[]
  carregandoCursos?: boolean
  /** Rótulo acima das mensagens da pessoa (o primeiro nome, se deixou o contato). */
  pessoa?: string
}>(), { carregandoCursos: false, pessoa: 'Visitante' })
</script>

<template>
  <div class="space-y-3">
    <p v-if="!mensagens.length" class="py-10 text-center text-sm text-muted-foreground">Esta conversa não tem mensagens.</p>
    <template v-for="(m, i) in mensagens" :key="i">
      <div v-if="m.role === 'user'" class="flex flex-col items-end">
        <span class="mb-1 mr-1 text-[11px] text-muted-foreground">{{ pessoa }}</span>
        <div class="bolha-pessoa whitespace-pre-wrap break-words">{{ m.content }}</div>
      </div>
      <div v-else class="flex items-end gap-2">
        <span class="mb-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-violet-600 to-fuchsia-600 text-[11px] text-white" aria-hidden="true">
          <i class="fa-solid fa-graduation-cap" />
        </span>
        <div class="min-w-0 flex-1">
          <span class="mb-1 ml-1 block text-[11px] text-muted-foreground">Assistente</span>
          <AssistenteResposta
            :texto="m.content"
            :cursos="cursos"
            :carregando-cursos="carregandoCursos"
            avisar-indisponivel
            nova-aba
          />
        </div>
      </div>
    </template>
  </div>
</template>

<style scoped>
/* Balão da pessoa igual ao da janela do site (AssistenteConversa). */
.bolha-pessoa {
  max-width: min(85%, 46rem);
  border-radius: 1.1rem;
  border-bottom-right-radius: 0.35rem;
  padding: 0.55rem 0.85rem;
  font-size: 0.9375rem;
  line-height: 1.45;
  background: rgb(124 58 237);
  color: white;
}
</style>
