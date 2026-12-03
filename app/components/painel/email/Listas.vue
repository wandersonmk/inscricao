<script setup lang="ts">
// Listas de e-mails importadas de planilha (<PainelEmailListas @mudou />).
// A planilha é lida no navegador; a tela acha sozinha a coluna do e-mail e a
// do nome, tira repetidos e e-mails com erro e só então grava.
import { colunasPeloCabecalho, ErroPlanilha, lerPlanilha, letraDaColuna } from '~/utils/lerPlanilha'
import { emailValido } from '#shared/utils/inscricao'

const emit = defineEmits<{ mudou: [] }>()
const supabase = useSupabase()

interface Lista { id: string, nome: string, criada_em: string, contatos: number }

const listas = ref<Lista[]>([])
const carregando = ref(true)
const erro = ref('')

async function carregar() {
  carregando.value = true
  erro.value = ''
  const { data, error } = await supabase
    .from('academy_email_listas')
    .select('id, nome, criada_em, academy_email_contatos(count)')
    .order('criada_em', { ascending: false })
  carregando.value = false
  if (error) {
    erro.value = 'Não foi possível carregar as listas. Tente de novo.'
    return
  }
  listas.value = (data ?? []).map((l) => {
    const contagem = l.academy_email_contatos as unknown as { count: number }[] | null
    return { id: l.id, nome: l.nome, criada_em: l.criada_em, contatos: contagem?.[0]?.count ?? 0 }
  })
}
onMounted(carregar)
defineExpose({ carregar })

// ---- Importar ---------------------------------------------------------------
const importando = ref(false)
const campoArquivo = ref<HTMLInputElement | null>(null)
const lendo = ref(false)
const salvando = ref(false)
const erroImportar = ref('')
const nomeLista = ref('')
const nomeArquivo = ref('')
const linhas = ref<string[][]>([])
const temCabecalho = ref(true)
const colunaEmail = ref('')
const colunaNome = ref('')
const autorizo = ref(false)

function abrirImportar() {
  importando.value = true
  erroImportar.value = ''
  nomeLista.value = ''
  nomeArquivo.value = ''
  linhas.value = []
  colunaEmail.value = ''
  colunaNome.value = ''
  autorizo.value = false
}

async function aoEscolher(arquivo: File | undefined) {
  if (!arquivo) return
  lendo.value = true
  erroImportar.value = ''
  try {
    const p = await lerPlanilha(arquivo)
    if (!p.linhas.length) throw new ErroPlanilha('A planilha está vazia.')
    const primeira = p.linhas[0] ?? []
    // Cabeçalho: a primeira linha não tem nenhum e-mail.
    temCabecalho.value = !primeira.some(c => emailValido(c))
    let email = temCabecalho.value ? colunasPeloCabecalho(primeira).email : -1
    const amostra = p.linhas.slice(temCabecalho.value ? 1 : 0, 40)
    // Sem cabeçalho (ou sem a palavra "e-mail"): a coluna que mais tem e-mails.
    if (email < 0) {
      let maior = 0
      for (let j = 0; j < p.colunas; j++) {
        const validos = amostra.filter(l => emailValido(l[j] ?? '')).length
        if (validos > maior) {
          maior = validos
          email = j
        }
      }
    }
    if (email < 0) throw new ErroPlanilha('Não achei nenhuma coluna com e-mails nessa planilha.')
    const nome = temCabecalho.value ? colunasPeloCabecalho(primeira).nome : -1
    linhas.value = p.linhas
    colunaEmail.value = String(email)
    colunaNome.value = nome >= 0 && nome !== email ? String(nome) : ''
    nomeArquivo.value = arquivo.name
    if (!nomeLista.value.trim()) nomeLista.value = arquivo.name.replace(/\.[^.]+$/, '').slice(0, 80)
  } catch (e) {
    linhas.value = []
    erroImportar.value = e instanceof ErroPlanilha ? e.message : 'Não consegui ler esse arquivo. Confira se é uma planilha .xlsx ou .csv.'
  } finally {
    lendo.value = false
    if (campoArquivo.value) campoArquivo.value.value = ''
  }
}

const opcoesColuna = computed(() => {
  const primeira = linhas.value[0] ?? []
  const total = Math.max(0, ...linhas.value.slice(0, 20).map(l => l.length))
  return Array.from({ length: total }, (_, j) => ({
    valor: String(j),
    rotulo: temCabecalho.value && primeira[j]?.trim() ? `${letraDaColuna(j)} · ${primeira[j]!.trim().slice(0, 30)}` : `Coluna ${letraDaColuna(j)}`
  }))
})

