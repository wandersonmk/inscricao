// Planilha do Excel (.xlsx) montada no navegador, sem biblioteca de planilha:
// o .xlsx é um zip de arquivos XML (fflate faz o zip). Uma aba, cabeçalho
// roxo em negrito e congelado, filtro nas colunas e largura pelo conteúdo.
// Texto vai como "inlineStr": o Excel nunca o trata como fórmula.
import { strToU8, zipSync } from 'fflate'

export type ValorPlanilha = string | number | null | undefined

/** Coluna 1 -> "A", 27 -> "AA". */
function letraDaColuna(n: number): string {
  let s = ''
  for (let x = n; x > 0; x = Math.floor((x - 1) / 26)) s = String.fromCharCode(65 + ((x - 1) % 26)) + s
  return s
}

/** Escapa para XML e tira caracteres de controle que o Excel recusa. */
function xml(texto: string): string {
  return texto
    // eslint-disable-next-line no-control-regex -- caracteres que quebram o XML da planilha
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

/** Nome da aba: até 31 letras, sem : \ / ? * [ ]. */
function nomeDaAba(nome: string): string {
  return nome.replace(/[:\\/?*[\]]/g, ' ').trim().slice(0, 31) || 'Planilha'
}

function celula(ref: string, valor: ValorPlanilha, estilo: number): string {
  if (valor === null || valor === undefined || valor === '') return ''
  if (typeof valor === 'number' && Number.isFinite(valor)) return `<c r="${ref}" s="${estilo}"><v>${valor}</v></c>`
  // O Excel aceita no máximo 32.767 letras numa célula.
  const texto = String(valor).slice(0, 32000)
  return `<c r="${ref}" t="inlineStr" s="${estilo}"><is><t xml:space="preserve">${xml(texto)}</t></is></c>`
}

const CABECALHO_XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'

/** Monta o .xlsx (Blob) com uma aba. */
export function montarPlanilhaExcel(aba: string, cabecalho: string[], linhas: ValorPlanilha[][]): Blob {
  const nome = nomeDaAba(aba)
  const colunas = Math.max(cabecalho.length, ...linhas.map(l => l.length), 1)
  const ultima = letraDaColuna(colunas)
  const totalLinhas = linhas.length + 1

  // Largura de cada coluna pelo maior texto (olha as primeiras 300 linhas).
  const larguras = Array.from({ length: colunas }, (_, i) => {
    const amostra = [cabecalho[i] ?? '', ...linhas.slice(0, 300).map(l => l[i])]
    const maior = Math.max(...amostra.map(v => (v === null || v === undefined ? 0 : Math.max(...String(v).split('\n').map(p => p.length)))))
    return Math.min(60, Math.max(10, maior + 2))
  })

  const linhaXml = (n: number, valores: ValorPlanilha[], estilo: number, extra = '') =>
    `<row r="${n}"${extra}>${valores.map((v, i) => celula(`${letraDaColuna(i + 1)}${n}`, v, estilo)).join('')}</row>`

  const planilha = `${CABECALHO_XML}<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">`
    + `<dimension ref="A1:${ultima}${totalLinhas}"/>`
    + '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>'
    + '<sheetFormatPr defaultRowHeight="15"/>'
    + `<cols>${larguras.map((l, i) => `<col min="${i + 1}" max="${i + 1}" width="${l}" customWidth="1"/>`).join('')}</cols>`
    + '<sheetData>'
    + linhaXml(1, cabecalho, 1, ' ht="22" customHeight="1"')
    + linhas.map((l, i) => linhaXml(i + 2, l, 2)).join('')
    + '</sheetData>'
    + `<autoFilter ref="A1:${ultima}${totalLinhas}"/>`
    + '</worksheet>'

  const livro = `${CABECALHO_XML}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">`
    + `<sheets><sheet name="${xml(nome)}" sheetId="1" r:id="rId1"/></sheets>`
    + `<definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">'${xml(nome.replace(/'/g, "''"))}'!$A$1:$${ultima}$${totalLinhas}</definedName></definedNames>`
    + '</workbook>'

  const estilos = `${CABECALHO_XML}<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">`
    + '<fonts count="2"><font><sz val="11"/><name val="Calibri"/><family val="2"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/><family val="2"/></font></fonts>'
    + '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF4C1D95"/><bgColor indexed="64"/></patternFill></fill></fills>'
    + '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>'
    + '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
    + '<cellXfs count="3">'
    + '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'
    + '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center"/></xf>'
    + '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>'
    + '</cellXfs>'
    + '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>'
    + '</styleSheet>'

  const zip = zipSync({
    '[Content_Types].xml': strToU8(`${CABECALHO_XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">`
      + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
      + '<Default Extension="xml" ContentType="application/xml"/>'
      + '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
      + '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'
      + '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'
      + '</Types>'),
    '_rels/.rels': strToU8(`${CABECALHO_XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">`
      + '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>'
      + '</Relationships>'),
    'xl/workbook.xml': strToU8(livro),
    'xl/_rels/workbook.xml.rels': strToU8(`${CABECALHO_XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">`
      + '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>'
      + '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>'
      + '</Relationships>'),
    'xl/worksheets/sheet1.xml': strToU8(planilha),
    'xl/styles.xml': strToU8(estilos)
  })
  return new Blob([zip], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
}
