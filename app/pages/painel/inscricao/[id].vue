<script setup lang="ts">
import { STATUS, TIPOS } from '~/constants/app'

definePageMeta({ layout: 'painel', middleware: 'equipe' })

type Historico = Pick<Inscricao, 'id' | 'criada_em' | 'tipo' | 'curso_nome' | 'curso_sugerido' | 'status'>

const rota = useRoute()
const supabase = useSupabase()
const { membro } = useEquipe()

const inscricao = ref<Inscricao | null>(null)
const historico = ref<Historico[]>([])
/** Link atual do curso (se mudou depois da matrícula, reenviamos o novo). */
const linkAtualDoCurso = ref<string | null>(null)
const carregando = ref(true)
const erro = ref('')

const salvando = ref(false)
const erroAcao = ref('')
/** Mudança que precisa de confirmação no modal (pagamento). */
const confirmar = ref<StatusInscricao | null>(null)
const modalAberto = computed({
  get: () => confirmar.value !== null,
  set: (aberto) => { if (!aberto) confirmar.value = null }
})

useHead({ title: () => inscricao.value?.nome ?? 'Inscrição' })

async function carregar() {
  carregando.value = true
  erro.value = ''
  const id = String(rota.params.id)
  const { data, error } = await supabase.from('academy_inscricoes').select('*').eq('id', id).maybeSingle()
  if (error || !data) {
    erro.value = error ? 'Não foi possível abrir esta inscrição. Tente de novo.' : 'Inscrição não encontrada.'
    carregando.value = false
    return
  }
  inscricao.value = data as Inscricao

  const [outras, curso] = await Promise.all([
    supabase
      .from('academy_inscricoes')
      .select('id, criada_em, tipo, curso_nome, curso_sugerido, status')
      .eq('whatsapp', data.whatsapp)
      .neq('id', id)
      .order('criada_em', { ascending: false }),
    data.curso_id
      ? supabase.from('academy_cursos').select('link_pagamento').eq('id', data.curso_id).maybeSingle()
      : Promise.resolve({ data: null })
  ])
  historico.value = (outras.data ?? []) as Historico[]
  linkAtualDoCurso.value = (curso.data as { link_pagamento: string | null } | null)?.link_pagamento ?? null
  carregando.value = false
}

onMounted(carregar)
watch(() => rota.params.id, carregar)

const primeiroNome = computed(() => inscricao.value?.nome.split(' ')[0] ?? '')
const linkPagamento = computed(() => linkAtualDoCurso.value || inscricao.value?.link_pagamento || null)

const endereco = computed(() => {
  const i = inscricao.value
  if (!i || !(i.cep || i.rua || i.cidade)) return null
  const linha1 = [i.rua, i.numero].filter(Boolean).join(', ') + (i.complemento ? ` - ${i.complemento}` : '')
  const linha2 = [i.bairro, [i.cidade, i.uf].filter(Boolean).join('/')].filter(Boolean).join(' · ')
  return { linha1: linha1 || '—', linha2: linha2 || '—', cep: i.cep ? formatarCep(i.cep) : '—' }
})

const mensagemPagamento = computed(() => {
  const i = inscricao.value
  if (!i || !linkPagamento.value) return ''
  return `Olá, ${primeiroNome.value}! Aqui está o link para pagar sua matrícula no curso ${i.curso_nome} (${formatarMoeda(i.valor)}), via Pix ou cartão de crédito: ${linkPagamento.value}`
})

async function mudarStatus(novo: StatusInscricao) {
  if (!inscricao.value) return
  salvando.value = true
  erroAcao.value = ''
  const { data, error } = await supabase
    .from('academy_inscricoes')
    .update({ status: novo })
    .eq('id', inscricao.value.id)
    .select('status, pagamento_confirmado_em, pagamento_confirmado_por, atualizada_em')
    .single()
  salvando.value = false
  if (error) {
    erroAcao.value = 'Não foi possível salvar. Tente de novo.'
    return
  }
  Object.assign(inscricao.value, data)
  confirmar.value = null
}
</script>

