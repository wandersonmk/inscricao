// Mensagens prontas de WhatsApp do painel (enviadas pelo Agzap ou abertas na
// conversa). Formato do WhatsApp: *negrito*, uma informação por linha.

/** Endereço do site de inscrição (o painel pode estar em outro subdomínio). */
export function origemDoSite(): string {
  return import.meta.client ? window.location.origin.replace('//painel.', '//inscricao.') : ''
}

/** Nosso link de pagamento da matrícula (/pagar/:id): Pix e cartão no site. */
export function linkPagarMatricula(inscricaoId: string): string {
  const origem = origemDoSite()
  return origem ? `${origem}/pagar/${inscricaoId}` : ''
}

/** Mensagem com o link de pagamento da matrícula, organizada em linhas. */
export function mensagemLinkPagamento(d: { nome: string, curso?: string | null, valor?: number | null, link: string }): string {
  if (!d.link) return ''
  const primeiro = d.nome.trim().split(/\s+/)[0] ?? ''
  const linhas = [
    `Olá${primeiro ? `, ${primeiro}` : ''}! 👋`,
    '',
    'Segue o link para pagar a sua matrícula na *Agzap Academy*:',
    '',
    d.curso ? `📘 *Curso:* ${d.curso}` : '',
    d.valor != null ? `💰 *Valor:* ${formatarMoeda(d.valor)}` : '',
    '💳 *Pagamento:* Pix ou cartão de crédito',
    '',
    '👉 *Link para pagar:*',
    d.link,
    '',
    'Assim que o pagamento cair, a sua matrícula é confirmada na hora. ✅',
    '',
    'Qualquer dúvida, é só chamar por aqui!'
  ]
  return linhas.filter((l, i) => l !== '' || linhas[i - 1] !== '').join('\n')
}
