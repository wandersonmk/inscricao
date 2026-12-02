<script setup lang="ts">
// Formulários de captação: dashboard (todos ou um formulário), lista com o
// link curto e "Novo formulário" (em branco ou com IA).
definePageMeta({ layout: 'painel', middleware: 'equipe' })
useHead({ title: 'Formulários' })

type Linha = Pick<Formulario, 'id' | 'codigo' | 'nome' | 'titulo' | 'ativo' | 'criado_em' | 'atualizado_em'> & { respostas: number }

const supabase = useSupabase()

const formularios = ref<Linha[]>([])
const carregando = ref(true)
const erro = ref('')
const aviso = ref('')

async function carregar() {
  carregando.value = true
  erro.value = ''
  const campos = 'id, codigo, nome, titulo, ativo, criado_em, atualizado_em'
  const comContagem = await supabase
    .from('academy_formularios')
    .select(`${campos}, academy_formulario_respostas(count)`)
    .order('criado_em', { ascending: false })
  let data: unknown[] | null = comContagem.data
  let error = comContagem.error
  // Sem a contagem junto (se o banco recusar), carrega só a lista.
  if (error) {
    const simples = await supabase.from('academy_formularios').select(campos).order('criado_em', { ascending: false })
    data = simples.data
    error = simples.error
  }
  carregando.value = false
  if (error) {
    erro.value = 'Não foi possível carregar os formulários. Tente de novo.'
    return
  }
  formularios.value = ((data ?? []) as (Omit<Linha, 'respostas'> & { academy_formulario_respostas?: { count: number }[] })[])
    .map(({ academy_formulario_respostas: contagem, ...f }) => ({ ...f, respostas: contagem?.[0]?.count ?? 0 }))
}
onMounted(carregar)

const opcoesFiltro = computed(() => formularios.value.map(f => ({ id: f.id, nome: f.nome })))

// ---- Ligar / desligar -------------------------------------------------------
const mudando = ref(new Set<string>())
async function mudarAtivo(f: Linha, ativo: boolean) {
  const antes = f.ativo
  f.ativo = ativo
  mudando.value = new Set(mudando.value).add(f.id)
  aviso.value = ''
  const { error } = await supabase.from('academy_formularios').update({ ativo, atualizado_em: new Date().toISOString() }).eq('id', f.id)
  const resto = new Set(mudando.value)
  resto.delete(f.id)
  mudando.value = resto
  if (error) {
    f.ativo = antes
    aviso.value = 'Não foi possível mudar agora. Tente de novo.'
  }
}

// ---- Novo ---------------------------------------------------------------------
const novoAberto = ref(false)
const novoInicio = ref<'escolha' | 'branco' | 'ia'>('escolha')
function novo(inicio: 'escolha' | 'branco' | 'ia' = 'escolha') {
  novoInicio.value = inicio
  novoAberto.value = true
}
</script>

