// Máscaras e formatos (importados sozinhos pelo Nuxt nas telas).

const digitos = (valor: string | null | undefined, limite: number) =>
  (valor ?? '').replace(/\D/g, '').slice(0, limite)

/** (11) 91234-5678 ou (11) 3123-4567, enquanto digita. */
export function formatarTelefone(valor: string | null | undefined): string {
  const d = digitos(valor, 11)
  if (!d) return ''
  if (d.length <= 2) return `(${d}`
  const ddd = d.slice(0, 2)
  const numero = d.slice(2)
  if (numero.length <= 4) return `(${ddd}) ${numero}`
  const corte = numero.length === 9 ? 5 : 4
  return `(${ddd}) ${numero.slice(0, corte)}-${numero.slice(corte)}`
}

/** 000.000.000-00, enquanto digita. */
export function formatarCpf(valor: string | null | undefined): string {
  const d = digitos(valor, 11)
  if (d.length <= 3) return d
  if (d.length <= 6) return `${d.slice(0, 3)}.${d.slice(3)}`
  if (d.length <= 9) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6)}`
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`
}

/** 00000-000, enquanto digita. */
export function formatarCep(valor: string | null | undefined): string {
  const d = digitos(valor, 8)
  return d.length <= 5 ? d : `${d.slice(0, 5)}-${d.slice(5)}`
}

const MOEDA = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

/** R$ 1.234,56 */
export function formatarMoeda(valor: number | null | undefined): string {
  return valor === null || valor === undefined ? '—' : MOEDA.format(valor)
}

const DATA_HORA = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
  timeZone: 'America/Sao_Paulo'
})

/** 02/12/2026 13:45 (horário de Brasília). */
export function formatarDataHora(iso: string | null | undefined): string {
  return iso ? DATA_HORA.format(new Date(iso)) : '—'
}

// Datas sem hora ("2027-01-18") são lidas em UTC para não voltar um dia.
const DIA_DA_SEMANA = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', timeZone: 'UTC' })
const DIA_E_MES = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'long', timeZone: 'UTC' })
const DIA_CURTO = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' })

function lerDia(dia: string | null | undefined): Date | null {
  if (!dia || !/^\d{4}-\d{2}-\d{2}$/.test(dia)) return null
  const data = new Date(`${dia}T00:00:00Z`)
  return Number.isNaN(data.getTime()) ? null : data
}

/** "2027-01-18" -> "18 de janeiro". */
export function formatarDiaMes(dia: string | null | undefined): string {
  const data = lerDia(dia)
  return data ? DIA_E_MES.format(data) : '—'
}

/** "2027-01-18" -> "Segunda-feira". */
export function formatarDiaSemana(dia: string | null | undefined): string {
  const data = lerDia(dia)
  if (!data) return ''
  const nome = DIA_DA_SEMANA.format(data)
  return nome.charAt(0).toUpperCase() + nome.slice(1)
}

/** DD/MM/AAAA, enquanto digita. */
export function formatarDataDigitada(valor: string | null | undefined): string {
  const d = digitos(valor, 8)
  if (d.length <= 2) return d
  if (d.length <= 4) return `${d.slice(0, 2)}/${d.slice(2)}`
  return `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}`
}

/** "2027-01-18" -> "18/01/2027". */
export function formatarDia(dia: string | null | undefined): string {
  const data = lerDia(dia)
  return data ? DIA_CURTO.format(data) : '—'
}

/** "1.234,56" ou "1234.56" -> 1234.56. Vazio ou inválido -> null. */
export function lerValorEmReais(texto: string): number | null {
  const limpo = texto.replace(/[^\d,.]/g, '')
  if (!limpo) return null
  const normalizado = limpo.includes(',') ? limpo.replace(/\./g, '').replace(',', '.') : limpo
  const numero = Number(normalizado)
  return Number.isFinite(numero) ? Math.round(numero * 100) / 100 : null
}

/** Máscara de real enquanto digita (os 2 últimos números são os centavos): "99700" -> "R$ 997,00". */
export function formatarReais(valor: string | null | undefined): string {
  const d = digitos(valor, 9).replace(/^0+/, '')
  if (!d) return ''
  const completo = d.padStart(3, '0')
  const inteiro = completo.slice(0, -2).replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  return `R$ ${inteiro},${completo.slice(-2)}`
}

/** 1234.5 -> "R$ 1.234,50" (para preencher o campo de valor, já com a máscara). */
export function valorParaCampo(valor: number | null | undefined): string {
  return valor === null || valor === undefined ? '' : formatarReais(valor.toFixed(2))
}

/** Chave Pix para mostrar: CNPJ (14 números) ganha pontos e barra; o resto fica igual. */
export function formatarChavePix(chave: string | null | undefined): string {
  const t = (chave ?? '').trim()
  return /^\d{14}$/.test(t) ? t.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5') : t
}

/** Link para abrir conversa no WhatsApp (número brasileiro salvo só com DDD). */
export function linkWhatsApp(numero: string, texto?: string): string {
  const d = (numero ?? '').replace(/\D/g, '')
  const completo = d.length <= 11 ? `55${d}` : d
  return `https://wa.me/${completo}${texto ? `?text=${encodeURIComponent(texto)}` : ''}`
}
