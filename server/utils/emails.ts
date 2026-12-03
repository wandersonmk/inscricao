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
function moldura(opcoes: { previa: string, titulo: string, corpo: string, site: string, linkSair: string, motivo?: string }): string {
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
        <p style="margin:0;font-family:${FONTE};font-size:13px;line-height:1.5;color:#475569;">${limpo(opcoes.motivo ?? 'Você recebeu este e-mail porque começou uma inscrição no nosso site.')} <a href="${limpo(opcoes.linkSair)}" target="_blank" style="color:#6d28d9;">Não quero mais receber</a>.</p>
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
          paragrafo(`${ola} Você começou a sua inscrição${doCurso} e ela ficou pela metade.`),
          paragrafo('Às vezes aparece uma dúvida no caminho: sobre o conteúdo, os horários, o valor ou a forma de pagamento. Se foi isso, <strong style="font-weight:600;color:#0f172a;">é só responder este e-mail</strong> que uma pessoa da nossa equipe te ajuda.'),
          paragrafo('Se estava tudo certo e só faltou tempo, dá para terminar agora:'),
          botao('Terminar minha inscrição', d.link),
          paragrafo('As aulas são presenciais, em Salto/SP, e o pagamento pode ser por Pix ou cartão de crédito.')
        ].join('\n')
      }),
      texto: `${olaTexto} Você começou a sua inscrição${doCursoTexto} e ela ficou pela metade.\n\nSe ficou alguma dúvida sobre o conteúdo, os horários, o valor ou o pagamento, é só responder este e-mail que a nossa equipe te ajuda.\n\nPara terminar agora: ${d.link}${rodapeTexto}`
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
          paragrafo(`${ola} Você começou uma inscrição${doCurso} e não chegou a enviar.`),
          paragrafo('Esta é a última mensagem que mandamos sobre isso, para não encher a sua caixa de entrada. Se você ainda quer participar, o caminho é este:'),
          botao('Fazer minha inscrição', d.link),
          paragrafo('Se mudou de ideia, tudo bem: não precisa fazer nada. E se quiser falar com a gente antes de decidir, é só responder este e-mail.')
        ].join('\n')
      }),
      texto: `${olaTexto} Você começou uma inscrição${doCursoTexto} e não chegou a enviar.\n\nEsta é a última mensagem que mandamos sobre isso. Se você ainda quer participar: ${d.link}\n\nSe mudou de ideia, não precisa fazer nada. Para falar com a gente, é só responder este e-mail.${rodapeTexto}`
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

// ---- Boas-vindas e pagamento pendente (inscrições enviadas) -------------------

export interface DadosInscricaoEmail {
  nome: string
  curso: string | null
  /** Valor da matrícula em reais. */
  valor: number | null
  /** Primeiro dia de aula (AAAA-MM-DD). */
  inicio: string | null
  /** Horário das aulas, como está no cadastro do curso (ex.: "18h às 21h"). */
  horario: string | null
  /** Dias das aulas, como está no cadastro do curso. */
  agenda: string | null
  /** Link da página de pagamento da matrícula. */
  linkPagar: string
  linkSair: string
  site: string
}

export type FluxoEmail = 'recuperacao' | 'boas_vindas' | 'pagamento_pendente'

/** Quantos e-mails cada fluxo tem (para a prévia e o teste do painel). */
export const PASSOS_DO_FLUXO: Record<FluxoEmail, number> = { recuperacao: 3, boas_vindas: 2, pagamento_pendente: 2 }

const LOCAL = 'Av. Dom Pedro II, 131 · Centro · Salto/SP'
const MOTIVO_INSCRICAO = 'Você recebeu este e-mail porque fez uma matrícula no nosso site.'

/** "2026-01-19" -> "segunda-feira, 19 de janeiro". */
function diaPorExtenso(dia: string | null): string {
  if (!dia || !/^\d{4}-\d{2}-\d{2}/.test(dia)) return ''
  const data = new Date(`${dia.slice(0, 10)}T12:00:00Z`)
  if (Number.isNaN(data.getTime())) return ''
  return new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(data)
}

function reais(valor: number | null): string {
  return valor === null || !Number.isFinite(valor)
    ? ''
    : new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(valor)
}

