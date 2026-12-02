<script setup lang="ts">
import type { ConfigAssistente } from '#shared/types/assistente'

/**
 * Aba "Testar" do Assistente: conversa de verdade com o Claude, com o login
 * da equipe. Funciona com o assistente desligado e não fica salva.
 * Usa a configuração salva (aba Geral), não o que está sendo editado.
 */
const props = defineProps<{
  config: ConfigAssistente
  /** Claude conectado e ligado (Configurações): sem ele o teste não responde. */
  claudeLigado: boolean
  /** Itens ativos na aba Conhecimento (null: ainda não sabe). */
  itensAtivos: number | null
}>()

const { cabecalhos } = useApiPainel()
const conversa = ref<{ recomecar: () => void, focar: () => void } | null>(null)

const resumo = computed(() => [
  { icone: 'fa-solid fa-id-badge', rotulo: 'Nome', valor: props.config.nome },
  {
    icone: 'fa-solid fa-power-off',
    rotulo: 'No site',
    valor: props.config.ativo ? (props.claudeLigado ? 'Ligado' : 'Ligado (aguardando o Claude)') : 'Desligado'
  },
  {
    icone: 'fa-solid fa-book',
    rotulo: 'Conhecimento',
    valor: props.itensAtivos === null ? '—' : props.itensAtivos === 1 ? '1 informação ativa' : `${props.itensAtivos} informações ativas`
  },
  {
    icone: 'fa-solid fa-hand-pointer',
    rotulo: 'Sugestões',
    valor: props.config.sugestoes.length ? `${props.config.sugestoes.length} de 6` : 'Nenhuma'
  },
  {
    icone: 'fa-brands fa-whatsapp',
    rotulo: 'WhatsApp da equipe',
    valor: props.config.whatsapp ? formatarTelefone(props.config.whatsapp.length > 11 ? props.config.whatsapp.slice(2) : props.config.whatsapp) : 'Não informado'
  },
  {
    icone: 'fa-solid fa-sliders',
    rotulo: 'Instruções extras',
    valor: props.config.instrucoes.trim() ? `${props.config.instrucoes.trim().length.toLocaleString('pt-BR')} caracteres` : 'Nenhuma'
  }
])

const IDEIAS = [
  'Quanto custa e em quantas vezes posso pagar?',
  'Onde são as aulas? Tem estacionamento?',
  'Quando começa a próxima turma?',
  'Como faço a matrícula?',
  'Vocês têm curso de inglês? (algo que a escola não oferece)'
]
</script>

<template>
  <div class="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
    <!-- Conversa de teste -->
    <section class="cartao-painel flex h-[640px] min-w-0 flex-col overflow-hidden" aria-labelledby="titulo-teste">
      <header class="flex shrink-0 items-center gap-3 bg-gradient-to-r from-violet-600 to-fuchsia-600 px-4 py-3 text-white">
        <span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/15 ring-1 ring-inset ring-white/25" aria-hidden="true">
          <i class="fa-solid fa-graduation-cap text-sm" />
        </span>
        <div class="min-w-0 flex-1">
          <h2 id="titulo-teste" class="truncate text-[15px] font-medium leading-5">{{ config.nome }}</h2>
          <p class="flex items-center gap-1.5 text-xs text-white/80">
            <i class="fa-solid fa-flask text-[10px]" aria-hidden="true" />
            Modo de teste: não fica salvo
          </p>
        </div>
        <button
          type="button"
          class="inline-flex h-9 items-center gap-2 rounded-full px-3 text-sm text-white/90 transition-colors hover:bg-white/15 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
          title="Começar uma nova conversa de teste"
          @click="conversa?.recomecar()"
        >
          <i class="fa-solid fa-rotate-right text-xs" aria-hidden="true" />
          <span class="hidden sm:inline">Nova conversa</span>
          <span class="sr-only sm:hidden">Nova conversa</span>
        </button>
      </header>

      <AssistenteConversa
        ref="conversa"
        class="min-h-0 flex-1"
        :nome="config.nome"
        :saudacao="config.saudacao"
        :sugestoes="config.sugestoes"
        teste
        :obter-cabecalhos="cabecalhos"
      />
    </section>

    <!-- Como funciona -->
    <aside class="space-y-4">
      <section class="cartao-painel space-y-3 p-5">
        <PainelSecaoTitulo icone="fa-flask" titulo="Como funciona o teste" />
        <ul class="space-y-2.5 text-sm text-muted-foreground">
          <li class="flex items-start gap-2.5">
            <i class="fa-solid fa-power-off mt-1 w-4 shrink-0 text-center text-[11px] text-violet-600 dark:text-violet-300" aria-hidden="true" />
            <span>Funciona <span class="text-foreground">mesmo com o assistente desligado</span>: dá para acertar tudo antes de pôr no site.</span>
          </li>
          <li class="flex items-start gap-2.5">
            <i class="fa-solid fa-eye-slash mt-1 w-4 shrink-0 text-center text-[11px] text-violet-600 dark:text-violet-300" aria-hidden="true" />
            <span>A conversa de teste <span class="text-foreground">não pede nome e WhatsApp, não fica salva</span> e não aparece em Conversas nem em Leads.</span>
          </li>
          <li class="flex items-start gap-2.5">
            <i class="fa-solid fa-floppy-disk mt-1 w-4 shrink-0 text-center text-[11px] text-violet-600 dark:text-violet-300" aria-hidden="true" />
            <span>Usa o que está <span class="text-foreground">salvo</span>: a aba Geral, as informações ativas do Conhecimento e os cursos cadastrados. Mudou algo? Salve e clique em Nova conversa.</span>
          </li>
          <li class="flex items-start gap-2.5">
            <i class="fa-solid fa-plug mt-1 w-4 shrink-0 text-center text-[11px] text-violet-600 dark:text-violet-300" aria-hidden="true" />
            <span>Precisa do Claude conectado e ligado em <NuxtLink to="/painel/configuracoes" class="text-violet-700 underline-offset-2 hover:underline dark:text-violet-300">Configurações</NuxtLink>.</span>
          </li>
        </ul>
      </section>

      <section class="cartao-painel p-5" aria-labelledby="titulo-resumo-teste">
        <h2 id="titulo-resumo-teste" class="text-sm font-medium">O que está valendo agora</h2>
        <dl class="mt-3 divide-y divide-border text-sm">
          <div v-for="r in resumo" :key="r.rotulo" class="flex items-center justify-between gap-3 py-2">
            <dt class="flex items-center gap-2 text-muted-foreground">
              <i class="w-4 text-center text-[11px] text-violet-600 dark:text-violet-300" :class="r.icone" aria-hidden="true" />
              {{ r.rotulo }}
            </dt>
            <dd class="min-w-0 truncate text-right" :title="r.valor">{{ r.valor }}</dd>
          </div>
        </dl>
      </section>

      <section class="cartao-painel p-5" aria-labelledby="titulo-ideias">
        <h2 id="titulo-ideias" class="text-sm font-medium">Boas perguntas para conferir</h2>
        <ul class="mt-3 space-y-2">
          <li v-for="ideia in IDEIAS" :key="ideia" class="flex items-start gap-2 text-sm text-muted-foreground">
            <i class="fa-regular fa-comment mt-1 text-[10px] text-violet-600 dark:text-violet-300" aria-hidden="true" />
            {{ ideia }}
          </li>
        </ul>
      </section>
    </aside>
  </div>
</template>