<template>
  <div class="space-y-5">
    <NuxtLink to="/painel/inscricoes" class="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
      <i class="fa-solid fa-arrow-left text-xs" aria-hidden="true" /> Inscrições
    </NuxtLink>

    <div v-if="carregando" class="space-y-3">
      <div class="h-10 w-64 rounded-lg bg-muted motion-safe:animate-pulse" />
      <div class="h-64 rounded-2xl bg-muted motion-safe:animate-pulse" />
    </div>

    <div v-else-if="erro" class="rounded-2xl border border-border bg-card px-6 py-12 text-center">
      <p class="text-sm text-muted-foreground">{{ erro }}</p>
      <AppButton class="mt-4" variant="outline" @click="carregar">Tentar de novo</AppButton>
    </div>

    <template v-else-if="inscricao">
      <!-- Cabeçalho -->
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 class="text-xl font-semibold">{{ inscricao.nome }}</h1>
          <div class="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <span class="rounded-full border border-border px-2.5 py-0.5 text-xs text-foreground">{{ TIPOS[inscricao.tipo] }}</span>
            <InscricaoStatusEtiqueta :status="inscricao.status" />
            <span>Enviada em {{ formatarDataHora(inscricao.criada_em) }}</span>
          </div>
        </div>
      </div>

      <div class="grid items-start gap-4 lg:grid-cols-3">
        <!-- Dados enviados -->
        <div class="space-y-4 lg:col-span-2">
          <section class="rounded-2xl border border-border bg-card p-5">
            <h2 class="text-sm font-medium">Dados enviados</h2>
            <dl class="mt-4 grid gap-4 text-sm sm:grid-cols-2">
              <div>
                <dt class="text-xs text-muted-foreground">Nome completo</dt>
                <dd class="mt-1">{{ inscricao.nome }}</dd>
              </div>
              <div>
                <dt class="text-xs text-muted-foreground">WhatsApp</dt>
                <dd class="mt-1">{{ formatarTelefone(inscricao.whatsapp) }}</dd>
              </div>
              <div>
                <dt class="text-xs text-muted-foreground">CPF</dt>
                <dd class="mt-1" :class="{ 'text-muted-foreground': !inscricao.cpf }">{{ inscricao.cpf ? formatarCpf(inscricao.cpf) : 'Não informado' }}</dd>
              </div>
              <div>
                <dt class="text-xs text-muted-foreground">CEP</dt>
                <dd class="mt-1" :class="{ 'text-muted-foreground': !endereco }">{{ endereco?.cep ?? 'Não informado' }}</dd>
              </div>
              <div class="sm:col-span-2">
                <dt class="text-xs text-muted-foreground">Endereço</dt>
                <dd v-if="endereco" class="mt-1">
                  {{ endereco.linha1 }}<br>{{ endereco.linha2 }}
                </dd>
                <dd v-else class="mt-1 text-muted-foreground">Não informado</dd>
              </div>
            </dl>
          </section>

          <section class="rounded-2xl border border-border bg-card p-5">
            <h2 class="text-sm font-medium">Curso</h2>
            <dl class="mt-4 grid gap-4 text-sm sm:grid-cols-2">
              <div v-if="inscricao.curso_nome" class="sm:col-span-2">
                <dt class="text-xs text-muted-foreground">{{ inscricao.tipo === 'matricula' ? 'Curso' : 'Curso de interesse' }}</dt>
                <dd class="mt-1">{{ inscricao.curso_nome }}</dd>
              </div>
              <div v-if="inscricao.curso_sugerido" class="sm:col-span-2">
                <dt class="text-xs text-muted-foreground">Sugestão ("Outro curso")</dt>
                <dd class="mt-1 whitespace-pre-wrap break-words">{{ inscricao.curso_sugerido }}</dd>
              </div>
              <template v-if="inscricao.tipo === 'matricula'">
                <div>
                  <dt class="text-xs text-muted-foreground">Valor na matrícula</dt>
                  <dd class="mt-1">{{ formatarMoeda(inscricao.valor) }}</dd>
                </div>
                <div>
                  <dt class="text-xs text-muted-foreground">Pagamento</dt>
                  <dd v-if="inscricao.pagamento_confirmado_em" class="mt-1 text-green-700 dark:text-green-300">
                    Confirmado em {{ formatarDataHora(inscricao.pagamento_confirmado_em) }}{{ !inscricao.pagamento_confirmado_por ? ' (automático, Pix)' : inscricao.pagamento_confirmado_por === membro?.id ? ' (por você)' : '' }}
                  </dd>
                  <dd v-else class="mt-1 text-amber-700 dark:text-amber-300">Ainda não confirmado</dd>
                </div>
                <div v-if="linkPagamento" class="sm:col-span-2">
                  <dt class="text-xs text-muted-foreground">Link de pagamento</dt>
                  <dd class="mt-1 break-all">
                    <a :href="linkPagamento" target="_blank" rel="noopener" class="text-primary hover:underline">{{ linkPagamento }}</a>
                  </dd>
                </div>
              </template>
            </dl>
          </section>
        </div>

        <!-- Ações e histórico -->
        <div class="space-y-4">
          <section class="space-y-3 rounded-2xl border border-border bg-card p-5">
            <h2 class="text-sm font-medium">Ações</h2>

            <AppButton :to="linkWhatsApp(inscricao.whatsapp)" target="_blank" rel="noopener" block class="!bg-green-600 !text-white hover:!bg-green-600/90">
              <i class="fa-brands fa-whatsapp" aria-hidden="true" /> Conversar no WhatsApp
            </AppButton>

            <template v-if="inscricao.tipo === 'matricula'">
              <AppButton
                v-if="inscricao.status === 'aguardando_pagamento' && mensagemPagamento"
                :to="linkWhatsApp(inscricao.whatsapp, mensagemPagamento)"
                target="_blank"
                rel="noopener"
                variant="outline"
                block
              >
                <i class="fa-solid fa-paper-plane" aria-hidden="true" /> Reenviar link de pagamento
              </AppButton>
              <AppButton v-if="inscricao.status === 'aguardando_pagamento'" block @click="confirmar = 'pagamento_confirmado'">
                <i class="fa-solid fa-circle-check" aria-hidden="true" /> Confirmar pagamento
              </AppButton>
              <AppButton v-else variant="ghost" block @click="confirmar = 'aguardando_pagamento'">
                Desfazer confirmação do pagamento
              </AppButton>
            </template>

            <template v-else>
              <AppButton
                v-if="inscricao.status === 'novo_interesse'"
                block
                :loading="salvando"
                @click="mudarStatus('em_contato')"
              >
                <i class="fa-solid fa-comments" aria-hidden="true" /> Marcar como em contato
              </AppButton>
              <AppButton v-else variant="ghost" block :loading="salvando" @click="mudarStatus('novo_interesse')">
                Voltar para novo interesse
              </AppButton>
            </template>

            <p v-if="erroAcao && !confirmar" role="alert" class="text-sm text-red-600 dark:text-red-300">{{ erroAcao }}</p>
          </section>

          <section class="rounded-2xl border border-border bg-card p-5">
            <h2 class="text-sm font-medium">Outras inscrições deste WhatsApp</h2>
            <p v-if="!historico.length" class="mt-3 text-sm text-muted-foreground">Nenhuma.</p>
            <ul v-else class="mt-3 divide-y divide-border">
              <li v-for="item in historico" :key="item.id">
                <NuxtLink :to="`/painel/inscricao/${item.id}`" class="block py-3 text-sm hover:text-primary">
                  <div class="flex items-center justify-between gap-2">
                    <span>{{ TIPOS[item.tipo] }}</span>
                    <InscricaoStatusEtiqueta :status="item.status" />
                  </div>
                  <p class="mt-1 line-clamp-1 text-muted-foreground">{{ item.curso_nome || item.curso_sugerido }}</p>
                  <p class="mt-1 text-xs text-muted-foreground">{{ formatarDataHora(item.criada_em) }}</p>
                </NuxtLink>
              </li>
            </ul>
          </section>
        </div>
      </div>
    </template>

    <!-- Confirmar / desfazer pagamento -->
    <AppModal
      v-model="modalAberto"
      :titulo="confirmar === 'pagamento_confirmado' ? 'Confirmar pagamento' : 'Desfazer confirmação'"
      :travado="salvando"
    >
      <div v-if="inscricao" class="space-y-3 text-sm">
        <template v-if="confirmar === 'pagamento_confirmado'">
          <p>Confira no serviço de pagamento se o valor de <strong class="font-medium">{{ formatarMoeda(inscricao.valor) }}</strong> de <strong class="font-medium">{{ inscricao.nome }}</strong> entrou.</p>
          <p class="text-muted-foreground">A matrícula passa para <span class="text-green-700 dark:text-green-300">{{ STATUS.pagamento_confirmado.rotulo }}</span>. Dá para desfazer depois, se precisar.</p>
        </template>
        <p v-else class="text-muted-foreground">
          A matrícula de {{ inscricao.nome }} volta para <span class="text-amber-700 dark:text-amber-300">{{ STATUS.aguardando_pagamento.rotulo }}</span> e a data da confirmação é apagada.
        </p>
        <p v-if="erroAcao" role="alert" class="text-red-600 dark:text-red-300">{{ erroAcao }}</p>
      </div>
      <template #rodape>
        <AppButton variant="ghost" :disabled="salvando" @click="confirmar = null">Cancelar</AppButton>
        <AppButton :loading="salvando" @click="confirmar && mudarStatus(confirmar)">
          {{ confirmar === 'pagamento_confirmado' ? 'Confirmar pagamento' : 'Desfazer' }}
        </AppButton>
      </template>
    </AppModal>
  </div>
</template>
