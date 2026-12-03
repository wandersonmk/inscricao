// Lê uma planilha no navegador, sem biblioteca de planilha: o .xlsx é um zip
// (fflate) com XML (DOMParser); o .csv é texto com ; ou , (o Excel em
// português salva com ;). Devolve as linhas como texto, na ordem da planilha.
// Também acha as colunas pelo cabeçalho (nome, WhatsApp, e-mail...) e tira o
// WhatsApp de uma célula (Prospecção).
import { unzipSync } from 'fflate'

/** Maior arquivo aceito (10 MB). */
export const MAX_BYTES_PLANILHA = 10 * 1024 * 1024

export interface Planilha {
  /** Linhas com pelo menos uma célula preenchida (a primeira costuma ser o cabeçalho). */
  linhas: string[][]
  /** Quantas colunas a linha mais larga tem. */
  colunas: number
}

/** Erro com texto pronto para a tela. */
export class ErroPlanilha extends Error {}

export async function lerPlanilha(arquivo: File): Promise<Planilha> {
  if (arquivo.size > MAX_BYTES_PLANILHA) throw new ErroPlanilha('O arquivo passa de 10 MB. Divida a lista em partes.')
  const nome = arquivo.name.toLowerCase()
  const bytes = new Uint8Array(await arquivo.arrayBuffer())
  let linhas: string[][]
  if (nome.endsWith('.xlsx') || nome.endsWith('.xlsm') || ehZip(bytes)) linhas = lerXlsx(bytes)
  else if (nome.endsWith('.csv') || nome.endsWith('.txt')) linhas = lerCsv(decodificarTexto(bytes))
  else if (nome.endsWith('.xls')) throw new ErroPlanilha('Esse é o formato antigo do Excel (.xls). No Excel, use “Salvar como” › Pasta de Trabalho do Excel (.xlsx) e envie de novo.')
  else throw new ErroPlanilha('Envie uma planilha do Excel (.xlsx) ou um arquivo .csv.')

  const preenchidas = linhas
    .map(l => l.map(c => c.replace(/\s+/g, ' ').trim()))
    .filter(l => l.some(c => c))
  return { linhas: preenchidas, colunas: Math.max(0, ...preenchidas.map(l => l.length)) }
}

function ehZip(bytes: Uint8Array): boolean {
  return bytes[0] === 0x50 && bytes[1] === 0x4b
}

// ---- .xlsx ----------------------------------------------------------------------------
function lerXlsx(bytes: Uint8Array): string[][] {
  let arquivos: Record<string, Uint8Array>
  try {
    arquivos = unzipSync(bytes, {
      filter: f => f.name === 'xl/workbook.xml' || f.name === 'xl/_rels/workbook.xml.rels'
        || f.name === 'xl/sharedStrings.xml' || /^xl\/worksheets\/[^/]+\.xml$/.test(f.name)
    })
  } catch {
    throw new ErroPlanilha('Não consegui abrir a planilha. Confira se o arquivo é um .xlsx que abre no Excel.')
  }
  const texto = (caminho: string) => (arquivos[caminho] ? new TextDecoder('utf-8').decode(arquivos[caminho]) : null)
  const xml = (conteudo: string) => new DOMParser().parseFromString(conteudo, 'application/xml')
  const tags = (raiz: Document | Element, nome: string) => Array.from(raiz.getElementsByTagNameNS('*', nome))

  // Textos compartilhados (células do tipo "s"): junta os pedaços de texto
  // rico e ignora a guia de pronúncia (rPh).
  const compartilhados: string[] = []
  const sst = texto('xl/sharedStrings.xml')
  if (sst) {
    for (const si of tags(xml(sst), 'si')) {
      compartilhados.push(tags(si, 't').filter(t => (t.parentElement?.localName ?? '') !== 'rPh').map(t => t.textContent ?? '').join(''))
    }
  }

  const caminho = primeiraAba(texto('xl/workbook.xml'), texto('xl/_rels/workbook.xml.rels'), Object.keys(arquivos))
  const conteudo = caminho ? texto(caminho) : null
  if (!conteudo) throw new ErroPlanilha('A planilha está vazia ou não tem nenhuma aba.')

  // As linhas vêm em ordem no XML; linha vazia (só formatação) sai depois.
  const linhas: string[][] = []
  for (const row of tags(xml(conteudo), 'row')) {
    const celulas = tags(row, 'c')
    if (!celulas.length) continue
    const linha: string[] = []
    let proxima = 0
    for (const c of celulas) {
      const ref = c.getAttribute('r')
      const indice = ref ? indiceDaColuna(ref) : proxima
      proxima = indice + 1
      if (indice < 200) linha[indice] = valorDaCelula(c, compartilhados, tags)
    }
    linhas.push(Array.from(linha, v => v ?? ''))
  }
  return linhas
}