<template>
  <div>
    <!-- Sem título no topo (o menu já diz onde está): o conteúdo começa mais em cima. -->
    <h1 class="sr-only">Formulários</h1>
    <div class="space-y-6">
      <p v-if="erro" role="alert" class="rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-red-600 dark:text-red-300">
        {{ erro }}
        <button type="button" class="ml-2 underline" @click="carregar">Tentar de novo</button>
      </p>

      <!-- Carregando -->
      <div v-if="carregando" class="space-y-4">
        <div class="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
          <div v-for="n in 5" :key="n" class="h-28 rounded-2xl bg-muted motion-safe:animate-pulse" />
        </div>
        <div class="h-64 rounded-2xl bg-muted motion-safe:animate-pulse" />
      </div>

      <!-- Nenhum formulário ainda -->
      <div v-else-if="!formularios.length && !erro" class="cartao-painel px-6 py-14 text-center">
        <span class="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500/15 to-fuchsia-500/15 text-violet-600 dark:text-violet-300">
          <i class="fa-solid fa-clipboard-list text-xl" aria-hidden="true" />
        </span>
        <h2 class="mt-4 text-[15px] font-medium">Crie o primeiro formulário</h2>
        <p class="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
          Cada formulário ganha um link curto para divulgar no Instagram, no WhatsApp ou em anúncios. As respostas viram leads aqui, com região e interesse.
        </p>
        <div class="mt-6 flex flex-wrap justify-center gap-2">
          <AppButton class="bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:brightness-110" @click="novo('ia')">
            <i class="fa-solid fa-wand-magic-sparkles text-xs" aria-hidden="true" />
            Criar com IA
          </AppButton>
          <AppButton variant="outline" @click="novo('branco')">
            <i class="fa-regular fa-file text-xs" aria-hidden="true" />
            Em branco
          </AppButton>
        </div>
      </div>

      <template v-else-if="formularios.length">
        <!-- Dashboard -->
        <PainelFormulariosDashboard :formularios="opcoesFiltro">
          <template #acoes>
            <AppButton class="bg-gradient-to-r from-violet-600 to-fuchsia-600 shadow-[0_8px_20px_-10px_rgb(124_58_237/0.9)] hover:brightness-110" @click="novo()">
              <i class="fa-solid fa-plus text-xs" aria-hidden="true" />
              Novo formulário
            </AppButton>
          </template>
        </PainelFormulariosDashboard>

        <!-- Lista -->
        <section class="cartao-painel overflow-hidden" aria-labelledby="titulo-lista">
          <header class="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3 sm:px-5">
            <div class="flex items-center gap-3">
              <span class="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500/15 to-fuchsia-500/15 text-violet-600 ring-1 ring-inset ring-violet-500/15 dark:text-violet-200">
                <i class="fa-solid fa-clipboard-list text-[13px]" aria-hidden="true" />
              </span>
              <div>
                <h2 id="titulo-lista" class="text-[15px] font-medium">Seus formulários</h2>
                <p class="text-xs text-muted-foreground">{{ formularios.length }} {{ formularios.length === 1 ? 'formulário' : 'formulários' }} · desligado não abre para o público</p>
              </div>
            </div>
            <p v-if="aviso" role="alert" class="text-sm text-rose-600 dark:text-rose-400">{{ aviso }}</p>
          </header>

          <!-- Tabela (computador) -->
          <table class="hidden w-full text-left text-sm lg:table">
            <thead class="border-b border-border bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground">
              <tr>
                <th scope="col" class="px-5 py-3 font-normal">Formulário</th>
                <th scope="col" class="px-4 py-3 font-normal">Link curto</th>
                <th scope="col" class="px-4 py-3 text-right font-normal">Respostas</th>
                <th scope="col" class="px-4 py-3 font-normal">Atualizado</th>
                <th scope="col" class="px-4 py-3 font-normal">Ativo</th>
                <th scope="col" class="w-px px-5 py-3"><span class="sr-only">Abrir</span></th>
              </tr>
            </thead>
            <tbody class="divide-y divide-border">
              <tr
                v-for="f in formularios"
                :key="f.id"
                class="group cursor-pointer transition-colors hover:bg-violet-50/60 dark:hover:bg-violet-500/[0.06]"
                @click="navigateTo(`/painel/formularios/${f.id}`)"
              >
                <td class="max-w-[22rem] px-5 py-3">
                  <NuxtLink :to="`/painel/formularios/${f.id}`" class="block truncate font-medium transition-colors group-hover:text-violet-700 dark:group-hover:text-violet-300" @click.stop>
                    {{ f.nome }}
                  </NuxtLink>
                  <span class="block truncate text-xs text-muted-foreground">{{ f.titulo }}</span>
                </td>
                <td class="max-w-[20rem] px-4 py-3">
                  <PainelFormulariosLinkCurto :codigo="f.codigo" :ativo="f.ativo" />
                </td>
                <td class="px-4 py-3 text-right">
                  <NuxtLink
                    :to="`/painel/formularios/${f.id}?aba=respostas`"
                    class="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 tabular-nums transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
                    :title="`Ver as respostas de ${f.nome}`"
                    @click.stop
                  >
                    {{ f.respostas }}
                    <i class="fa-solid fa-inbox text-[11px] text-muted-foreground" aria-hidden="true" />
                  </NuxtLink>
                </td>
                <td class="whitespace-nowrap px-4 py-3 text-muted-foreground">{{ formatarDataHora(f.atualizado_em) }}</td>
                <td class="px-4 py-3" @click.stop>
                  <PainelInterruptor
                    :model-value="f.ativo"
                    :rotulo="f.ativo ? 'Ligado' : 'Desligado'"
                    :disabled="mudando.has(f.id)"
                    @update:model-value="mudarAtivo(f, $event)"
                  />
                </td>
                <td class="px-5 py-3">
                  <AppButton variant="outline" size="sm" :to="`/painel/formularios/${f.id}`" @click.stop>
                    Abrir
                    <i class="fa-solid fa-arrow-right text-[10px]" aria-hidden="true" />
                  </AppButton>
                </td>
              </tr>
            </tbody>
          </table>

          <!-- Cartões (celular e tablet) -->
          <ul class="divide-y divide-border lg:hidden">
            <li v-for="f in formularios" :key="f.id" class="space-y-3 px-4 py-4">
              <div class="flex items-start justify-between gap-3">
                <NuxtLink :to="`/painel/formularios/${f.id}`" class="min-w-0 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500">
                  <span class="block truncate font-medium">{{ f.nome }}</span>
                  <span class="block truncate text-xs text-muted-foreground">{{ f.titulo }}</span>
                </NuxtLink>
                <PainelInterruptor
                  :model-value="f.ativo"
                  rotulo="Ativo"
                  sem-rotulo
                  :disabled="mudando.has(f.id)"
                  @update:model-value="mudarAtivo(f, $event)"
                />
              </div>
              <PainelFormulariosLinkCurto :codigo="f.codigo" :ativo="f.ativo" />
              <div class="flex items-center justify-between gap-3">
                <NuxtLink :to="`/painel/formularios/${f.id}?aba=respostas`" class="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
                  <i class="fa-solid fa-inbox text-[11px]" aria-hidden="true" />
                  <span class="tabular-nums text-foreground">{{ f.respostas }}</span> {{ f.respostas === 1 ? 'resposta' : 'respostas' }}
                </NuxtLink>
                <AppButton variant="outline" size="sm" :to="`/painel/formularios/${f.id}`">
                  Abrir
                  <i class="fa-solid fa-arrow-right text-[10px]" aria-hidden="true" />
                </AppButton>
              </div>
            </li>
          </ul>
        </section>
      </template>
    </div>

    <PainelFormulariosNovoModal v-model="novoAberto" :inicio="novoInicio" />
  </div>
</template>
