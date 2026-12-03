<script setup lang="ts">
// Quem liga na Prospecção (<PainelProspeccaoAtendentes v-model :atendentes />):
// cadastrar pessoa nova, mudar o nome, ativar/desativar e "Sou eu" (liga a
// pessoa ao login do painel: vem escolhida quando ela entrar). Ninguém é
// apagado: o histórico guarda quem fez cada contato.
import type { AtendenteProspeccao } from '#shared/types/prospeccao'

const aberto = defineModel<boolean>({ default: false })
const props = defineProps<{ atendentes: AtendenteProspeccao[] }>()
const emit = defineEmits<{ mudou: [] }>()

const supabase = useSupabase()
const { membro } = useEquipe()

const novo = ref('')
const salvando = ref(false)
const erro = ref('')
const editando = ref<string | null>(null)
const nomeEditado = ref('')
const ocupado = ref<string | null>(null)

const ordenados = computed(() => [...props.atendentes].sort((a, b) => Number(b.ativo) - Number(a.ativo) || a.nome.localeCompare(b.nome, 'pt-BR')))

watch(aberto, (a) => {
  if (!a) return
  novo.value = ''
  erro.value = ''
  editando.value = null
})

function limparNome(nome: string): string {
  return nome.replace(/\s+/g, ' ').trim().slice(0, 60)
}

function mensagem(e: { code?: string } | null, padrao: string): string {
  return e?.code === '23505' ? 'Já tem alguém com esse nome.' : padrao
}

async function adicionar() {
  const nome = limparNome(novo.value)
  if (nome.length < 2) {
    erro.value = 'Escreva o nome (pelo menos 2 letras).'
    return
  }
  salvando.value = true
  erro.value = ''
  const { error } = await supabase.from('academy_prospeccao_atendentes').insert({ nome })
  salvando.value = false
  if (error) {
    erro.value = mensagem(error, 'Não foi possível cadastrar. Tente de novo.')
    return
  }
  novo.value = ''
  emit('mudou')
}

async function mudar(a: AtendenteProspeccao, campos: Partial<Pick<AtendenteProspeccao, 'nome' | 'ativo' | 'user_id'>>) {
  ocupado.value = a.id
  erro.value = ''
  const { error } = await supabase.from('academy_prospeccao_atendentes')
    .update({ ...campos, atualizado_em: new Date().toISOString() })
    .eq('id', a.id)
  ocupado.value = null
  if (error) {
    erro.value = mensagem(error, 'Não foi possível salvar. Tente de novo.')
    return false
  }
  emit('mudou')
  return true
}

function editar(a: AtendenteProspeccao) {
  editando.value = a.id
  nomeEditado.value = a.nome
}

async function salvarNome(a: AtendenteProspeccao) {
  const nome = limparNome(nomeEditado.value)
  if (nome.length < 2) {
    erro.value = 'Escreva o nome (pelo menos 2 letras).'
    return
  }
  if (nome === a.nome || await mudar(a, { nome })) editando.value = null
}

/** Liga a pessoa ao login de quem está no painel (tira de quem estava ligado antes). */
async function souEu(a: AtendenteProspeccao) {
  const id = membro.value?.id
  if (!id) return
  ocupado.value = a.id
  const anterior = props.atendentes.find(x => x.user_id === id && x.id !== a.id)
  if (anterior) {
    const { error } = await supabase.from('academy_prospeccao_atendentes').update({ user_id: null }).eq('id', anterior.id)
    if (error) {
      ocupado.value = null
      erro.value = 'Não foi possível salvar. Tente de novo.'
      return
    }
  }
  await mudar(a, { user_id: a.user_id === id ? null : id })
}
</script>