/** Caminho da primeira aba (pela ordem do workbook.xml), com plano B: a primeira sheetN.xml. */
function primeiraAba(workbook: string | null, rels: string | null, caminhos: string[]): string | null {
  try {
    if (workbook && rels) {
      const parser = new DOMParser()
      const sheet = parser.parseFromString(workbook, 'application/xml').getElementsByTagNameNS('*', 'sheet')[0]
      // r:id (namespace de relationships); o prefixo pode ter outro nome.
      const rid = sheet ? Array.from(sheet.attributes).find(a => a.localName === 'id' || /:id$/.test(a.name))?.value : null
      const rel = rid ? Array.from(parser.parseFromString(rels, 'application/xml').getElementsByTagNameNS('*', 'Relationship')).find(r => r.getAttribute('Id') === rid) : null
      const alvo = rel?.getAttribute('Target')
      if (alvo) {
        const caminho = alvo.startsWith('/') ? alvo.slice(1) : `xl/${alvo.replace(/^\.\//, '')}`
        if (caminhos.includes(caminho)) return caminho
      }
    }
  } catch { /* usa o plano B */ }
  const abas = caminhos.filter(c => /^xl\/worksheets\/[^/]+\.xml$/.test(c))
  return abas.sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))[0] ?? null
}

/** "C12" -> 2 (A = 0). */
function indiceDaColuna(ref: string): number {
  const letras = /^[A-Z]+/i.exec(ref)?.[0].toUpperCase() ?? 'A'
  let n = 0
  for (const letra of letras) n = n * 26 + (letra.charCodeAt(0) - 64)
  return n - 1
}

function valorDaCelula(c: Element, compartilhados: string[], tags: (raiz: Element, nome: string) => Element[]): string {
  const tipo = c.getAttribute('t') ?? 'n'
  const v = tags(c, 'v')[0]?.textContent ?? ''
  switch (tipo) {
    case 's': return compartilhados[Number(v)] ?? ''
    case 'inlineStr': return tags(c, 't').map(t => t.textContent ?? '').join('')
    case 'str': return v
    case 'b': return v === '1' ? 'VERDADEIRO' : 'FALSO'
    case 'e': return ''
    default: return numeroSemNotacao(v)
  }
}

/** Número da célula em texto, sem notação científica (telefone 5,5119E+12 vira 5511912345678). */
function numeroSemNotacao(v: string): string {
  const t = v.trim()
  if (!/^-?\d+(\.\d+)?(e[+-]?\d+)?$/i.test(t)) return t
  const n = Number(t)
  if (!Number.isFinite(n)) return t
  if (Number.isInteger(n) && Math.abs(n) < 1e21) return n.toFixed(0)
  return String(n)
}

// ---- .csv ------------------------------------------------------------------------------
/** UTF-8; se vier com caracteres quebrados, é o ANSI do Excel em português (windows-1252). */
function decodificarTexto(bytes: Uint8Array): string {
  const utf8 = new TextDecoder('utf-8').decode(bytes)
  const texto = utf8.includes('�') ? new TextDecoder('windows-1252').decode(bytes) : utf8
  return texto.replace(/^﻿/, '')
}

/** Separador mais usado na primeira linha (fora das aspas): ; , ou tab. */
function separadorDoCsv(texto: string): string {
  const primeira = texto.split(/\r?\n/, 1)[0] ?? ''
  const contagem: Record<string, number> = { ';': 0, ',': 0, '\t': 0 }
  let aspas = false
  for (const ch of primeira) {
    if (ch === '"') aspas = !aspas
    else if (!aspas && ch in contagem) contagem[ch]!++
  }
  const [maisUsado, vezes] = Object.entries(contagem).sort((a, b) => b[1] - a[1])[0]!
  return vezes > 0 ? maisUsado : ';'
}

/** CSV com aspas (RFC 4180): "a;b" fica numa célula só e "" vira ". */
export function lerCsv(texto: string): string[][] {
  const sep = separadorDoCsv(texto)
  const linhas: string[][] = []
  let linha: string[] = []
  let celula = ''
  let aspas = false
  for (let i = 0; i < texto.length; i++) {
    const ch = texto[i]!
    if (aspas) {
      if (ch === '"' && texto[i + 1] === '"') { celula += '"'; i++ }
      else if (ch === '"') aspas = false
      else celula += ch
    } else if (ch === '"' && celula === '') {
      aspas = true
    } else if (ch === sep) {
      linha.push(celula)
      celula = ''
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && texto[i + 1] === '\n') i++
      linha.push(celula)
      linhas.push(linha)
      linha = []
      celula = ''
    } else {
      celula += ch
    }
  }
  if (celula !== '' || linha.length) {
    linha.push(celula)
    linhas.push(linha)
  }
  return linhas
}

