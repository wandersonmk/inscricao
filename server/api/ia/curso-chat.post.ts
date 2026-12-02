import { z } from 'zod'
import type { Curso } from '#shared/types/academy'
import { MAX_PARCELAS_CARTAO, VALOR_MINIMO_ASAAS } from '#shared/utils/cartao'
import { falhaClaude, gerarComFormato } from '../../utils/claude'
import { exigirEquipe } from '../../utils/equipe'
import { erroDoSupabase, tabelaSupabase } from '../../utils/supabase'

// POST /api/ia/curso-chat (equipe): assistente que monta um curso conversando.
// A cada mensagem a IA (Claude) extrai o que já se sabe do curso, pergunta o
// que falta e, quando tem o necessário, mostra o resumo. Depois que a pessoa
// confirma (pronto), o servidor confere tudo de novo (mesmas regras do
// cadastro do painel) e cria em academy_cursos com o login dela (RLS).

const MAX_MENSAGENS = 30
const MAX_TEXTO = 2000
/** Respostas da IA voltam no histórico; são nossas, então só cortamos. */
const MAX_TEXTO_IA = 4000

const CursoIA = z.object({
  nome: z.string().nullable(),
  subtitulo: z.string().nullable(),
  valor: z.number().nullable(),
  matricula_aberta: z.boolean().nullable(),
  mostrar_na_pre_matricula: z.boolean().nullable(),
  ordem: z.number().int().nullable(),
  parcelas_max: z.number().int().nullable(),
  juros: z.enum(['escola', 'aluno', 'misto']).nullable(),
  sem_juros_ate: z.number().int().nullable(),
  vagas: z.number().int().nullable(),
  carga_horas: z.number().int().nullable(),
  encontros: z.number().int().nullable(),
  inicio: z.string().nullable(),
  agenda: z.string().nullable(),
  horario: z.string().nullable(),
  nivel: z.string().nullable(),
  professor: z.string().nullable(),
  chave_pix: z.string().nullable(),
  pix_titular: z.string().nullable(),
  whatsapp_comprovante: z.string().nullable(),
  link_pagamento: z.string().nullable()
})
type RascunhoCurso = z.infer<typeof CursoIA>

const RespostaIA = z.object({
  resposta: z.string(),
  curso: CursoIA,
  pronto: z.boolean()
})

interface MensagemChat { role: 'user' | 'assistant', content: string }

interface RespostaCursoChat {
  resposta: string
  /** O que a IA já sabe do curso (prévia na tela). */
  curso: RascunhoCurso
  /** Curso criado nesta resposta (só depois da confirmação). */
  criado: Curso | null
}

function lerMensagens(bruto: unknown): MensagemChat[] {
  if (!Array.isArray(bruto) || !bruto.length) throw createError({ statusCode: 400, statusMessage: 'Escreva como é o curso.' })
  if (bruto.length > MAX_MENSAGENS) {
    throw createError({ statusCode: 400, statusMessage: 'A conversa ficou longa demais. Clique em Recomeçar para continuar.' })
  }
  const mensagens = bruto.map((m: { role?: unknown, content?: unknown } | null): MensagemChat => {
    const role = m?.role === 'assistant' ? 'assistant' : m?.role === 'user' ? 'user' : null
    const content = typeof m?.content === 'string' ? m.content.trim() : ''
    if (!role || !content) throw createError({ statusCode: 400, statusMessage: 'Conversa inválida. Clique em Recomeçar.' })
    if (role === 'user' && content.length > MAX_TEXTO) {
      throw createError({ statusCode: 400, statusMessage: `Mensagem muito longa (até ${MAX_TEXTO.toLocaleString('pt-BR')} caracteres).` })
    }
    return { role, content: role === 'assistant' ? content.slice(0, MAX_TEXTO_IA) : content }
  })
  if (mensagens[0]!.role !== 'user' || mensagens[mensagens.length - 1]!.role !== 'user') {
    throw createError({ statusCode: 400, statusMessage: 'Conversa inválida. Clique em Recomeçar.' })
  }
  return mensagens
}

