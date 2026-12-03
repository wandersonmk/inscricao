// Exportar do painel: o mesmo relatório sai em PDF (bonito, com o logo, os
// números e a tabela), PDF para imprimir, planilha do Excel (.xlsx) ou CSV.
// O PDF usa jsPDF + autotable, que só carregam quando alguém exporta.
// Também monta a "ficha" em PDF de um registro só (ex.: uma resposta de
// formulário: perguntas e respostas). Usado pelo <PainelExportar>.
import type { jsPDF } from 'jspdf'
import type { ValorPlanilha } from './planilhaExcel'
import { montarPlanilhaExcel } from './planilhaExcel'

export type TipoExportacao = 'pdf' | 'imprimir' | 'excel' | 'csv'

export interface NumeroRelatorio {
  rotulo: string
  valor: string
  detalhe?: string
}

export interface Relatorio {
  /** Nome do arquivo, sem extensão (ex.: "palestra-ia-2026-12-02"). */
  arquivo: string
  /** Título do PDF (ex.: "Inscritos da palestra"). */
  titulo: string
  subtitulo?: string
  /** Linhas curtas embaixo do título (data, local, período...). */
  detalhes?: string[]
  /** Números em destaque no topo do PDF. */
  numeros?: NumeroRelatorio[]
  /** Linha acima da tabela (ex.: filtros aplicados). */
  nota?: string
  colunas: string[]
  linhas: ValorPlanilha[][]
  /** Largura de cada coluna no PDF, em proporção (ex.: [3, 2, 1]). */
  pesos?: number[]
  /** PDF deitado (para muitas colunas). */
  paisagem?: boolean
  /** Nome da aba na planilha do Excel. */
  aba?: string
}

export interface SecaoFicha {
  titulo: string
  /** Pares pergunta/resposta (sem rótulo: o texto ocupa a linha toda). */
  itens: { rotulo?: string, valor: string }[]
}

export interface Ficha {
  arquivo: string
  titulo: string
  subtitulo?: string
  detalhes?: string[]
  secoes: SecaoFicha[]
}

// ---- Arquivo --------------------------------------------------------------------------
/** Baixa um arquivo gerado no navegador. */
export function salvarArquivoGerado(blob: Blob, nome: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = nome
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}

/**
 * Abre a aba da impressão já no clique (depois de esperar o PDF, o navegador
 * bloquearia a janela nova). Mostra "Preparando..." até o PDF chegar.
 */
export function abrirJanelaDeImpressao(): Window | null {
  const janela = window.open('', '_blank')
  if (janela) {
    try {
      janela.document.title = 'Preparando o PDF...'
      janela.document.body.innerHTML = '<p style="font:16px system-ui,sans-serif;color:#475569;padding:32px">Preparando o PDF para imprimir...</p>'
    } catch { /* aba sem acesso: segue */ }
  }
  return janela
}

// ---- CSV ---------------------------------------------------------------------------------
/** Texto seguro para o Excel: o que começa com = + - @ não vira fórmula. */
function celulaCsv(valor: ValorPlanilha): string {
  const texto = valor === null || valor === undefined ? '' : String(valor)
  const seguro = /^[=+\-@\t\r]/.test(texto) ? `'${texto}` : texto
  return `"${seguro.replace(/"/g, '""')}"`
}

function csvDoRelatorio(r: Relatorio): Blob {
  const csv = [r.colunas, ...r.linhas].map(l => l.map(celulaCsv).join(';')).join('\r\n')
  return new Blob([`﻿${csv}`], { type: 'text/csv;charset=utf-8' })
}

// ---- PDF ----------------------------------------------------------------------------------
type Cor = [number, number, number]
const ROXO_ESCURO: Cor = [46, 16, 101]
const ROXO: Cor = [109, 40, 217]
const ROXO_CLARO: Cor = [245, 243, 255]
const ROXO_BORDA: Cor = [221, 214, 254]
const ESCURO: Cor = [15, 23, 42]
const TEXTO: Cor = [30, 41, 59]
const CINZA: Cor = [100, 116, 139]
const LINHA: Cor = [226, 232, 240]
const MARGEM = 14

