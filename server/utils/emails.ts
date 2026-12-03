/**
 * E-mails da Academy (HTML pronto para enviar pela Brevo).
 * Feitos em tabela e com estilo na própria linha, que é o que os programas de
 * e-mail (Gmail, Outlook, celular) entendem. Tudo o que vem da pessoa (nome,
 * curso) passa por `limpo()` antes de entrar no HTML.
 */

export interface EmailPronto {
  assunto: string
  /** Frase que aparece ao lado do assunto na caixa de entrada. */
  previa: string
  html: string
  /** Versão só texto (para quem não carrega HTML e para o filtro de spam). */
  texto: string
}

export interface DadosRecuperacao {
  nome: string
  /** Curso que a pessoa escolheu; vazio quando ela ainda não tinha escolhido. */
  curso: string | null
  /** Link para continuar a inscrição. */
  link: string
  /** Link para não receber mais e-mails. */
  linkSair: string
  /** Endereço do site, para o logo. */
  site: string
}

/** Passos do fluxo "inscrição não concluída", na ordem de envio. */
export const PASSOS_RECUPERACAO = [
  { passo: 1, espera: '1 hora depois', nome: 'Faltou pouco' },
  { passo: 2, espera: '1 dia depois', nome: 'Posso te ajudar?' },
  { passo: 3, espera: '3 dias depois', nome: 'Última mensagem' }
] as const