/** Quadro com "rótulo: valor" (curso, início, horário, local). Linhas sem valor ficam de fora. */
function quadro(linhas: [string, string][]): string {
  const cheias = linhas.filter(([, valor]) => valor.trim())
  if (!cheias.length) return ''
  const html = cheias.map(([rotulo, valor]) => `<tr>
    <td style="padding:6px 12px 6px 0;font-family:${FONTE};font-size:14px;line-height:1.5;color:#475569;vertical-align:top;white-space:nowrap;">${limpo(rotulo)}</td>
    <td style="padding:6px 0;font-family:${FONTE};font-size:15px;line-height:1.5;color:#0f172a;">${limpo(valor)}</td>
  </tr>`).join('\n')
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 20px;border:1px solid #e2e8f0;border-radius:10px;">
  <tr><td style="padding:10px 16px;"><table role="presentation" cellpadding="0" cellspacing="0" border="0">${html}</table></td></tr>
</table>`
}

function quadroTexto(linhas: [string, string][]): string {
  return linhas.filter(([, valor]) => valor.trim()).map(([rotulo, valor]) => `${rotulo}: ${valor}`).join('\n')
}

/** Boas-vindas: 1 = matrícula confirmada; 2 = lembrete antes da primeira aula. */
export function emailBoasVindas(passo: number, d: DadosInscricaoEmail): EmailPronto {
  const nome = primeiroNome(d.nome)
  const curso = d.curso?.trim() || ''
  const linhas: [string, string][] = [
    ['Curso', curso],
    ['Início', diaPorExtenso(d.inicio)],
    ['Dias', d.agenda?.trim() || ''],
    ['Horário', d.horario?.trim() || ''],
    ['Local', LOCAL]
  ]
  const rodapeTexto = `\n\nAgzap Academy · ${LOCAL}\nNão quer mais receber? ${d.linkSair}`

  if (passo === 2) {
    const quando = diaPorExtenso(d.inicio)
    const titulo = quando ? `Sua aula começa ${quando}` : 'Sua aula está chegando'
    const previa = 'Confira o dia, o horário e o endereço da sua turma.'
    return {
      assunto: nome ? `${nome}, sua aula está chegando` : 'Sua aula está chegando',
      previa,
      html: moldura({
        previa,
        titulo,
        site: d.site,
        linkSair: d.linkSair,
        motivo: MOTIVO_INSCRICAO,
        corpo: [
          paragrafo(`${nome ? `Olá, ${limpo(nome)}!` : 'Olá!'} Passando para lembrar que a sua turma${curso ? ` de <strong style="font-weight:600;color:#0f172a;">${limpo(curso)}</strong>` : ''} está para começar.`),
          quadro(linhas),
          paragrafo('As aulas são presenciais. Chegue uns 10 minutos antes no primeiro dia para a gente te receber com calma.'),
          paragrafo('Se não puder ir ou tiver alguma dúvida, é só responder este e-mail.')
        ].join('\n')
      }),
      texto: `${nome ? `Olá, ${nome}!` : 'Olá!'} Passando para lembrar que a sua turma${curso ? ` de ${curso}` : ''} está para começar.\n\n${quadroTexto(linhas)}\n\nAs aulas são presenciais. Chegue uns 10 minutos antes no primeiro dia.\n\nSe não puder ir ou tiver alguma dúvida, é só responder este e-mail.${rodapeTexto}`
    }
  }

  const titulo = 'Sua matrícula está confirmada'
  const previa = 'Recebemos o seu pagamento. Veja o dia, o horário e o endereço das aulas.'
  return {
    assunto: nome ? `${nome}, sua matrícula está confirmada` : 'Sua matrícula está confirmada',
    previa,
    html: moldura({
      previa,
      titulo,
      site: d.site,
      linkSair: d.linkSair,
      motivo: MOTIVO_INSCRICAO,
      corpo: [
        paragrafo(`${nome ? `Olá, ${limpo(nome)}!` : 'Olá!'} Recebemos o seu pagamento e a sua vaga${curso ? ` no curso <strong style="font-weight:600;color:#0f172a;">${limpo(curso)}</strong>` : ''} está garantida. Seja bem-vindo à Agzap Academy.`),
        quadro(linhas),
        paragrafo('Guarde este e-mail: ele tem as informações da sua turma. As aulas são presenciais.'),
        paragrafo('Qualquer dúvida até lá, é só responder este e-mail que a gente te ajuda.')
      ].join('\n')
    }),
    texto: `${nome ? `Olá, ${nome}!` : 'Olá!'} Recebemos o seu pagamento e a sua vaga${curso ? ` no curso ${curso}` : ''} está garantida. Seja bem-vindo à Agzap Academy.\n\n${quadroTexto(linhas)}\n\nGuarde este e-mail: ele tem as informações da sua turma. As aulas são presenciais.\n\nQualquer dúvida, é só responder este e-mail.${rodapeTexto}`
  }
}

/** Pagamento pendente: 1 = primeiro lembrete; 2 = última mensagem. Os tempos vêm do painel. */
export function emailPagamentoPendente(passo: number, d: DadosInscricaoEmail): EmailPronto {
  const nome = primeiroNome(d.nome)
  const curso = d.curso?.trim() || ''
  const linhas: [string, string][] = [['Curso', curso], ['Valor', reais(d.valor)], ['Formas de pagamento', 'Pix ou cartão de crédito']]
  const rodapeTexto = `\n\nAgzap Academy · ${LOCAL}\nNão quer mais receber? ${d.linkSair}`
  const ola = nome ? `Olá, ${limpo(nome)}!` : 'Olá!'
  const olaTexto = nome ? `Olá, ${nome}!` : 'Olá!'

  if (passo === 2) {
    const titulo = 'Seu link de pagamento continua disponível'
    const previa = 'Esta é a última mensagem que mandamos sobre o pagamento da sua matrícula.'
    return {
      assunto: nome ? `${nome}, seu link de pagamento continua disponível` : 'Seu link de pagamento continua disponível',
      previa,
      html: moldura({
        previa,
        titulo,
        site: d.site,
        linkSair: d.linkSair,
        motivo: MOTIVO_INSCRICAO,
        corpo: [
          paragrafo(`${ola} A sua matrícula${curso ? ` no curso <strong style="font-weight:600;color:#0f172a;">${limpo(curso)}</strong>` : ''} continua aguardando o pagamento.`),
          quadro(linhas),
          botao('Pagar minha matrícula', d.linkPagar),
          paragrafo('Esta é a última mensagem que mandamos sobre isso. Se você já pagou, pode desconsiderar. Se teve algum problema na hora de pagar, responda este e-mail que a gente resolve com você.')
        ].join('\n')
      }),
      texto: `${olaTexto} A sua matrícula${curso ? ` no curso ${curso}` : ''} continua aguardando o pagamento.\n\n${quadroTexto(linhas)}\n\nPagar: ${d.linkPagar}\n\nEsta é a última mensagem que mandamos sobre isso. Se você já pagou, pode desconsiderar. Se teve algum problema, responda este e-mail.${rodapeTexto}`
    }
  }

  const titulo = 'Falta só o pagamento da sua matrícula'
  const previa = 'Seus dados já estão salvos. É só pagar com Pix ou cartão.'
  return {
    assunto: nome ? `${nome}, falta só o pagamento da sua matrícula` : 'Falta só o pagamento da sua matrícula',
    previa,
    html: moldura({
      previa,
      titulo,
      site: d.site,
      linkSair: d.linkSair,
      motivo: MOTIVO_INSCRICAO,
      corpo: [
        paragrafo(`${ola} Você preencheu a sua matrícula${curso ? ` no curso <strong style="font-weight:600;color:#0f172a;">${limpo(curso)}</strong>` : ''} e os seus dados já estão salvos. Para confirmar, falta só o pagamento.`),
        quadro(linhas),
        botao('Pagar minha matrícula', d.linkPagar),
        paragrafo('No Pix, a confirmação sai na hora. Se você já pagou, pode desconsiderar este e-mail. Ficou com alguma dúvida? É só responder.')
      ].join('\n')
    }),
    texto: `${olaTexto} Você preencheu a sua matrícula${curso ? ` no curso ${curso}` : ''} e os seus dados já estão salvos. Para confirmar, falta só o pagamento.\n\n${quadroTexto(linhas)}\n\nPagar: ${d.linkPagar}\n\nNo Pix, a confirmação sai na hora. Se você já pagou, pode desconsiderar este e-mail.${rodapeTexto}`
  }
}

/** Qualquer e-mail de fluxo com dados de exemplo (prévia e teste do painel). */
export function emailDeExemplo(fluxo: FluxoEmail, passo: number, site: string, linkSair: string): EmailPronto {
  if (fluxo === 'recuperacao') {
    return emailRecuperacao(passo, { nome: 'Maria da Silva', curso: 'IA na Prática', link: `${site}/matricula`, linkSair, site })
  }
  const dados: DadosInscricaoEmail = {
    nome: 'Maria da Silva',
    curso: 'IA na Prática',
    valor: 297,
    inicio: '2026-12-07',
    horario: '18h às 21h',
    agenda: 'Segunda, quarta e sexta',
    linkPagar: `${site}/matricula`,
    linkSair,
    site
  }
  return fluxo === 'boas_vindas' ? emailBoasVindas(passo, dados) : emailPagamentoPendente(passo, dados)
}

// ---- Campanhas (e-mail escrito pela equipe) -----------------------------------

export interface ConteudoCampanha {
  assunto: string
  previa: string
  titulo: string
  /** Texto simples: linha em branco separa os parágrafos; {nome} vira o primeiro nome. */
  texto: string
  imagemUrl: string | null
  botaoRotulo: string | null
  botaoLink: string | null
}

/** Troca {nome} pelo primeiro nome; sem nome, tira a marca e a vírgula que sobra. */
function comNome(texto: string, nome: string): string {
  if (nome) return texto.replace(/\{nome\}/gi, nome)
  return texto.replace(/,?\s*\{nome\}/gi, '')
}

function linkSeguro(link: string | null): string {
  const l = link?.trim() ?? ''
  return /^https:\/\/[^\s"'<>]+$/i.test(l) ? l : ''
}

export function emailCampanha(c: ConteudoCampanha, pessoa: { nome: string | null, linkSair: string, site: string }): EmailPronto {
  const nome = primeiroNome(pessoa.nome ?? '')
  const titulo = comNome(c.titulo.trim(), nome)
  const texto = comNome(c.texto.replace(/\r\n?/g, '\n').trim(), nome)
  const paragrafos = texto.split(/\n{2,}/).map(p => p.trim()).filter(Boolean)
  const imagem = linkSeguro(c.imagemUrl)
  const link = linkSeguro(c.botaoLink)
  const rotulo = c.botaoRotulo?.trim() ?? ''
  const previa = comNome(c.previa.trim(), nome)

  const corpo = [
    imagem
      ? `<img src="${limpo(imagem)}" width="496" alt="" style="display:block;border:0;width:100%;max-width:496px;height:auto;border-radius:10px;margin:0 0 20px;">`
      : '',
    ...paragrafos.map(p => paragrafo(limpo(p).replace(/\n/g, '<br>'))),
    link && rotulo ? botao(rotulo, link) : ''
  ].filter(Boolean).join('\n')

  return {
    assunto: comNome(c.assunto.trim(), nome),
    previa,
    html: moldura({
      previa,
      titulo,
      corpo,
      site: pessoa.site,
      linkSair: pessoa.linkSair,
      motivo: 'Você recebeu este e-mail porque faz parte dos contatos da Agzap Academy.'
    }),
    texto: `${titulo}\n\n${paragrafos.join('\n\n')}${link && rotulo ? `\n\n${rotulo}: ${link}` : ''}\n\nAgzap Academy · ${LOCAL}\nNão quer mais receber? ${pessoa.linkSair}`
  }
}

/** Lê os campos de uma campanha vindos do painel (prévia e teste), já aparados e limitados. */
export function conteudoDaCampanha(corpo: Record<string, unknown> | null | undefined): ConteudoCampanha {
  const texto = (v: unknown, limite: number) => String(v ?? '').slice(0, limite)
  return {
    assunto: texto(corpo?.assunto, 150),
    previa: texto(corpo?.previa, 150),
    titulo: texto(corpo?.titulo, 120),
    texto: texto(corpo?.texto, 5000),
    imagemUrl: texto(corpo?.imagemUrl, 500) || null,
    botaoRotulo: texto(corpo?.botaoRotulo, 40) || null,
    botaoLink: texto(corpo?.botaoLink, 500) || null
  }
}
