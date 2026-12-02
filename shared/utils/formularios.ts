import type { AparenciaFormulario, CampoFormulario, TipoCampo } from '../types/formularios'

/** Tipos de campo: nome na tela, ícone e se tem lista de opções. */
export const TIPOS_CAMPO: Record<TipoCampo, { rotulo: string, icone: string, opcoes?: boolean, dica: string }> = {
  nome: { rotulo: 'Nome', icone: 'fa-user', dica: 'Nome da pessoa (vai para o lead).' },
  whatsapp: { rotulo: 'WhatsApp', icone: 'fa-brands fa-whatsapp', dica: 'Com DDD. Mostra a região do lead.' },
  email: { rotulo: 'E-mail', icone: 'fa-envelope', dica: 'Endereço de e-mail.' },
  cidade: { rotulo: 'Cidade', icone: 'fa-location-dot', dica: 'Busca numa lista de cidades (editável) ou escrita livre. Entra no mapa de regiões.' },
  texto: { rotulo: 'Texto curto', icone: 'fa-font', dica: 'Uma linha de texto.' },
  texto_longo: { rotulo: 'Texto longo', icone: 'fa-align-left', dica: 'Parágrafo livre.' },
  numero: { rotulo: 'Número', icone: 'fa-hashtag', dica: 'Só números.' },
  escolha: { rotulo: 'Escolha única', icone: 'fa-circle-dot', opcoes: true, dica: 'Uma opção entre várias.' },
  multipla: { rotulo: 'Várias escolhas', icone: 'fa-square-check', opcoes: true, dica: 'Pode marcar mais de uma.' },
  lista: { rotulo: 'Lista suspensa', icone: 'fa-list', opcoes: true, dica: 'Uma opção numa lista.' },
  sim_nao: { rotulo: 'Sim ou não', icone: 'fa-toggle-on', dica: 'Duas respostas: sim ou não.' },
  escala: { rotulo: 'Escala (nota)', icone: 'fa-gauge', dica: 'Nota de 0 a 10 (ou outra faixa).' },
  data: { rotulo: 'Data', icone: 'fa-calendar', dica: 'Um dia do calendário.' }
}

export const LISTA_TIPOS_CAMPO = Object.keys(TIPOS_CAMPO) as TipoCampo[]

/** Cores de destaque sugeridas para o formulário. */
export const CORES_FORMULARIO = ['#7c3aed', '#4f46e5', '#2563eb', '#0891b2', '#059669', '#d97706', '#e11d48', '#0f172a']

/** Combinações prontas de degradê (1ª cor → 2ª cor). */
export const DEGRADES_FORMULARIO: { nome: string, cor: string, cor2: string }[] = [
  { nome: 'Violeta e rosa', cor: '#7c3aed', cor2: '#db2777' },
  { nome: 'Preto e roxo', cor: '#0f172a', cor2: '#7c3aed' },
  { nome: 'Azul e ciano', cor: '#2563eb', cor2: '#0891b2' },
  { nome: 'Índigo e violeta', cor: '#4338ca', cor2: '#a21caf' },
  { nome: 'Verde e azul', cor: '#059669', cor2: '#2563eb' },
  { nome: 'Laranja e rosa', cor: '#ea580c', cor2: '#e11d48' }
]

export const APARENCIA_PADRAO: Required<Pick<AparenciaFormulario, 'cor' | 'botao' | 'sucessoTitulo' | 'sucessoTexto'>> = {
  cor: '#7c3aed',
  botao: 'Enviar',
  sucessoTitulo: 'Recebemos suas respostas!',
  sucessoTexto: 'Obrigado. Em breve a equipe da Agzap Academy fala com você.'
}

/** Máximo de cidades na lista da pergunta "cidade". */
export const MAX_CIDADES = 200

/** Código do link curto: 3 a 40 letras minúsculas, números e hífen. */
export const CODIGO_FORMULARIO = /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/

/** Id estável do campo a partir do rótulo ("Qual seu objetivo?" -> "qual_seu_objetivo"). */
export function idDoCampo(rotulo: string, usados: Iterable<string> = []): string {
  const base = rotulo
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32) || 'campo'
  const ocupados = new Set(usados)
  let id = base
  for (let n = 2; ocupados.has(id); n++) id = `${base}_${n}`
  return id
}

function texto(valor: unknown, max: number): string {
  return typeof valor === 'string' ? valor.trim().slice(0, max) : ''
}

/**
 * Deixa uma lista de campos (do editor ou da IA) no formato que o banco
 * aceita: tipos conhecidos, ids únicos, opções sem repetição, escala válida.
 */
