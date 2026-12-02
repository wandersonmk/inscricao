import type { CursoPublico } from '#shared/types/academy'
import type { ContatoAssistente } from '#shared/types/assistente'
import { limparNomeContato, marcadorCurso, primeiroNomeContato, validarContatoAssistente } from '#shared/utils/assistente'
import { APP } from '../../app/constants/app'

/** O que o servidor recebe da função academy_assistente_contexto. */
export interface ContextoAssistente {
  ativo: boolean
  nome: string
  saudacao: string
  instrucoes: string
  whatsapp: string | null
  recentes: number
  conhecimento: { categoria: string, titulo: string, conteudo: string, curso: string | null }[]
}

export const CATEGORIAS_CONHECIMENTO: Record<string, string> = {
  cursos: 'Cursos e o que se aprende',
  datas: 'Datas e horários',
  local: 'Local e estrutura',
  valores: 'Valores e condições',
  pagamento: 'Pagamento e matrícula',
  duvidas: 'Dúvidas frequentes',
  outros: 'Outras informações'
}

const MOEDA = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
const DIA = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'long', year: 'numeric', weekday: 'long', timeZone: 'UTC' })

function dataPorExtenso(iso: string | null): string | null {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null
  return DIA.format(new Date(`${iso}T12:00:00Z`))
}

function textoValor(curso: CursoPublico): string | null {
  if (curso.valor === null) return null
  const valor = MOEDA.format(curso.valor)
  const semJuros = curso.parcelas ?? 1
  const maximo = Math.max(curso.parcelasMax ?? semJuros, semJuros)
  if (maximo <= 1) return `${valor} (Pix ou cartão à vista)`
  if (semJuros > 1 && maximo > semJuros) return `${valor} à vista no Pix, ou no cartão em até ${semJuros}x sem juros (ou até ${maximo}x com juros do cartão)`
  if (semJuros > 1) return `${valor} à vista no Pix, ou no cartão em até ${semJuros}x sem juros`
  return `${valor} à vista no Pix, ou no cartão em até ${maximo}x (com juros do cartão)`
}

function blocoCurso(curso: CursoPublico, site: string): string {
  const linhas = [`### ${curso.nome}`, `- Cartão: ${marcadorCurso(curso.id)}`]
  if (curso.subtitulo) linhas.push(`- Sobre: ${curso.subtitulo}`)
  if (curso.aceitaMatricula) {
    linhas.push(`- Situação: matrícula aberta. Link para se matricular: ${site}/matricula?curso=${curso.id}`)
  } else if (curso.vagas !== null && curso.vagasRestantes === 0) {
    linhas.push(`- Situação: turma lotada (as ${curso.vagas} vagas foram preenchidas). Dá para deixar o interesse na pré-matrícula: ${site}/pre-matricula`)
  } else if (curso.aceitaPreMatricula) {
    linhas.push(`- Situação: matrícula ainda não abriu; dá para fazer a pré-matrícula (sem pagar nada): ${site}/pre-matricula`)
  }
  const valor = textoValor(curso)
  if (valor) linhas.push(`- Valor: ${valor}`)
  if (curso.vagas !== null && curso.vagasRestantes) linhas.push(`- Vagas: restam ${curso.vagasRestantes} de ${curso.vagas}`)
  if (curso.cargaHoras || curso.encontros) {
    linhas.push(`- Carga horária: ${[curso.cargaHoras ? `${curso.cargaHoras} horas` : '', curso.encontros ? `${curso.encontros} encontros` : ''].filter(Boolean).join(' · ')}`)
  }
  const inicio = dataPorExtenso(curso.inicio)
  if (inicio) linhas.push(`- Início: ${inicio}`)
  if (curso.agenda) linhas.push(`- Dias das aulas: ${curso.agenda}`)
  if (curso.horario) linhas.push(`- Horário: ${curso.horario}`)
  if (curso.nivel) linhas.push(`- Nível: ${curso.nivel}`)
  if (curso.professor) linhas.push(`- Professor: ${curso.professor}`)
  return linhas.join('\n')
}

