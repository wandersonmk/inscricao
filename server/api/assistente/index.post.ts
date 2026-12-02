import { BETA_RESERVA, MODELO_CLAUDE, clienteClaude, falhaClaude } from '../../utils/claude'
import { blocoDaPessoa, dataDeHoje, instrucoesAssistente, lerContato, type ContextoAssistente } from '../../utils/assistente'
import { carregarCursosPublicos } from '../../utils/cursos'
import { exigirEquipe } from '../../utils/equipe'
import { createHash } from 'node:crypto'
import type { MensagemAssistente, PedidoAssistente } from '#shared/types/assistente'

// POST /api/assistente: uma pergunta ao assistente do site. Responde em texto
// corrido, aos pedaços (streaming), para a resposta aparecer enquanto o
// Claude escreve. Limites contra abuso: pergunta curta, conversa com no
// máximo MAX_PERGUNTAS e POR_HORA perguntas por visitante (ou IP) por hora.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const MAX_PERGUNTAS = 25
const POR_HORA = 40
const TAMANHO_PERGUNTA = 800
const TAMANHO_RESPOSTA = 4000

/** Mantém só o que importa: começa na pessoa, alterna os lados, corta textos longos. */
function limparConversa(entrada: unknown): MensagemAssistente[] {
  if (!Array.isArray(entrada)) return []
  const saida: MensagemAssistente[] = []
  for (const item of entrada.slice(-2 * MAX_PERGUNTAS)) {
    const role = (item as MensagemAssistente)?.role
    const bruto = (item as MensagemAssistente)?.content
    if ((role !== 'user' && role !== 'assistant') || typeof bruto !== 'string') continue
    const content = bruto.trim().slice(0, role === 'user' ? TAMANHO_PERGUNTA : TAMANHO_RESPOSTA)
    if (!content) continue
    if (!saida.length && role === 'assistant') continue
    const ultima = saida.at(-1)
    if (ultima?.role === role) ultima.content = `${ultima.content}\n${content}`
    else saida.push({ role, content })
  }
  return saida
}

export default defineEventHandler(async (event) => {
  const corpo = await readBody<Partial<PedidoAssistente> | null>(event).catch(() => null)
  const mensagens = limparConversa(corpo?.mensagens)
  if (!mensagens.length || mensagens.at(-1)!.role !== 'user') {
    throw createError({ statusCode: 400, statusMessage: 'Escreva sua pergunta.' })
  }

  // Teste pelo painel: precisa do login da equipe; funciona com o assistente desligado.
  const teste = corpo?.teste === true
  if (teste) await exigirEquipe(event)

  const conversa = String(corpo?.conversa ?? '')
  const visitante = String(corpo?.visitante ?? '')
  if (!teste && (!UUID.test(conversa) || !UUID.test(visitante))) {
    throw createError({ statusCode: 400, statusMessage: 'Conversa sem identificação.' })
  }
  // No site a conversa só começa depois do nome e do WhatsApp (o lead).
  const contato = teste ? null : lerContato(corpo?.contato)
  if (!teste && !contato) {
    throw createError({ statusCode: 400, statusMessage: 'Informe seu nome e WhatsApp para conversar.' })
  }
  const perguntas = mensagens.filter(m => m.role === 'user').length
  if (perguntas > MAX_PERGUNTAS) {
    throw createError({ statusCode: 429, statusMessage: 'Esta conversa ficou longa. Comece uma nova pelo botão "Nova conversa".' })
  }

  const { academySegredo } = useRuntimeConfig()
  if (!academySegredo) throw createError({ statusCode: 503, statusMessage: 'O assistente não está disponível agora.' })
  const ip = getRequestIP(event, { xForwardedFor: true }) ?? ''
  const ipHash = ip ? createHash('sha256').update(`${ip}:${academySegredo}`).digest('hex').slice(0, 32) : null

  const [contexto, cursos] = await Promise.all([
    chamarFuncaoSupabase<ContextoAssistente>('academy_assistente_contexto', {
      dados: { segredo: academySegredo, visitante: teste ? null : visitante, ip_hash: teste ? null : ipHash }
    }),
    carregarCursosPublicos()
  ]).catch((erro) => {
    console.error('[api/assistente] não leu o contexto:', erroDoSupabase(erro) ?? erro)
    throw createError({ statusCode: 503, statusMessage: 'O assistente não está disponível agora. Tente de novo em instantes.' })
  })

  if (!teste && !contexto.ativo) throw createError({ statusCode: 403, statusMessage: 'O assistente está desligado.' })
  if (!teste && contexto.recentes >= POR_HORA) {
    throw createError({ statusCode: 429, statusMessage: 'Você fez muitas perguntas seguidas. Tente de novo daqui a pouco.' })
  }

  const claude = await clienteClaude()
  const site = getRequestURL(event, { xForwardedHost: true, xForwardedProto: true }).origin
  // Depois do bloco em cache: data de hoje e o nome de quem conversa.
  const variavel = [dataDeHoje(), blocoDaPessoa(contato)].filter(Boolean).join('\n')
  const fluxo = claude.beta.messages.stream({
    model: MODELO_CLAUDE,
    max_tokens: 4096,
    betas: [BETA_RESERVA],
    fallbacks: 'default',
    output_config: { effort: 'low' },
    system: [
      { type: 'text', text: instrucoesAssistente(contexto, cursos, site), cache_control: { type: 'ephemeral' } },
      { type: 'text', text: variavel }
    ],
    messages: mensagens
  })

  setResponseHeaders(event, {
    'content-type': 'text/plain; charset=utf-8',
    'cache-control': 'no-cache, no-transform',
    'x-accel-buffering': 'no'
  })

  const codificar = new TextEncoder()
  let resposta = ''
  return new ReadableStream<Uint8Array>({
    async start(controle) {
      const enviar = (texto: string) => {
        resposta += texto
        controle.enqueue(codificar.encode(texto))
      }
      try {
        for await (const parte of fluxo) {
          if (parte.type === 'content_block_delta' && parte.delta.type === 'text_delta') enviar(parte.delta.text)
        }
        const final = await fluxo.finalMessage()
        if (final.stop_reason === 'refusal' && !resposta.trim()) {
          enviar('Desculpe, não consigo ajudar com isso. Posso falar sobre os cursos, valores, datas e a matrícula da Agzap Academy.')
        }
      } catch (erro) {
        try {
          falhaClaude(erro, 'api/assistente')
        } catch { /* a mensagem para a pessoa é a de baixo */ }
        enviar(resposta ? '\n\n(A resposta foi interrompida. Pergunte de novo, por favor.)' : 'Não consegui responder agora. Tente de novo em instantes.')
      }

      // Guarda a conversa para a equipe ver no painel (o teste não fica salvo).
      if (!teste) {
        await chamarFuncaoSupabase('academy_assistente_salvar_conversa', {
          dados: {
            segredo: academySegredo,
            id: conversa,
            visitante,
            ip_hash: ipHash,
            pagina: String(corpo?.pagina ?? '').slice(0, 100),
            // Liga a conversa ao lead (nome e WhatsApp).
            contato,
            mensagens: [...mensagens, { role: 'assistant', content: resposta.slice(0, TAMANHO_RESPOSTA) }]
          }
        }).catch(falha => console.error('[api/assistente] não salvou a conversa:', erroDoSupabase(falha) ?? falha))
      }
      controle.close()
    },
    cancel() {
      fluxo.abort()
    }
  })
})
