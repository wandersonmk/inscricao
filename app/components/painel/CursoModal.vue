<script setup lang="ts">
// Cadastro e edição de curso (<PainelCursoModal />).
// Matrícula aberta exige valor e link de pagamento (Pix e cartão).
const aberto = defineModel<boolean>({ default: false })

const props = defineProps<{ curso: Curso | null }>()
const emit = defineEmits<{ salvo: [curso: Curso] }>()

const supabase = useSupabase()

const campoNome = ref('')
const campoValor = ref('')
const campoLink = ref('')
const campoPre = ref(true)
const campoMatricula = ref(false)
const campoOrdem = ref('0')
const erros = ref<Partial<Record<'nome' | 'valor' | 'link' | 'ordem', string>>>({})
const erroGeral = ref('')
const salvando = ref(false)

// Abriu: carrega o curso escolhido (ou limpa, para um curso novo).
watch(aberto, (agora) => {
  if (!agora) return
  const c = props.curso
  campoNome.value = c?.nome ?? ''
  campoValor.value = valorParaCampo(c?.valor)
  campoLink.value = c?.link_pagamento ?? ''
  campoPre.value = c?.mostrar_na_pre_matricula ?? true
  campoMatricula.value = c?.matricula_aberta ?? false
  campoOrdem.value = String(c?.ordem ?? 0)
  erros.value = {}
  erroGeral.value = ''
})

function validar() {
  const e: typeof erros.value = {}
  const nome = campoNome.value.trim()
  if (nome.length < 2 || nome.length > 120) e.nome = 'Use de 2 a 120 caracteres.'
  const valor = lerValorEmReais(campoValor.value)
  if (campoValor.value.trim() && (valor === null || valor <= 0)) e.valor = 'Informe um valor maior que zero.'
  else if (campoMatricula.value && valor === null) e.valor = 'Para abrir a matrícula, informe o valor.'
  const link = campoLink.value.trim()
  if (link && !/^https:\/\/\S+$/i.test(link)) e.link = 'O link precisa começar com https://'
  else if (campoMatricula.value && !link) e.link = 'Para abrir a matrícula, informe o link de pagamento.'
  if (!/^-?\d+$/.test(campoOrdem.value.trim())) e.ordem = 'Use um número inteiro.'
  erros.value = e
  return { ok: !Object.keys(e).length, valor, link, nome }
}

async function salvar() {
  const { ok, valor, link, nome } = validar()
  if (!ok) return
  salvando.value = true
  erroGeral.value = ''
  const dados = {
    nome,
    valor,
    link_pagamento: link || null,
    mostrar_na_pre_matricula: campoPre.value,
    matricula_aberta: campoMatricula.value,
    ordem: Number(campoOrdem.value.trim())
  }
  const consulta = props.curso
    ? supabase.from('academy_cursos').update(dados).eq('id', props.curso.id)
    : supabase.from('academy_cursos').insert(dados)
  const { data, error } = await consulta.select('*').single()
  salvando.value = false
  if (error) {
    erroGeral.value = 'Não foi possível salvar o curso. Tente de novo.'
    return
  }
  emit('salvo', data as Curso)
  aberto.value = false
}
</script>

<template>
  <AppModal v-model="aberto" :titulo="props.curso ? 'Editar curso' : 'Novo curso'" largura="lg" :travado="salvando">
    <form id="form-curso" class="space-y-5" novalidate @submit.prevent="salvar">
      <AppInput v-model="campoNome" label="Nome do curso" :erro="erros.nome" />

      <div class="grid gap-5 sm:grid-cols-[12rem_1fr]">
        <AppInput v-model="campoValor" label="Valor (R$)" inputmode="decimal" placeholder="497,00" :erro="erros.valor" />
        <AppInput
          v-model="campoLink"
          label="Link de pagamento (Pix e cartão)"
          type="url"
          inputmode="url"
          placeholder="https://"
          :erro="erros.link"
        />
      </div>

      <div class="space-y-3 rounded-xl border border-border p-4">
        <label class="flex cursor-pointer items-start gap-3 text-sm">
          <input v-model="campoPre" type="checkbox" class="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-violet-500">
          <span>
            Aparece na pré-matrícula
            <span class="block text-xs text-muted-foreground">Na lista de cursos de interesse.</span>
          </span>
        </label>
        <label class="flex cursor-pointer items-start gap-3 text-sm">
          <input v-model="campoMatricula" type="checkbox" class="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-violet-500">
          <span>
            Matrícula aberta
            <span class="block text-xs text-muted-foreground">Aparece no link de matrícula, com o valor e o botão de pagamento. Precisa de valor e link.</span>
          </span>
        </label>
      </div>

      <AppInput v-model="campoOrdem" label="Ordem na lista" inputmode="numeric" class="sm:max-w-[12rem]" :erro="erros.ordem" />

      <p v-if="erroGeral" role="alert" class="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-red-300">
        {{ erroGeral }}
      </p>
    </form>

    <template #rodape>
      <AppButton variant="ghost" :disabled="salvando" @click="aberto = false">Cancelar</AppButton>
      <AppButton type="submit" form="form-curso" :loading="salvando">Salvar curso</AppButton>
    </template>
  </AppModal>
</template>
