// Prospecção: regras que valem na tela e no banco.

/** Até quantas linhas uma planilha pode ter por vez. */
export const MAX_LINHAS_PLANILHA = 5000

/** Quantos contatos vão ao banco por chamada (a função aceita até 1.000). */
export const LOTE_IMPORTACAO = 500

/**
 * WhatsApp no formato único da Prospecção (o mesmo de
 * academy_prospeccao_whatsapp no banco): só números, com DDD, sem o 55 do
 * Brasil e sem zeros na frente. Celular antigo com 8 números (começa com 6 a
 * 9) ganha o 9. Devolve null quando não é um número válido.
 * "+55 (11) 91234-5678" -> "11912345678"; "11 8123-4567" -> "11981234567".
 */
export function whatsappProspeccao(valor: unknown): string | null {
  let d = (typeof valor === 'string' || typeof valor === 'number' ? String(valor) : '').replace(/\D/g, '')
  d = d.replace(/^0+/, '')
  if ((d.length === 12 || d.length === 13) && d.startsWith('55')) d = d.slice(2)
  if (d.length === 10 && /[6-9]/.test(d[2]!)) d = `${d.slice(0, 2)}9${d.slice(2)}`
  return /^[1-9]{2}(9\d{8}|[2-5]\d{7})$/.test(d) ? d : null
}