// ---- Colunas -----------------------------------------------------------------------------
export type CampoPlanilha = 'whatsapp' | 'nome' | 'email' | 'cidade' | 'observacao' | 'curso'

export const CAMPOS_PLANILHA: { campo: CampoPlanilha, rotulo: string }[] = [
  { campo: 'whatsapp', rotulo: 'WhatsApp / telefone' },
  { campo: 'nome', rotulo: 'Nome' },
  { campo: 'email', rotulo: 'E-mail' },
  { campo: 'cidade', rotulo: 'Cidade' },
  { campo: 'curso', rotulo: 'Curso de interesse' },
  { campo: 'observacao', rotulo: 'Observação' }
]

/** Palavras do cabeçalho (sem acento, minúsculas, só letras e números), da mais forte para a mais fraca. */
const TERMOS: Record<CampoPlanilha, string[]> = {
  whatsapp: ['whatsapp', 'whats', 'wpp', 'zap', 'celular', 'telefone', 'fone', 'tel', 'cel', 'numero', 'contato'],
  curso: ['curso', 'turma', 'interesse'],
  email: ['email', 'mail'],
  nome: ['nome', 'name', 'cliente', 'lead', 'aluno', 'pessoa'],
  cidade: ['cidade', 'municipio', 'city', 'localidade'],
  observacao: ['observacao', 'observacoes', 'obs', 'anotacao', 'anotacoes', 'comentario', 'nota', 'notas', 'descricao']
}

function chaveDoCabecalho(texto: string): string {
  return chaveDeBusca(texto).replace(/[^a-z0-9]/g, '')
}

/** Coluna de cada campo pelo cabeçalho (-1 = não achou). Curso vem antes de nome ("nome do curso"). */
export function colunasPeloCabecalho(cabecalho: string[]): Record<CampoPlanilha, number> {
  const chaves = cabecalho.map(chaveDoCabecalho)
  const usadas = new Set<number>()
  const achadas = { whatsapp: -1, nome: -1, email: -1, cidade: -1, observacao: -1, curso: -1 } as Record<CampoPlanilha, number>
  for (const campo of ['whatsapp', 'email', 'curso', 'nome', 'cidade', 'observacao'] as CampoPlanilha[]) {
    for (const termo of TERMOS[campo]) {
      const i = chaves.findIndex((k, j) => !usadas.has(j) && k && (k === termo || k.startsWith(termo) || (termo.length >= 5 && k.includes(termo))))
      if (i >= 0) {
        achadas[campo] = i
        usadas.add(i)
        break
      }
    }
  }
  return achadas
}

/** Quantas das primeiras linhas têm WhatsApp válido na coluna. */
export function telefonesNaColuna(linhas: string[][], coluna: number): number {
  if (coluna < 0) return 0
  return linhas.slice(0, 30).filter(l => whatsappDaCelula(l[coluna] ?? '')).length
}

/** Coluna que mais tem WhatsApp válido nas primeiras linhas (-1 = nenhuma). */
export function colunaComMaisTelefones(linhas: string[][], colunas: number): number {
  let melhor = -1
  let maior = 0
  for (let j = 0; j < colunas; j++) {
    const validos = telefonesNaColuna(linhas, j)
    if (validos > maior) {
      maior = validos
      melhor = j
    }
  }
  return melhor
}

/** A primeira linha parece cabeçalho: tem texto que bate com algum campo e nenhum telefone. */
export function pareceCabecalho(linha: string[]): boolean {
  const achou = Object.values(colunasPeloCabecalho(linha)).some(i => i >= 0)
  return achou && !linha.some(c => whatsappDaCelula(c))
}

/** "A", "B"... "AA" (nome da coluna sem cabeçalho). */
export function letraDaColuna(indice: number): string {
  let n = indice + 1
  let letras = ''
  while (n > 0) {
    const r = (n - 1) % 26
    letras = String.fromCharCode(65 + r) + letras
    n = Math.floor((n - 1) / 26)
  }
  return letras
}

/**
 * WhatsApp de uma célula, no formato da Prospecção (whatsappProspeccao). Se a
 * célula tiver mais de um número ("11 91234-5678 / 11 3456-7890"), fica o
 * primeiro válido. Número em notação científica (CSV do Excel) não dá para
 * recuperar: vira inválido.
 */
export function whatsappDaCelula(celula: string): string | null {
  const t = celula.trim()
  if (!t || /^\d+([.,]\d+)?e\+?\d+$/i.test(t)) return null
  const inteiro = whatsappProspeccao(t)
  if (inteiro) return inteiro
  for (const parte of t.split(/[/;,|]|\s+(?:e|ou)\s+/i)) {
    const w = whatsappProspeccao(parte)
    if (w) return w
  }
  return null
}
