// Comprovante de inscrição (imagem PNG), desenhado no navegador na tela de
// parabéns da matrícula (<InscricaoComprovante />) e no ingresso da palestra
// paga (com os textos de `textos`). Leva só o que a tela já mostra: nome,
// curso, turma, local, forma de pagamento, valor e o número da inscrição.
// Nada de CPF, endereço da pessoa ou dados do cartão.

export interface DadosComprovante {
  nome: string
  curso: string | null
  /** Dados da turma cadastrados no curso (início, dias, horário...). */
  turma: { rotulo: string, texto: string }[]
  local: string
  /** "Pix", "Cartão em 3x"... */
  pagamento: string
  valor: number | null
  /** Número curto da inscrição (veja numeroDaInscricao). */
  numero: string
  emitidoEm: Date
  /** WhatsApp da equipe, já formatado: "(11) 91234-5678". */
  whatsappEquipe: string | null
  /** Endereço do site, no rodapé. */
  site: string
  /** Textos no lugar dos da matrícula (palestra paga). */
  textos?: {
    /** Selo verde (padrão: "Matrícula confirmada · pagamento aprovado"). */
    selo?: string
    /** Rótulo do nome (padrão: "Aluno(a)"). */
    pessoa?: string
    /** Rótulo do curso (padrão: "Curso"). */
    item?: string
    /** Rótulo do número (padrão: "Nº da inscrição"). */
    numero?: string
    /** Texto do "Próximo passo" (padrão: enviar para a equipe). */
    proximoPasso?: string
  }
}

/** Número curto da inscrição: os 8 primeiros caracteres do id, em maiúsculas. */
export function numeroDaInscricao(id: string): string {
  return id.replace(/-/g, '').slice(0, 8).toUpperCase()
}

const LARGURA = 1080
const MARGEM = 56
const RECUO = 64
/** Espaço abaixo do cartão, com o endereço do site. */
const RODAPE = 110
const FONTE = '"Inter Variable", Inter, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif'
const LOGO = { src: '/marca/logo.png', proporcao: 720 / 252 }

const fonte = (peso: number, tamanho: number) => `${peso} ${tamanho}px ${FONTE}`

const EMITIDO = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
  timeZone: 'America/Sao_Paulo'
})

function carregarImagem(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = src
  })
}

/** Quebra o texto em linhas que cabem na largura (com a fonte já definida no ctx). */
function quebrar(ctx: CanvasRenderingContext2D, texto: string, largura: number): string[] {
  const linhas: string[] = []
  let atual = ''
  for (const palavra of texto.split(/\s+/).filter(Boolean)) {
    const teste = atual ? `${atual} ${palavra}` : palavra
    if (!atual || ctx.measureText(teste).width <= largura) atual = teste
    else {
      linhas.push(atual)
      atual = palavra
    }
  }
  if (atual) linhas.push(atual)
  return linhas.length ? linhas : ['—']
}