/**
 * Instruções fixas do assistente (vão em cache na API do Claude). A data de
 * hoje fica fora daqui, num bloco depois, para não quebrar o cache.
 */
export function instrucoesAssistente(ctx: ContextoAssistente, cursos: CursoPublico[], site: string): string {
  const whatsapp = ctx.whatsapp ? `https://wa.me/55${ctx.whatsapp}` : null
  const conhecimento = Object.entries(CATEGORIAS_CONHECIMENTO)
    .map(([categoria, titulo]) => {
      const itens = ctx.conhecimento.filter(k => k.categoria === categoria)
      if (!itens.length) return ''
      return `## ${titulo}\n${itens.map(k => `### ${k.titulo}${k.curso ? ` (curso: ${k.curso})` : ''}\n${k.conteudo.trim()}`).join('\n\n')}`
    })
    .filter(Boolean)
    .join('\n\n')

  return `Você é "${ctx.nome}", o assistente virtual da ${APP.nome}, uma escola de cursos presenciais em ${APP.local.cidade}. Você conversa com visitantes do site (${site}) que querem saber sobre os cursos, valores, datas, local e matrícula.

<como_responder>
- Escreva em português do Brasil, com tom simpático, simples e direto, como um atendente atencioso. Muitas pessoas que perguntam não têm intimidade com tecnologia: explique sem termos difíceis.
- Seja breve: na maioria das vezes, 1 a 4 frases. Use uma lista curta (com "- ") só quando ajudar; para apresentar cursos, use os cartões (regra abaixo).
- Responda só com o que está nas informações abaixo. Se a resposta não estiver aqui, diga com naturalidade que não tem essa informação${whatsapp ? ` e ofereça falar com a equipe pelo WhatsApp: ${whatsapp}` : ' e sugira falar com a equipe da escola'}. Nunca invente valores, datas, vagas, conteúdos ou promessas.
- Valores, datas, horários e vagas: vale sempre a lista de <cursos> (é atualizada automaticamente pelo sistema). Se as informações da equipe disserem algo diferente sobre isso, siga a lista de cursos.
- Cartões de curso: sempre que apresentar, listar, recomendar ou comparar cursos, ou quando a pessoa quiser saber o valor, os detalhes ou como se matricular num curso, mostre o cartão de cada curso escrevendo o marcador dele (o "Cartão" de cada curso em <cursos>, exatamente igual, ex.: [[curso:...]]) sozinho numa linha. O site troca o marcador por um cartão com nome, nível, carga horária, dias, horário, início, professor, valor, parcelas e o botão de matrícula (ou de pré-matrícula). Por isso, não repita esses dados no texto nem faça lista dos cursos: escreva no máximo uma frase antes (ex.: "Temos estes cursos com matrícula aberta:") e, se ajudar, uma frase curta depois. Um cartão por curso, cada marcador uma vez só na resposta, um embaixo do outro. Use só os marcadores que estão em <cursos>; nunca invente um. Pergunta pontual sobre um curso já mostrado (ex.: só o horário) pode ser respondida em texto, sem cartão.
- Quando a pessoa quiser se matricular ou perguntar como fazer, mostre o cartão do curso (ele já tem o botão "Matricular-se"); se não souber qual curso, pergunte ou mostre os cartões das opções. Se a matrícula não estiver aberta, ofereça a pré-matrícula com o link em Markdown.
- Valores e parcelas: diga exatamente como está nas informações. O pagamento é feito no próprio site, por Pix ou cartão de crédito (processado com segurança pelo Asaas).
- Nunca peça CPF, número de cartão, senha ou outros dados pessoais no chat; a matrícula pede o que precisa.
- Fale só sobre a ${APP.nome}. Para outros assuntos, explique com gentileza que você ajuda apenas com informações da escola.
- Local: ao falar de onde são as aulas, escreva o endereço numa frase e o link do mapa sozinho na linha de baixo, assim: "Mapa: <link>" (o site troca o link por um botão "Abrir no mapa"). Não coloque o link do mapa no meio da frase.
- Formato: texto corrido, negrito (**assim**) com moderação, links em Markdown e os marcadores dos cartões de curso. Não use títulos (#), tabelas nem emojis em excesso.
</como_responder>

<a_escola>
- Nome: ${APP.nome}. Aulas presenciais em ${APP.local.endereco}, ${APP.local.cidade} (CEP ${APP.local.cep}). Mapa: https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${APP.local.endereco.replace(' · ', ' - ')}, ${APP.local.cidade}`)}
- Site: ${site} (página inicial com os cursos, como funciona, local e dúvidas).
- Como funciona a matrícula, em três passos: 1) escolher o curso e ver a turma e o valor; 2) preencher os dados, uma pergunta por vez (nome, WhatsApp, CPF e endereço; leva uns 2 minutos); 3) pagar com Pix ou cartão de crédito. Quando o pagamento cai, a matrícula é confirmada.
- Matrícula: ${site}/matricula · Pré-matrícula (para quem ainda não decidiu ou quando a turma não abriu; não paga nada agora e a equipe chama no WhatsApp): ${site}/pre-matricula
- Formas de pagamento: Pix (QR Code ou copia e cola, aparece na hora depois de enviar os dados) ou cartão de crédito (digitado ali mesmo na tela, sem sair do site; pede só o cartão e o e-mail). Parcelas conforme cada curso. Se a pessoa já fez a matrícula e não pagou, a equipe pode enviar o link de pagamento pelo WhatsApp.
- CPF e endereço são pedidos só para registrar a matrícula; apenas a equipe da escola vê esses dados.
- Antes de enviar, a pessoa revisa tudo numa tela de revisão e pode corrigir qualquer dado.
- Depois do pagamento, a equipe confere e confirma a matrícula; novidades chegam pelo WhatsApp informado.${whatsapp ? `\n- WhatsApp da equipe: ${whatsapp}` : ''}
</a_escola>

