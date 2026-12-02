// Assistente do site: regras usadas na tela e no servidor (contato da pessoa e
// o marcador que vira o cartão de um curso na resposta).

/** WhatsApp com DDD, só números (igual ao resto do app e ao banco). */
export const REGRA_WHATSAPP_CONTATO = /^[1-9]{2}9?\d{8}$/

/** "  maria   da silva " -> "maria da silva" (até 80 letras). */
export function limparNomeContato(nome: unknown): string {
  return typeof nome === 'string' ? nome.trim().replace(/\s+/g, ' ').slice(0, 80) : ''
}

/** Erros do nome e do WhatsApp pedidos antes da conversa (vazio = tudo certo). */
export function validarContatoAssistente(nome: unknown, whatsapp: unknown): { nome?: string, whatsapp?: string } {
  const erros: { nome?: string, whatsapp?: string } = {}
  const n = limparNomeContato(nome)
  if (n.length < 2 || !/\p{L}/u.test(n)) erros.nome = 'Escreva seu nome.'
  const w = typeof whatsapp === 'string' ? whatsapp.replace(/\D/g, '') : ''
  if (!REGRA_WHATSAPP_CONTATO.test(w)) erros.whatsapp = 'Informe o WhatsApp com DDD. Ex.: (11) 91234-5678.'
  return erros
}

/** Primeiro nome para o assistente chamar a pessoa (só letras, curto). */
export function primeiroNomeContato(nome: string): string {
  const primeiro = limparNomeContato(nome).split(' ')[0] ?? ''
  const limpo = primeiro.replace(/[^\p{L}'-]/gu, '').slice(0, 30)
  return limpo ? limpo.charAt(0).toLocaleUpperCase('pt-BR') + limpo.slice(1).toLocaleLowerCase('pt-BR') : ''
}

/** Linha que o assistente escreve para mostrar o cartão de um curso: [[curso:<id>]]. */
export function marcadorCurso(id: string): string {
  return `[[curso:${id}]]`
}