function limpo(texto: string): string {
  return texto
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function primeiroNome(nome: string): string {
  const primeiro = nome.trim().split(/\s+/)[0] ?? ''
  return primeiro ? primeiro.charAt(0).toUpperCase() + primeiro.slice(1).toLowerCase() : ''
}

const FONTE = '-apple-system, BlinkMacSystemFont, \'Segoe UI\', Roboto, Helvetica, Arial, sans-serif'

function paragrafo(html: string): string {
  return `<p style="margin:0 0 16px;font-family:${FONTE};font-size:16px;line-height:1.6;color:#334155;">${html}</p>`
}

function botao(rotulo: string, link: string): string {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 24px;">
  <tr><td align="center" bgcolor="#6d28d9" style="border-radius:10px;">
    <a href="${limpo(link)}" target="_blank" style="display:inline-block;padding:14px 28px;font-family:${FONTE};font-size:16px;color:#ffffff;text-decoration:none;border-radius:10px;">${limpo(rotulo)}</a>
  </td></tr>
</table>`
}

/** Moldura de todos os e-mails: faixa de cor, logo, conteúdo e rodapé com o link de sair. */
function moldura(opcoes: { previa: string, titulo: string, corpo: string, site: string, linkSair: string }): string {
  const site = opcoes.site.replace(/\/+$/, '')
  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<title>${limpo(opcoes.titulo)}</title>
</head>
<body style="margin:0;padding:0;background-color:#f1f5f9;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:#f1f5f9;">${limpo(opcoes.previa)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#f1f5f9">
  <tr><td align="center" style="padding:24px 12px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;background-color:#ffffff;border-radius:14px;overflow:hidden;">
      <tr><td height="6" bgcolor="#7c3aed" style="height:6px;line-height:6px;font-size:0;background:linear-gradient(90deg,#7c3aed,#c026d3);">&nbsp;</td></tr>
      <tr><td style="padding:28px 32px 8px;">
        <img src="${site}/marca/logo.png" width="132" alt="Agzap Academy" style="display:block;border:0;width:132px;height:auto;font-family:${FONTE};font-size:18px;color:#4c1d95;">
      </td></tr>
      <tr><td style="padding:16px 32px 8px;">
        <h1 style="margin:0 0 16px;font-family:${FONTE};font-size:22px;line-height:1.3;font-weight:600;color:#0f172a;">${limpo(opcoes.titulo)}</h1>
        ${opcoes.corpo}
      </td></tr>
      <tr><td style="padding:16px 32px 28px;border-top:1px solid #e2e8f0;">
        <p style="margin:0 0 6px;font-family:${FONTE};font-size:13px;line-height:1.5;color:#475569;">Agzap Academy · Av. Dom Pedro II, 131 · Centro · Salto/SP</p>
        <p style="margin:0;font-family:${FONTE};font-size:13px;line-height:1.5;color:#475569;">Você recebeu este e-mail porque começou uma inscrição no nosso site. <a href="${limpo(opcoes.linkSair)}" target="_blank" style="color:#6d28d9;">Não quero mais receber</a>.</p>
      </td></tr>
    </table>
  </td></tr>
</table>
</body>
</html>`
}

/** Um dos três e-mails do fluxo "inscrição não concluída". */
export function emailRecuperacao(passo: number, d: DadosRecuperacao): EmailPronto {
  const nome = primeiroNome(d.nome)
  const ola = nome ? `Olá, ${limpo(nome)}!` : 'Olá!'
  const olaTexto = nome ? `Olá, ${nome}!` : 'Olá!'
  const curso = d.curso?.trim() || ''
  const doCurso = curso ? ` no curso <strong style="font-weight:600;color:#0f172a;">${limpo(curso)}</strong>` : ''
  const doCursoTexto = curso ? ` no curso ${curso}` : ''
  const rodapeTexto = `\n\nAgzap Academy · Av. Dom Pedro II, 131 · Centro · Salto/SP\nNão quer mais receber? ${d.linkSair}`

  if (passo === 2) {
    const titulo = 'Ficou alguma dúvida?'
    return {
      assunto: nome ? `${nome}, posso te ajudar com a inscrição?` : 'Posso te ajudar com a inscrição?',
      previa: 'Se ficou alguma dúvida sobre o curso ou o pagamento, é só responder este e-mail.',
      html: moldura({
        previa: 'Se ficou alguma dúvida sobre o curso ou o pagamento, é só responder este e-mail.',
        titulo,
        site: d.site,
        linkSair: d.linkSair,
        corpo: [
          paragrafo(`${ola} Ontem você começou a sua inscrição${doCurso} e ela ficou pela metade.`),
          paragrafo('Às vezes aparece uma dúvida no caminho: sobre o conteúdo, os horários, o valor ou a forma de pagamento. Se foi isso, <strong style="font-weight:600;color:#0f172a;">é só responder este e-mail</strong> que uma pessoa da nossa equipe te ajuda.'),
          paragrafo('Se estava tudo certo e só faltou tempo, dá para terminar agora:'),
          botao('Terminar minha inscrição', d.link),
          paragrafo('As aulas são presenciais, em Salto/SP, e o pagamento pode ser por Pix ou cartão de crédito.')
        ].join('\n')
      }),
      texto: `${olaTexto} Ontem você começou a sua inscrição${doCursoTexto} e ela ficou pela metade.\n\nSe ficou alguma dúvida sobre o conteúdo, os horários, o valor ou o pagamento, é só responder este e-mail que a nossa equipe te ajuda.\n\nPara terminar agora: ${d.link}${rodapeTexto}`
    }
  }

  if (passo === 3) {
    const titulo = 'Ainda quer fazer o curso?'
    return {
      assunto: nome ? `${nome}, ainda quer fazer o curso?` : 'Ainda quer fazer o curso?',
      previa: 'Esta é a última mensagem que mandamos sobre a sua inscrição.',
      html: moldura({
        previa: 'Esta é a última mensagem que mandamos sobre a sua inscrição.',
        titulo,
        site: d.site,
        linkSair: d.linkSair,
        corpo: [
          paragrafo(`${ola} Há alguns dias você começou uma inscrição${doCurso} e não chegou a enviar.`),
          paragrafo('Esta é a última mensagem que mandamos sobre isso, para não encher a sua caixa de entrada. Se você ainda quer participar, o caminho é este:'),
          botao('Fazer minha inscrição', d.link),
          paragrafo('Se mudou de ideia, tudo bem: não precisa fazer nada. E se quiser falar com a gente antes de decidir, é só responder este e-mail.')
        ].join('\n')
      }),
      texto: `${olaTexto} Há alguns dias você começou uma inscrição${doCursoTexto} e não chegou a enviar.\n\nEsta é a última mensagem que mandamos sobre isso. Se você ainda quer participar: ${d.link}\n\nSe mudou de ideia, não precisa fazer nada. Para falar com a gente, é só responder este e-mail.${rodapeTexto}`
    }
  }

  const titulo = 'Faltou pouco para concluir a sua inscrição'
  return {
    assunto: nome ? `${nome}, faltou pouco para concluir a sua inscrição` : 'Faltou pouco para concluir a sua inscrição',
    previa: 'Leva uns 2 minutos para terminar. É só continuar pelo botão.',
    html: moldura({
      previa: 'Leva uns 2 minutos para terminar. É só continuar pelo botão.',
      titulo,
      site: d.site,
      linkSair: d.linkSair,
      corpo: [
        paragrafo(`${ola} Vimos que você começou a sua inscrição${doCurso} e parou no meio do caminho.`),
        paragrafo('Falta pouco: leva uns 2 minutos para terminar. No final, você escolhe pagar com Pix ou cartão de crédito.'),
        botao('Continuar minha inscrição', d.link),
        paragrafo('Ficou com alguma dúvida? É só responder este e-mail que a gente te ajuda.')
      ].join('\n')
    }),
    texto: `${olaTexto} Vimos que você começou a sua inscrição${doCursoTexto} e parou no meio do caminho.\n\nFalta pouco: leva uns 2 minutos para terminar. No final, você escolhe pagar com Pix ou cartão de crédito.\n\nContinuar: ${d.link}\n\nFicou com alguma dúvida? É só responder este e-mail.${rodapeTexto}`
  }
}