/** O que vai entrar: e-mails válidos e sem repetição, com o nome quando houver. */
const resultado = computed(() => {
  const iEmail = colunaEmail.value === '' ? -1 : Number(colunaEmail.value)
  const iNome = colunaNome.value === '' ? -1 : Number(colunaNome.value)
  const vistos = new Set<string>()
  const contatos: { email: string, nome: string | null }[] = []
  let invalidos = 0
  let repetidos = 0
  if (iEmail < 0) return { contatos, invalidos, repetidos }
  for (const linha of linhas.value.slice(temCabecalho.value ? 1 : 0)) {
    const bruto = (linha[iEmail] ?? '').trim()
    if (!bruto) continue
    const email = bruto.toLowerCase()
    if (!emailValido(email)) {
      invalidos++
      continue
    }
    if (vistos.has(email)) {
      repetidos++
      continue
    }
    vistos.add(email)
    const nome = iNome >= 0 ? (linha[iNome] ?? '').trim().replace(/\s+/g, ' ').slice(0, 120) : ''
    contatos.push({ email, nome: nome || null })
  }
  return { contatos, invalidos, repetidos }
})

const podeSalvar = computed(() => !!nomeLista.value.trim() && resultado.value.contatos.length > 0 && autorizo.value && !salvando.value)

async function salvar() {
  if (!podeSalvar.value) return
  salvando.value = true
  erroImportar.value = ''
  const { data: lista, error } = await supabase
    .from('academy_email_listas')
    .insert({ nome: nomeLista.value.trim().slice(0, 80) })
    .select('id')
    .single()
  if (error || !lista) {
    salvando.value = false
    erroImportar.value = 'Não foi possível criar a lista. Tente de novo.'
    return
  }
  const contatos = resultado.value.contatos
  for (let i = 0; i < contatos.length; i += 500) {
    const { error: falha } = await supabase
      .from('academy_email_contatos')
      .upsert(contatos.slice(i, i + 500).map(c => ({ lista_id: lista.id, email: c.email, nome: c.nome })), { onConflict: 'lista_id,email', ignoreDuplicates: true })
    if (falha) {
      // Lista pela metade não serve: some com ela e avisa.
      await supabase.from('academy_email_listas').delete().eq('id', lista.id)
      salvando.value = false
      erroImportar.value = 'A importação parou no meio e a lista não foi criada. Tente de novo.'
      return
    }
  }
  salvando.value = false
  importando.value = false
  await carregar()
  emit('mudou')
}

// ---- Apagar -------------------------------------------------------------------
const apagando = ref<Lista | null>(null)
const apagandoAgora = ref(false)
const erroApagar = ref('')
const modalApagar = computed({
  get: () => apagando.value !== null,
  set: (aberto: boolean) => { if (!aberto) apagando.value = null }
})

async function apagar() {
  if (!apagando.value || apagandoAgora.value) return
  apagandoAgora.value = true
  erroApagar.value = ''
  const { error } = await supabase.from('academy_email_listas').delete().eq('id', apagando.value.id)
  apagandoAgora.value = false
  if (error) {
    erroApagar.value = 'Não foi possível apagar a lista. Tente de novo.'
    return
  }
  apagando.value = null
  await carregar()
  emit('mudou')
}
</script>