<template>
  <AppModal v-model="aberto" titulo="Quem liga" largura="lg">
    <div class="space-y-4">
      <p class="text-sm text-muted-foreground">
        Pessoas da equipe que fazem os contatos. Quem sair da equipe pode ser desativado (o histórico continua com o nome).
        “Sou eu” deixa a pessoa escolhida sozinha quando você entra no painel.
      </p>

      <form class="flex gap-2" @submit.prevent="adicionar">
        <label for="novo-atendente" class="sr-only">Nome da pessoa nova</label>
        <input
          id="novo-atendente"
          v-model="novo"
          type="text"
          maxlength="60"
          placeholder="Nome da pessoa nova"
          autocomplete="off"
          class="h-11 min-w-0 flex-1 rounded-lg border border-border bg-secondary px-3 text-sm placeholder:text-muted-foreground/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
        >
        <AppButton type="submit" class="h-11" :loading="salvando">
          <i v-if="!salvando" class="fa-solid fa-plus text-xs" aria-hidden="true" /> Adicionar
        </AppButton>
      </form>

      <p v-if="erro" role="alert" class="text-sm text-red-600 dark:text-red-300">{{ erro }}</p>

      <ul v-if="ordenados.length" class="divide-y divide-border rounded-xl border border-border">
        <li v-for="a in ordenados" :key="a.id" class="flex flex-wrap items-center gap-3 px-3 py-2.5" :class="{ 'opacity-70': !a.ativo }">
          <PainelAvatar :nome="a.nome" tamanho="sm" />
          <form v-if="editando === a.id" class="flex min-w-0 flex-1 gap-2" @submit.prevent="salvarNome(a)">
            <label :for="`nome-${a.id}`" class="sr-only">Nome</label>
            <input
              :id="`nome-${a.id}`"
              v-model="nomeEditado"
              type="text"
              maxlength="60"
              class="h-10 min-w-0 flex-1 rounded-lg border border-border bg-secondary px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
            >
            <AppButton type="submit" size="sm" class="h-10" :loading="ocupado === a.id">Salvar</AppButton>
            <AppButton variant="ghost" size="sm" class="h-10" @click="editando = null">Cancelar</AppButton>
          </form>
          <template v-else>
            <div class="min-w-0 flex-1">
              <p class="truncate text-sm">
                {{ a.nome }}
                <span v-if="membro && a.user_id === membro.id" class="ml-1 rounded-full bg-violet-500/10 px-1.5 py-0.5 text-[11px] text-violet-700 dark:text-violet-300">você</span>
                <span v-else-if="a.user_id" class="ml-1 text-[11px] text-muted-foreground">com login</span>
              </p>
              <p class="text-xs text-muted-foreground">{{ a.ativo ? 'Ativo' : 'Inativo: não aparece para escolher' }}</p>
            </div>
            <div class="flex items-center gap-1">
              <button
                v-if="membro"
                type="button"
                class="inline-flex h-9 items-center rounded-lg px-2.5 text-xs transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 disabled:opacity-60"
                :class="a.user_id === membro.id ? 'text-violet-700 dark:text-violet-300' : 'text-muted-foreground'"
                :disabled="ocupado === a.id"
                :aria-pressed="a.user_id === membro.id"
                :title="a.user_id === membro.id ? 'Desligar do seu login' : 'Ligar ao seu login (vem escolhido quando você entra)'"
                @click="souEu(a)"
              >
                <i class="fa-solid fa-user-check mr-1.5 text-[11px]" aria-hidden="true" /> Sou eu
              </button>
              <button
                type="button"
                class="flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
                :aria-label="`Mudar o nome de ${a.nome}`"
                title="Mudar o nome"
                @click="editar(a)"
              >
                <i class="fa-solid fa-pen text-xs" aria-hidden="true" />
              </button>
              <PainelInterruptor
                :model-value="a.ativo"
                :rotulo="`${a.nome} ativo`"
                sem-rotulo
                :disabled="ocupado === a.id"
                @update:model-value="(v: boolean) => mudar(a, { ativo: v })"
              />
            </div>
          </template>
        </li>
      </ul>
      <p v-else class="rounded-xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
        Ninguém cadastrado ainda. Adicione quem faz as ligações.
      </p>
    </div>
    <template #rodape>
      <AppButton variant="ghost" @click="aberto = false">Fechar</AppButton>
    </template>
  </AppModal>
</template>
