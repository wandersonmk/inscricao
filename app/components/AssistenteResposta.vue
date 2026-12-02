<script setup lang="ts">
// Uma resposta do assistente (<AssistenteResposta :texto :cursos />): balões de
// texto e, no lugar de cada marcador [[curso:<id>]], o cartão do curso, um
// embaixo do outro. Usada na conversa do site, no teste e nas conversas do painel.
import type { CursoPublico } from '#shared/types/academy'
import { tomDoCursoNoChat } from '~/constants/turmas'

const props = withDefaults(defineProps<{
  texto: string
  /** Cursos do site (GET /api/cursos), na ordem do painel: a posição define a cor. */
  cursos: CursoPublico[]
  /** Ainda buscando os cursos: mostra o lugar do cartão. */
  carregandoCursos?: boolean
  /** Painel: avisa quando o curso do cartão não está mais no site (no site, some). */
  avisarIndisponivel?: boolean
  /** Painel: os botões dos cartões abrem o site em outra aba. */
  novaAba?: boolean
}>(), { carregandoCursos: false, avisarIndisponivel: false, novaAba: false })

const partes = computed(() => partesDaResposta(props.texto))

const porId = computed(() => new Map(props.cursos.map((c, i) => [c.id.toLowerCase(), { curso: c, tom: tomDoCursoNoChat(i) }])))
</script>

<template>
  <div class="flex min-w-0 flex-1 flex-col items-start gap-2">
    <template v-for="(p, i) in partes" :key="i">
      <!-- eslint-disable-next-line vue/no-v-html -- texto escapado em htmlDoChat -->
      <div v-if="p.tipo === 'texto'" class="bolha-ia texto-chat break-words" v-html="htmlDoChat(p.texto)" />
      <AssistenteCurso
        v-else-if="porId.get(p.id)"
        :curso="porId.get(p.id)!.curso"
        :tom="porId.get(p.id)!.tom"
        :nova-aba="props.novaAba"
        class="max-w-[26rem]"
      />
      <div v-else-if="props.carregandoCursos" class="h-44 w-full max-w-[26rem] rounded-2xl bg-muted motion-safe:animate-pulse" aria-hidden="true" />
      <p v-else-if="props.avisarIndisponivel" class="rounded-xl border border-dashed border-border px-3 py-2 text-xs text-muted-foreground">
        <i class="fa-solid fa-graduation-cap mr-1 text-[10px]" aria-hidden="true" />
        Cartão de um curso que não está mais no site.
      </p>
    </template>
  </div>
</template>

<style scoped>
.bolha-ia {
  max-width: min(100%, 40rem);
  border-radius: 1.1rem;
  border-bottom-left-radius: 0.35rem;
  padding: 0.55rem 0.85rem;
  font-size: 0.9375rem;
  line-height: 1.45;
  background: hsl(var(--muted));
  color: hsl(var(--foreground));
}
.texto-chat :deep(p + p),
.texto-chat :deep(p + ul),
.texto-chat :deep(ul + p) {
  margin-top: 0.5rem;
}
.texto-chat :deep(ul) {
  list-style: disc;
  padding-left: 1.1rem;
}
.texto-chat :deep(li + li) {
  margin-top: 0.15rem;
}
.texto-chat :deep(a) {
  color: rgb(109 40 217);
  text-decoration: underline;
  text-underline-offset: 2px;
  word-break: break-word;
}
:global(.dark) .texto-chat :deep(a) {
  color: rgb(196 181 253);
}
.texto-chat :deep(strong) {
  font-weight: 600;
}
</style>