<template>
  <div class="space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <p class="min-w-0 flex-1 basis-72 text-sm text-muted-foreground">
        Suba uma planilha com e-mails (Excel ou CSV) para enviar uma campanha. Só entram e-mails de quem autorizou receber.
      </p>
      <AppButton @click="abrirImportar">
        <i class="fa-solid fa-file-arrow-up text-xs" aria-hidden="true" /> Importar planilha
      </AppButton>
    </div>

    <p v-if="erro" role="alert" class="rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-red-600 dark:text-red-300">
      {{ erro }}
      <button type="button" class="ml-2 underline" @click="carregar()">Tentar de novo</button>
    </p>

    <div v-if="carregando" class="cartao-painel h-32 motion-safe:animate-pulse" aria-hidden="true" />

    <div v-else-if="!listas.length && !erro" class="rounded-2xl border border-dashed border-border bg-card/50 px-6 py-14 text-center">
      <span class="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500/15 to-fuchsia-500/15 text-violet-600 dark:text-violet-300">
        <i class="fa-regular fa-rectangle-list text-xl" aria-hidden="true" />
      </span>
      <p class="mt-4 text-sm text-muted-foreground">Nenhuma lista importada ainda.</p>
    </div>

    <ul v-else-if="listas.length" class="cartao-painel divide-y divide-border overflow-hidden">
      <li v-for="l in listas" :key="l.id" class="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
        <div class="min-w-0 flex-1 basis-56">
          <p class="truncate text-sm">{{ l.nome }}</p>
          <p class="text-xs text-muted-foreground">Importada em {{ formatarDataHora(l.criada_em) }}</p>
        </div>
        <p class="text-sm tabular-nums">{{ l.contatos.toLocaleString('pt-BR') }} <span class="text-muted-foreground">{{ l.contatos === 1 ? 'e-mail' : 'e-mails' }}</span></p>
        <AppButton variant="ghost" size="sm" class="!text-red-600 hover:!bg-red-500/10 dark:!text-red-400" @click="erroApagar = ''; apagando = l">
          <i class="fa-regular fa-trash-can text-xs" aria-hidden="true" /> Apagar
        </AppButton>
      </li>
    </ul>

    <!-- Importar planilha -->
    <AppModal v-model="importando" titulo="Importar lista de e-mails" largura="lg" :travado="salvando">
      <div class="space-y-4">
        <div>
          <input
            ref="campoArquivo"
            type="file"
            accept=".xlsx,.csv,.txt,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
            class="sr-only"
            :disabled="lendo || salvando"
            @change="aoEscolher(($event.target as HTMLInputElement).files?.[0])"
          >
          <AppButton variant="outline" :loading="lendo" :disabled="salvando" @click="campoArquivo?.click()">
            <i class="fa-solid fa-file-arrow-up text-xs" aria-hidden="true" /> {{ nomeArquivo ? 'Trocar o arquivo' : 'Escolher a planilha' }}
          </AppButton>
          <p class="mt-1.5 text-xs text-muted-foreground">
            <template v-if="nomeArquivo">{{ nomeArquivo }}</template>
            <template v-else>Excel (.xlsx) ou CSV, com uma coluna de e-mail. A coluna do nome é opcional.</template>
          </p>
        </div>

        <template v-if="linhas.length">
          <AppInput v-model="nomeLista" label="Nome da lista" placeholder="Ex.: Alunos de 2025" :maxlength="80" />
          <div class="grid gap-3 sm:grid-cols-2">
            <AppSelect v-model="colunaEmail" label="Coluna do e-mail" :opcoes="opcoesColuna" />
            <AppSelect v-model="colunaNome" label="Coluna do nome" :opcoes="opcoesColuna" placeholder="Sem nome" permitir-vazio />
          </div>

          <div class="rounded-xl border border-border bg-secondary/40 px-4 py-3 text-sm">
            <p>
              <span class="tabular-nums">{{ resultado.contatos.length.toLocaleString('pt-BR') }}</span>
              {{ resultado.contatos.length === 1 ? 'e-mail vai entrar' : 'e-mails vão entrar' }} na lista.
            </p>
            <p v-if="resultado.invalidos || resultado.repetidos" class="mt-1 text-xs text-muted-foreground">
              Ficam de fora:
              <template v-if="resultado.invalidos">{{ resultado.invalidos }} com erro de digitação</template>
              <template v-if="resultado.invalidos && resultado.repetidos"> e </template>
              <template v-if="resultado.repetidos">{{ resultado.repetidos }} {{ resultado.repetidos === 1 ? 'repetido' : 'repetidos' }}</template>.
            </p>
            <p v-if="resultado.contatos.length" class="mt-2 truncate text-xs text-muted-foreground">
              Exemplos: {{ resultado.contatos.slice(0, 3).map(c => c.nome ? `${c.nome} <${c.email}>` : c.email).join(' · ') }}
            </p>
          </div>

          <label class="flex cursor-pointer items-start gap-2.5 text-sm">
            <input v-model="autorizo" type="checkbox" class="mt-0.5 h-4 w-4 shrink-0 accent-violet-600">
            <span>Essas pessoas autorizaram receber e-mails da Agzap Academy.</span>
          </label>
        </template>

        <p v-if="erroImportar" role="alert" class="rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-red-600 dark:text-red-300">{{ erroImportar }}</p>
      </div>
      <template #rodape>
        <AppButton variant="ghost" :disabled="salvando" @click="importando = false">Cancelar</AppButton>
        <AppButton :loading="salvando" :disabled="!podeSalvar" @click="salvar">Importar lista</AppButton>
      </template>
    </AppModal>

    <!-- Apagar lista -->
    <AppModal v-model="modalApagar" titulo="Apagar esta lista?" :travado="apagandoAgora">
      <p class="text-sm leading-relaxed">
        A lista "{{ apagando?.nome }}" e os {{ apagando?.contatos.toLocaleString('pt-BR') }} e-mails dela serão apagados. Campanhas já enviadas continuam no histórico.
      </p>
      <p v-if="erroApagar" role="alert" class="mt-3 text-sm text-red-600 dark:text-red-300">{{ erroApagar }}</p>
      <template #rodape>
        <AppButton variant="ghost" :disabled="apagandoAgora" @click="apagando = null">Cancelar</AppButton>
        <AppButton :loading="apagandoAgora" class="!bg-red-600 hover:!bg-red-700" @click="apagar">Apagar lista</AppButton>
      </template>
    </AppModal>
  </div>
</template>