/** Texto limpo: espaços sobrando e aspas nas pontas saem; vazio vira null. */
function limpar(texto: string | null | undefined): string | null {
  const t = (texto ?? '').replace(/\s+/g, ' ').trim().replace(/^["“”]+|["“”]+$/g, '').trim()
  return t || null
}

function normalizarRascunho(c: RascunhoCurso): RascunhoCurso {
  return {
    ...c,
    nome: limpar(c.nome),
    subtitulo: limpar(c.subtitulo),
    inicio: limpar(c.inicio),
    agenda: limpar(c.agenda),
    horario: limpar(c.horario),
    nivel: limpar(c.nivel),
    professor: limpar(c.professor),
    chave_pix: limpar(c.chave_pix),
    pix_titular: limpar(c.pix_titular),
    whatsapp_comprovante: limpar(c.whatsapp_comprovante),
    link_pagamento: limpar(c.link_pagamento)
  }
}

/**
 * As mesmas regras do cadastro do painel (CursoModal) e das restrições da
 * tabela academy_cursos. Devolve a linha pronta para gravar ou os problemas.
 */
function validarCurso(c: RascunhoCurso): { problemas: string[], linha: Record<string, unknown> } {
  const problemas: string[] = []

  function texto(valor: string | null, rotulo: string, max: number, min = 2): string | null {
    if (!valor) return null
    if (valor.length < min || valor.length > max) {
      problemas.push(min > 1 ? `${rotulo}: use de ${min} a ${max} caracteres.` : `${rotulo}: use até ${max} caracteres.`)
      return null
    }
    return valor
  }
  function inteiro(valor: number | null, rotulo: string, min: number, max: number): number | null {
    if (valor === null) return null
    if (!Number.isInteger(valor) || valor < min || valor > max) {
      problemas.push(`${rotulo}: de ${min.toLocaleString('pt-BR')} a ${max.toLocaleString('pt-BR')}.`)
      return null
    }
    return valor
  }

  const nome = c.nome ?? ''
  if (nome.length < 2 || nome.length > 120) problemas.push(nome ? 'Nome do curso: use de 2 a 120 caracteres.' : 'Falta o nome do curso.')

  const matriculaAberta = c.matricula_aberta ?? false
  const valor = c.valor === null ? null : Math.round(c.valor * 100) / 100
  if (valor !== null && (!Number.isFinite(valor) || valor <= 0)) problemas.push('Valor: precisa ser maior que zero.')
  else if (valor !== null && valor < VALOR_MINIMO_ASAAS) problemas.push('Valor: o mínimo é R$ 5,00 (abaixo disso o Asaas não gera Pix nem cartão).')
  else if (valor !== null && valor > 9_999_999.99) problemas.push('Valor: confira o número (alto demais).')
  else if (matriculaAberta && valor === null) problemas.push('Para abrir a matrícula, falta o valor do curso.')

  const link = c.link_pagamento
  if (link && !/^https:\/\/\S+$/i.test(link)) problemas.push('Link de pagamento reserva: precisa começar com https://')

  const ordem = c.ordem ?? 0
  if (!Number.isInteger(ordem) || Math.abs(ordem) > 1_000_000) problemas.push('Ordem na lista: use um número inteiro.')

  const subtitulo = texto(c.subtitulo, 'Frase abaixo do nome', 160)
  const carga = inteiro(c.carga_horas, 'Horas do curso', 1, 1000)
  const vagas = inteiro(c.vagas, 'Vagas da turma', 1, 10000)
  const encontros = inteiro(c.encontros, 'Encontros', 1, 200)
  const agenda = texto(c.agenda, 'Dias das aulas', 120)
  const horario = texto(c.horario, 'Horário', 60)
  const nivel = texto(c.nivel, 'Nível', 40)
  const professor = texto(c.professor, 'Professor', 80)

  // Início: "AAAA-MM-DD" (aceita também "DD/MM/AAAA") e precisa existir no calendário.
  let inicio: string | null = null
  if (c.inicio) {
    const br = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(c.inicio)
    const iso = br ? `${br[3]}-${br[2]}-${br[1]}` : c.inicio
    const data = new Date(`${iso}T00:00:00Z`)
    if (/^\d{4}-\d{2}-\d{2}$/.test(iso) && !Number.isNaN(data.getTime()) && data.toISOString().startsWith(iso)) inicio = iso
    else problemas.push('Início: data inválida (use dia, mês e ano).')
  }

  // Cartão: parcelas = sem juros até; parcelas_max = máximo (igual ao cadastro).
  let parcelas: number | null = null
  let parcelasMax: number | null = null
  const maximo = c.parcelas_max
  if (maximo !== null) {
    if (!Number.isInteger(maximo) || maximo < 1 || maximo > MAX_PARCELAS_CARTAO) {
      problemas.push(`Máximo de parcelas no cartão: de 1 a ${MAX_PARCELAS_CARTAO} (limite do Asaas).`)
    }
    else {
      parcelasMax = maximo
      const juros = c.juros ?? 'escola'
      if (maximo === 1 || juros === 'escola') parcelas = maximo
      else if (juros === 'aluno') parcelas = 1
      else if (maximo < 3) problemas.push('Para misturar parcelas sem juros e com juros, o máximo precisa ser 3x ou mais.')
      else {
        const ate = c.sem_juros_ate
        if (ate === null || !Number.isInteger(ate) || ate < 2 || ate > maximo - 1) {
          problemas.push(`Sem juros até: de 2x a ${maximo - 1}x (menor que o máximo de ${maximo}x).`)
        }
        else parcelas = ate
      }
    }
  }

  const chavePix = texto(c.chave_pix, 'Chave Pix', 140, 1)
  const pixTitular = texto(c.pix_titular, 'Titular da chave Pix', 120)
  const whatsapp = (c.whatsapp_comprovante ?? '').replace(/\D/g, '')
  if (whatsapp && (whatsapp.length < 10 || whatsapp.length > 11)) problemas.push('WhatsApp do comprovante: DDD + número (ex.: (11) 91234-5678).')
  else if (chavePix && !whatsapp) problemas.push('Com a chave Pix direta, falta o WhatsApp que recebe o comprovante.')

  return {
    problemas,
    linha: {
      nome,
      valor,
      link_pagamento: link || null,
      subtitulo,
      carga_horas: carga,
      encontros,
      vagas,
      inicio,
      agenda,
      horario,
      nivel,
      professor,
      parcelas,
      parcelas_max: parcelasMax,
      chave_pix: chavePix,
      pix_titular: pixTitular,
      whatsapp_comprovante: whatsapp || null,
      mostrar_na_pre_matricula: c.mostrar_na_pre_matricula ?? true,
      matricula_aberta: matriculaAberta,
      ordem
    }
  }
}