/** A fonte padrão do PDF só tem o alfabeto latino: aspas curvas, travessão e emojis viram o equivalente simples. */
function paraPdf(valor: ValorPlanilha): string {
  if (valor === null || valor === undefined) return ''
  return String(valor)
    .replace(/[“”„‟″]/g, '"')
    .replace(/[‘’‚′]/g, '\'')
    .replace(/[–—]/g, '-')
    .replace(/…/g, '...')
    .replace(/[•●▪]/g, '·')
    .replace(/[   ]/g, ' ')
    .replace(/[^\n\r\t\x20-\x7E¡-ÿ]/g, '')
}

let logoPromessa: Promise<{ dados: string, largura: number, altura: number } | null> | null = null
/** Logo da escola (PNG) para o cabeçalho; sem ele, o nome em texto. */
function carregarLogo() {
  logoPromessa ??= (async () => {
    try {
      const resposta = await fetch('/marca/logo.png')
      if (!resposta.ok) return null
      const blob = await resposta.blob()
      const dados = await new Promise<string>((resolver, rejeitar) => {
        const leitor = new FileReader()
        leitor.onload = () => resolver(String(leitor.result))
        leitor.onerror = () => rejeitar(leitor.error)
        leitor.readAsDataURL(blob)
      })
      const img = new Image()
      img.src = dados
      await img.decode()
      return { dados, largura: img.naturalWidth, altura: img.naturalHeight }
    } catch {
      return null
    }
  })()
  return logoPromessa
}

async function carregarPdf() {
  const [{ jsPDF }, { autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')])
  return { jsPDF, autoTable }
}

/** "Gerado em 02/12/2026 às 14:32". */
function geradoEm(): string {
  const [dia, hora] = formatarDataHora(new Date().toISOString()).split(', ')
  return `Gerado em ${dia}${hora ? ` às ${hora}` : ''}`
}

/** Cabeçalho da 1ª página: logo, data, título, subtítulo e detalhes. Devolve onde continuar. */
async function desenharCabecalho(doc: jsPDF, titulo: string, subtitulo?: string, detalhes?: string[]): Promise<number> {
  const largura = doc.internal.pageSize.getWidth()
  const logo = await carregarLogo()
  let y = 12
  if (logo) {
    const alto = 10
    doc.addImage(logo.dados, 'PNG', MARGEM, y, (logo.largura / Math.max(1, logo.altura)) * alto, alto)
    y += alto
  } else {
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(13)
    doc.setTextColor(...ROXO)
    doc.text('Agzap Academy', MARGEM, y + 7)
    y += 10
  }
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8)
  doc.setTextColor(...CINZA)
  doc.text(geradoEm(), largura - MARGEM, 17, { align: 'right' })

  y += 9
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(17)
  doc.setTextColor(...ESCURO)
  const linhasTitulo = doc.splitTextToSize(paraPdf(titulo), largura - 2 * MARGEM) as string[]
  doc.text(linhasTitulo, MARGEM, y)
  y += linhasTitulo.length * 7

  if (subtitulo) {
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(11)
    doc.setTextColor(...ROXO)
    const linhas = doc.splitTextToSize(paraPdf(subtitulo), largura - 2 * MARGEM) as string[]
    doc.text(linhas, MARGEM, y)
    y += linhas.length * 5
  }
  if (detalhes?.length) {
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(9)
    doc.setTextColor(71, 85, 105)
    y += 1
    for (const d of detalhes.filter(Boolean)) {
      const linhas = doc.splitTextToSize(paraPdf(d), largura - 2 * MARGEM) as string[]
      doc.text(linhas, MARGEM, y)
      y += linhas.length * 4.4
    }
  }
  y += 2
  doc.setDrawColor(...ROXO_BORDA)
  doc.setLineWidth(0.4)
  doc.line(MARGEM, y, largura - MARGEM, y)
  return y + 6
}

/** Números em destaque, em caixas lado a lado (até 6 por linha). */
function desenharNumeros(doc: jsPDF, numeros: NumeroRelatorio[], y: number): number {
  if (!numeros.length) return y
  const largura = doc.internal.pageSize.getWidth()
  const porLinha = Math.min(numeros.length, 6)
  const espaco = 3
  const w = (largura - 2 * MARGEM - espaco * (porLinha - 1)) / porLinha
  const h = numeros.some(n => n.detalhe) ? 19 : 16
  numeros.forEach((n, i) => {
    const x = MARGEM + (i % porLinha) * (w + espaco)
    const topo = y + Math.floor(i / porLinha) * (h + espaco)
    doc.setFillColor(...ROXO_CLARO)
    doc.setDrawColor(...ROXO_BORDA)
    doc.setLineWidth(0.3)
    doc.roundedRect(x, topo, w, h, 2.5, 2.5, 'FD')
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7.5)
    doc.setTextColor(...CINZA)
    doc.text(paraPdf(n.rotulo), x + 3.5, topo + 5.2, { maxWidth: w - 7 })
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(14)
    doc.setTextColor(76, 29, 149)
    doc.text(paraPdf(n.valor), x + 3.5, topo + 12)
    if (n.detalhe) {
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(7)
      doc.setTextColor(...CINZA)
      doc.text(paraPdf(n.detalhe), x + 3.5, topo + 16.2, { maxWidth: w - 7 })
    }
  })
  return y + Math.ceil(numeros.length / porLinha) * (h + espaco) + 3
}

