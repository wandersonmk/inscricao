// Palestras: regras usadas na página pública, no servidor e no painel.
// O banco confere tudo de novo (funções academy_palestra_*).
import type { AparenciaFormulario, CampoFormulario, TipoCampo } from '../types/formularios'
import type { Palestra, SituacaoPalestra } from '../types/palestras'
import { LISTA_TIPOS_CAMPO, normalizarCampos } from './formularios'

/** Código do ingresso (vai no QR Code): 8 letras e números, sem I, L, O, 0 e 1. */
export const CODIGO_INGRESSO = /^[ABCDEFGHJKMNPQRSTUVWXYZ2-9]{8}$/

/** Sem duração informada, a palestra "dura" 2 horas (as inscrições fecham no fim). */
export const DURACAO_PADRAO_PALESTRA = 120

/** Máximo de campos extras numa palestra (nome e WhatsApp não contam). */
export const MAX_CAMPOS_PALESTRA = 20

/** Nome e WhatsApp já são pedidos no primeiro passo: não entram nos campos extras. */
export const TIPOS_CAMPO_PALESTRA: TipoCampo[] = LISTA_TIPOS_CAMPO.filter(t => t !== 'nome' && t !== 'whatsapp')

export const APARENCIA_PALESTRA: Required<Pick<AparenciaFormulario, 'cor' | 'botao'>> = {
  cor: '#7c3aed',
  botao: 'Confirmar inscrição'
}

/** Campos extras válidos (sem nome e WhatsApp, que são fixos). */
export function camposDaPalestra(entrada: unknown): CampoFormulario[] {
  return normalizarCampos(entrada)
    .filter(c => c.tipo !== 'nome' && c.tipo !== 'whatsapp')
    .slice(0, MAX_CAMPOS_PALESTRA)
}

/** Quando a palestra termina (começo + duração). */
export function fimDaPalestra(p: Pick<Palestra, 'data_hora' | 'duracao_min'>): Date {
  return new Date(new Date(p.data_hora).getTime() + (p.duracao_min ?? DURACAO_PADRAO_PALESTRA) * 60_000)
}

/** Mesma regra do banco (academy_palestra_publica). */
export function situacaoDaPalestra(
  p: Pick<Palestra, 'ativo' | 'data_hora' | 'duracao_min' | 'vagas'>,
  concluidas: number,
  agora = new Date()
): SituacaoPalestra {
  if (!p.ativo) return 'fechada'
  if (agora >= fimDaPalestra(p)) return 'encerrada'
  if (p.vagas !== null && concluidas >= p.vagas) return 'lotada'
  return 'aberta'
}

// ---- Datas (horário de Brasília) ---------------------------------------------------
const FUSO = 'America/Sao_Paulo'
const DIA_LONGO = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: FUSO })
const DIA_SEM_ANO = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: FUSO })
const DIA_CURTO = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: FUSO })
const PARTES = new Intl.DateTimeFormat('en-CA', {
  year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: FUSO
})

function valida(iso: string | null | undefined): Date | null {
  if (!iso) return null
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? null : d
}

/** "AAAA-MM-DD" e "HH:MM" da data em Brasília (para os campos do editor). */
export function partesDaDataHora(iso: string | null | undefined): { dia: string, hora: string } | null {
  const d = valida(iso)
  if (!d) return null
  const p = Object.fromEntries(PARTES.formatToParts(d).map(x => [x.type, x.value]))
  return { dia: `${p.year}-${p.month}-${p.day}`, hora: `${p.hour === '24' ? '00' : p.hour}:${p.minute}` }
}

/**
 * "AAAA-MM-DD" + "HH:MM" em Brasília -> ISO. Brasília não tem horário de
 * verão desde 2019 (sempre -03:00). null se a data ou a hora não existem.
 */
export function dataHoraDaPalestra(dia: string, hora: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dia) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(hora)) return null
  const teste = new Date(`${dia}T12:00:00Z`)
  if (Number.isNaN(teste.getTime()) || teste.toISOString().slice(0, 10) !== dia) return null
  return new Date(`${dia}T${hora}:00-03:00`).toISOString()
}

/** "Quinta-feira, 18 de janeiro de 2027" (sem o ano se for o ano atual e `curto`). */
export function diaDaPalestra(iso: string | null | undefined, curto = false): string {
  const d = valida(iso)
  if (!d) return ''
  const mesmoAno = PARTES.format(d).slice(0, 4) === PARTES.format(new Date()).slice(0, 4)
  const texto = (curto && mesmoAno ? DIA_SEM_ANO : DIA_LONGO).format(d)
  return texto.charAt(0).toUpperCase() + texto.slice(1)
}

/** "18/01/2027". */
export function diaCurtoDaPalestra(iso: string | null | undefined): string {
  const d = valida(iso)
  return d ? DIA_CURTO.format(d) : ''
}