/** Restrições da tabela academy_cursos em palavras simples. */
const RESTRICOES: Record<string, string> = {
  academy_cursos_nome_check: 'o nome precisa ter de 2 a 120 caracteres',
  academy_cursos_valor_check: 'o valor precisa ser maior que zero',
  academy_cursos_subtitulo_check: 'a frase abaixo do nome precisa ter de 2 a 160 caracteres',
  academy_cursos_parcelas_check: 'as parcelas sem juros estão fora do permitido',
  academy_cursos_parcelas_max_check: `o máximo de parcelas precisa ser de 1 a ${MAX_PARCELAS_CARTAO}`,
  academy_cursos_vagas_check: 'as vagas precisam ser de 1 a 10.000',
  academy_cursos_carga_horas_check: 'as horas precisam ser de 1 a 1.000',
  academy_cursos_encontros_check: 'os encontros precisam ser de 1 a 200',
  academy_cursos_agenda_check: 'os dias das aulas precisam ter de 2 a 120 caracteres',
  academy_cursos_horario_check: 'o horário precisa ter de 2 a 60 caracteres',
  academy_cursos_nivel_check: 'o nível precisa ter de 2 a 40 caracteres',
  academy_cursos_professor_check: 'o nome do professor precisa ter de 2 a 80 caracteres',
  academy_cursos_link_pagamento_check: 'o link de pagamento reserva precisa começar com https://',
  academy_cursos_chave_pix_tamanho: 'a chave Pix pode ter até 140 caracteres',
  academy_cursos_pix_titular_tamanho: 'o titular da chave Pix precisa ter de 2 a 120 caracteres',
  academy_cursos_whatsapp_comprovante_formato: 'o WhatsApp do comprovante precisa ter DDD + número'
}