/** Rodapé de todas as páginas e o cabeçalho curto da 2ª em diante. */
function desenharRodapes(doc: jsPDF, titulo: string) {
  const total = doc.getNumberOfPages()
  const largura = doc.internal.pageSize.getWidth()
  const altura = doc.internal.pageSize.getHeight()
  for (let p = 1; p <= total; p++) {
    doc.setPage(p)
    doc.setDrawColor(...LINHA)
    doc.setLineWidth(0.3)
    doc.line(MARGEM, altura - 11, largura - MARGEM, altura - 11)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7.5)
    doc.setTextColor(...CINZA)
    doc.text(paraPdf(`Agzap Academy · ${titulo}`).slice(0, 110), MARGEM, altura - 6.5)
    doc.text(`Página ${p} de ${total}`, largura - MARGEM, altura - 6.5, { align: 'right' })
    if (p > 1) {
      doc.setFontSize(7.5)
      doc.text(paraPdf(titulo).slice(0, 120), MARGEM, 9)
      doc.line(MARGEM, 11, largura - MARGEM, 11)
    }
  }
}

/** O PDF do relatório (jsPDF), sem baixar. */
export async function montarPdfDoRelatorio(r: Relatorio): Promise<jsPDF> {
  const { jsPDF, autoTable } = await carregarPdf()
  const doc = new jsPDF({ orientation: r.paisagem ? 'landscape' : 'portrait', unit: 'mm', format: 'a4' })
  doc.setProperties({ title: paraPdf(r.subtitulo ? `${r.titulo} · ${r.subtitulo}` : r.titulo), creator: 'Agzap Academy' })
  let y = await desenharCabecalho(doc, r.titulo, r.subtitulo, r.detalhes)
  y = desenharNumeros(doc, r.numeros ?? [], y)

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8.5)
  doc.setTextColor(...CINZA)
  const nota = [r.nota, `${r.linhas.length} ${r.linhas.length === 1 ? 'registro' : 'registros'}`].filter(Boolean).join(' · ')
  doc.text(paraPdf(nota), MARGEM, y)
  y += 3

  const util = doc.internal.pageSize.getWidth() - 2 * MARGEM
  const soma = r.pesos?.reduce((s, p) => s + p, 0) ?? 0
  const columnStyles: Record<number, { cellWidth: number }> = {}
  if (r.pesos && soma > 0) r.pesos.forEach((p, i) => { columnStyles[i] = { cellWidth: (util * p) / soma } })

  autoTable(doc, {
    head: [r.colunas.map(paraPdf)],
    body: r.linhas.length
      ? r.linhas.map(l => r.colunas.map((_, i) => paraPdf(l[i])))
      : [[{ content: 'Nenhum registro.', colSpan: r.colunas.length, styles: { halign: 'center', textColor: CINZA } }]],
    startY: y,
    margin: { left: MARGEM, right: MARGEM, top: 16, bottom: 16 },
    // Linha inteira na mesma página (não corta as respostas no meio).
    rowPageBreak: 'avoid',
    theme: 'striped',
    styles: {
      font: 'helvetica',
      fontSize: r.paisagem ? 8 : 8.5,
      cellPadding: { top: 2.2, bottom: 2.2, left: 2.4, right: 2.4 },
      textColor: TEXTO,
      overflow: 'linebreak',
      valign: 'top'
    },
    headStyles: { fillColor: ROXO_ESCURO, textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 8, valign: 'middle' },
    alternateRowStyles: { fillColor: [248, 247, 255] },
    columnStyles
  })
  desenharRodapes(doc, r.subtitulo ? `${r.titulo} · ${r.subtitulo}` : r.titulo)
  return doc
}

