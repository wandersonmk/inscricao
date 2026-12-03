import { z } from 'zod'
import type { TipoCampo } from '#shared/types/formularios'
import type { RascunhoPalestra } from '#shared/types/palestras'
import { CORES_FORMULARIO, TIPOS_CAMPO } from '#shared/utils/formularios'
import { TIPOS_CAMPO_PALESTRA, camposDaPalestra, dataHoraDaPalestra } from '#shared/utils/palestras'
import { falhaClaude, gerarComFormato } from '../../utils/claude'
import { exigirEquipe } from '../../utils/equipe'

// POST /api/ia/palestra (equipe): monta uma palestra a partir de um pedido em
// texto (título, descrição, data e local se foram ditos, e sugestão de campos
// para captar na inscrição). Não salva: o painel abre o cadastro preenchido e
// a equipe confere data, hora e local antes de salvar.

const CampoIA = z.object({
  tipo: z.enum(TIPOS_CAMPO_PALESTRA as [TipoCampo, ...TipoCampo[]]),
  rotulo: z.string(),
  ajuda: z.string(),
  obrigatorio: z.boolean(),
  opcoes: z.array(z.string()),
  min: z.number().int(),
  max: z.number().int(),
  rotulo_min: z.string(),
  rotulo_max: z.string()
})

const PalestraIA = z.object({
  titulo: z.string(),
  descricao: z.string(),
  palestrante: z.string().nullable(),
  data: z.string().nullable(),
  hora: z.string().nullable(),
  duracao_min: z.number().int().nullable(),
  local: z.string().nullable(),
  endereco: z.string().nullable(),
  vagas: z.number().int().nullable(),
  campos: z.array(CampoIA),
  cor: z.string(),
  explicacao: z.string()
})

/** Texto limpo: espaços sobrando e aspas nas pontas saem; vazio vira null. */
function limpar(texto: string | null | undefined, max: number): string | null {
  const t = (texto ?? '').replace(/[ \t]+/g, ' ').trim().replace(/^["“”]+|["“”]+$/g, '').trim()
  return t ? t.slice(0, max) : null
}

/** Link de convite de grupo (WhatsApp ou Telegram) no pedido: tirado do texto aqui, sem passar pela IA. */
function linkDoGrupo(pedido: string): string | null {
  const achado = /https:\/\/(?:chat\.whatsapp\.com|t\.me|telegram\.me)\/[^\s"'<>]+/i.exec(pedido)?.[0]
  const link = achado?.replace(/[.,;:!?)\]]+$/, '')
  return link && link.length <= 500 ? link : null
}

function hojeEmBrasilia(): { iso: string, extenso: string } {
  const agora = new Date()
  const iso = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(agora)
  const extenso = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(agora)
  return { iso, extenso }
}

