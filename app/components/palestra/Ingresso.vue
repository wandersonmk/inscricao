<script setup lang="ts">
// Ingresso da palestra (<PalestraIngresso :ingresso :link />). Monta no
// navegador uma imagem (PNG) com a palestra, o dia, o local, o nome da pessoa
// e o QR Code, que abre o próprio ingresso (/p/<codigo>?ingresso=<código>):
// é ele que a equipe confere na entrada. Dá para baixar, compartilhar (no
// celular), pôr na agenda e abrir o mapa. Se a palestra tem grupo, o botão
// "Entrar no grupo" vem antes da imagem. Palestra paga: mostra o pagamento e
// o comprovante (imagem PNG, o mesmo modelo do comprovante da matrícula).
// Fica dentro de <FormularioPalco> (cores --cor-forte e --cor-2-forte da palestra).
import type { DadosComprovante } from '~/utils/comprovante'
const props = withDefaults(defineProps<{
  ingresso: IngressoPalestra
  /** O que vai no QR Code (endereço do ingresso). */
  link: string
  /** Acabou de se inscrever: mostra a confirmação. */
  novo?: boolean
}>(), { novo: false })

const raiz = ref<HTMLElement | null>(null)
const urlImagem = ref('')
const arquivo = ref<File | null>(null)
const gerando = ref(true)
const falhou = ref(false)
const podeCompartilhar = ref(false)
const compartilhando = ref(false)

const p = computed(() => props.ingresso.palestra)
const primeiroNome = computed(() => primeiroNomeContato(props.ingresso.nome))
/** "HK6Q NRGU": mais fácil de ler em voz alta na entrada. */
const codigoSeparado = computed(() => `${props.ingresso.ingresso.slice(0, 4)} ${props.ingresso.ingresso.slice(4)}`)
const nomeArquivo = computed(() => `ingresso-${p.value.codigo}-${props.ingresso.ingresso}.png`)
const dia = computed(() => diaDaPalestra(p.value.data_hora))
const horario = computed(() => horarioDaPalestra(p.value))
const lugar = computed(() => [p.value.local, p.value.endereco].filter(Boolean).join(' · '))
const jaAconteceu = computed(() => Date.now() >= fimDaPalestra(p.value).getTime())
const presenca = computed(() => (props.ingresso.presente_em
  ? new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' }).format(new Date(props.ingresso.presente_em))
  : ''))
const textoAlternativo = computed(() => [
  `Ingresso da palestra ${p.value.titulo}`,
  `${dia.value}, ${horario.value}`,
  lugar.value,
  `Participante: ${props.ingresso.nome}`,
  `Código ${props.ingresso.ingresso}`
].filter(Boolean).join('. '))
const linkConversa = computed(() => (p.value.aparencia.whatsapp
  ? linkWhatsApp(p.value.aparencia.whatsapp, `Olá! Tenho o ingresso ${props.ingresso.ingresso} da palestra "${p.value.titulo}".`)
  : ''))

// ---- Palestra paga: pagamento e comprovante ---------------------------------------------
const pagamento = computed(() => props.ingresso.pagamento ?? null)
const MEIOS: Record<string, string> = { pix: 'Pix', cartao: 'Cartão de crédito', dinheiro: 'Dinheiro', outro: 'Outro' }
const textoPagamento = computed(() => {
  const pg = pagamento.value
  if (!pg) return ''
  const quando = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' })
    .format(new Date(pg.pago_em)).replace(',', ' às')
  return [formatarMoeda(pg.valor), pg.meio ? `no ${MEIOS[pg.meio] ?? pg.meio}` : '', `em ${quando}`].filter(Boolean).join(' ')
})
const gerandoComprovante = ref(false)
const erroComprovante = ref('')