function motivoDoBanco(erro: unknown): string {
  const status = (erro as { statusCode?: number, status?: number })?.statusCode ?? (erro as { status?: number })?.status
  const dados = erroDoSupabase(erro)
  const texto = `${dados?.message ?? ''} ${dados?.details ?? ''}`
  const restricao = Object.keys(RESTRICOES).find(nome => texto.includes(nome))
  if (restricao) return RESTRICOES[restricao]!
  if (status === 401) return 'seu login no painel expirou. Entre de novo e tente outra vez'
  if (status === 403 || /row-level security/i.test(texto)) return 'seu login não tem permissão para cadastrar cursos'
  return 'o banco de dados recusou o cadastro. Tente de novo em instantes'
}

function mensagemCriado(curso: Curso): string {
  const partes = [`Pronto! Criei o curso **${curso.nome}**.`]
  if (curso.matricula_aberta && curso.valor !== null) partes.push('A matrícula está aberta: ele já aparece no site com o pagamento.')
  else if (curso.mostrar_na_pre_matricula) partes.push('Ele aparece na pré-matrícula; a matrícula fica fechada até você abrir no cadastro.')
  else partes.push('Por enquanto ele não aparece no site (matrícula fechada e fora da pré-matrícula).')
  partes.push('Para ajustar algum detalhe, abra o curso para editar.')
  return partes.join(' ')
}

function hojeEmBrasilia(): { iso: string, extenso: string } {
  const agora = new Date()
  const iso = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(agora)
  const extenso = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(agora)
  return { iso, extenso }
}

