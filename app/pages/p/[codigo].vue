<script setup lang="ts">
// Página pública da palestra: /p/<codigo>. Lida no servidor (abre pronta,
// também na prévia do WhatsApp), na cor da palestra. Mostra quando e onde e
// a inscrição em dois passos: 1) nome e WhatsApp, que já ficam salvos como
// "começou" (o painel vê quem desistiu no meio); 2) os campos que a equipe
// escolheu, uma pergunta por vez. No fim, o ingresso com QR Code para baixar.
// Palestra paga: depois das perguntas, o pagamento (CPF, Pix ou cartão pelo
// Asaas) e o ingresso sai quando o pagamento é aprovado (com o comprovante).
// O link do QR Code (/p/<codigo>?ingresso=<código>) abre o mesmo ingresso.
// O ingresso fica guardado neste navegador: voltando ao link, ele aparece.
// Cada palestra é independente: o guardado leva o id da palestra; ingresso de
// outra palestra (ou que não existe mais, ex.: link reaproveitado numa palestra
// nova) é esquecido e a pessoa volta para a inscrição desta.
// Em outro aparelho (ou se a pessoa fechou a página), "Recuperar meu ingresso"
// devolve o ingresso com o WhatsApp e o primeiro nome usados na inscrição.
definePageMeta({ layout: 'formulario' })

const rota = useRoute()
const router = useRouter()
const codigo = computed(() => String(rota.params.codigo ?? '').toLowerCase())
/** Endereço público do site (o QR Code aponta para ele). */
const origem = useRequestURL().origin.replace('//painel.', '//inscricao.')

/** ?ingresso=AB12CD34 (link do QR Code). */
const codigoIngresso = computed(() => {
  const q = rota.query.ingresso
  const texto = String((Array.isArray(q) ? q[0] : q) ?? '').trim().toUpperCase()
  return CODIGO_INGRESSO.test(texto) ? texto : ''
})

const [
  { data: palestra, error, refresh, status },
  { data: ingressoAberto, error: erroIngresso, refresh: recarregarIngresso, status: statusIngresso }
] = await Promise.all([
  useFetch<PalestraPublica>(() => `/api/p/${encodeURIComponent(codigo.value)}`, { key: `palestra-${codigo.value}` }),
  useAsyncData<IngressoPalestra | null>(
    `palestra-ingresso-${codigo.value}`,
    () => (codigoIngresso.value ? $fetch<IngressoPalestra>(`/api/p/ingresso/${codigoIngresso.value}`) : Promise.resolve(null)),
    { watch: [codigoIngresso] }
  )
])

const naoExiste = computed(() => error.value?.statusCode === 404)
const ingressoNaoExiste = computed(() => erroIngresso.value?.statusCode === 404)

// ---- Ingresso -------------------------------------------------------------------------
/** Ingresso montado logo depois de concluir (enquanto a página relê o oficial). */
const ingressoLocal = ref<IngressoPalestra | null>(null)
/** Acabou de se inscrever agora (mostra "Inscrição confirmada!"). */
const novo = ref(false)

const ingresso = computed<IngressoPalestra | null>(() => {
  const codigoAtual = codigoIngresso.value
  if (!codigoAtual) return null
  const lido = ingressoAberto.value
  if (lido && lido.ingresso === codigoAtual) return lido.palestra.codigo === codigo.value ? lido : null
  const local = ingressoLocal.value
  return local && local.ingresso === codigoAtual && local.palestra.codigo === codigo.value ? local : null
})
/** O ?ingresso= é de outra palestra: esta página não mostra (cada palestra é independente). */
const ingressoDeOutra = computed(() => {
  const lido = ingressoAberto.value
  return !!lido && lido.ingresso === codigoIngresso.value && lido.palestra.codigo !== codigo.value
})
const linkIngresso = computed(() => (ingresso.value ? linkDoIngresso(origem, ingresso.value.palestra.codigo, ingresso.value.ingresso) : ''))
/** Na mesma palestra, ainda aberta: dá para inscrever mais alguém deste aparelho. */
const podeOutraPessoa = computed(() => {
  const i = ingresso.value
  const p = palestra.value
  return !!i && !!p && p.situacao === 'aberta' && i.palestra.codigo === p.codigo
})

const cores = computed(() => palestra.value?.aparencia ?? ingresso.value?.palestra.aparencia ?? null)