async function baixarComprovante() {
  const pg = pagamento.value
  if (!pg || gerandoComprovante.value) return
  gerandoComprovante.value = true
  erroComprovante.value = ''
  try {
    const dados: DadosComprovante = {
      nome: props.ingresso.nome,
      curso: p.value.titulo,
      turma: [{ rotulo: 'Data', texto: dia.value }, { rotulo: 'Horário', texto: horario.value }],
      local: lugar.value || 'A confirmar',
      pagamento: pg.meio ? MEIOS[pg.meio] ?? pg.meio : 'Pagamento online',
      valor: pg.valor,
      numero: props.ingresso.ingresso,
      emitidoEm: new Date(),
      whatsappEquipe: null,
      site: window.location.host,
      textos: {
        selo: 'Inscrição confirmada · pagamento aprovado',
        pessoa: 'Participante',
        item: 'Palestra',
        numero: 'Ingresso',
        proximoPasso: 'Guarde este comprovante. Na entrada da palestra, mostre o QR Code do seu ingresso.'
      }
    }
    const blob = await gerarComprovante(dados)
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `comprovante-palestra-${p.value.codigo}-${props.ingresso.ingresso}.png`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 4000)
  } catch {
    erroComprovante.value = 'Não foi possível gerar o comprovante agora. Tente de novo.'
  } finally {
    gerandoComprovante.value = false
  }
}

/** Grupo da palestra (o link que a equipe cadastrou): ícone do WhatsApp ou do Telegram. */
const grupo = computed(() => {
  const url = p.value.link_grupo?.trim() ?? ''
  if (!/^https:\/\/\S+$/i.test(url)) return null
  let host = ''
  try {
    host = new URL(url).hostname.toLowerCase()
  } catch {
    return null
  }
  if (host.endsWith('whatsapp.com') || host === 'wa.me') return { url, icone: 'fa-brands fa-whatsapp', app: 'WhatsApp' }
  if (host === 't.me' || host.endsWith('telegram.me') || host.endsWith('telegram.org')) return { url, icone: 'fa-brands fa-telegram', app: 'Telegram' }
  return { url, icone: 'fa-solid fa-users', app: '' }
})

// ---- Imagem do ingresso (canvas) ----------------------------------------------------
const FONTE = '"Inter Variable", Inter, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif'
const LARGURA = 1080
/** Espaço em volta do cartão. */
const BORDA = 56
/** Respiro dentro do cartão. */
const RESPIRO = 72
const X0 = BORDA + RESPIRO
const LARGURA_TEXTO = LARGURA - 2 * X0
const ESCURO = '#0f172a'
const CINZA = '#64748b'
const CINZA_TEXTO = '#475569'

const espera = (ms: number) => new Promise<void>(resolver => setTimeout(resolver, ms))

/** Cor de uma variável CSS da moldura, como "rgb(r, g, b)" (o canvas lê sempre). */
function corDaVariavel(nome: string, padrao: string): string {
  const valor = raiz.value ? getComputedStyle(raiz.value).getPropertyValue(nome).trim() : ''
  if (/^#[0-9a-f]{6}$/i.test(valor)) return valor
  const n = valor.startsWith('rgb') ? valor.match(/\d+(?:\.\d+)?/g) : null
  return n && n.length >= 3 ? `rgb(${n[0]}, ${n[1]}, ${n[2]})` : padrao
}

function fonte(ctx: CanvasRenderingContext2D, peso: number, tamanho: number) {
  ctx.font = `${peso} ${tamanho}px ${FONTE}`
}

/** Corta com reticências até caber na largura. */
function caber(ctx: CanvasRenderingContext2D, texto: string, largura: number): string {
  if (ctx.measureText(texto).width <= largura) return texto
  let t = texto
  while (t.length > 1 && ctx.measureText(`${t}…`).width > largura) t = t.slice(0, -1)
  return `${t.trimEnd()}…`
}

/** Quebra o texto em linhas que cabem na largura (no máximo `maximo`). */
function quebrar(ctx: CanvasRenderingContext2D, texto: string, largura: number, maximo: number): string[] {
  const linhas: string[] = []
  let atual = ''
  for (const palavra of texto.split(/\s+/).filter(Boolean)) {
    const teste = atual ? `${atual} ${palavra}` : palavra
    if (!atual || ctx.measureText(teste).width <= largura) {
      atual = teste
      continue
    }
    linhas.push(atual)
    atual = palavra
  }
  if (atual) linhas.push(atual)
  if (linhas.length > maximo) {
    const sobra = linhas.slice(maximo - 1).join(' ')
    linhas.splice(maximo - 1, linhas.length, `${sobra}…`)
  }
  return linhas.map(l => caber(ctx, l, largura))
}

/** Texto com espaço entre as letras (o letterSpacing do canvas não existe em todo navegador). */
function espacado(ctx: CanvasRenderingContext2D, texto: string, x: number, y: number, espaco: number, centro = false) {
  const letras = [...texto]
  const total = letras.reduce((soma, l) => soma + ctx.measureText(l).width, 0) + espaco * (letras.length - 1)
  let posicao = centro ? x - total / 2 : x
  ctx.textAlign = 'left'
  for (const l of letras) {
    ctx.fillText(l, posicao, y)
    posicao += ctx.measureText(l).width + espaco
  }
}

function retangulo(ctx: CanvasRenderingContext2D, x: number, y: number, l: number, a: number, r: number) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + l, y, x + l, y + a, r)
  ctx.arcTo(x + l, y + a, x, y + a, r)
  ctx.arcTo(x, y + a, x, y, r)
  ctx.arcTo(x, y, x + l, y, r)
  ctx.closePath()
}