export function normalizarCampos(entrada: unknown): CampoFormulario[] {
  if (!Array.isArray(entrada)) return []
  const usados = new Set<string>()
  const campos: CampoFormulario[] = []
  for (const bruto of entrada.slice(0, 40)) {
    const c = bruto as Partial<CampoFormulario>
    const tipo = c?.tipo && c.tipo in TIPOS_CAMPO ? c.tipo : null
    const rotulo = texto(c?.rotulo, 200)
    if (!tipo || !rotulo) continue
    let id = typeof c.id === 'string' && /^[a-z0-9_]{1,40}$/.test(c.id) && !usados.has(c.id) ? c.id : idDoCampo(rotulo, usados)
    if (usados.has(id)) id = idDoCampo(rotulo, usados)
    usados.add(id)
    const campo: CampoFormulario = { id, tipo, rotulo, obrigatorio: c.obrigatorio === true }
    const ajuda = texto(c.ajuda, 300)
    if (ajuda) campo.ajuda = ajuda
    const placeholder = texto(c.placeholder, 120)
    if (placeholder) campo.placeholder = placeholder
    if (TIPOS_CAMPO[tipo].opcoes) {
      const opcoes = [...new Set((Array.isArray(c.opcoes) ? c.opcoes : []).map(o => texto(o, 120)).filter(Boolean))].slice(0, 30)
      campo.opcoes = opcoes.length ? opcoes : ['Opção 1', 'Opção 2']
    }
    if (tipo === 'cidade' && Array.isArray(c.opcoes)) {
      // Lista de cidades sugeridas ("Salto - SP"). Sem lista: a padrão da região.
      const cidades = [...new Set(c.opcoes.map(o => texto(o, 80)).filter(Boolean))].slice(0, MAX_CIDADES)
      if (cidades.length) campo.opcoes = cidades
    }
    if (tipo === 'escala') {
      const min = Number.isInteger(c.min) ? Math.max(0, Math.min(c.min!, 9)) : 0
      const max = Number.isInteger(c.max) ? Math.max(min + 1, Math.min(c.max!, 10)) : 10
      campo.min = min
      campo.max = max
      const rotuloMin = texto(c.rotuloMin, 40)
      const rotuloMax = texto(c.rotuloMax, 40)
      if (rotuloMin) campo.rotuloMin = rotuloMin
      if (rotuloMax) campo.rotuloMax = rotuloMax
    }
    campos.push(campo)
  }
  return campos
}

/** Aparência só com valores válidos. */
export function normalizarAparencia(entrada: unknown): AparenciaFormulario {
  const a = (entrada ?? {}) as AparenciaFormulario
  const saida: AparenciaFormulario = {}
  if (typeof a.cor === 'string' && /^#[0-9a-f]{6}$/i.test(a.cor)) saida.cor = a.cor.toLowerCase()
  if (typeof a.cor2 === 'string' && /^#[0-9a-f]{6}$/i.test(a.cor2)) saida.cor2 = a.cor2.toLowerCase()
  const botao = texto(a.botao, 40)
  if (botao) saida.botao = botao
  const sucessoTitulo = texto(a.sucessoTitulo, 120)
  if (sucessoTitulo) saida.sucessoTitulo = sucessoTitulo
  const sucessoTexto = texto(a.sucessoTexto, 400)
  if (sucessoTexto) saida.sucessoTexto = sucessoTexto
  const whatsapp = typeof a.whatsapp === 'string' ? a.whatsapp.replace(/\D/g, '') : ''
  if (/^[1-9]{2}9?\d{8}$/.test(whatsapp)) saida.whatsapp = whatsapp
  const redirecionar = texto(a.redirecionar, 300)
  if (/^https:\/\/\S+$/i.test(redirecionar)) saida.redirecionar = redirecionar
  return saida
}

/**
 * Confere as respostas antes de enviar (o banco confere de novo).
 * Devolve a mensagem de erro por id de campo.
 */
export function errosDoFormulario(campos: CampoFormulario[], respostas: Record<string, unknown>): Record<string, string> {
  const erros: Record<string, string> = {}
  for (const campo of campos) {
    const valor = respostas[campo.id]
    const vazio = valor === undefined || valor === null || valor === ''
      || (Array.isArray(valor) && !valor.length) || (typeof valor === 'string' && !valor.trim())
    if (vazio) {
      if (campo.obrigatorio) erros[campo.id] = campo.tipo === 'escolha' || campo.tipo === 'lista' || campo.tipo === 'multipla' || campo.tipo === 'sim_nao' || campo.tipo === 'escala'
        ? 'Escolha uma opção.'
        : 'Preencha este campo.'
      continue
    }
    const txt = typeof valor === 'string' ? valor.trim() : ''
    if (campo.tipo === 'whatsapp') {
      const digitos = txt.replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '')
      if (!/^[1-9]{2}\d{8,9}$/.test(digitos)) erros[campo.id] = 'Informe o WhatsApp com DDD. Ex.: (11) 91234-5678.'
    } else if (campo.tipo === 'email' && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(txt)) {
      erros[campo.id] = 'Confira o e-mail. Ex.: nome@gmail.com.'
    } else if (campo.tipo === 'nome' && txt.length < 2) {
      erros[campo.id] = 'Escreva seu nome.'
    } else if (txt.length > (campo.tipo === 'texto_longo' ? 3000 : 300)) {
      erros[campo.id] = 'Texto muito longo.'
    } else if (campo.tipo === 'numero' && !/^-?\d+([.,]\d+)?$/.test(txt)) {
      erros[campo.id] = 'Use só números.'
    }
  }
  return erros
}

/** Resposta em texto, para listas, planilhas e para a IA. */
export function respostaEmTexto(campo: CampoFormulario, valor: unknown): string {
  if (valor === undefined || valor === null || valor === '') return ''
  if (Array.isArray(valor)) return valor.join(', ')
  if (typeof valor === 'boolean') return valor ? 'Sim' : 'Não'
  if (campo.tipo === 'escala') return `${valor} de ${campo.max ?? 10}`
  if (campo.tipo === 'data' && typeof valor === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(valor)) {
    const [a, m, d] = valor.split('-')
    return `${d}/${m}/${a}`
  }
  return String(valor)
}