useHead({
  title: () => ingresso.value
    ? `Ingresso · ${ingresso.value.palestra.titulo}`
    : palestra.value?.titulo ?? (naoExiste.value ? 'Palestra não encontrada' : 'Palestra'),
  meta: [
    { name: 'robots', content: 'noindex, nofollow' },
    // Android: o teclado encolhe a página (o botão de continuar fica à vista).
    { name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content' }
  ]
})
const resumo = computed(() => {
  const p = palestra.value
  if (!p) return undefined
  const quando = `${diaDaPalestra(p.data_hora, true)}, ${horarioDaPalestra(p)}`
  return [quando, p.local, p.descricao].filter(Boolean).join(' · ').slice(0, 300)
})
useSeoMeta({
  description: () => resumo.value,
  ogTitle: () => palestra.value?.titulo,
  ogDescription: () => resumo.value
})

// ---- Guardado neste navegador ---------------------------------------------------------
interface Guardado {
  /** Id da palestra (o mesmo link pode ser reaproveitado numa palestra nova). */
  palestra?: string
  id?: string
  chave?: string
  nome: string
  whatsapp: string
  ingresso?: string
}

const chaveLocal = computed(() => `academy-palestra-${codigo.value}`)

function lerGuardado(): Guardado | null {
  try {
    const salvo = JSON.parse(localStorage.getItem(chaveLocal.value) ?? 'null') as Guardado | null
    if (!salvo || typeof salvo !== 'object' || typeof salvo.nome !== 'string') return null
    // Guardado de outra palestra com o mesmo link: não vale aqui.
    const atual = palestra.value?.id
    if (salvo.palestra && atual && salvo.palestra !== atual) {
      esquecer()
      return null
    }
    return salvo
  } catch {
    return null
  }
}

function guardar(g: Guardado) {
  try {
    localStorage.setItem(chaveLocal.value, JSON.stringify({ ...g, palestra: palestra.value?.id ?? g.palestra }))
  } catch { /* navegação privada: segue sem guardar */ }
}

function esquecer() {
  try {
    localStorage.removeItem(chaveLocal.value)
  } catch { /* nada a fazer */ }
}

// ---- Inscrição ------------------------------------------------------------------------
type Fase = 'inicio' | 'campos' | 'pagamento' | 'recuperar' | 'outroAparelho'
const fase = ref<Fase>('inicio')

const CAMPO_NOME: CampoFormulario = { id: 'nome', tipo: 'nome', rotulo: 'Seu nome', obrigatorio: true, placeholder: 'Nome e sobrenome' }
const CAMPO_WHATSAPP: CampoFormulario = { id: 'whatsapp', tipo: 'whatsapp', rotulo: 'Seu WhatsApp', obrigatorio: true, ajuda: 'Com DDD. É por ele que avisamos sobre a palestra.' }

const contato = reactive({ nome: '', whatsapp: '' })
const errosContato = ref<{ nome?: string, whatsapp?: string }>({})
const erroInicio = ref('')
const iniciando = ref(false)
/** id e chave do primeiro passo (para concluir). */
const inscricao = ref<{ id: string, chave: string } | null>(null)

const respostas = ref<Record<string, unknown>>({})
const enviando = ref(false)
const erroGeral = ref('')
const etapas = ref<{ mostrarErros: (erros: Record<string, string>) => Promise<void> } | null>(null)
const formularioRef = ref<HTMLFormElement | null>(null)

const campos = computed(() => palestra.value?.campos ?? [])
const temCampos = computed(() => campos.value.length > 0)
const ocupado = computed(() => iniciando.value || enviando.value)
/** Palestra paga (pelo Asaas): o valor; gratuita: null. */
const valorPalestra = computed(() => palestra.value?.valor ?? null)
const paga = computed(() => valorPalestra.value !== null)
const precoTexto = computed(() => (valorPalestra.value !== null ? formatarMoeda(valorPalestra.value) : ''))
const formularioEtapas = computed(() => ({
  titulo: palestra.value?.titulo ?? '',
  descricao: null,
  campos: campos.value,
  aparencia: {
    ...palestra.value?.aparencia,
    botao: paga.value ? 'Continuar para o pagamento' : palestra.value?.aparencia.botao || APARENCIA_PALESTRA.botao
  }
}))
const textoPasso1 = computed(() => {
  if (temCampos.value && paga.value) return 'Passo 1 de 3. Depois, algumas perguntas rápidas e o pagamento.'
  if (temCampos.value) return 'Passo 1 de 2. Depois, só mais algumas perguntas rápidas.'
  if (paga.value) return `Passo 1 de 2. Depois, o pagamento de ${precoTexto.value} e o ingresso sai na hora.`
  return 'Preencha e receba o ingresso na hora.'
})
/** Respostas que vão junto do pagamento (null: já respondeu antes e só falta pagar). */
const respostasPagamento = ref<Record<string, unknown> | null>(null)
const linkEquipe = computed(() => (cores.value?.whatsapp
  ? linkWhatsApp(cores.value.whatsapp, `Olá! Tenho uma dúvida sobre a palestra "${palestra.value?.titulo ?? ingresso.value?.palestra.titulo ?? ''}".`)
  : ''))

function utmDaUrl(): Record<string, string> | undefined {
  const saida: Record<string, string> = {}
  for (const chave of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term']) {
    const valor = rota.query[chave]
    if (typeof valor === 'string' && valor.trim()) saida[chave] = valor.trim().slice(0, 100)
  }
  return Object.keys(saida).length ? saida : undefined
}

function topo() {
  if (import.meta.client) window.scrollTo({ top: 0, behavior: 'smooth' })
}

// Corrigiu: os avisos somem.
watch(() => contato.nome, () => {
  if (errosContato.value.nome) errosContato.value = { ...errosContato.value, nome: undefined }
  erroInicio.value = ''
})
watch(() => contato.whatsapp, () => {
  if (errosContato.value.whatsapp) errosContato.value = { ...errosContato.value, whatsapp: undefined }
  erroInicio.value = ''
})
watch(respostas, () => {
  erroGeral.value = ''
})

/** Passo 1: confere nome e WhatsApp e já grava a inscrição como "começou". */
async function avancar() {
  const p = palestra.value
  if (!p || ocupado.value) return
  erroInicio.value = ''
  const erros = validarContatoPalestra(contato.nome, contato.whatsapp)
  errosContato.value = erros
  if (erros.nome || erros.whatsapp) {
    await nextTick()
    formularioRef.value?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
    return
  }

  const salvo = lerGuardado()
  iniciando.value = true
  try {
    const r = await $fetch<InicioInscricaoPalestra>('/api/p/iniciar', {
      method: 'POST',
      body: {
        palestra: p.id,
        nome: contato.nome,
        whatsapp: contato.whatsapp,
        visitante: visitanteId(),
        chave: salvo?.chave,
        origem: origemDaVisita(),
        utm: utmDaUrl()
      }
    })
    const nome = limparNomePalestra(contato.nome)
    const whatsapp = whatsappDaPalestra(contato.whatsapp)
    if (r.outroAparelho) {
      fase.value = 'outroAparelho'
      topo()
      return
    }
    if (r.status === 'concluida' && r.ingresso) {
      // Já tinha terminado (neste aparelho ou com o mesmo nome): mostra o mesmo ingresso.
      guardar({ id: r.id, chave: r.chave, nome, whatsapp, ingresso: r.ingresso })
      await abrirIngresso(r.ingresso, false)
      return
    }
    if (!r.id || !r.chave) throw new Error('sem chave')
    inscricao.value = { id: r.id, chave: r.chave }
    guardar({ id: r.id, chave: r.chave, nome, whatsapp })
    if (paga.value && r.status === 'aguardando_pagamento') {
      // Já respondeu tudo antes e só falta pagar: vai direto ao pagamento.
      irParaPagamento(null)
    } else if (temCampos.value) {
      fase.value = 'campos'
      topo()
    } else if (paga.value) {
      irParaPagamento({})
    } else {
      await concluir()
    }
  } catch (e) {
    const falha = e as { statusCode?: number, data?: { data?: { erros?: { nome?: string, whatsapp?: string } } } }
    const doServidor = falha.data?.data?.erros
    if (doServidor && (doServidor.nome || doServidor.whatsapp)) errosContato.value = doServidor
    else if (falha.statusCode === 409 || falha.statusCode === 410) await refresh()
    else erroInicio.value = mensagemDoErro(e, 'Não deu para continuar agora. Confira sua internet e tente de novo.')
  } finally {
    iniciando.value = false
  }
}

/** Respostas limpas: sem vazios, textos sem espaço sobrando, número com ponto. */
function respostasParaEnviar(lista: CampoFormulario[]) {
  const saida: Record<string, unknown> = {}
  for (const campo of lista) {
    const valor = respostas.value[campo.id]
    if (valor === undefined || valor === null || valor === '' || (Array.isArray(valor) && !valor.length)) continue
    if (typeof valor === 'string') saida[campo.id] = campo.tipo === 'numero' ? valor.trim().replace(',', '.') : valor.trim()
    else saida[campo.id] = valor
  }
  return saida
}

/** Palestra paga: vai para o pagamento (CPF, depois Pix ou cartão). */
function irParaPagamento(respostasDaTela: Record<string, unknown> | null) {
  respostasPagamento.value = respostasDaTela
  erroGeral.value = ''
  fase.value = 'pagamento'
  topo()
}

/** Terminou as perguntas: paga vai ao pagamento; gratuita conclui. */
function aoEnviarCampos() {
  const p = palestra.value
  if (p && paga.value) irParaPagamento(respostasParaEnviar(p.campos))
  else void concluir()
}

/** Ingresso novo (gratuita concluída ou pagamento aprovado): guarda e mostra. */
async function receberIngresso(r: IngressoNovoPalestra) {
  const atual = inscricao.value
  guardar({ ...atual, nome: limparNomePalestra(contato.nome), whatsapp: whatsappDaPalestra(contato.whatsapp), ingresso: r.ingresso })
  await abrirIngresso(r.ingresso, true, r.link_grupo)
}

/** O servidor recusou uma resposta na hora de pagar: volta para a pergunta. */
async function respostasRecusadas(erros: Record<string, string>) {
  fase.value = 'campos'
  await nextTick()
  await etapas.value?.mostrarErros(erros)
}

/** A inscrição sumiu (404) ou a palestra lotou/fechou: volta ao começo. */
async function recomecarInscricao(mensagem: string, status: number) {
  fase.value = 'inicio'
  erroInicio.value = mensagem
  if (status === 404) inscricao.value = null
  else await refresh()
  topo()
}

/** Passo 2 (ou direto, sem campos extras): confirma e gera o ingresso. */
async function concluir() {
  const p = palestra.value
  const atual = inscricao.value
  if (!p || !atual || enviando.value) return
  erroGeral.value = ''
  enviando.value = true
  try {
    const r = await $fetch<ConclusaoPalestra>('/api/p/concluir', {
      method: 'POST',
      body: { id: atual.id, chave: atual.chave, respostas: respostasParaEnviar(p.campos) }
    })
    if ('ingresso' in r) await receberIngresso(r)
    else if (r.pagamento.pago) await receberIngresso(r.pagamento)
    else irParaPagamento(respostasParaEnviar(p.campos))
  } catch (e) {
    const falha = e as { statusCode?: number, data?: { data?: { erros?: Record<string, string> } } }
    // A equipe passou a cobrar no meio do caminho: relê a palestra e vai ao pagamento.
    if (falha.data?.data?.erros?.cpf) {
      await refresh()
      irParaPagamento(respostasParaEnviar(p.campos))
      return
    }
    const doServidor = Object.fromEntries(Object.entries(falha.data?.data?.erros ?? {}).filter(([id]) => p.campos.some(c => c.id === id)))
    const mensagem = mensagemDoErro(e, 'Não foi possível confirmar agora. Confira sua internet e tente de novo.')
    if (Object.keys(doServidor).length && fase.value === 'campos') {
      // O servidor recusou uma resposta: volta para a pergunta dela.
      await etapas.value?.mostrarErros(doServidor)
    } else if (falha.statusCode === 404) {
      // O começo da inscrição sumiu: refaz o primeiro passo.
      inscricao.value = null
      fase.value = 'inicio'
      erroInicio.value = mensagem
    } else if (falha.statusCode === 409 || falha.statusCode === 410) {
      fase.value = 'inicio'
      await refresh()
    } else if (fase.value === 'campos') {
      erroGeral.value = mensagem
    } else {
      erroInicio.value = mensagem
    }
  } finally {
    enviando.value = false
  }
}

/**
 * Mostra o ingresso (o endereço ganha ?ingresso=, que é o link do QR Code).
 * `linkGrupo` (do concluir) garante o botão do grupo mesmo se a leitura falhar.
 */
async function abrirIngresso(codigoNovo: string, agora: boolean, linkGrupo: string | null = null) {
  const p = palestra.value
  novo.value = agora
  try {
    ingressoLocal.value = await $fetch<IngressoPalestra>(`/api/p/ingresso/${codigoNovo}`)
  } catch {
    // Sem a leitura (internet oscilou): monta com o que já está na tela.
    ingressoLocal.value = p
      ? {
          ingresso: codigoNovo,
          nome: limparNomePalestra(contato.nome),
          presente_em: null,
          concluido_em: new Date().toISOString(),
          palestra: {
            codigo: p.codigo,
            titulo: p.titulo,
            palestrante: p.palestrante,
            data_hora: p.data_hora,
            duracao_min: p.duracao_min,
            local: p.local,
            endereco: p.endereco,
            link_mapa: p.link_mapa,
            link_grupo: linkGrupo,
            aparencia: p.aparencia
          }
        }
      : null
  }
  await router.replace({ query: { ...rota.query, ingresso: codigoNovo } })
  topo()
}

/** Limpa o que ficou guardado e volta ao primeiro passo. */
function irParaInscricao(outraPessoa: boolean) {
  const salvo = lerGuardado()
  if (outraPessoa || (salvo?.ingresso && salvo.ingresso === codigoIngresso.value)) esquecer()
  inscricao.value = null
  ingressoLocal.value = null
  novo.value = false
  respostas.value = {}
  errosContato.value = {}
  erroInicio.value = ''
  erroGeral.value = ''
  if (outraPessoa) {
    contato.nome = ''
    contato.whatsapp = ''
  }
  fase.value = 'inicio'
  const semIngresso = { ...rota.query }
  delete semIngresso.ingresso
  void router.replace({ query: semIngresso })
  topo()
}

function voltarAoContato() {
  fase.value = 'inicio'
  erroGeral.value = ''
  topo()
}

// ---- Recuperar o ingresso (outro aparelho ou fechou a página) ------------------------------
const recuperacao = reactive({ nome: '', whatsapp: '' })
const errosRecuperar = ref<{ nome?: string, whatsapp?: string }>({})
const erroRecuperar = ref('')
const recuperando = ref(false)
const formularioRecuperar = ref<HTMLFormElement | null>(null)
const CAMPO_NOME_RECUPERAR: CampoFormulario = { ...CAMPO_NOME, id: 'recuperar-nome', ajuda: 'O mesmo nome usado na inscrição (basta o primeiro nome).' }
const CAMPO_WHATSAPP_RECUPERAR: CampoFormulario = { ...CAMPO_WHATSAPP, id: 'recuperar-whatsapp', ajuda: 'O mesmo WhatsApp usado na inscrição, com DDD.' }

watch(() => [recuperacao.nome, recuperacao.whatsapp], () => {
  errosRecuperar.value = {}
  erroRecuperar.value = ''
})

function abrirRecuperar() {
  recuperacao.nome = recuperacao.nome || contato.nome
  recuperacao.whatsapp = recuperacao.whatsapp || contato.whatsapp
  erroRecuperar.value = ''
  errosRecuperar.value = {}
  fase.value = 'recuperar'
  topo()
}

async function recuperar() {
  if (recuperando.value) return
  erroRecuperar.value = ''
  const erros = validarContatoPalestra(recuperacao.nome, recuperacao.whatsapp)
  errosRecuperar.value = erros
  if (erros.nome || erros.whatsapp) {
    await nextTick()
    formularioRecuperar.value?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
    return
  }
  recuperando.value = true
  try {
    const r = await $fetch<{ ingresso: string }>('/api/p/recuperar', {
      method: 'POST',
      body: { codigo: codigo.value, nome: recuperacao.nome, whatsapp: recuperacao.whatsapp }
    })
    guardar({ nome: limparNomePalestra(recuperacao.nome), whatsapp: whatsappDaPalestra(recuperacao.whatsapp), ingresso: r.ingresso })
    fase.value = 'inicio'
    await abrirIngresso(r.ingresso, false)
  } catch (e) {
    erroRecuperar.value = mensagemDoErro(e, 'Não foi possível buscar agora. Confira sua internet e tente de novo.')
  } finally {
    recuperando.value = false
  }
}

// O ingresso guardado neste aparelho não existe mais (palestra apagada e o link
// reaproveitado) ou é de outra palestra: esquece e mostra a inscrição desta.
function soltarIngressoInvalido() {
  if (!ingressoNaoExiste.value && !ingressoDeOutra.value) return
  const salvo = lerGuardado()
  if (ingressoDeOutra.value || (salvo?.ingresso && salvo.ingresso === codigoIngresso.value)) irParaInscricao(false)
}
watch([ingressoNaoExiste, ingressoDeOutra], soltarIngressoInvalido)

onMounted(() => {
  soltarIngressoInvalido()
  const salvo = lerGuardado()
  if (!salvo || codigoIngresso.value) return
  // Já se inscreveu neste aparelho: abre o ingresso dele.
  if (salvo.ingresso && CODIGO_INGRESSO.test(salvo.ingresso)) {
    void router.replace({ query: { ...rota.query, ingresso: salvo.ingresso } })
    return
  }
  // Começou e não terminou: o nome e o WhatsApp voltam preenchidos.
  contato.nome = salvo.nome
  contato.whatsapp = formatarTelefone(salvo.whatsapp)
})

// Sem inscrição aberta: o motivo e, se houver, a próxima palestra para se
// inscrever (o "semProxima" só aparece quando não tem outra marcada).
const SITUACAO_FECHADA: Record<Exclude<SituacaoPalestra, 'aberta'>, { icone: string, titulo: string, texto: string, semProxima: string, classe: string }> = {
  lotada: {
    icone: 'fa-user-group',
    titulo: 'Vagas esgotadas',
    texto: 'As vagas desta palestra acabaram.',
    semProxima: 'Fale com a equipe para saber se abrem novas vagas ou das próximas datas.',
    classe: 'bg-rose-50 text-rose-700'
  },
  encerrada: {
    icone: 'fa-flag-checkered',
    titulo: 'Esta palestra já aconteceu',
    texto: 'Obrigado pelo interesse!',
    semProxima: 'Fique de olho nas próximas palestras da Agzap Academy.',
    classe: 'bg-slate-100 text-slate-600'
  },
  fechada: {
    icone: 'fa-lock',
    titulo: 'Inscrições encerradas',
    texto: 'As inscrições para esta palestra foram encerradas.',
    semProxima: 'Fale com a equipe se tiver dúvidas.',
    classe: 'bg-amber-50 text-amber-700'
  }
}
const fechada = computed(() => {
  const situacao = palestra.value?.situacao
  return situacao && situacao !== 'aberta' ? SITUACAO_FECHADA[situacao] : null
})
const proxima = computed(() => palestra.value?.proxima ?? null)

const classeBotao = 'inline-flex h-14 items-center justify-center gap-2.5 rounded-2xl px-6 text-[18px] font-normal transition-[filter,transform,background-color,border-color] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[color:var(--cor-suave)] motion-safe:active:scale-[0.98] disabled:cursor-wait disabled:opacity-80'
const classePrincipal = `${classeBotao} bg-[color:var(--cor-forte)] bg-[image:var(--degrade)] text-white hover:brightness-110`
const classeSecundario = `${classeBotao} border border-slate-300 bg-white text-slate-800 hover:border-slate-400 hover:bg-slate-50`
const classeLink = 'rounded text-[15px] text-[color:var(--cor-forte)] underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--cor-suave)]'
</script>

<template>
  <FormularioPalco :cor="cores?.cor" :cor2="cores?.cor2">
    <!-- Ingresso (depois de inscrito ou aberto pelo QR Code) -->
    <PalestraIngresso v-if="ingresso" :ingresso="ingresso" :link="linkIngresso" :novo="novo">
      <div v-if="podeOutraPessoa" class="mt-6 border-t border-slate-200 pt-5 text-center">
        <button type="button" :class="classeLink" @click="irParaInscricao(true)">
          <i class="fa-solid fa-user-plus mr-1.5 text-[13px]" aria-hidden="true" />
          Inscrever outra pessoa
        </button>
      </div>
    </PalestraIngresso>

    <!-- Abrindo o ingresso -->
    <div
      v-else-if="codigoIngresso && statusIngresso === 'pending'"
      class="cartao-site flex flex-col items-center gap-4 rounded-[28px] px-6 py-16 text-center text-[17px] text-slate-600"
      role="status"
    >
      <span class="h-8 w-8 animate-spin rounded-full border-[3px] border-[color:var(--cor-forte)] border-t-transparent" aria-hidden="true" />
      Abrindo o ingresso...
    </div>

    <!-- Ingresso não encontrado (ou fora do ar) -->
    <div v-else-if="codigoIngresso" class="cartao-site rounded-[28px] px-6 py-12 text-center sm:px-12" role="alert">
      <span class="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[color:var(--cor-fundo)] text-[color:var(--cor-forte)]">
        <i class="fa-solid text-2xl" :class="ingressoNaoExiste ? 'fa-ticket' : 'fa-wifi'" aria-hidden="true" />
      </span>
      <h1 class="mt-6 text-[26px] font-semibold tracking-tight text-slate-950">
        {{ ingressoNaoExiste ? 'Ingresso não encontrado' : 'Não foi possível abrir agora' }}
      </h1>
      <p class="mx-auto mt-3 max-w-sm text-[17px] leading-relaxed text-slate-600">
        {{ ingressoNaoExiste
          ? 'Este ingresso não existe ou a inscrição foi cancelada. Confira o link ou faça a inscrição de novo.'
          : 'Pode ser a internet ou uma instabilidade rápida. Tente de novo em instantes.' }}
      </p>
      <div class="mt-8 flex flex-col items-center gap-3">
        <button v-if="!ingressoNaoExiste" type="button" class="w-full max-w-xs" :class="classePrincipal" @click="recarregarIngresso()">
          <i class="fa-solid fa-rotate-right text-base" aria-hidden="true" />
          Tentar de novo
        </button>
        <button v-if="palestra" type="button" :class="ingressoNaoExiste ? `w-full max-w-xs ${classePrincipal}` : classeLink" @click="irParaInscricao(false)">
          Ir para a inscrição
        </button>
      </div>
    </div>

    <!-- Palestra não encontrada ou fora do ar -->
    <div v-else-if="!palestra" class="cartao-site rounded-[28px] px-6 py-12 text-center sm:px-12">
      <span class="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[color:var(--cor-fundo)] text-[color:var(--cor-forte)]">
        <i class="fa-solid text-2xl" :class="naoExiste ? 'fa-link-slash' : 'fa-wifi'" aria-hidden="true" />
      </span>
      <h1 class="mt-6 text-[26px] font-semibold tracking-tight text-slate-950">
        {{ naoExiste ? 'Palestra não encontrada' : 'Não foi possível abrir agora' }}
      </h1>
      <p class="mx-auto mt-3 max-w-sm text-[17px] leading-relaxed text-slate-600">
        {{ naoExiste
          ? 'Este link não existe ou mudou. Confira o link com quem enviou para você.'
          : 'Pode ser a internet ou uma instabilidade rápida. Tente de novo em instantes.' }}
      </p>
      <div class="mt-8 flex flex-col items-center gap-3">
        <button
          v-if="!naoExiste"
          type="button"
          class="w-full max-w-xs"
          :class="classePrincipal"
          :disabled="status === 'pending'"
          @click="refresh()"
        >
          <i class="fa-solid fa-rotate-right text-base" aria-hidden="true" />
          Tentar de novo
        </button>
        <NuxtLink to="/" :class="classeLink">Conhecer a Agzap Academy</NuxtLink>
      </div>
    </div>

    <!-- Recuperar o ingresso: WhatsApp e primeiro nome da inscrição -->
    <div v-else-if="fase === 'recuperar'" class="cartao-site rounded-[28px] px-6 pb-9 pt-8 sm:px-12 sm:pb-11 sm:pt-11">
      <span class="flex h-14 w-14 items-center justify-center rounded-full bg-[color:var(--cor-fundo)] text-[color:var(--cor-forte)]" aria-hidden="true">
        <i class="fa-solid fa-ticket text-xl" />
      </span>
      <h1 class="mt-5 text-[26px] font-semibold leading-tight tracking-tight text-slate-950 sm:text-[30px]">Recuperar meu ingresso</h1>
      <p class="mt-2.5 text-[17px] leading-relaxed text-slate-600">
        Já se inscreveu em <span class="text-slate-950">{{ palestra.titulo }}</span>? Informe o WhatsApp e o nome usados na inscrição e o seu ingresso aparece de novo, com o QR Code para baixar.
      </p>
      <form ref="formularioRecuperar" class="mt-7" novalidate @submit.prevent="recuperar">
        <div class="space-y-5">
          <FormularioCampo
            :campo="CAMPO_WHATSAPP_RECUPERAR"
            prefixo="palestra"
            :model-value="recuperacao.whatsapp"
            :erro="errosRecuperar.whatsapp"
            @update:model-value="recuperacao.whatsapp = String($event ?? '')"
          />
          <FormularioCampo
            :campo="CAMPO_NOME_RECUPERAR"
            prefixo="palestra"
            :model-value="recuperacao.nome"
            :erro="errosRecuperar.nome"
            @update:model-value="recuperacao.nome = String($event ?? '')"
          />
        </div>
        <p
          v-if="erroRecuperar"
          class="mt-5 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[15px] leading-snug text-red-800"
          role="alert"
        >
          <i class="fa-solid fa-circle-exclamation mt-[3px] shrink-0" aria-hidden="true" />
          <span>{{ erroRecuperar }}</span>
        </p>
        <button type="submit" class="mt-7 w-full" :class="classePrincipal" :disabled="recuperando" :aria-busy="recuperando || undefined">
          <span v-if="recuperando" class="h-5 w-5 shrink-0 animate-spin rounded-full border-2 border-white border-t-transparent" aria-hidden="true" />
          <i v-else class="fa-solid fa-magnifying-glass text-[15px]" aria-hidden="true" />
          {{ recuperando ? 'Buscando...' : 'Recuperar meu ingresso' }}
        </button>
      </form>
      <div class="mt-6 flex flex-col items-center gap-3 text-center">
        <a v-if="linkEquipe" :href="linkEquipe" target="_blank" rel="noopener" :class="classeLink">
          <i class="fa-brands fa-whatsapp mr-1 text-[15px]" aria-hidden="true" />
          Não lembra os dados? Fale com a equipe
        </a>
        <button type="button" :class="classeLink" @click="voltarAoContato">
          <i class="fa-solid fa-arrow-left mr-1.5 text-[12px]" aria-hidden="true" />
          Voltar
        </button>
      </div>
    </div>

    <!-- Lotada, já aconteceu ou desligada -->
    <div v-else-if="fechada" class="cartao-site rounded-[28px] px-6 pb-10 pt-9 sm:px-12">
      <p class="text-[14px] text-slate-500">Palestra</p>
      <h1 class="mt-1 text-[26px] font-semibold leading-tight tracking-tight text-slate-950 sm:text-[32px]">{{ palestra.titulo }}</h1>
      <div class="mt-5">
        <PalestraInfo :palestra="palestra" sem-vagas />
      </div>
      <div class="mt-7 flex items-start gap-3 rounded-2xl border border-slate-200 bg-white/70 p-4 sm:p-5" role="status">
        <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl" :class="fechada.classe" aria-hidden="true">
          <i class="fa-solid text-[16px]" :class="fechada.icone" />
        </span>
        <div class="min-w-0">
          <h2 class="text-[18px] font-normal text-slate-950">{{ fechada.titulo }}</h2>
          <p class="mt-1 text-[16px] leading-relaxed text-slate-600">
            {{ fechada.texto }} {{ proxima ? 'Mas já tem outra palestra marcada, com inscrições abertas:' : fechada.semProxima }}
          </p>
        </div>
      </div>

      <!-- A próxima palestra, para não perder a pessoa -->
      <section v-if="proxima" class="proxima mt-4 rounded-2xl p-4 sm:p-5" aria-labelledby="titulo-proxima">
        <p class="inline-flex items-center gap-1.5 rounded-full bg-white/80 px-2.5 py-1 text-[13px] text-[color:var(--cor-forte)] ring-1 ring-inset ring-[color:var(--cor-suave)]">
          <i class="fa-solid fa-calendar-plus text-[12px]" aria-hidden="true" />
          Próxima palestra
        </p>
        <h2 id="titulo-proxima" class="mt-3 text-[20px] font-semibold leading-snug tracking-tight text-slate-950">{{ proxima.titulo }}</h2>
        <ul class="mt-3 space-y-1.5 text-[15px] text-slate-700">
          <li class="flex items-start gap-2.5">
            <i class="fa-regular fa-calendar mt-1 w-4 text-center text-[14px] text-[color:var(--cor-forte)]" aria-hidden="true" />
            <span>{{ diaDaPalestra(proxima.data_hora) }} · {{ horarioDaPalestra(proxima) }}</span>
          </li>
          <li v-if="proxima.local" class="flex items-start gap-2.5">
            <i class="fa-solid fa-location-dot mt-1 w-4 text-center text-[14px] text-[color:var(--cor-forte)]" aria-hidden="true" />
            <span>{{ proxima.local }}</span>
          </li>
          <li v-if="proxima.palestrante" class="flex items-start gap-2.5">
            <i class="fa-solid fa-microphone-lines mt-1 w-4 text-center text-[14px] text-[color:var(--cor-forte)]" aria-hidden="true" />
            <span>Com {{ proxima.palestrante }}</span>
          </li>
          <li class="flex items-start gap-2.5">
            <i class="fa-solid fa-ticket mt-1 w-4 text-center text-[14px] text-[color:var(--cor-forte)]" aria-hidden="true" />
            <span>{{ proxima.valor ? `Inscrição: ${formatarMoeda(proxima.valor)}` : 'Palestra gratuita' }}</span>
          </li>
        </ul>
        <!-- Link comum (carrega a outra palestra do zero, com a cor dela). -->
        <a :href="`/p/${proxima.codigo}`" class="mt-5 w-full" :class="classePrincipal">
          Quero me inscrever
          <i class="fa-solid fa-arrow-right text-base" aria-hidden="true" />
        </a>
      </section>

      <div class="mt-7 flex flex-col items-center gap-3">
        <a v-if="linkEquipe" :href="linkEquipe" target="_blank" rel="noopener" class="w-full max-w-xs" :class="classeSecundario">
          <i class="fa-brands fa-whatsapp text-[18px] text-[#128c7e]" aria-hidden="true" />
          Falar com a equipe
        </a>
        <button v-if="palestra.situacao !== 'encerrada'" type="button" :class="classeLink" @click="abrirRecuperar">
          <i class="fa-solid fa-ticket mr-1.5 text-[13px]" aria-hidden="true" />
          Já me inscrevi: recuperar meu ingresso
        </button>
        <NuxtLink to="/" :class="classeLink">Conhecer a Agzap Academy</NuxtLink>
      </div>
    </div>

    <!-- Já inscrito com este WhatsApp em outro aparelho -->
    <div v-else-if="fase === 'outroAparelho'" class="cartao-site rounded-[28px] px-6 py-12 text-center sm:px-12" role="status">
      <span class="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-50 text-emerald-600" aria-hidden="true">
        <i class="fa-solid fa-circle-check text-2xl" />
      </span>
      <h1 class="mt-6 text-[26px] font-semibold tracking-tight text-slate-950">Este WhatsApp já está inscrito</h1>
      <p class="mx-auto mt-3 max-w-sm text-[17px] leading-relaxed text-slate-600">
        Este WhatsApp já tem inscrição nesta palestra, com outro nome. Para ver o ingresso, use o mesmo primeiro nome da inscrição.
      </p>
      <div class="mt-8 flex flex-col items-center gap-3">
        <button type="button" class="w-full max-w-xs" :class="classePrincipal" @click="abrirRecuperar">
          <i class="fa-solid fa-ticket text-[16px]" aria-hidden="true" />
          Recuperar meu ingresso
        </button>
        <a v-if="linkEquipe" :href="linkEquipe" target="_blank" rel="noopener" :class="classeLink">
          <i class="fa-brands fa-whatsapp mr-1 text-[15px]" aria-hidden="true" />
          Falar com a equipe
        </a>
        <button type="button" :class="classeLink" @click="irParaInscricao(true)">Usar outro nome e WhatsApp</button>
      </div>
    </div>

    <!-- Passo 2: os campos escolhidos pela equipe -->
    <div v-else-if="fase === 'campos'">
      <FormularioEtapas
        ref="etapas"
        v-model:respostas="respostas"
        :formulario="formularioEtapas"
        :enviando="enviando"
        :erro-geral="erroGeral"
        prefixo="palestra"
        @enviar="aoEnviarCampos"
      />
      <div class="mt-4 text-center">
        <button type="button" :class="classeLink" @click="voltarAoContato">
          <i class="fa-solid fa-arrow-left mr-1.5 text-[12px]" aria-hidden="true" />
          Trocar nome ou WhatsApp
        </button>
      </div>
    </div>

    <!-- Pagamento (palestra paga) -->
    <PalestraPagamento
      v-else-if="fase === 'pagamento' && inscricao && palestra.valor !== null"
      :titulo="palestra.titulo"
      :valor="palestra.valor"
      :inscricao="inscricao"
      :respostas="respostasPagamento"
      @pago="receberIngresso"
      @respostas-com-erro="respostasRecusadas"
      @recomecar="recomecarInscricao"
      @voltar="voltarAoContato"
    />

    <!-- Passo 1: a palestra e nome + WhatsApp -->
    <div v-else class="cartao-site rounded-[28px] px-6 pb-9 pt-8 sm:px-12 sm:pb-11 sm:pt-11">
      <div class="flex flex-wrap items-center gap-2">
        <p class="inline-flex items-center gap-2 rounded-full bg-[color:var(--cor-fundo)] px-3 py-1 text-[13px] text-[color:var(--cor-forte)]">
          <i class="fa-solid fa-microphone-lines text-[12px]" aria-hidden="true" />
          Palestra
        </p>
        <p
          v-if="paga"
          class="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-[13px] text-slate-800 ring-1 ring-inset ring-slate-900/10"
        >
          <i class="fa-solid fa-ticket text-[12px] text-[color:var(--cor-forte)]" aria-hidden="true" />
          Inscrição: <span class="tabular-nums">{{ precoTexto }}</span>
        </p>
        <p v-else class="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-[13px] text-emerald-800 ring-1 ring-inset ring-emerald-600/20">
          <i class="fa-solid fa-gift text-[12px]" aria-hidden="true" />
          Palestra gratuita
        </p>
      </div>
      <h1 class="mt-4 text-[30px] font-semibold leading-[1.1] tracking-tight text-slate-950 sm:text-[40px]">{{ palestra.titulo }}</h1>
      <p v-if="palestra.descricao" class="mt-4 whitespace-pre-line text-[17px] leading-relaxed text-slate-600 sm:text-[18px]">{{ palestra.descricao }}</p>

      <div class="mt-6 rounded-2xl border border-slate-200/80 bg-white/70 p-4 sm:p-5">
        <PalestraInfo :palestra="palestra" />
      </div>

      <form ref="formularioRef" class="mt-8" novalidate @submit.prevent="avancar">
        <h2 class="text-[21px] font-normal tracking-tight text-slate-950">Garanta sua vaga</h2>
        <p class="mt-1 text-[15px] text-slate-600">{{ textoPasso1 }}</p>

        <div class="mt-5 space-y-5">
          <FormularioCampo
            :campo="CAMPO_NOME"
            prefixo="palestra"
            :model-value="contato.nome"
            :erro="errosContato.nome"
            @update:model-value="contato.nome = String($event ?? '')"
          />
          <FormularioCampo
            :campo="CAMPO_WHATSAPP"
            prefixo="palestra"
            :model-value="contato.whatsapp"
            :erro="errosContato.whatsapp"
            @update:model-value="contato.whatsapp = String($event ?? '')"
          />
        </div>

        <p
          v-if="erroInicio"
          class="mt-5 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[15px] leading-snug text-red-800"
          role="alert"
        >
          <i class="fa-solid fa-circle-exclamation mt-[3px] shrink-0" aria-hidden="true" />
          <span>{{ erroInicio }}</span>
        </p>

        <button type="submit" class="mt-7 w-full" :class="classePrincipal" :disabled="ocupado" :aria-busy="ocupado || undefined">
          <span v-if="ocupado" class="h-5 w-5 shrink-0 animate-spin rounded-full border-2 border-white border-t-transparent" aria-hidden="true" />
          <span>{{ ocupado ? 'Salvando...' : temCampos || paga ? 'Continuar' : formularioEtapas.aparencia.botao }}</span>
          <i v-if="!ocupado" class="fa-solid text-[15px]" :class="temCampos || paga ? 'fa-arrow-right' : 'fa-ticket'" aria-hidden="true" />
        </button>
      </form>

      <div class="mt-6 border-t border-slate-200/80 pt-5 text-center">
        <button type="button" :class="classeLink" @click="abrirRecuperar">
          <i class="fa-solid fa-ticket mr-1.5 text-[13px]" aria-hidden="true" />
          Já me inscrevi: recuperar meu ingresso
        </button>
      </div>
    </div>

    <template v-if="!ingresso && palestra && !fechada && fase !== 'outroAparelho' && !codigoIngresso" #rodape>
      <p class="flex items-center justify-center gap-2">
        <i class="fa-solid fa-lock text-[10px]" aria-hidden="true" />
        Seus dados ficam só com a equipe da Agzap Academy.
      </p>
    </template>
  </FormularioPalco>
</template>

<style scoped>
/* Cartão da próxima palestra: fundo na cor da palestra atual, bem leve. */
.proxima {
  background:
    radial-gradient(120% 100% at 0% 0%, var(--cor-fundo), transparent 70%),
    linear-gradient(135deg, rgb(255 255 255 / 0.9), rgb(255 255 255 / 0.6));
  box-shadow: inset 0 0 0 1px var(--cor-suave), 0 14px 32px -20px rgb(15 23 42 / 0.35);
}
</style>