/** "19h" ou "19h30" (Brasília). */
export function horaDaPalestra(iso: string | null | undefined): string {
  const partes = partesDaDataHora(iso)
  if (!partes) return ''
  const [h, m] = partes.hora.split(':')
  return `${Number(h)}h${m === '00' ? '' : m}`
}

/** "19h às 21h30" (com a duração) ou só "19h". */
export function horarioDaPalestra(p: Pick<Palestra, 'data_hora' | 'duracao_min'>): string {
  const inicio = horaDaPalestra(p.data_hora)
  if (!inicio || !p.duracao_min) return inicio
  return `${inicio} às ${horaDaPalestra(fimDaPalestra(p).toISOString())}`
}

/** "2h", "1h30" ou "45 min". */
export function textoDuracao(minutos: number | null | undefined): string {
  if (!minutos) return ''
  const h = Math.floor(minutos / 60)
  const m = minutos % 60
  if (!h) return `${m} min`
  return m ? `${h}h${String(m).padStart(2, '0')}` : `${h}h`
}

// ---- Contato (primeiro passo) -----------------------------------------------------
/** "  maria   da silva " -> "maria da silva" (até 120 letras). */
export function limparNomePalestra(nome: unknown): string {
  return typeof nome === 'string' ? nome.trim().replace(/\s+/g, ' ').slice(0, 120) : ''
}

/** Só os números, sem o 55 do Brasil na frente. */
export function whatsappDaPalestra(valor: unknown): string {
  const d = typeof valor === 'string' ? valor.replace(/\D/g, '') : ''
  return /^55[1-9]{2}9?\d{8}$/.test(d) ? d.slice(2) : d
}

/** Erros do nome e do WhatsApp (vazio = tudo certo). Mesma regra do banco. */
export function validarContatoPalestra(nome: unknown, whatsapp: unknown): { nome?: string, whatsapp?: string } {
  const erros: { nome?: string, whatsapp?: string } = {}
  const n = limparNomePalestra(nome)
  if (n.length < 2 || !/\p{L}/u.test(n)) erros.nome = 'Escreva seu nome.'
  if (!/^[1-9]{2}9?\d{8}$/.test(whatsappDaPalestra(whatsapp))) erros.whatsapp = 'Informe o WhatsApp com DDD. Ex.: (11) 91234-5678.'
  return erros
}

/** Primeiro nome sem acento e em minúsculas ("  Mária Silva" -> "maria"). */
function primeiroNomeSimples(nome: unknown): string {
  return limparNomePalestra(nome)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, ' ')
    .trim()
    .split(' ')[0] ?? ''
}

/**
 * O primeiro nome digitado bate com o da inscrição? É o que libera recuperar o
 * ingresso pelo WhatsApp (quem só sabe o telefone de alguém não pega o ingresso).
 */
export function mesmoPrimeiroNome(digitado: unknown, inscrito: unknown): boolean {
  const a = primeiroNomeSimples(digitado)
  return a.length >= 2 && a === primeiroNomeSimples(inscrito)
}

// ---- Palestra paga ----------------------------------------------------------------------
/** Menor valor que o Asaas cobra (Pix e cartão). */
/** Limite de palestrantes numa palestra. */
export const MAX_PALESTRANTES = 12

/**
 * Nomes dos palestrantes juntos para o texto da palestra ("A", "A e B",
 * "A, B e C"). Passou de 120 letras: "A, B e mais 3". Sem nomes: null.
 */
export function textoPalestrantes(nomes: string[]): string | null {
  const lista = nomes.map(n => n.trim().replace(/\s+/g, ' ')).filter(Boolean)
  if (!lista.length) return null
  const juntar = (itens: string[]) => (itens.length < 2 ? itens.join('') : `${itens.slice(0, -1).join(', ')} e ${itens.at(-1)}`)
  const inteiro = juntar(lista)
  if (inteiro.length <= 120) return inteiro
  for (let n = lista.length - 1; n >= 1; n--) {
    const curto = `${lista.slice(0, n).join(', ')} e mais ${lista.length - n}`
    if (curto.length <= 120) return curto
  }
  return lista[0]!.slice(0, 120)
}

export const VALOR_MINIMO_PALESTRA = 5
export const VALOR_MAXIMO_PALESTRA = 100000

/** "10" / "10,50" / "R$ 1.250,00" -> 10 / 10.5 / 1250. Inválido: null. */
export function lerValorPalestra(texto: unknown): number | null {
  const limpo = String(texto ?? '').replace(/[R$\s]/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.')
  if (!/^\d+(\.\d{1,2})?$/.test(limpo)) return null
  const valor = Math.round(Number(limpo) * 100) / 100
  return Number.isFinite(valor) ? valor : null
}

/** Endereço do ingresso (é o que vai no QR Code): abre a página com o ingresso. */
export function linkDoIngresso(origem: string, codigo: string, ingresso: string): string {
  return `${origem.replace(/\/+$/, '')}/p/${codigo}?ingresso=${ingresso}`
}
