<script setup lang="ts">
// Campanhas de e-mail (<PainelEmailCampanhas :pronto />): a equipe escreve um
// e-mail (assunto, título, texto, imagem e botão), vê como fica, manda um
// teste para si e envia para uma lista importada ou um público do sistema.
// O envio sai aos poucos pelo agendador (a cada 10 minutos), dentro do limite
// de e-mails do dia.
const props = defineProps<{
  /** A conta de envio (Brevo) está pronta: sem isso não dá para testar nem enviar. */
  pronto: boolean
}>()

const NL = '\n'
const supabase = useSupabase()
const { cabecalhos, enviar: enviarApi } = useApiPainel()

type Publico = 'lista' | 'inscritos' | 'alunos' | 'nao_concluidas'
type Status = 'rascunho' | 'enviando' | 'pausada' | 'enviada'

interface Campanha {
  id: string
  nome: string
  assunto: string
  previa: string
  titulo: string
  texto: string
  imagem_url: string | null
  botao_rotulo: string | null
  botao_link: string | null
  publico: Publico
  lista_id: string | null
  status: Status
  total: number
  enviados: number
  falhas: number
  criada_em: string
  iniciada_em: string | null
  concluida_em: string | null
}

const PUBLICOS: Record<Publico, string> = {
  lista: 'Uma lista importada',
  inscritos: 'Todos que se inscreveram',
  alunos: 'Alunos com matrícula confirmada',
  nao_concluidas: 'Quem começou e não concluiu'
}
const STATUS: Record<Status, { rotulo: string, classe: string }> = {
  rascunho: { rotulo: 'Rascunho', classe: 'border-border bg-muted text-muted-foreground' },
  enviando: { rotulo: 'Enviando', classe: 'border-sky-500/30 bg-sky-500/10 text-sky-800 dark:text-sky-200' },
  pausada: { rotulo: 'Pausada', classe: 'border-amber-500/40 bg-amber-500/10 text-amber-900 dark:text-amber-200' },
  enviada: { rotulo: 'Enviada', classe: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200' }
}

const campanhas = ref<Campanha[]>([])
const listas = ref<{ id: string, nome: string, contatos: number }[]>([])
const carregando = ref(true)
const erro = ref('')

async function carregar() {
  erro.value = ''
  const [{ data, error }, { data: ls }] = await Promise.all([
    supabase.from('academy_email_campanhas').select('*').order('criada_em', { ascending: false }).limit(100),
    supabase.from('academy_email_listas').select('id, nome, academy_email_contatos(count)').order('criada_em', { ascending: false })
  ])
  carregando.value = false
  if (error) {
    erro.value = 'Não foi possível carregar as campanhas. Tente de novo.'
    return
  }
  campanhas.value = (data ?? []) as Campanha[]
  listas.value = (ls ?? []).map((l) => {
    const contagem = l.academy_email_contatos as unknown as { count: number }[] | null
    return { id: l.id, nome: l.nome, contatos: contagem?.[0]?.count ?? 0 }
  })
}
onMounted(carregar)
defineExpose({ carregar })

function nomeDoPublico(c: Pick<Campanha, 'publico' | 'lista_id'>): string {
  if (c.publico !== 'lista') return PUBLICOS[c.publico]
  return listas.value.find(l => l.id === c.lista_id)?.nome ?? 'Lista apagada'
}

// ---- Editor ---------------------------------------------------------------------
const editando = ref(false)
const idAtual = ref<string | null>(null)
const form = reactive({
  nome: '', publico: 'lista' as Publico, lista_id: '', assunto: '', previa: '', titulo: '', texto: '',
  imagem_url: '', botao_rotulo: '', botao_link: ''
})
const salvando = ref(false)
const erroEditor = ref('')
const avisoEditor = ref('')

const opcoesPublico = (Object.entries(PUBLICOS) as [Publico, string][]).map(([valor, rotulo]) => ({ valor, rotulo }))
const opcoesLista = computed(() => listas.value.map(l => ({ valor: l.id, rotulo: `${l.nome} (${l.contatos.toLocaleString('pt-BR')})` })))

function abrir(c?: Campanha) {
  idAtual.value = c?.id ?? null
  Object.assign(form, {
    nome: c?.nome ?? '',
    publico: c?.publico ?? 'lista',
    lista_id: c?.lista_id ?? '',
    assunto: c?.assunto ?? '',
    previa: c?.previa ?? '',
    titulo: c?.titulo ?? '',
    texto: c?.texto ?? '',
    imagem_url: c?.imagem_url ?? '',
    botao_rotulo: c?.botao_rotulo ?? '',
    botao_link: c?.botao_link ?? ''
  })
  erroEditor.value = ''
  avisoEditor.value = ''
  erroImagem.value = ''
  modelo.value = ''
  editando.value = true
  void atualizarPrevia()
}

// Modelos prontos: preenchem o e-mail para a equipe só ajustar o texto.
const SITE = 'https:' + '/' + '/inscricao.agzapacademy.com.br'
const MODELOS: { valor: string, rotulo: string, assunto: string, previa: string, titulo: string, texto: string, botao: string, link: string }[] = [
  {
    valor: 'matriculas',
    rotulo: 'Matrículas abertas',
    assunto: '{nome}, as matrículas estão abertas',
    previa: 'Veja os cursos e escolha a sua turma.',
    titulo: 'As matrículas da Agzap Academy estão abertas',
    texto: ['Olá, {nome}!', 'As matrículas dos nossos cursos estão abertas. As aulas são presenciais, com prática desde o primeiro dia.', 'No site você vê os cursos, os horários e os valores, e faz a matrícula em poucos minutos.', 'Ficou com dúvida? É só responder este e-mail.'].join(NL + NL),
    botao: 'Ver os cursos',
    link: SITE + '/matricula'
  },
  {
    valor: 'palestra',
    rotulo: 'Convite para palestra',
    assunto: '{nome}, você é nosso convidado',
    previa: 'Uma palestra gratuita na Agzap Academy.',
    titulo: 'Convite: palestra gratuita na Agzap Academy',
    texto: ['Olá, {nome}!', 'Vamos receber você para uma palestra gratuita aqui na Agzap Academy. (Escreva aqui o tema, o dia e o horário.)', 'As vagas são limitadas ao tamanho da sala, então garanta a sua pelo botão abaixo.'].join(NL + NL),
    botao: 'Garantir minha vaga',
    link: SITE
  },
  {
    valor: 'novidade',
    rotulo: 'Novidade ou aviso',
    assunto: 'Uma novidade da Agzap Academy',
    previa: '',
    titulo: 'Temos uma novidade para contar',
    texto: ['Olá, {nome}!', '(Escreva aqui a novidade.)', 'Qualquer dúvida, é só responder este e-mail.'].join(NL + NL),
    botao: '',
    link: ''
  }
]
const opcoesModelo = MODELOS.map(m => ({ valor: m.valor, rotulo: m.rotulo }))
const modelo = ref('')
watch(modelo, (valor) => {
  const m = MODELOS.find(x => x.valor === valor)
  if (!m) return
  Object.assign(form, { assunto: m.assunto, previa: m.previa, titulo: m.titulo, texto: m.texto, botao_rotulo: m.botao, botao_link: m.link })
})

/** O que falta para poder enviar (vazio = completo). */
const faltando = computed(() => {
  const itens: string[] = []
  if (!form.nome.trim()) itens.push('o nome da campanha')
  if (form.publico === 'lista' && !form.lista_id) itens.push('a lista')
  if (!form.assunto.trim()) itens.push('o assunto')
  if (!form.titulo.trim()) itens.push('o título')
  if (!form.texto.trim()) itens.push('o texto')
  if (!!form.botao_rotulo.trim() !== !!form.botao_link.trim()) itens.push('o texto e o link do botão (os dois ou nenhum)')
  else if (form.botao_link.trim() && !/^https:\/\/\S+$/i.test(form.botao_link.trim())) itens.push('um link do botão começando com https://')
  return itens
})

function dadosParaSalvar() {
  return {
    nome: form.nome.trim().slice(0, 80),
    publico: form.publico,
    lista_id: form.publico === 'lista' ? (form.lista_id || null) : null,
    assunto: form.assunto.trim(),
    previa: form.previa.trim(),
    titulo: form.titulo.trim(),
    texto: form.texto.trim(),
    imagem_url: form.imagem_url.trim() || null,
    botao_rotulo: form.botao_rotulo.trim() || null,
    botao_link: form.botao_link.trim() || null,
    atualizada_em: new Date().toISOString()
  }
}

/** Salva o rascunho; devolve o id ou null se falhou. */
async function salvar(): Promise<string | null> {
  erroEditor.value = ''
  avisoEditor.value = ''
  if (!form.nome.trim()) {
    erroEditor.value = 'Dê um nome para a campanha (só a equipe vê).'
    return null
  }
  if (form.botao_link.trim() && !/^https:\/\/\S+$/i.test(form.botao_link.trim())) {
    erroEditor.value = 'O link do botão precisa começar com https://'
    return null
  }
  salvando.value = true
  const dados = dadosParaSalvar()
  const pedido = idAtual.value
    ? supabase.from('academy_email_campanhas').update(dados).eq('id', idAtual.value).select('id').maybeSingle()
    : supabase.from('academy_email_campanhas').insert(dados).select('id').maybeSingle()
  const { data, error } = await pedido
  salvando.value = false
  if (error || !data) {
    erroEditor.value = 'Não foi possível salvar a campanha. Tente de novo.'
    return null
  }
  idAtual.value = data.id
  void carregar()
  return data.id
}

async function salvarRascunho() {
  if (await salvar()) avisoEditor.value = 'Rascunho salvo.'
}

// Imagem: vai para o armazenamento público (o e-mail precisa de um link aberto).
const campoImagem = ref<HTMLInputElement | null>(null)
const enviandoImagem = ref(false)
const erroImagem = ref('')
const TIPOS_IMAGEM: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/gif': 'gif' }

async function aoEscolherImagem(arquivo: File | undefined) {
  if (campoImagem.value) campoImagem.value.value = ''
  if (!arquivo) return
  erroImagem.value = ''
  const extensao = TIPOS_IMAGEM[arquivo.type]
  if (!extensao) {
    erroImagem.value = 'Escolha uma imagem JPG ou PNG.'
    return
  }
  if (arquivo.size > 2 * 1024 * 1024) {
    erroImagem.value = 'A imagem passa de 2 MB. Diminua o arquivo e tente de novo.'
    return
  }
  enviandoImagem.value = true
  const caminho = `campanhas/${crypto.randomUUID()}.${extensao}`
  const { error } = await supabase.storage.from('academy-emails').upload(caminho, arquivo, {
    contentType: arquivo.type, cacheControl: '31536000', upsert: false
  })
  enviandoImagem.value = false
  if (error) {
    erroImagem.value = 'Não foi possível enviar a imagem. Tente de novo.'
    return
  }
  form.imagem_url = supabase.storage.from('academy-emails').getPublicUrl(caminho).data.publicUrl
}

// Prévia: pede ao servidor o e-mail montado, um pouco depois de parar de digitar.
const previa = ref<{ assunto: string, previa: string, html: string } | null>(null)
let espera: ReturnType<typeof setTimeout> | undefined
let pedidoAtual = 0
function conteudo() {
  return {
    assunto: form.assunto, previa: form.previa, titulo: form.titulo || 'Título do e-mail', texto: form.texto || 'O texto do e-mail aparece aqui.',
    imagemUrl: form.imagem_url, botaoRotulo: form.botao_rotulo, botaoLink: form.botao_link
  }
}
async function atualizarPrevia() {
  const meu = ++pedidoAtual
  try {
    const r = await $fetch<{ assunto: string, previa: string, html: string }>('/api/email/campanha-previa', {
      method: 'POST', body: conteudo(), headers: await cabecalhos()
    })
    if (meu === pedidoAtual) previa.value = r
  } catch {
    // A prévia é só ajuda: se falhar, fica a anterior.
  }
}
watch(() => [form.assunto, form.previa, form.titulo, form.texto, form.imagem_url, form.botao_rotulo, form.botao_link], () => {
  if (!editando.value) return
  clearTimeout(espera)
  espera = setTimeout(() => { void atualizarPrevia() }, 600)
})
onBeforeUnmount(() => clearTimeout(espera))

const testando = ref(false)
/** Para onde vai o teste (em branco = e-mail do login). */
const emailTeste = ref('')
async function enviarTeste() {
  if (testando.value) return
  testando.value = true
  erroEditor.value = ''
  avisoEditor.value = ''
  try {
    const r = await enviarApi<{ para: string }>('/api/email/campanha-teste', {
      assunto: form.assunto, previa: form.previa, titulo: form.titulo, texto: form.texto,
      imagemUrl: form.imagem_url, botaoRotulo: form.botao_rotulo, botaoLink: form.botao_link,
      para: emailTeste.value.trim()
    })
    avisoEditor.value = `Teste enviado para ${r.para}. Confira a caixa de entrada (e o spam).`
  } catch (falha) {
    erroEditor.value = mensagemDoErro(falha, 'Não foi possível enviar o teste agora.')
  } finally {
    testando.value = false
  }
}

// ---- Enviar ----------------------------------------------------------------------
const confirmando = ref(false)
const iniciando = ref(false)
const erroEnvio = ref('')
const estimativa = ref<number | null>(null)

async function estimar() {
  estimativa.value = null
  if (form.publico === 'lista') {
    estimativa.value = listas.value.find(l => l.id === form.lista_id)?.contatos ?? 0
    return
  }
  if (form.publico === 'nao_concluidas') {
    const { count, error } = await supabase.from('academy_inscricoes_iniciadas')
      .select('id', { count: 'exact', head: true }).is('concluida_em', null).not('email', 'is', null)
    estimativa.value = error ? null : (count ?? 0)
    return
  }
  const { count, error } = form.publico === 'alunos'
    ? await supabase.from('academy_inscricoes').select('id', { count: 'exact', head: true }).not('email', 'is', null).eq('status', 'pagamento_confirmado')
    : await supabase.from('academy_inscricoes').select('id', { count: 'exact', head: true }).not('email', 'is', null)
  estimativa.value = error ? null : (count ?? 0)
}

async function pedirEnvio() {
  erroEnvio.value = ''
  if (faltando.value.length) {
    erroEditor.value = `Falta preencher: ${faltando.value.join(', ')}.`
    return
  }
  if (!(await salvar())) return
  await estimar()
  confirmando.value = true
}

const ERROS_ENVIO: Record<string, string> = {
  campanha_incompleta: 'Preencha o assunto, o título e o texto antes de enviar.',
  campanha_sem_lista: 'Escolha a lista que vai receber.',
  campanha_sem_destinatarios: 'Não há ninguém para receber: a lista está vazia ou todos pediram para não receber.',
  campanha_indisponivel: 'Esta campanha já foi enviada ou não existe mais.'
}

async function iniciar() {
  if (!idAtual.value || iniciando.value) return
  iniciando.value = true
  erroEnvio.value = ''
  const { error } = await supabase.rpc('academy_email_campanha_iniciar', { p_campanha: idAtual.value })
  iniciando.value = false
  if (error) {
    erroEnvio.value = ERROS_ENVIO[error.message] ?? 'Não foi possível começar o envio. Tente de novo.'
    return
  }
  confirmando.value = false
  editando.value = false
  await carregar()
}

// ---- Ações na lista ----------------------------------------------------------------
const agindo = ref<string | null>(null)
const erroAcao = ref('')

async function pausar(c: Campanha, pausa: boolean) {
  if (agindo.value) return
  agindo.value = c.id
  erroAcao.value = ''
  const { error } = await supabase.rpc('academy_email_campanha_pausar', { p_campanha: c.id, p_pausar: pausa })
  agindo.value = null
  if (error) erroAcao.value = 'Não foi possível alterar a campanha. Atualize a página e tente de novo.'
  await carregar()
}

const apagando = ref<Campanha | null>(null)
const apagandoAgora = ref(false)
const modalApagar = computed({
  get: () => apagando.value !== null,
  set: (aberto: boolean) => { if (!aberto) apagando.value = null }
})
async function apagar() {
  if (!apagando.value || apagandoAgora.value) return
  apagandoAgora.value = true
  erroAcao.value = ''
  const { error } = await supabase.from('academy_email_campanhas').delete().eq('id', apagando.value.id)
  apagandoAgora.value = false
  apagando.value = null
  if (error) erroAcao.value = 'Não foi possível apagar o rascunho. Tente de novo.'
  await carregar()
}

// Aberturas e cliques: lidos da Brevo quando a equipe pede.
const resultados = ref<Record<string, { entregues: number, abertos: number, cliques: number, devolvidos: number }>>({})
const lendoResultado = ref<string | null>(null)
async function verResultados(c: Campanha) {
  if (lendoResultado.value) return
  lendoResultado.value = c.id
  erroAcao.value = ''
  try {
    const r = await $fetch<{ entregues: number, abertos: number, cliques: number, devolvidos: number }>('/api/email/campanha-numeros', {
      query: { id: c.id }, headers: await cabecalhos()
    })
    resultados.value = { ...resultados.value, [c.id]: r }
  } catch (falha) {
    erroAcao.value = mensagemDoErro(falha, 'Não foi possível ler os resultados agora.')
  } finally {
    lendoResultado.value = null
  }
}

function porcento(parte: number, total: number): string {
  return total > 0 ? `${Math.round((parte / total) * 100)}%` : '0%'
}

const EXEMPLO_LINK = 'https:' + '/' + '/inscricao.agzapacademy.com.br/matricula'
/** Nome e destino da campanha, para a confirmação do envio. */
const resumoEnvio = computed(() => ({
  nome: `"${form.nome}"`,
  destino: form.publico === 'lista'
    ? (listas.value.find(l => l.id === form.lista_id)?.nome ?? 'a lista')
    : PUBLICOS[form.publico].toLowerCase()
}))

const CLASSE_CAMPO = 'w-full rounded-lg border border-border bg-secondary px-3 py-2.5 text-sm placeholder:text-muted-foreground/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50'
</script>

<template>
  <div class="space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <p class="min-w-0 flex-1 basis-72 text-sm text-muted-foreground">
        Escreva um e-mail e envie para uma lista importada ou para quem já passou pela inscrição. O envio sai aos poucos, dentro do limite de e-mails do dia.
      </p>
      <AppButton @click="abrir()">
        <i class="fa-solid fa-plus text-xs" aria-hidden="true" /> Nova campanha
      </AppButton>
    </div>

    <p v-if="erro || erroAcao" role="alert" class="rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-red-600 dark:text-red-300">
      {{ erro || erroAcao }}
      <button v-if="erro" type="button" class="ml-2 underline" @click="carregar()">Tentar de novo</button>
    </p>

    <div v-if="carregando" class="cartao-painel h-32 motion-safe:animate-pulse" aria-hidden="true" />

    <div v-else-if="!campanhas.length && !erro" class="rounded-2xl border border-dashed border-border bg-card/50 px-6 py-14 text-center">
      <span class="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500/15 to-fuchsia-500/15 text-violet-600 dark:text-violet-300">
        <i class="fa-regular fa-paper-plane text-xl" aria-hidden="true" />
      </span>
      <p class="mt-4 text-sm text-muted-foreground">Nenhuma campanha ainda.</p>
    </div>

    <ul v-else-if="campanhas.length" class="cartao-painel divide-y divide-border overflow-hidden">
      <li v-for="c in campanhas" :key="c.id" class="px-4 py-3">
        <div class="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div class="min-w-0 flex-1 basis-60">
            <p class="flex flex-wrap items-center gap-2 text-sm">
              <span class="truncate">{{ c.nome }}</span>
              <span class="inline-flex h-6 items-center rounded-full border px-2 text-[11px]" :class="STATUS[c.status].classe">{{ STATUS[c.status].rotulo }}</span>
            </p>
            <p class="mt-0.5 truncate text-xs text-muted-foreground">
              Para: {{ nomeDoPublico(c) }}
              <template v-if="c.assunto"> · Assunto: {{ c.assunto }}</template>
            </p>
          </div>

          <p v-if="c.status !== 'rascunho'" class="text-sm tabular-nums">
            {{ c.enviados.toLocaleString('pt-BR') }} <span class="text-muted-foreground">de {{ c.total.toLocaleString('pt-BR') }} enviados</span>
            <span v-if="c.falhas" class="text-muted-foreground"> · {{ c.falhas }} não {{ c.falhas === 1 ? 'saiu' : 'saíram' }}</span>
          </p>

          <div class="flex flex-wrap items-center gap-1">
            <template v-if="c.status === 'rascunho'">
              <AppButton variant="outline" size="sm" @click="abrir(c)">
                <i class="fa-solid fa-pen text-xs" aria-hidden="true" /> Editar
              </AppButton>
              <AppButton variant="ghost" size="sm" class="!text-red-600 hover:!bg-red-500/10 dark:!text-red-400" @click="apagando = c">
                <i class="fa-regular fa-trash-can text-xs" aria-hidden="true" /> Apagar
              </AppButton>
            </template>
            <template v-else>
              <AppButton v-if="c.status === 'enviando'" variant="outline" size="sm" :loading="agindo === c.id" @click="pausar(c, true)">
                <i class="fa-solid fa-pause text-xs" aria-hidden="true" /> Pausar
              </AppButton>
              <AppButton v-if="c.status === 'pausada'" variant="outline" size="sm" :loading="agindo === c.id" @click="pausar(c, false)">
                <i class="fa-solid fa-play text-xs" aria-hidden="true" /> Retomar
              </AppButton>
              <AppButton variant="ghost" size="sm" :loading="lendoResultado === c.id" @click="verResultados(c)">
                <i class="fa-solid fa-chart-simple text-xs" aria-hidden="true" /> Ver resultados
              </AppButton>
            </template>
          </div>
        </div>

        <dl v-if="resultados[c.id]" class="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <div class="rounded-lg bg-secondary/50 px-3 py-2">
            <dt class="text-xs text-muted-foreground">Entregues</dt>
            <dd class="text-base tabular-nums">{{ resultados[c.id]!.entregues.toLocaleString('pt-BR') }}</dd>
          </div>
          <div class="rounded-lg bg-secondary/50 px-3 py-2">
            <dt class="text-xs text-muted-foreground">Abriram</dt>
            <dd class="text-base tabular-nums">{{ porcento(resultados[c.id]!.abertos, resultados[c.id]!.entregues) }} <span class="text-xs text-muted-foreground">({{ resultados[c.id]!.abertos }})</span></dd>
          </div>
          <div class="rounded-lg bg-secondary/50 px-3 py-2">
            <dt class="text-xs text-muted-foreground">Clicaram</dt>
            <dd class="text-base tabular-nums">{{ porcento(resultados[c.id]!.cliques, resultados[c.id]!.entregues) }} <span class="text-xs text-muted-foreground">({{ resultados[c.id]!.cliques }})</span></dd>
          </div>
          <div class="rounded-lg bg-secondary/50 px-3 py-2">
            <dt class="text-xs text-muted-foreground">Voltaram</dt>
            <dd class="text-base tabular-nums">{{ resultados[c.id]!.devolvidos.toLocaleString('pt-BR') }}</dd>
          </div>
        </dl>
      </li>
    </ul>

    <!-- Editor: formulário à esquerda, prévia à direita -->
    <AppModal v-model="editando" :titulo="idAtual ? 'Editar campanha' : 'Nova campanha'" largura="2xl" altura-fixa :travado="salvando || testando || enviandoImagem">
      <div class="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div class="space-y-4">
          <div>
            <AppSelect v-model="modelo" label="Começar de um modelo (opcional)" :opcoes="opcoesModelo" placeholder="Escolha um modelo pronto" />
            <p class="mt-1 text-xs text-muted-foreground">O modelo preenche o assunto, o título e o texto. Depois é só editar do seu jeito.</p>
          </div>
          <AppInput v-model="form.nome" label="Nome da campanha (só a equipe vê)" placeholder="Ex.: Turma de janeiro" :maxlength="80" />
          <div class="grid gap-3 sm:grid-cols-2">
            <AppSelect v-model="form.publico" label="Enviar para" :opcoes="opcoesPublico" />
            <AppSelect
              v-if="form.publico === 'lista'"
              v-model="form.lista_id"
              label="Lista"
              :opcoes="opcoesLista"
              :placeholder="opcoesLista.length ? 'Escolha a lista' : 'Importe uma lista primeiro'"
              :disabled="!opcoesLista.length"
            />
          </div>

          <AppInput v-model="form.assunto" label="Assunto" placeholder="Ex.: {nome}, abrimos uma turma nova" :maxlength="150" />
          <AppInput v-model="form.previa" label="Frase ao lado do assunto (opcional)" placeholder="Aparece na caixa de entrada, antes de abrir" :maxlength="150" />
          <AppInput v-model="form.titulo" label="Título do e-mail" placeholder="Ex.: Nova turma de IA na Prática" :maxlength="120" />

          <div>
            <label for="campanha-texto" class="mb-1.5 block text-sm">Texto</label>
            <textarea
              id="campanha-texto"
              v-model="form.texto"
              rows="9"
              maxlength="5000"
              :class="CLASSE_CAMPO"
              placeholder="Olá, {nome}!&#10;&#10;Escreva aqui a mensagem. Deixe uma linha em branco entre os parágrafos."
            />
            <p class="mt-1 text-xs text-muted-foreground">Escreva <code class="rounded bg-muted px-1">{nome}</code> onde quiser o primeiro nome da pessoa. Linha em branco separa os parágrafos.</p>
          </div>

          <div>
            <p class="mb-1.5 text-sm">Imagem (opcional)</p>
            <input ref="campoImagem" type="file" accept="image/jpeg,image/png,image/gif" class="sr-only" :disabled="enviandoImagem" @change="aoEscolherImagem(($event.target as HTMLInputElement).files?.[0])">
            <div class="flex flex-wrap items-center gap-2">
              <AppButton variant="outline" size="sm" :loading="enviandoImagem" @click="campoImagem?.click()">
                <i class="fa-regular fa-image text-xs" aria-hidden="true" /> {{ form.imagem_url ? 'Trocar a imagem' : 'Escolher imagem' }}
              </AppButton>
              <AppButton v-if="form.imagem_url" variant="ghost" size="sm" @click="form.imagem_url = ''">
                <i class="fa-solid fa-xmark text-xs" aria-hidden="true" /> Tirar
              </AppButton>
            </div>
            <p class="mt-1 text-xs text-muted-foreground">JPG ou PNG, até 2 MB. Fica no topo do e-mail; larga (deitada) fica melhor.</p>
            <p v-if="erroImagem" role="alert" class="mt-1 text-xs text-red-600 dark:text-red-300">{{ erroImagem }}</p>
          </div>

          <div class="grid gap-3 sm:grid-cols-2">
            <AppInput v-model="form.botao_rotulo" label="Texto do botão (opcional)" placeholder="Ex.: Quero me matricular" :maxlength="40" />
            <AppInput v-model="form.botao_link" label="Link do botão" inputmode="url" :placeholder="EXEMPLO_LINK" :maxlength="500" />
          </div>
        </div>

        <div class="min-w-0">
          <p class="mb-1.5 text-sm">Como a pessoa recebe</p>
          <dl v-if="previa" class="mb-2 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-0.5 text-xs">
            <dt class="text-muted-foreground">Assunto</dt>
            <dd class="break-words">{{ previa.assunto || '(sem assunto)' }}</dd>
          </dl>
          <iframe v-if="previa" :srcdoc="previa.html" title="Prévia da campanha" sandbox="" class="h-[34rem] w-full rounded-xl border border-border bg-white" />
          <div v-else class="h-[34rem] rounded-xl bg-muted motion-safe:animate-pulse" aria-hidden="true" />
          <p class="mt-1.5 text-xs text-muted-foreground">Exemplo com o nome "Maria". Todo e-mail sai com o link "Não quero mais receber".</p>
          <div class="mt-3">
            <AppInput v-model="emailTeste" label="Enviar o teste para" type="email" inputmode="email" autocomplete="email" placeholder="voce@gmail.com" :maxlength="254" />
            <p class="mt-1 text-xs text-muted-foreground">Em branco, vai para o e-mail do seu login.</p>
          </div>
        </div>
      </div>

      <p v-if="erroEditor" role="alert" class="mt-4 rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-red-600 dark:text-red-300">{{ erroEditor }}</p>
      <p v-if="avisoEditor" role="status" class="mt-4 rounded-xl bg-emerald-500/10 px-4 py-2.5 text-sm text-emerald-800 dark:text-emerald-200">
        <i class="fa-solid fa-check mr-1 text-xs" aria-hidden="true" /> {{ avisoEditor }}
      </p>
      <p v-if="!props.pronto" class="mt-4 text-xs text-muted-foreground">Para testar e enviar, falta configurar a conta de envio (aba Fluxos).</p>

      <template #rodape>
        <AppButton variant="ghost" :disabled="salvando || testando" @click="editando = false">Fechar</AppButton>
        <AppButton variant="outline" :loading="salvando" :disabled="testando" @click="salvarRascunho">Salvar rascunho</AppButton>
        <AppButton variant="outline" :loading="testando" :disabled="!props.pronto || salvando" @click="enviarTeste">
          <i class="fa-regular fa-paper-plane text-xs" aria-hidden="true" /> Enviar teste
        </AppButton>
        <AppButton :disabled="!props.pronto || salvando || testando" @click="pedirEnvio">Enviar campanha</AppButton>
      </template>
    </AppModal>

    <!-- Confirmar o envio -->
    <AppModal v-model="confirmando" titulo="Enviar esta campanha?" :travado="iniciando">
      <p class="text-sm leading-relaxed">
        <span>{{ resumoEnvio.nome }}</span> vai para <span class="text-foreground">{{ resumoEnvio.destino }}</span>:
        até <span class="tabular-nums text-foreground">{{ estimativa === null ? '—' : estimativa.toLocaleString('pt-BR') }}</span> {{ estimativa === 1 ? 'pessoa' : 'pessoas' }}.
      </p>
      <p class="mt-3 text-sm leading-relaxed text-muted-foreground">
        E-mails repetidos e quem pediu para não receber ficam de fora. O envio começa em até 10 minutos e sai aos poucos;
        se passar do limite do dia, continua no dia seguinte. Depois de começar, não dá para mudar o texto, só pausar.
      </p>
      <p v-if="erroEnvio" role="alert" class="mt-3 text-sm text-red-600 dark:text-red-300">{{ erroEnvio }}</p>
      <template #rodape>
        <AppButton variant="ghost" :disabled="iniciando" @click="confirmando = false">Voltar</AppButton>
        <AppButton :loading="iniciando" @click="iniciar">Enviar agora</AppButton>
      </template>
    </AppModal>

    <!-- Apagar rascunho -->
    <AppModal v-model="modalApagar" titulo="Apagar este rascunho?" :travado="apagandoAgora">
      <p class="text-sm leading-relaxed">O rascunho "{{ apagando?.nome }}" será apagado. Ele ainda não foi enviado para ninguém.</p>
      <template #rodape>
        <AppButton variant="ghost" :disabled="apagandoAgora" @click="apagando = null">Cancelar</AppButton>
        <AppButton :loading="apagandoAgora" class="!bg-red-600 hover:!bg-red-700" @click="apagar">Apagar rascunho</AppButton>
      </template>
    </AppModal>
  </div>
</template>
