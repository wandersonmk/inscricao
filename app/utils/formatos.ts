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

/** "1.234,56" ou "1234.56" -> 1234.56. Vazio ou inválido -> null. */
export function lerValorEmReais(texto: string): number | null {
  const limpo = texto.replace(/[^\d,.]/g, '')
  if (!limpo) return null
  const normalizado = limpo.includes(',') ? limpo.replace(/\./g, '').replace(',', '.') : limpo
  const numero = Number(normalizado)
  return Number.isFinite(numero) ? Math.round(numero * 100) / 100 : null
}

/** 1234.5 -> "1.234,50" (para preencher o campo de valor). */
export function valorParaCampo(valor: number | null | undefined): string {
  return valor === null || valor === undefined
    ? ''
    : valor.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

/** Link para abrir conversa no WhatsApp (número brasileiro salvo só com DDD). */
export function linkWhatsApp(numero: string, texto?: string): string {
  const d = (numero ?? '').replace(/\D/g, '')
  const completo = d.length <= 11 ? `55${d}` : d
  return `https://wa.me/${completo}${texto ? `?text=${encodeURIComponent(texto)}` : ''}`
}