/** O PDF da ficha (jsPDF), sem baixar. */
export async function montarPdfDaFicha(f: Ficha): Promise<jsPDF> {
  const { jsPDF, autoTable } = await carregarPdf()
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
  doc.setProperties({ title: paraPdf(f.subtitulo ? `${f.titulo} · ${f.subtitulo}` : f.titulo), creator: 'Agzap Academy' })
  let y = await desenharCabecalho(doc, f.titulo, f.subtitulo, f.detalhes)
  const util = doc.internal.pageSize.getWidth() - 2 * MARGEM
  const altura = doc.internal.pageSize.getHeight()

  for (const secao of f.secoes) {
    if (!secao.itens.length) continue
    if (y > altura - 40) {
      doc.addPage()
      y = 18
    }
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(10.5)
    doc.setTextColor(...ROXO)
    doc.text(paraPdf(secao.titulo), MARGEM, y)
    y += 2.5
    autoTable(doc, {
      body: secao.itens.map(item => (item.rotulo
        ? [paraPdf(item.rotulo), paraPdf(item.valor || '-')]
        : [{ content: paraPdf(item.valor || '-'), colSpan: 2 }])),
      startY: y,
      margin: { left: MARGEM, right: MARGEM, top: 16, bottom: 16 },
      rowPageBreak: 'avoid',
      theme: 'plain',
      styles: {
        font: 'helvetica',
        fontSize: 9.5,
        cellPadding: { top: 2.6, bottom: 2.6, left: 2.4, right: 2.4 },
        textColor: TEXTO,
        overflow: 'linebreak',
        valign: 'top',
        lineColor: LINHA,
        lineWidth: { bottom: 0.25 }
      },
      columnStyles: {
        0: { cellWidth: util * 0.38, textColor: CINZA },
        1: { cellWidth: util * 0.62 }
      }
    })
    y = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y) + 8
  }
  desenharRodapes(doc, f.subtitulo ? `${f.titulo} · ${f.subtitulo}` : f.titulo)
  return doc
}

/** Baixa ou manda imprimir (na aba aberta no clique; sem ela, abre agora ou baixa). */
function entregarPdf(doc: jsPDF, arquivo: string, imprimir: boolean, janela: Window | null) {
  if (!imprimir) {
    doc.save(`${arquivo}.pdf`)
    return
  }
  doc.autoPrint()
  const url = String(doc.output('bloburl'))
  if (janela && !janela.closed) {
    janela.location.href = url
    return
  }
  if (!window.open(url, '_blank')) doc.save(`${arquivo}.pdf`)
}

// ---- Entrada ------------------------------------------------------------------------------
/** Exporta o relatório no formato escolhido. `janela`: aba aberta no clique (imprimir). */
export async function exportarRelatorio(tipo: TipoExportacao, r: Relatorio, janela: Window | null = null) {
  if (tipo === 'excel') {
    salvarArquivoGerado(montarPlanilhaExcel(r.aba ?? r.titulo, r.colunas, r.linhas), `${r.arquivo}.xlsx`)
    return
  }
  if (tipo === 'csv') {
    salvarArquivoGerado(csvDoRelatorio(r), `${r.arquivo}.csv`)
    return
  }
  entregarPdf(await montarPdfDoRelatorio(r), r.arquivo, tipo === 'imprimir', janela)
}

/** Ficha de um registro em PDF (baixar ou imprimir). */
export async function exportarFicha(f: Ficha, imprimir = false, janela: Window | null = null) {
  entregarPdf(await montarPdfDaFicha(f), f.arquivo, imprimir, janela)
}

/** "Maria da Silva" -> "maria-da-silva" (para nome de arquivo). */
export function nomeDeArquivo(texto: string, max = 40): string {
  return texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, max).replace(/-+$/, '') || 'relatorio'
}