async function carregarLogo(): Promise<HTMLImageElement | null> {
  try {
    const img = new Image()
    img.decoding = 'async'
    img.src = '/marca/logo-login.webp'
    await Promise.race([img.decode(), espera(2500).then(() => { throw new Error('demorou') })])
    return img
  } catch {
    return null
  }
}

/** Matriz do QR Code (o pacote qrcode só carrega aqui, no navegador). */
async function matrizQr(texto: string) {
  const mod = (await import('qrcode')) as typeof import('qrcode') & { default?: typeof import('qrcode') }
  const criar = mod.create ?? mod.default?.create
  if (!criar) throw new Error('qrcode indisponível')
  return criar(texto, { errorCorrectionLevel: 'M' }).modules
}

async function desenhar(): Promise<Blob> {
  const [qr, logo] = await Promise.all([matrizQr(props.link), carregarLogo()])
  // Espera a fonte do site (sem ela, o canvas usa a do sistema).
  try {
    await Promise.race([
      Promise.all([
        document.fonts.load(`600 58px ${FONTE}`),
        document.fonts.load(`500 24px ${FONTE}`),
        document.fonts.load(`400 34px ${FONTE}`)
      ]),
      espera(1500)
    ])
  } catch { /* segue com a fonte do sistema */ }

  const corForte = corDaVariavel('--cor-forte', '#6d28d9')
  const corForte2 = corDaVariavel('--cor-2-forte', corForte)
  const corFundo = corDaVariavel('--cor-clara', '#f5f3ff')

  const canvas = document.createElement('canvas')
  canvas.width = LARGURA
  canvas.height = 10
  const medir = canvas.getContext('2d')
  if (!medir) throw new Error('canvas indisponível')

  // 1) Mede tudo para saber a altura da imagem.
  fonte(medir, 600, 58)
  const titulo = quebrar(medir, p.value.titulo, LARGURA_TEXTO, 3)
  fonte(medir, 400, 34)
  const linhasDia = [dia.value, horario.value].filter(Boolean).map(l => caber(medir, l, LARGURA_TEXTO))
  const linhasLocal = p.value.local ? quebrar(medir, p.value.local, LARGURA_TEXTO, 2) : []
  fonte(medir, 400, 28)
  const linhasEndereco = p.value.endereco ? quebrar(medir, p.value.endereco, LARGURA_TEXTO, 2) : []
  fonte(medir, 400, 34)
  const linhasPalestrante = p.value.palestrante ? [caber(medir, p.value.palestrante, LARGURA_TEXTO)] : []
  fonte(medir, 500, 46)
  const linhasNome = quebrar(medir, props.ingresso.nome, LARGURA_TEXTO, 2)

  const LINHA_TITULO = 70
  const LINHA_VALOR = 46
  const LINHA_ENDERECO = 38
  const ROTULO = 24
  const ENTRE_ROTULO = 14
  const ENTRE_BLOCOS = 40
  const TAMANHO_QR = 520

  const altoCabeca = 64 + 26 + 30 + titulo.length * LINHA_TITULO + 44
  const blocos = [
    ROTULO + ENTRE_ROTULO + linhasDia.length * LINHA_VALOR,
    ...(linhasLocal.length || linhasEndereco.length ? [ROTULO + ENTRE_ROTULO + linhasLocal.length * LINHA_VALOR + linhasEndereco.length * LINHA_ENDERECO] : []),
    ...(linhasPalestrante.length ? [ROTULO + ENTRE_ROTULO + LINHA_VALOR] : [])
  ]
  const altoInfo = 56 + blocos.reduce((s, b) => s + b, 0) + ENTRE_BLOCOS * (blocos.length - 1) + 48
  const altoPessoa = 48 + ROTULO + ENTRE_ROTULO + linhasNome.length * 56 + 40 + TAMANHO_QR + 40 + 52 + 22 + 30 + 64
  const altoCartao = altoCabeca + altoInfo + altoPessoa
  const altura = BORDA + altoCartao + (logo ? 40 + 60 : 0) + BORDA

  // 2) Desenha (mudar a altura limpa o contexto).
  canvas.height = altura
  const ctx = canvas.getContext('2d')!
  ctx.textBaseline = 'alphabetic'

  ctx.fillStyle = corFundo
  ctx.fillRect(0, 0, LARGURA, altura)

  // Cartão branco com sombra leve
  const xCartao = BORDA
  const yCartao = BORDA
  const lCartao = LARGURA - 2 * BORDA
  ctx.save()
  ctx.shadowColor = 'rgba(15, 23, 42, 0.12)'
  ctx.shadowBlur = 48
  ctx.shadowOffsetY = 16
  ctx.fillStyle = '#ffffff'
  retangulo(ctx, xCartao, yCartao, lCartao, altoCartao, 40)
  ctx.fill()
  ctx.restore()

  // Cabeça na cor da palestra (degradê)
  ctx.save()
  retangulo(ctx, xCartao, yCartao, lCartao, altoCartao, 40)
  ctx.clip()
  const degrade = ctx.createLinearGradient(xCartao, yCartao, xCartao + lCartao, yCartao + altoCabeca)
  degrade.addColorStop(0, corForte)
  degrade.addColorStop(1, corForte2)
  ctx.fillStyle = degrade
  ctx.fillRect(xCartao, yCartao, lCartao, altoCabeca)
  ctx.fillStyle = 'rgba(255, 255, 255, 0.08)'
  ctx.beginPath()
  ctx.arc(xCartao + lCartao - 40, yCartao + 30, 190, 0, Math.PI * 2)
  ctx.fill()
  ctx.beginPath()
  ctx.arc(xCartao + lCartao - 210, yCartao + altoCabeca + 40, 120, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()

  let y = yCartao + 64 + 22
  ctx.fillStyle = 'rgba(255, 255, 255, 0.82)'
  fonte(ctx, 500, 24)
  espacado(ctx, 'INGRESSO · AGZAP ACADEMY', X0, y, 4)
  y += 30
  ctx.fillStyle = '#ffffff'
  fonte(ctx, 600, 58)
  ctx.textAlign = 'left'
  for (const linha of titulo) {
    y += LINHA_TITULO - 12
    ctx.fillText(linha, X0, y)
    y += 12
  }

  // Quando, onde e com quem
  y = yCartao + altoCabeca + 56
  const rotulo = (texto: string) => {
    ctx.fillStyle = CINZA
    fonte(ctx, 500, 22)
    espacado(ctx, texto, X0, y + 20, 3)
    y += ROTULO + ENTRE_ROTULO
  }
  const valores = (linhas: string[], tamanho: number, alto: number, cor: string) => {
    ctx.fillStyle = cor
    fonte(ctx, 400, tamanho)
    ctx.textAlign = 'left'
    for (const linha of linhas) {
      ctx.fillText(linha, X0, y + alto - 12)
      y += alto
    }
  }
  rotulo('DATA E HORÁRIO')
  valores(linhasDia, 34, LINHA_VALOR, ESCURO)
  if (linhasLocal.length || linhasEndereco.length) {
    y += ENTRE_BLOCOS
    rotulo('LOCAL')
    valores(linhasLocal, 34, LINHA_VALOR, ESCURO)
    valores(linhasEndereco, 28, LINHA_ENDERECO, CINZA_TEXTO)
  }
  if (linhasPalestrante.length) {
    y += ENTRE_BLOCOS
    rotulo('COM')
    valores(linhasPalestrante, 34, LINHA_VALOR, ESCURO)
  }
  y += 48

  // Picote: linha tracejada com dois "dentes" nas bordas do cartão
  ctx.save()
  ctx.strokeStyle = '#cbd5e1'
  ctx.lineWidth = 3
  ctx.setLineDash([14, 12])
  ctx.beginPath()
  ctx.moveTo(xCartao + 44, y)
  ctx.lineTo(xCartao + lCartao - 44, y)
  ctx.stroke()
  ctx.restore()
  ctx.fillStyle = corFundo
  for (const x of [xCartao, xCartao + lCartao]) {
    ctx.beginPath()
    ctx.arc(x, y, 26, 0, Math.PI * 2)
    ctx.fill()
  }

  // Participante
  y += 48
  rotulo('PARTICIPANTE')
  ctx.fillStyle = ESCURO
  fonte(ctx, 500, 46)
  for (const linha of linhasNome) {
    ctx.fillText(linha, X0, y + 56 - 14)
    y += 56
  }

  // QR Code (sempre escuro sobre branco: lê em qualquer câmera)
  y += 40
  const xQr = (LARGURA - TAMANHO_QR) / 2
  ctx.strokeStyle = '#e2e8f0'
  ctx.lineWidth = 3
  retangulo(ctx, xQr, y, TAMANHO_QR, TAMANHO_QR, 32)
  ctx.stroke()
  const modulos = qr.size + 8
  const celula = Math.floor((TAMANHO_QR - 16) / modulos)
  const inicioQr = (TAMANHO_QR - celula * modulos) / 2 + celula * 4
  ctx.fillStyle = ESCURO
  for (let linha = 0; linha < qr.size; linha++) {
    for (let coluna = 0; coluna < qr.size; coluna++) {
      if (qr.get(linha, coluna)) ctx.fillRect(xQr + inicioQr + coluna * celula, y + inicioQr + linha * celula, celula, celula)
    }
  }
  y += TAMANHO_QR + 40

  // Código (se a câmera não ler, a equipe digita)
  ctx.fillStyle = ESCURO
  fonte(ctx, 600, 52)
  espacado(ctx, codigoSeparado.value, LARGURA / 2, y + 42, 10, true)
  y += 52 + 22
  ctx.fillStyle = CINZA
  fonte(ctx, 400, 28)
  ctx.textAlign = 'center'
  ctx.fillText('Mostre este QR Code na entrada', LARGURA / 2, y + 24)

  // Logo da escola embaixo do cartão
  if (logo) {
    const alto = 60
    const largo = (logo.naturalWidth / Math.max(1, logo.naturalHeight)) * alto
    ctx.drawImage(logo, (LARGURA - largo) / 2, yCartao + altoCartao + 40, largo, alto)
  }

  return await new Promise<Blob>((resolver, rejeitar) => {
    canvas.toBlob(b => (b ? resolver(b) : rejeitar(new Error('imagem vazia'))), 'image/png')
  })
}

let geracao = 0
async function gerar() {
  if (!import.meta.client || !props.link) return
  const minha = ++geracao
  gerando.value = true
  falhou.value = false
  try {
    const blob = await desenhar()
    if (minha !== geracao) return
    if (urlImagem.value) URL.revokeObjectURL(urlImagem.value)
    urlImagem.value = URL.createObjectURL(blob)
    const novoArquivo = new File([blob], nomeArquivo.value, { type: 'image/png' })
    arquivo.value = novoArquivo
    try {
      podeCompartilhar.value = typeof navigator.share === 'function' && !!navigator.canShare?.({ files: [novoArquivo] })
    } catch {
      podeCompartilhar.value = false
    }
  } catch (e) {
    if (minha === geracao) {
      falhou.value = true
      console.warn('[ingresso] não gerou a imagem:', (e as Error)?.message)
    }
  } finally {
    if (minha === geracao) gerando.value = false
  }
}

onMounted(gerar)
// Texto (não lista): reler o mesmo ingresso não refaz a imagem.
watch(() => `${props.ingresso.ingresso}|${props.ingresso.nome}|${props.ingresso.palestra.titulo}|${props.link}`, gerar)
onBeforeUnmount(() => {
  geracao++
  if (urlImagem.value) URL.revokeObjectURL(urlImagem.value)
})

async function compartilhar() {
  const f = arquivo.value
  if (!f || compartilhando.value) return
  compartilhando.value = true
  try {
    await navigator.share({
      files: [f],
      title: `Ingresso · ${p.value.titulo}`,
      text: `Meu ingresso para a palestra "${p.value.titulo}" (${dia.value}, ${horario.value}).`
    })
  } catch { /* cancelou ou o aparelho não deixou */ } finally {
    compartilhando.value = false
  }
}

// ---- Agenda ---------------------------------------------------------------------------
/** 2027-01-18T22:00:00.000Z -> 20270118T220000Z */
const dataUtc = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
const textoIcs = (t: string) => t.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n')

/** Linhas do .ics têm no máximo 75 bytes; o resto continua na linha de baixo. */
function dobrar(linha: string): string {
  const codificador = new TextEncoder()
  const partes: string[] = []
  let atual = ''
  let bytes = 0
  for (const letra of linha) {
    const n = codificador.encode(letra).length
    if (bytes + n > (partes.length ? 74 : 75)) {
      partes.push(atual)
      atual = ''
      bytes = 0
    }
    atual += letra
    bytes += n
  }
  partes.push(atual)
  return partes.join('\r\n ')
}

const detalhesAgenda = computed(() => `Ingresso ${props.ingresso.ingresso} (${props.ingresso.nome}). Mostre o QR Code na entrada: ${props.link}`)

const linkGoogleAgenda = computed(() => {
  const inicio = new Date(p.value.data_hora)
  const q = new URLSearchParams({
    action: 'TEMPLATE',
    text: p.value.titulo,
    dates: `${dataUtc(inicio)}/${dataUtc(fimDaPalestra(p.value))}`,
    details: detalhesAgenda.value,
    location: lugar.value,
    ctz: 'America/Sao_Paulo'
  })
  return `https://calendar.google.com/calendar/render?${q.toString()}`
})

function baixarAgenda() {
  const inicio = new Date(p.value.data_hora)
  const linhas = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Agzap Academy//Palestras//PT-BR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:ingresso-${props.ingresso.ingresso}@agzap-academy`,
    `DTSTAMP:${dataUtc(new Date())}`,
    `DTSTART:${dataUtc(inicio)}`,
    `DTEND:${dataUtc(fimDaPalestra(p.value))}`,
    `SUMMARY:${textoIcs(p.value.titulo)}`,
    ...(lugar.value ? [`LOCATION:${textoIcs(lugar.value)}`] : []),
    `DESCRIPTION:${textoIcs(detalhesAgenda.value)}`,
    `URL:${props.link}`,
    'BEGIN:VALARM',
    'TRIGGER:-PT2H',
    'ACTION:DISPLAY',
    `DESCRIPTION:${textoIcs(p.value.titulo)}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR'
  ]
  const blob = new Blob([`${linhas.map(dobrar).join('\r\n')}\r\n`], { type: 'text/calendar;charset=utf-8' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `palestra-${p.value.codigo}.ics`
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}

const classeBotao = 'inline-flex h-14 w-full items-center justify-center gap-2.5 rounded-2xl px-5 text-[17px] font-normal transition-[filter,transform,background-color,border-color] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[color:var(--cor-suave)] motion-safe:active:scale-[0.98] disabled:cursor-wait disabled:opacity-70'
const classePrincipal = `${classeBotao} bg-[color:var(--cor-forte)] bg-[image:var(--degrade)] text-white hover:brightness-110`
const classeSecundario = `${classeBotao} border border-slate-300 bg-white text-slate-800 hover:border-slate-400 hover:bg-slate-50`
</script>

<template>
  <div ref="raiz" class="cartao-site rounded-[28px] px-5 pb-8 pt-9 sm:px-10 sm:pb-10">
    <div class="text-center">
      <span
        class="mx-auto flex h-16 w-16 items-center justify-center rounded-full"
        :class="novo ? 'bg-emerald-50 text-emerald-600' : 'bg-[color:var(--cor-fundo)] text-[color:var(--cor-forte)]'"
        aria-hidden="true"
      >
        <i class="fa-solid text-2xl" :class="novo ? 'fa-circle-check' : 'fa-ticket'" />
      </span>
      <h1 class="mt-5 text-[26px] font-semibold leading-tight tracking-tight text-slate-950 sm:text-[30px]">
        {{ novo ? 'Inscrição confirmada!' : 'Seu ingresso' }}
      </h1>
      <p class="mx-auto mt-2.5 max-w-md text-[17px] leading-relaxed text-slate-600">
        <template v-if="novo">{{ primeiroNome ? `Pronto, ${primeiroNome}! ` : 'Pronto! ' }}Sua vaga está garantida. </template>
        Baixe o ingresso e mostre o QR Code na entrada.
      </p>
    </div>

    <p
      v-if="presenca"
      class="mx-auto mt-5 flex w-fit items-center gap-2 rounded-full bg-emerald-50 px-4 py-2 text-[15px] text-emerald-800 ring-1 ring-inset ring-emerald-600/20"
    >
      <i class="fa-solid fa-circle-check" aria-hidden="true" />
      Entrada registrada em {{ presenca }}
    </p>
    <p
      v-else-if="jaAconteceu"
      class="mx-auto mt-5 flex w-fit items-center gap-2 rounded-full bg-slate-100 px-4 py-2 text-[15px] text-slate-700"
    >
      <i class="fa-regular fa-clock" aria-hidden="true" />
      Esta palestra já aconteceu.
    </p>

    <!-- Grupo da palestra: uma linha só (ícone, texto curto e o botão), logo
         depois da inscrição e antes do ingresso, sem empurrar a imagem para baixo -->
    <section
      v-if="grupo"
      class="mx-auto mt-6 flex max-w-md items-center gap-3 rounded-2xl bg-emerald-50 py-2.5 pl-3 pr-2.5 text-left ring-1 ring-inset ring-emerald-600/20"
      aria-labelledby="titulo-grupo"
    >
      <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-emerald-700 ring-1 ring-emerald-600/15" aria-hidden="true">
        <i class="text-[19px]" :class="grupo.icone" />
      </span>
      <div class="min-w-0 flex-1">
        <h2 id="titulo-grupo" class="text-[15px] font-medium leading-snug text-slate-950">
          {{ novo ? 'Entre no grupo da palestra' : 'Grupo da palestra' }}
        </h2>
        <p class="text-[13px] leading-snug text-slate-600">Os avisos chegam por lá.</p>
      </div>
      <a
        :href="grupo.url"
        target="_blank"
        rel="noopener"
        class="inline-flex h-11 shrink-0 items-center gap-2 rounded-xl bg-emerald-700 px-4 text-[15px] font-normal text-white shadow-[0_8px_18px_-10px_rgb(4_120_87/0.7)] transition-[background-color,transform] hover:bg-emerald-800 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-500/30 motion-safe:active:scale-[0.97]"
      >
        Entrar
        <i class="fa-solid fa-arrow-right text-[12px]" aria-hidden="true" />
        <span class="sr-only">{{ grupo.app ? ` no grupo do ${grupo.app}` : ' no grupo' }} (abre em outra aba)</span>
      </a>
    </section>

    <!-- A imagem do ingresso -->
    <div class="mx-auto mt-7 w-full max-w-[340px]">
      <img
        v-if="urlImagem"
        :src="urlImagem"
        :alt="textoAlternativo"
        width="1080"
        class="block h-auto w-full rounded-2xl shadow-[0_18px_40px_-18px_rgb(15_23_42/0.35)] ring-1 ring-slate-900/5"
      >
      <div
        v-else-if="gerando"
        class="flex aspect-[1080/1720] w-full flex-col items-center justify-center gap-3 rounded-2xl bg-slate-100 text-[15px] text-slate-500 motion-safe:animate-pulse"
        role="status"
      >
        <span class="h-6 w-6 animate-spin rounded-full border-2 border-slate-400 border-t-transparent" aria-hidden="true" />
        Gerando o ingresso...
      </div>
      <!-- Sem a imagem (navegador antigo): o código basta na entrada -->
      <div v-else class="rounded-2xl border border-slate-200 bg-white px-5 py-7 text-center">
        <p class="text-[13px] uppercase tracking-[0.18em] text-slate-500">Código do ingresso</p>
        <p class="mt-2 font-mono text-[34px] tracking-[0.2em] text-slate-950">{{ codigoSeparado }}</p>
        <p class="mt-3 text-[15px] leading-snug text-slate-600">{{ ingresso.nome }} · {{ p.titulo }}</p>
        <p class="mt-1 text-[15px] text-slate-600">{{ dia }}, {{ horario }}</p>
        <p class="mt-3 text-[14px] text-slate-500">Mostre este código na entrada.</p>
      </div>
    </div>

    <!-- Ações -->
    <div class="mx-auto mt-7 grid max-w-md gap-2.5">
      <a
        v-if="urlImagem"
        :href="urlImagem"
        :download="nomeArquivo"
        :class="classePrincipal"
      >
        <i class="fa-solid fa-download text-[16px]" aria-hidden="true" />
        Baixar ingresso
      </a>
      <button
        v-if="podeCompartilhar"
        type="button"
        :class="classeSecundario"
        :disabled="compartilhando"
        @click="compartilhar"
      >
        <i class="fa-solid fa-share-nodes text-[16px]" aria-hidden="true" />
        Compartilhar ingresso
      </button>
      <button v-if="!jaAconteceu" type="button" :class="classeSecundario" @click="baixarAgenda">
        <i class="fa-regular fa-calendar-plus text-[16px]" aria-hidden="true" />
        Adicionar à agenda
      </button>
      <a
        v-if="p.link_mapa"
        :href="p.link_mapa"
        target="_blank"
        rel="noopener"
        :class="classeSecundario"
      >
        <i class="fa-solid fa-map-location-dot text-[16px]" aria-hidden="true" />
        Abrir no mapa
      </a>
      <a
        v-if="linkConversa"
        :href="linkConversa"
        target="_blank"
        rel="noopener"
        :class="classeSecundario"
      >
        <i class="fa-brands fa-whatsapp text-[18px] text-[#128c7e]" aria-hidden="true" />
        Falar com a equipe
      </a>
    </div>

    <!-- Palestra paga: o pagamento e o comprovante -->
    <section
      v-if="pagamento"
      class="mx-auto mt-6 max-w-md rounded-2xl border border-slate-200 bg-white/80 p-4 sm:p-5"
      aria-labelledby="titulo-pagamento"
    >
      <div class="flex items-start gap-3">
        <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/15" aria-hidden="true">
          <i class="fa-solid fa-receipt text-[16px]" />
        </span>
        <div class="min-w-0">
          <h2 id="titulo-pagamento" class="text-[16px] font-medium leading-snug text-slate-950">Pagamento confirmado</h2>
          <p class="mt-0.5 text-[15px] leading-snug text-slate-600">{{ textoPagamento }}</p>
        </div>
      </div>
      <button
        type="button"
        class="mt-4"
        :class="classeSecundario"
        :disabled="gerandoComprovante"
        :aria-busy="gerandoComprovante || undefined"
        @click="baixarComprovante"
      >
        <span v-if="gerandoComprovante" class="h-5 w-5 shrink-0 animate-spin rounded-full border-2 border-slate-400 border-t-transparent" aria-hidden="true" />
        <i v-else class="fa-solid fa-file-invoice text-[16px] text-emerald-700" aria-hidden="true" />
        {{ gerandoComprovante ? 'Gerando...' : 'Baixar comprovante de pagamento' }}
      </button>
      <p v-if="erroComprovante" class="mt-2 text-[14px] text-red-700" role="alert">{{ erroComprovante }}</p>
    </section>

    <p class="mx-auto mt-5 max-w-md text-center text-[14px] leading-relaxed text-slate-500">
      <template v-if="urlImagem">No celular, também dá para tocar e segurar a imagem para salvar. </template>
      <template v-if="!jaAconteceu">
        Usa o Google Agenda?
        <a
          :href="linkGoogleAgenda"
          target="_blank"
          rel="noopener"
          class="rounded text-[color:var(--cor-forte)] underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--cor-suave)]"
        >Adicionar por lá</a>.
      </template>
    </p>

    <slot />
  </div>
</template>
