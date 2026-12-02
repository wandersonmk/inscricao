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

// Aprovar pagamento (ex.: pago na secretaria): como foi pago e observação.
const MEIOS: { valor: MeioPagamento, rotulo: string, icone: string }[] = [
  { valor: 'dinheiro', rotulo: 'Dinheiro (presencial)', icone: 'fa-solid fa-money-bill-wave' },
  { valor: 'cartao', rotulo: 'Cartão na maquininha (presencial)', icone: 'fa-solid fa-credit-card' },
  { valor: 'pix', rotulo: 'Pix', icone: 'fa-brands fa-pix' },
  { valor: 'outro', rotulo: 'Outro', icone: 'fa-solid fa-ellipsis' }
]
const meio = ref<MeioPagamento | null>(null)
const observacao = ref('')

// Ao abrir o modal de aprovar, começa sem nada escolhido.
watch(confirmar, (novo) => {
  if (novo === 'pagamento_confirmado') {
    meio.value = null
    observacao.value = ''
  }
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

/**
 * Linha do pagamento confirmado: "Confirmado em {data} · {forma} (quem)".
 * Sem `pagamento_confirmado_por` foi automático (Asaas). Inscrições antigas,
 * sem a forma de pagamento, aparecem como antes.
 */
const textoPagamento = computed(() => {
  const i = inscricao.value
  if (!i?.pagamento_confirmado_em) return ''
  const data = formatarDataHora(i.pagamento_confirmado_em)
  const automatico = !i.pagamento_confirmado_por
  const porVoce = i.pagamento_confirmado_por === membro.value?.id
  if (!i.pagamento_meio) {
    return `Confirmado em ${data}${automatico ? ' (automático, Pix)' : porVoce ? ' (por você)' : ''}`
  }
  const forma = {
    pix: 'Pix',
    cartao: automatico ? 'Cartão de crédito' : 'Cartão',
    dinheiro: 'Dinheiro',
    outro: 'Outro'
  }[i.pagamento_meio]
  const quem = automatico ? 'automático, Asaas' : porVoce ? 'por você' : 'pela equipe'
  return `Confirmado em ${data} · ${forma} (${quem})`
})

async function mudarStatus(novo: StatusInscricao) {
  if (!inscricao.value) return
  const dados: Record<string, string | null> = { status: novo }
  if (novo === 'pagamento_confirmado') {
    if (!meio.value) return
    dados.pagamento_meio = meio.value
    dados.pagamento_obs = observacao.value.trim() || null
  }
  salvando.value = true
  erroAcao.value = ''
  const { data, error } = await supabase
    .from('academy_inscricoes')
    .update(dados)
    .eq('id', inscricao.value.id)
    .select('status, pagamento_confirmado_em, pagamento_confirmado_por, pagamento_meio, pagamento_obs, pagamento_ref, atualizada_em')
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
    <NuxtLink to="/painel/inscricoes" class="group inline-flex items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground">
      <i class="fa-solid fa-arrow-left text-xs transition-transform motion-safe:group-hover:-translate-x-0.5" aria-hidden="true" /> Inscrições
    </NuxtLink>

    <div v-if="carregando" class="space-y-4">
      <div class="h-44 rounded-2xl bg-muted motion-safe:animate-pulse" />
      <div class="grid gap-4 lg:grid-cols-3">
        <div class="h-64 rounded-2xl bg-muted motion-safe:animate-pulse lg:col-span-2" />
        <div class="h-64 rounded-2xl bg-muted motion-safe:animate-pulse" />
      </div>
    </div>

    <div v-else-if="erro" class="cartao-painel px-6 py-12 text-center">
      <span class="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
        <i class="fa-solid fa-circle-exclamation" aria-hidden="true" />
      </span>
      <p class="mt-4 text-sm text-muted-foreground">{{ erro }}</p>
      <AppButton class="mt-4" variant="outline" @click="carregar">Tentar de novo</AppButton>
    </div>

    <template v-else-if="inscricao">
      <!-- Cabeçalho: capa em degradê, iniciais, nome e situação -->
      <section class="cartao-painel overflow-hidden">
        <div class="capa relative h-24 bg-gradient-to-br from-violet-600 via-fuchsia-600 to-pink-500 sm:h-28" aria-hidden="true">
          <div class="grade absolute inset-0" />
          <div class="absolute -right-10 -top-16 h-48 w-48 rounded-full bg-white/20 blur-3xl" />
        </div>
        <div class="px-5 pb-5 sm:px-6">
          <div class="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
            <div class="flex min-w-0 items-end gap-4">
              <PainelAvatar :nome="inscricao.nome" tamanho="xl" class="relative z-10 -mt-10 shadow-lg ring-4 ring-card" />
              <div class="min-w-0 pb-0.5">
                <h1 class="break-words text-xl font-semibold leading-tight sm:text-2xl">{{ inscricao.nome }}</h1>
                <p class="mt-1 text-sm text-muted-foreground">Enviada em {{ formatarDataHora(inscricao.criada_em) }}</p>
              </div>
            </div>
            <div class="flex flex-wrap items-center gap-2">
              <span class="inline-flex items-center gap-1.5 rounded-full border border-border bg-muted/60 px-2.5 py-0.5 text-xs text-foreground">
                <i class="fa-solid text-[10px] text-violet-600 dark:text-violet-300" :class="inscricao.tipo === 'matricula' ? 'fa-graduation-cap' : 'fa-hand'" aria-hidden="true" />
                {{ TIPOS[inscricao.tipo] }}
              </span>
              <InscricaoStatusEtiqueta :status="inscricao.status" />
            </div>
          </div>
        </div>
      </section>

      <div class="grid items-start gap-4 lg:grid-cols-3">
        <div class="space-y-4 lg:col-span-2">
          <!-- Dados enviados -->
          <section class="cartao-painel p-5 sm:p-6">
            <header class="flex items-start gap-3">
              <span class="icone-secao" aria-hidden="true"><i class="fa-solid fa-id-card" /></span>
              <div>
                <h2 class="text-[15px] font-medium">Dados enviados</h2>
                <p class="mt-0.5 text-xs text-muted-foreground">O que a pessoa preencheu no formulário</p>
              </div>
            </header>
            <dl class="mt-5 grid gap-3 text-sm sm:grid-cols-2">
              <div class="dado">
                <dt><i class="fa-solid fa-user" aria-hidden="true" /> Nome completo</dt>
                <dd>{{ inscricao.nome }}</dd>
              </div>
              <div class="dado">
                <dt><i class="fa-brands fa-whatsapp" aria-hidden="true" /> WhatsApp</dt>
                <dd>{{ formatarTelefone(inscricao.whatsapp) }}</dd>
              </div>
              <div class="dado">
                <dt><i class="fa-solid fa-address-card" aria-hidden="true" /> CPF</dt>
                <dd :class="{ 'text-muted-foreground': !inscricao.cpf }">{{ inscricao.cpf ? formatarCpf(inscricao.cpf) : 'Não informado' }}</dd>
              </div>
              <div class="dado">
                <dt><i class="fa-solid fa-location-dot" aria-hidden="true" /> CEP</dt>
                <dd :class="{ 'text-muted-foreground': !endereco }">{{ endereco?.cep ?? 'Não informado' }}</dd>
              </div>
              <div class="dado sm:col-span-2">
                <dt><i class="fa-solid fa-house" aria-hidden="true" /> Endereço</dt>
                <dd v-if="endereco">
                  {{ endereco.linha1 }}<br>{{ endereco.linha2 }}
                </dd>
                <dd v-else class="text-muted-foreground">Não informado</dd>
              </div>
            </dl>
          </section>

          <!-- Curso -->
          <section class="cartao-painel p-5 sm:p-6">
            <header class="flex items-start gap-3">
              <span class="icone-secao" aria-hidden="true"><i class="fa-solid fa-graduation-cap" /></span>
              <div>
                <h2 class="text-[15px] font-medium">Curso</h2>
                <p class="mt-0.5 text-xs text-muted-foreground">{{ inscricao.tipo === 'matricula' ? 'Matrícula e pagamento' : 'Interesse da pessoa' }}</p>
              </div>
            </header>
            <dl class="mt-5 grid gap-3 text-sm sm:grid-cols-2">
              <div v-if="inscricao.curso_nome" class="dado sm:col-span-2">
                <dt><i class="fa-solid fa-book-open" aria-hidden="true" /> {{ inscricao.tipo === 'matricula' ? 'Curso' : 'Curso de interesse' }}</dt>
                <dd class="text-base">{{ inscricao.curso_nome }}</dd>
              </div>
              <div v-if="inscricao.curso_sugerido" class="dado sm:col-span-2">
                <dt><i class="fa-solid fa-lightbulb" aria-hidden="true" /> Sugestão ("Outro curso")</dt>
                <dd class="whitespace-pre-wrap break-words">{{ inscricao.curso_sugerido }}</dd>
              </div>
              <template v-if="inscricao.tipo === 'matricula'">
                <div class="dado">
                  <dt><i class="fa-solid fa-tag" aria-hidden="true" /> Valor na matrícula</dt>
                  <dd class="text-lg tabular-nums">{{ formatarMoeda(inscricao.valor) }}</dd>
                </div>
                <div
                  class="dado"
                  :class="inscricao.pagamento_confirmado_em
                    ? '!border-green-500/30 !bg-green-500/10'
                    : '!border-amber-500/30 !bg-amber-500/10'"
                >
                  <dt><i class="fa-solid fa-wallet" aria-hidden="true" /> Pagamento</dt>
                  <template v-if="inscricao.pagamento_confirmado_em">
                    <dd class="flex items-start gap-1.5 text-green-700 dark:text-green-300">
                      <i class="fa-solid fa-circle-check mt-[3px] text-xs" aria-hidden="true" />
                      <span>{{ textoPagamento }}</span>
                    </dd>
                    <dd v-if="inscricao.pagamento_obs" class="mt-1.5 whitespace-pre-wrap break-words text-xs text-muted-foreground">
                      <i class="fa-regular fa-comment mr-1" aria-hidden="true" />{{ inscricao.pagamento_obs }}
                    </dd>
                  </template>
                  <dd v-else class="flex items-center gap-1.5 text-amber-700 dark:text-amber-300">
                    <i class="fa-solid fa-hourglass-half text-xs" aria-hidden="true" />
                    Ainda não confirmado
                  </dd>
                </div>
                <div v-if="linkPagamento" class="dado sm:col-span-2">
                  <dt><i class="fa-solid fa-link" aria-hidden="true" /> Link de pagamento</dt>
                  <dd class="break-all">
                    <a :href="linkPagamento" target="_blank" rel="noopener" class="text-primary hover:underline">{{ linkPagamento }}</a>
                  </dd>
                </div>
              </template>
            </dl>
          </section>
        </div>

        <!-- Ações e histórico -->
        <div class="space-y-4 lg:sticky lg:top-24">
          <section class="cartao-painel space-y-3 p-5">
            <header class="flex items-center gap-3">
              <span class="icone-secao" aria-hidden="true"><i class="fa-solid fa-bolt" /></span>
              <h2 class="text-[15px] font-medium">Ações</h2>
            </header>

            <template v-if="inscricao.tipo === 'matricula' && inscricao.status === 'aguardando_pagamento'">
              <AppButton
                block
                size="lg"
                class="!bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white shadow-[0_10px_24px_-12px_rgb(124_58_237/0.9)] transition hover:brightness-110"
                @click="confirmar = 'pagamento_confirmado'"
              >
                <i class="fa-solid fa-circle-check" aria-hidden="true" /> Aprovar pagamento
              </AppButton>
              <p class="-mt-1 text-center text-xs text-muted-foreground">Pagou na secretaria ou por fora? Aprove aqui.</p>
            </template>

            <AppButton :to="linkWhatsApp(inscricao.whatsapp)" target="_blank" rel="noopener" block class="!bg-green-600 !text-white hover:!bg-green-700">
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
                <i class="fa-solid fa-paper-plane text-violet-600 dark:text-violet-300" aria-hidden="true" /> Reenviar link de pagamento
              </AppButton>
              <AppButton v-if="inscricao.status !== 'aguardando_pagamento'" variant="ghost" block @click="confirmar = 'aguardando_pagamento'">
                Desfazer confirmação do pagamento
              </AppButton>
            </template>

            <template v-else>
              <AppButton
                v-if="inscricao.status === 'novo_interesse'"
                block
                :loading="salvando"
                class="!bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white shadow-[0_10px_24px_-12px_rgb(124_58_237/0.9)] transition hover:brightness-110"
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

          <section class="cartao-painel p-5">
            <header class="flex items-center gap-3">
              <span class="icone-secao" aria-hidden="true"><i class="fa-solid fa-clock-rotate-left" /></span>
              <h2 class="text-[15px] font-medium">Outras inscrições deste WhatsApp</h2>
            </header>
            <p v-if="!historico.length" class="mt-4 rounded-xl bg-muted/50 px-3 py-3 text-center text-sm text-muted-foreground">Nenhuma.</p>
            <ul v-else class="mt-3 space-y-1">
              <li v-for="item in historico" :key="item.id">
                <NuxtLink
                  :to="`/painel/inscricao/${item.id}`"
                  class="group -mx-2 block rounded-xl px-2 py-2.5 text-sm transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
                >
                  <div class="flex items-center justify-between gap-2">
                    <span class="group-hover:text-violet-700 dark:group-hover:text-violet-300">{{ TIPOS[item.tipo] }}</span>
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

    <!-- Aprovar / desfazer pagamento -->
    <AppModal
      v-model="modalAberto"
      :titulo="confirmar === 'pagamento_confirmado' ? 'Aprovar pagamento' : 'Desfazer confirmação'"
      :travado="salvando"
    >
      <div v-if="inscricao" class="space-y-4 text-sm">
        <template v-if="confirmar === 'pagamento_confirmado'">
          <p>
            Matrícula de <strong class="font-medium">{{ inscricao.nome }}</strong><template v-if="inscricao.curso_nome"> em {{ inscricao.curso_nome }}</template>,
            no valor de <strong class="font-medium">{{ formatarMoeda(inscricao.valor) }}</strong>.
          </p>

          <fieldset>
            <legend class="text-sm font-medium">Como foi pago?</legend>
            <div class="mt-2 grid gap-2 sm:grid-cols-2">
              <label
                v-for="m in MEIOS"
                :key="m.valor"
                class="flex cursor-pointer items-center gap-3 rounded-xl border p-3 transition-colors focus-within:ring-2 focus-within:ring-violet-500"
                :class="meio === m.valor
                  ? 'border-violet-500 bg-violet-50 dark:border-violet-400 dark:bg-violet-500/10'
                  : 'border-border hover:bg-muted/60'"
              >
                <input v-model="meio" type="radio" name="meio-pagamento" :value="m.valor" class="sr-only">
                <span
                  class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg"
                  :class="meio === m.valor ? 'bg-gradient-to-br from-violet-600 to-fuchsia-600 text-white' : 'bg-muted text-violet-600 dark:text-violet-300'"
                  aria-hidden="true"
                >
                  <i :class="m.icone" class="text-sm" />
                </span>
                <span class="min-w-0 flex-1 leading-snug">{{ m.rotulo }}</span>
                <i
                  class="fa-solid fa-circle-check shrink-0 text-violet-600 transition-opacity dark:text-violet-300"
                  :class="meio === m.valor ? 'opacity-100' : 'opacity-0'"
                  aria-hidden="true"
                />
              </label>
            </div>
          </fieldset>

          <AppInput
            v-model="observacao"
            label="Observação (opcional)"
            placeholder="Ex.: pago na secretaria, recebido pelo Gabriel"
            :maxlength="200"
          />

          <p class="text-muted-foreground">A matrícula passa para <span class="text-green-700 dark:text-green-300">{{ STATUS.pagamento_confirmado.rotulo }}</span>. Dá para desfazer depois, se precisar.</p>
        </template>
        <p v-else class="text-muted-foreground">
          A matrícula de {{ inscricao.nome }} volta para <span class="text-amber-700 dark:text-amber-300">{{ STATUS.aguardando_pagamento.rotulo }}</span> e a data da confirmação é apagada.
        </p>
        <p v-if="erroAcao" role="alert" class="text-red-600 dark:text-red-300">{{ erroAcao }}</p>
      </div>
      <template #rodape>
        <AppButton variant="ghost" :disabled="salvando" @click="confirmar = null">Cancelar</AppButton>
        <AppButton
          :loading="salvando"
          :disabled="confirmar === 'pagamento_confirmado' && !meio"
          @click="confirmar && mudarStatus(confirmar)"
        >
          <i v-if="confirmar === 'pagamento_confirmado' && !salvando" class="fa-solid fa-check" aria-hidden="true" />
          {{ confirmar === 'pagamento_confirmado' ? 'Aprovar pagamento' : 'Desfazer' }}
        </AppButton>
      </template>
    </AppModal>
  </div>
</template>

<style scoped>
/* Ícone de cada seção da ficha. */
.icone-secao {
  @apply flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500/15 to-fuchsia-500/15 text-[13px] text-violet-600 ring-1 ring-inset ring-violet-500/15;
}
.dark .icone-secao {
  @apply text-violet-200 ring-violet-400/20;
}

/* Cada dado da ficha num quadrinho. */
.dado {
  @apply rounded-xl border border-border/70 bg-muted/40 px-3.5 py-3;
}
.dado dt {
  @apply flex items-center gap-2 text-xs text-muted-foreground;
}
.dado dt i {
  @apply w-3.5 text-center text-[11px] text-violet-600;
}
.dark .dado dt i {
  @apply text-violet-300;
}
/* Só a margem: cor e tamanho vêm das classes de cada dado (verde, âmbar...). */
.dado dd {
  @apply mt-1.5;
}

/* Grade clarinha sobre a capa. */
.grade {
  background-image:
    linear-gradient(to right, rgb(255 255 255 / 0.08) 1px, transparent 1px),
    linear-gradient(to bottom, rgb(255 255 255 / 0.08) 1px, transparent 1px);
  background-size: 28px 28px;
  mask-image: linear-gradient(to bottom left, black 10%, transparent 75%);
}
</style>