export default defineEventHandler(async (event): Promise<RespostaCursoChat> => {
  const token = await exigirEquipe(event)
  const corpo = await readBody<{ mensagens?: unknown, rascunho?: unknown } | null>(event).catch(() => null)
  const mensagens = lerMensagens(corpo?.mensagens)

  // Rascunho que a tela guardou da resposta anterior (ajuda a IA a manter o que já combinou).
  const anterior = CursoIA.safeParse(corpo?.rascunho)
  const rascunhoAnterior = anterior.success && JSON.stringify(anterior.data).length <= 4000 ? anterior.data : null

  const existentes = await tabelaSupabase<Pick<Curso, 'nome' | 'professor'>[]>(
    'academy_cursos?select=nome,professor&order=ordem,nome&limit=200', token).catch(() => [])
  const professores = [...new Set(existentes.map(c => c.professor?.trim()).filter((n): n is string => !!n))]
  const hoje = hojeEmBrasilia()

  const sistema = `Você é o assistente de cadastro de cursos do painel da Agzap Academy, escola de cursos presenciais em Salto/SP (tecnologia, aplicativos e inteligência artificial). Quem fala com você é da equipe da escola. Seu trabalho é conversar para montar o cadastro de UM curso novo; quando a pessoa confirmar o resumo, o sistema cria o curso.

Hoje é ${hoje.extenso} (${hoje.iso}), horário de Brasília.

## Como conversar
- Português do Brasil, direto e profissional, sem emojis. Respostas curtas (até umas 8 linhas, fora o resumo).
- A cada resposta, extraia da conversa tudo o que já se sabe do curso e preencha "curso"; o que não se sabe fica null. Mantenha o que já estava no rascunho, a não ser que a pessoa mude.
- Pergunte de forma objetiva só o que falta e é necessário: no máximo 3 perguntas por vez, numa lista curta. Para o que é opcional, sugira um padrão razoável e diga que dá para mudar.
- Nunca invente data de início, valor, professor, vagas, horas, encontros, horário, dias das aulas, chave Pix, WhatsApp ou link. Se a pessoa não disse, fica null (ou pergunte, se for necessário).
- Formatação: pode usar **negrito** e listas com "- ". Sem títulos (#), sem tabelas, sem falar de JSON nem de nomes técnicos de campos.
- Se pedirem algo fora do cadastro de cursos, diga em uma frase que aqui você só cria cursos novos (para editar um curso que já existe, é no botão de editar da lista).

## O que é necessário
1. Nome do curso (2 a 120 caracteres).
2. Se a matrícula abre agora: o curso aparece no site com o valor e o pagamento (Pix e cartão pelo Asaas). Se a pessoa deu um valor e não falou disso, sugira abrir e confirme no resumo.
3. Valor em reais: necessário para abrir a matrícula; mínimo de R$ 5,00 (abaixo disso o Asaas não cobra). Com a matrícula fechada, o valor é opcional.
4. Pagamento no cartão (quando tem valor): o máximo de parcelas (1 a ${MAX_PARCELAS_CARTAO}, limite do Asaas) e quem paga os juros:
   - "escola": todas as parcelas sem juros para o aluno (ex.: "3x sem juros" = máximo 3, escola);
   - "aluno": à vista sem juros e, parcelado, o aluno paga a taxa do cartão (ex.: "até 12x com juros" = máximo 12, aluno);
   - "misto": sem juros até um número e, acima dele, o aluno paga a taxa (ex.: "3x sem juros ou até 12x" = máximo 12, misto, sem_juros_ate 3). Precisa de máximo 3x ou mais e sem_juros_ate entre 2 e o máximo menos 1.
   Se a pessoa não falar de parcelas, pergunte uma vez. Sem parcelar: parcelas_max = 1 (só à vista). O Pix é sempre à vista. Cada parcela precisa ser de pelo menos R$ 5,00, e o site já limita sozinho.

## Opcional (sugira um padrão ou deixe vazio)
- Frase abaixo do nome (subtitulo, 2 a 160 caracteres): se a pessoa não deu, sugira uma frase curta e profissional a partir do nome e já coloque no rascunho; ela pode trocar.
- Aparece na pré-matrícula (lista de cursos de interesse, sem pagamento): padrão sim.
- Ordem na lista: padrão 0 (menor aparece primeiro).
- Turma (o site mostra só o que estiver preenchido): vagas (1 a 10000; vazio = sem limite), carga_horas (1 a 1000), encontros (1 a 200), inicio, agenda (dias das aulas, ex.: "Terças-feiras" ou "Segundas, quartas e sextas"), horario (ex.: "19h às 22h"), nivel (Iniciante, Intermediário, Avançado ou Todos os níveis) e professor (2 a 80 caracteres). Pergunte uma vez, junto com as outras perguntas, se a pessoa quer informar o que falta da turma; se não quiser, fica null.
- Pagamento reserva (só aparece se o Asaas estiver fora do ar): Pix direto (chave_pix até 140 caracteres, pix_titular, e whatsapp_comprovante com DDD, que é obrigatório quando tem chave Pix) e link_pagamento (InfinitePay, começa com https://). Não pergunte; preencha só se a pessoa falar.

## Formatos do "curso"
- valor: número em reais (R$ 297 = 297; R$ 1.297,90 = 1297.9).
- inicio: "AAAA-MM-DD". Datas ditas no formato brasileiro são dia/mês. Se vier só dia e mês (ex.: "9/1"), use a próxima vez que essa data acontece a partir de hoje e mostre no resumo a data completa com o dia da semana.
- whatsapp_comprovante: só os números, com DDD.
- juros e sem_juros_ate só valem com parcelas_max de 2 ou mais; sem_juros_ate só no modo "misto" (nos outros, null).
- Textos sem aspas e sem espaços sobrando.

## Resumo e confirmação
- Quando tiver o necessário, mostre um resumo em lista com tudo o que vai ser criado (nome, frase, matrícula aberta ou fechada, pré-matrícula, valor e parcelas, e a turma, dizendo "não informado" no que ficar vazio) e pergunte se pode criar. Nessa resposta, pronto = false.
- pronto = true SÓ quando a última mensagem da pessoa confirma, sem pedir mudança, o resumo que você mostrou na sua mensagem anterior (ex.: "sim", "pode criar", "ok", "confirmo"). Se ela confirmar e pedir alguma mudança junto, aplique a mudança, mostre o resumo de novo e pergunte outra vez (pronto = false).
- Com pronto = true, "resposta" é uma frase curta (ex.: "Perfeito, criando o curso.") e "curso" traz exatamente o que estava no resumo confirmado.
- Se uma mensagem sua anterior disse que não conseguiu criar e explicou o motivo, ajude a corrigir e mostre o resumo de novo antes de criar.

## Cursos que já existem (se o nome for igual ou muito parecido, avise antes de criar)
${existentes.length ? existentes.map(c => `- ${c.nome}`).join('\n') : '- (nenhum)'}

## Professores já cadastrados (se for a mesma pessoa, use o nome escrito igual)
${professores.length ? professores.map(n => `- ${n}`).join('\n') : '- (nenhum)'}

## Rascunho atual (o que você extraiu na resposta anterior)
${rascunhoAnterior ? JSON.stringify(rascunhoAnterior) : '(nenhum ainda)'}`

  let saida: z.infer<typeof RespostaIA>
  try {
    saida = await gerarComFormato({ schema: RespostaIA, sistema, mensagens, esforco: 'low' })
  } catch (erro) {
    falhaClaude(erro, 'api/ia/curso-chat')
  }

  const curso = normalizarRascunho(saida.curso)
  const resposta = saida.resposta.trim().slice(0, MAX_TEXTO_IA) || 'Pode me contar mais sobre o curso?'
  if (!saida.pronto) return { resposta, curso, criado: null }

  // Só cria depois de um resumo mostrado antes (nunca na primeira mensagem).
  if (!mensagens.some(m => m.role === 'assistant')) {
    return { resposta: 'Antes de criar, confira os dados na prévia e me diga **pode criar** para eu cadastrar o curso.', curso, criado: null }
  }

  const { problemas, linha } = validarCurso(curso)
  if (problemas.length) {
    return {
      resposta: `Antes de criar, preciso ajustar:\n${problemas.map(p => `- ${p}`).join('\n')}\n\nMe diga como prefere corrigir que eu mostro o resumo de novo.`,
      curso,
      criado: null
    }
  }

  try {
    const [criado] = await tabelaSupabase<Curso[]>('academy_cursos', token, { method: 'POST', body: linha })
    if (!criado) throw new Error('o banco não devolveu o curso criado')
    return { resposta: mensagemCriado(criado), curso, criado }
  } catch (erro) {
    console.error('[api/ia/curso-chat] não criou o curso:', erroDoSupabase(erro) ?? erro)
    return {
      resposta: `Não consegui criar o curso: ${motivoDoBanco(erro)}. Me diga como prefere corrigir que eu ajusto e mostro o resumo de novo.`,
      curso,
      criado: null
    }
  }
})