export default defineEventHandler(async (event): Promise<RascunhoPalestra> => {
  await exigirEquipe(event)
  const corpo = await readBody<{ pedido?: unknown } | null>(event).catch(() => null)
  const pedido = String(corpo?.pedido ?? '').trim()
  if (pedido.length < 3) throw createError({ statusCode: 400, statusMessage: 'Conte como é a palestra.' })
  if (pedido.length > 2000) throw createError({ statusCode: 400, statusMessage: 'Pedido muito longo (até 2.000 caracteres).' })

  const hoje = hojeEmBrasilia()
  const tipos = TIPOS_CAMPO_PALESTRA.map(t => `- ${t}: ${TIPOS_CAMPO[t].rotulo}. ${TIPOS_CAMPO[t].dica}`).join('\n')

  const sistema = `Você monta o cadastro de palestras da Agzap Academy, escola de cursos presenciais em Salto/SP (tecnologia, aplicativos e inteligência artificial). A palestra ganha um link de inscrição, aberto quase sempre no celular. Quem se inscreve informa nome e WhatsApp no primeiro passo (isso já é fixo) e depois responde aos campos extras que você sugerir. No fim, recebe um ingresso com QR Code.

Hoje é ${hoje.extenso} (${hoje.iso}), horário de Brasília.

Regras:
- Tudo em português do Brasil, sem emojis.
- "titulo": nome da palestra, curto e atraente (até 120 caracteres).
- "descricao": 2 a 4 frases convidativas sobre o que a pessoa vai aprender e para quem é (até 600 caracteres). Pode ter quebras de linha.
- "palestrante": só se a pessoa disse quem fala; senão null.
- "data" ("AAAA-MM-DD") e "hora" ("HH:MM", 24 horas): só se a pessoa disse. Datas no formato brasileiro são dia/mês. Se vier só dia e mês, use a próxima vez que essa data acontece a partir de hoje. Nunca invente: sem data ou hora ditas, null (a equipe escolhe depois).
- "duracao_min": duração em minutos, só se foi dita (ex.: "das 19h às 21h" = 120); senão null.
- "local" e "endereco": só se foram ditos. Se disser que é na escola (Agzap Academy), use local "Agzap Academy" e endereço "Av. Dom Pedro II, 131 · Centro · Salto/SP". Online: local "Online" e endereço null. Senão, null.
- "vagas": só se foi dito; senão null.
- Links que vierem no pedido (como o do grupo do WhatsApp) não entram na descrição: o sistema guarda à parte.
- "campos": de 1 a 4 campos extras úteis para a equipe (NÃO inclua nome nem WhatsApp, que já são pedidos). Bons exemplos: e-mail (opcional), cidade, profissão ou área, se já usa o tema da palestra, como soube da palestra, o que espera aprender. Prefira escolhas (escolha, multipla, lista, sim_nao, escala): são rápidas no celular. Obrigatório só o essencial. Se a pessoa pediu campos específicos, use exatamente os que ela pediu.
- Em cada campo: "ajuda" é uma frase curta ou ""; "opcoes" só para escolha, multipla e lista (2 a 6 opções curtas), nos outros []; "min"/"max" só para escala (ex.: 0 e 10), nos outros 0 e 0; "rotulo_min"/"rotulo_max" para as pontas da escala ou "".
- "cor": uma destas cores: ${CORES_FORMULARIO.join(', ')}.
- "explicacao": 1 ou 2 frases para a equipe dizendo o que você montou e o que falta conferir (data, hora ou local, se não vieram).

Tipos de campo permitidos:
${tipos}`

  let gerado: z.infer<typeof PalestraIA>
  try {
    gerado = await gerarComFormato({ schema: PalestraIA, sistema, pedido: `Monte a palestra. Pedido: ${pedido}`, esforco: 'low' })
  } catch (erro) {
    falhaClaude(erro, 'api/ia/palestra')
  }

  const campos = camposDaPalestra(gerado.campos.map(c => ({
    tipo: c.tipo,
    rotulo: c.rotulo,
    ajuda: c.ajuda,
    obrigatorio: c.obrigatorio,
    opcoes: c.opcoes,
    min: c.tipo === 'escala' ? c.min : undefined,
    max: c.tipo === 'escala' ? c.max : undefined,
    rotuloMin: c.rotulo_min,
    rotuloMax: c.rotulo_max
  })))

  // Data e hora só se existirem de verdade (a equipe confere no cadastro).
  const data = gerado.data && /^\d{4}-\d{2}-\d{2}$/.test(gerado.data) && dataHoraDaPalestra(gerado.data, '12:00') ? gerado.data : null
  const hora = gerado.hora && /^([01]\d|2[0-3]):[0-5]\d$/.test(gerado.hora) ? gerado.hora : null
  const duracao = gerado.duracao_min !== null && gerado.duracao_min >= 10 && gerado.duracao_min <= 1440 ? gerado.duracao_min : null
  const vagas = gerado.vagas !== null && gerado.vagas >= 1 && gerado.vagas <= 100000 ? gerado.vagas : null

  return {
    titulo: limpar(gerado.titulo, 160) ?? 'Palestra',
    descricao: (gerado.descricao ?? '').trim().slice(0, 2000) || null,
    palestrante: limpar(gerado.palestrante, 120),
    data,
    hora,
    duracao_min: duracao,
    local: limpar(gerado.local, 160),
    endereco: limpar(gerado.endereco, 300),
    vagas,
    link_grupo: linkDoGrupo(pedido),
    campos,
    cor: CORES_FORMULARIO.includes(gerado.cor) ? gerado.cor : null,
    explicacao: gerado.explicacao.trim().slice(0, 600)
  }
})