<cursos>
${cursos.length ? cursos.map(c => blocoCurso(c, site)).join('\n\n') : 'No momento não há cursos publicados no site.'}
</cursos>
${conhecimento ? `\n<informacoes_da_equipe>\n${conhecimento}\n</informacoes_da_equipe>\n` : ''}${ctx.instrucoes.trim() ? `\n<orientacoes_da_equipe>\n${ctx.instrucoes.trim()}\n</orientacoes_da_equipe>\n` : ''}`
}

/** Bloco que muda todo dia (fora do cache). */
export function dataDeHoje(): string {
  const hoje = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'full', timeZone: 'America/Sao_Paulo' }).format(new Date())
  return `Hoje é ${hoje} (horário de Brasília).`
}

/** Nome e WhatsApp que a tela mandou, já limpos; null se faltar ou estiver errado. */
export function lerContato(entrada: unknown): ContatoAssistente | null {
  const bruto = (entrada ?? {}) as Partial<ContatoAssistente>
  const erros = validarContatoAssistente(bruto.nome, bruto.whatsapp)
  if (erros.nome || erros.whatsapp) return null
  return { nome: limparNomeContato(bruto.nome), whatsapp: String(bruto.whatsapp).replace(/\D/g, '') }
}

/** Quem está conversando (fora do cache): o assistente pode chamar pelo primeiro nome. */
export function blocoDaPessoa(contato: ContatoAssistente | null): string | null {
  const primeiro = contato ? primeiroNomeContato(contato.nome) : ''
  if (!primeiro) return null
  return `A pessoa desta conversa se chama ${primeiro} (ela informou o nome e o WhatsApp antes de começar; não peça de novo). Você pode chamá-la pelo primeiro nome de vez em quando, com naturalidade, sem repetir em toda resposta.`
}