function caminhoArredondado(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

type Item = { rotulo: string, texto: string, metade?: boolean, destaque?: boolean }

/**
 * Desenha o comprovante e devolve a altura usada. Roda duas vezes: a primeira
 * só mede (a altura depende do tamanho dos textos), a segunda desenha no
 * tamanho certo.
 */
function desenhar(ctx: CanvasRenderingContext2D, d: DadosComprovante, logo: HTMLImageElement | null, altura: number): number {
  const xCartao = MARGEM
  const largCartao = LARGURA - MARGEM * 2
  const x0 = xCartao + RECUO
  const larg = largCartao - RECUO * 2
  const centro = LARGURA / 2

  // Fundo lilás e o cartão branco.
  const fundo = ctx.createLinearGradient(0, 0, LARGURA, altura)
  fundo.addColorStop(0, '#f5f3ff')
  fundo.addColorStop(1, '#fdf2f8')
  ctx.fillStyle = fundo
  ctx.fillRect(0, 0, LARGURA, altura)

  const altCartao = altura - MARGEM - RODAPE
  ctx.save()
  ctx.shadowColor = 'rgba(76, 29, 149, 0.14)'
  ctx.shadowBlur = 48
  ctx.shadowOffsetY = 16
  caminhoArredondado(ctx, xCartao, MARGEM, largCartao, altCartao, 36)
  ctx.fillStyle = '#ffffff'
  ctx.fill()
  ctx.restore()

  // Faixa em degradê no alto do cartão.
  ctx.save()
  caminhoArredondado(ctx, xCartao, MARGEM, largCartao, altCartao, 36)
  ctx.clip()
  const faixa = ctx.createLinearGradient(xCartao, 0, xCartao + largCartao, 0)
  faixa.addColorStop(0, '#6d28d9')
  faixa.addColorStop(0.55, '#c026d3')
  faixa.addColorStop(1, '#ec4899')
  ctx.fillStyle = faixa
  ctx.fillRect(xCartao, MARGEM, largCartao, 14)
  ctx.restore()

  let y = MARGEM + 14 + 56

  // Logo (ou o nome, se a imagem não carregar).
  if (logo) {
    const h = 108
    const w = h * LOGO.proporcao
    ctx.drawImage(logo, centro - w / 2, y, w, h)
    y += h + 40
  } else {
    ctx.font = fonte(700, 48)
    ctx.fillStyle = '#4c1d95'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'top'
    ctx.fillText('Agzap Academy', centro, y)
    y += 48 + 40
  }

  // Título.
  ctx.textAlign = 'center'
  ctx.textBaseline = 'top'
  ctx.font = fonte(600, 50)
  ctx.fillStyle = '#0f172a'
  ctx.fillText('Comprovante de inscrição', centro, y)
  y += 50 + 24

  // Selo verde: matrícula confirmada.
  const selo = d.textos?.selo ?? 'Matrícula confirmada · pagamento aprovado'
  ctx.font = fonte(500, 26)
  const largSelo = ctx.measureText(selo).width + 28 + 32 + 12 + 28
  const xSelo = centro - largSelo / 2
  caminhoArredondado(ctx, xSelo, y, largSelo, 60, 30)
  ctx.fillStyle = '#ecfdf5'
  ctx.fill()
  ctx.strokeStyle = '#a7f3d0'
  ctx.lineWidth = 2
  ctx.stroke()
  const cxCheck = xSelo + 28 + 16
  const cyCheck = y + 30
  ctx.beginPath()
  ctx.arc(cxCheck, cyCheck, 16, 0, Math.PI * 2)
  ctx.fillStyle = '#10b981'
  ctx.fill()
  ctx.beginPath()
  ctx.moveTo(cxCheck - 7, cyCheck)
  ctx.lineTo(cxCheck - 2, cyCheck + 5)
  ctx.lineTo(cxCheck + 7, cyCheck - 5)
  ctx.strokeStyle = '#ffffff'
  ctx.lineWidth = 3.5
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.stroke()
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#047857'
  ctx.fillText(selo, cxCheck + 16 + 12, cyCheck + 1)
  y += 60 + 48

  // Linha tracejada.
  ctx.save()
  ctx.setLineDash([10, 10])
  ctx.strokeStyle = '#e2e8f0'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(x0, y)
  ctx.lineTo(x0 + larg, y)
  ctx.stroke()
  ctx.restore()
  y += 44

  // Dados: itens inteiros e, lado a lado, os curtos.
  const itens: Item[] = [
    { rotulo: d.textos?.pessoa ?? 'Aluno(a)', texto: d.nome },
    { rotulo: d.textos?.item ?? 'Curso', texto: d.curso || '—' },
    ...d.turma.map(t => ({ ...t, metade: true })),
    { rotulo: 'Local', texto: d.local },
    { rotulo: 'Pagamento', texto: d.pagamento, metade: true },
    { rotulo: 'Valor pago', texto: formatarMoeda(d.valor), metade: true, destaque: true },
    { rotulo: d.textos?.numero ?? 'Nº da inscrição', texto: d.numero, metade: true },
    { rotulo: 'Emitido em', texto: EMITIDO.format(d.emitidoEm).replace(',', ' às'), metade: true }
  ]
  const vao = 40
  const largMetade = (larg - vao) / 2
  ctx.textAlign = 'left'
  ctx.textBaseline = 'top'

  const alturaItem = (item: Item, largura: number) => {
    ctx.font = fonte(item.destaque ? 600 : 500, item.destaque ? 36 : 32)
    return 26 + 10 + quebrar(ctx, item.texto, largura).length * (item.destaque ? 46 : 42)
  }
  const pintarItem = (item: Item, x: number, yi: number, largura: number) => {
    ctx.font = fonte(500, 24)
    ctx.fillStyle = '#64748b'
    ctx.fillText(item.rotulo.toUpperCase(), x, yi)
    ctx.font = fonte(item.destaque ? 600 : 500, item.destaque ? 36 : 32)
    ctx.fillStyle = item.destaque ? '#6d28d9' : '#0f172a'
    quebrar(ctx, item.texto, largura).forEach((linha, i) => ctx.fillText(linha, x, yi + 36 + i * (item.destaque ? 46 : 42)))
  }

  for (let i = 0; i < itens.length; i++) {
    const item = itens[i]!
    const par = itens[i + 1]
    if (item.metade && par?.metade) {
      pintarItem(item, x0, y, largMetade)
      pintarItem(par, x0 + largMetade + vao, y, largMetade)
      y += Math.max(alturaItem(item, largMetade), alturaItem(par, largMetade)) + 32
      i++
    } else {
      pintarItem(item, x0, y, larg)
      y += alturaItem(item, larg) + 32
    }
  }

  // Próximo passo.
  y += 8
  const titulo = 'Próximo passo'
  const texto = d.textos?.proximoPasso ?? (d.whatsappEquipe
    ? `Envie este comprovante para a nossa equipe no WhatsApp ${d.whatsappEquipe}. Com ele, damos andamento ao seu contrato.`
    : 'Guarde este comprovante. A nossa equipe vai falar com você para dar andamento ao seu contrato.')
  ctx.font = fonte(400, 28)
  const linhas = quebrar(ctx, texto, larg - 64)
  const altCaixa = 32 + 30 + 14 + linhas.length * 40 + 28
  caminhoArredondado(ctx, x0, y, larg, altCaixa, 24)
  ctx.fillStyle = '#f5f3ff'
  ctx.fill()
  ctx.strokeStyle = '#ddd6fe'
  ctx.lineWidth = 2
  ctx.stroke()
  ctx.font = fonte(600, 26)
  ctx.fillStyle = '#6d28d9'
  ctx.fillText(titulo.toUpperCase(), x0 + 32, y + 32)
  ctx.font = fonte(400, 28)
  ctx.fillStyle = '#334155'
  linhas.forEach((linha, i) => ctx.fillText(linha, x0 + 32, y + 32 + 30 + 14 + i * 40))
  y += altCaixa + 56

  // Rodapé, fora do cartão (o cartão vai de MARGEM até aqui; veja altCartao).
  const fimCartao = y
  ctx.textAlign = 'center'
  ctx.font = fonte(500, 24)
  ctx.fillStyle = '#7c3aed'
  ctx.fillText(d.site, centro, fimCartao + 36)

  return fimCartao + RODAPE
}

/** Gera o comprovante como PNG. */
export async function gerarComprovante(dados: DadosComprovante): Promise<Blob> {
  try {
    await Promise.all([
      document.fonts?.load(fonte(400, 28)),
      document.fonts?.load(fonte(500, 32)),
      document.fonts?.load(fonte(600, 50))
    ])
  } catch { /* segue com a fonte do sistema */ }
  const logo = await carregarImagem(LOGO.src)

  // 1ª passada: mede a altura.
  const rascunho = document.createElement('canvas')
  rascunho.width = LARGURA
  rascunho.height = 3200
  const ctxRascunho = rascunho.getContext('2d')
  if (!ctxRascunho) throw new Error('Canvas indisponível')
  const altura = Math.ceil(desenhar(ctxRascunho, dados, logo, 3200))

  // 2ª passada: desenha no tamanho certo.
  const canvas = document.createElement('canvas')
  canvas.width = LARGURA
  canvas.height = altura
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas indisponível')
  desenhar(ctx, dados, logo, altura)

  return await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(b => (b ? resolve(b) : reject(new Error('Falha ao gerar a imagem'))), 'image/png')
  })
}
