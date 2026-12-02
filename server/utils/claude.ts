import Anthropic from '@anthropic-ai/sdk'
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod'
import { isError } from 'h3'
import type { z } from 'zod'
import { chamarFuncaoSupabase } from './supabase'

/**
 * Claude (API da Anthropic) para o assistente do site e a IA do painel.
 * A chave fica cifrada no Vault do Supabase (Configurações › Integrações) e
 * só o servidor lê, com o segredo do servidor. Nunca vai para o navegador.
 *
 * Modelo: Claude Sonnet 5.5. Responde quase como o Opus e custa metade
 * (US$ 2 por milhão de tokens de entrada e US$ 10 de saída; o Opus 5.5 custa
 * US$ 4 e US$ 20). O assistente do site usa esforço "low" e guarda as
 * instruções em cache, o que deixa cada resposta ainda mais barata.
 */
export const MODELO_CLAUDE = 'claude-sonnet-5-5'

/** Se o modelo recusar por política, a API tenta de novo no modelo reserva padrão. */
export const BETA_RESERVA = 'server-side-fallback-2026-07-01'

// A chave muda raramente: guarda por 1 minuto para não ir ao banco a cada pergunta.
let guardada: { chave: string | null, ate: number } | null = null

export async function chaveClaude(): Promise<string | null> {
  if (guardada && guardada.ate > Date.now()) return guardada.chave
  const { academySegredo } = useRuntimeConfig()
  if (!academySegredo) return null
  const chave = await chamarFuncaoSupabase<string | null>('academy_claude_chave', { dados: { segredo: academySegredo } })
  guardada = { chave: chave || null, ate: Date.now() + 60_000 }
  return guardada.chave
}

/** Depois de trocar, ligar ou desligar a chave. */
export function esquecerChaveClaude() {
  guardada = null
}

export function novoClienteClaude(chave: string): Anthropic {
  return new Anthropic({ apiKey: chave, maxRetries: 2, timeout: 110_000 })
}

export async function clienteClaude(): Promise<Anthropic> {
  const chave = await chaveClaude()
  if (!chave) throw createError({ statusCode: 412, statusMessage: 'Conecte o Claude em Configurações › Integrações.' })
  return novoClienteClaude(chave)
}

/**
 * Um pedido com resposta em JSON no formato do schema (saída estruturada).
 * Para gerar formulários, analisar leads e resumir métricas.
 * Conversa (ex.: assistente de cursos): em vez de `pedido`, mande `mensagens`
 * (a primeira e a última são da pessoa); a resposta segue o schema.
 */
export async function gerarComFormato<T extends z.ZodType>(opcoes: {
  schema: T
  sistema: string
  esforco?: 'low' | 'medium' | 'high'
} & (
  | { pedido: string, mensagens?: undefined }
  | { mensagens: Anthropic.Beta.BetaMessageParam[], pedido?: undefined }
)): Promise<z.infer<T>> {
  const claude = await clienteClaude()
  const resposta = await claude.beta.messages.parse({
    model: MODELO_CLAUDE,
    max_tokens: 16000,
    betas: [BETA_RESERVA],
    fallbacks: 'default',
    system: opcoes.sistema,
    messages: opcoes.mensagens ?? [{ role: 'user', content: opcoes.pedido ?? '' }],
    output_config: { effort: opcoes.esforco ?? 'medium', format: betaZodOutputFormat(opcoes.schema) }
  })
  if (resposta.stop_reason === 'refusal') {
    throw createError({ statusCode: 422, statusMessage: 'O Claude não respondeu a esse pedido. Tente escrever de outro jeito.' })
  }
  if (resposta.stop_reason === 'max_tokens' || resposta.parsed_output == null) {
    throw createError({ statusCode: 502, statusMessage: 'A resposta do Claude veio incompleta. Tente de novo.' })
  }
  return resposta.parsed_output as z.infer<T>
}

/** Converte a falha da API do Claude numa mensagem clara para o painel. */
export function falhaClaude(erro: unknown, onde: string): never {
  if (isError(erro)) throw erro
  if (erro instanceof Anthropic.AuthenticationError || erro instanceof Anthropic.PermissionDeniedError) {
    esquecerChaveClaude()
    throw createError({ statusCode: 502, statusMessage: 'A chave do Claude não foi aceita. Troque em Configurações › Integrações.' })
  }
  if (erro instanceof Anthropic.RateLimitError) {
    throw createError({ statusCode: 429, statusMessage: 'Muitos pedidos ao Claude agora. Espere um minuto e tente de novo.' })
  }
  if (erro instanceof Anthropic.APIConnectionTimeoutError) {
    throw createError({ statusCode: 504, statusMessage: 'O Claude demorou demais para responder. Tente de novo.' })
  }
  if (erro instanceof Anthropic.APIError) {
    console.error(`[${onde}] Claude respondeu ${erro.status}:`, erro.message)
    throw createError({ statusCode: 502, statusMessage: 'O Claude está indisponível agora. Tente de novo em instantes.' })
  }
  console.error(`[${onde}] falhou:`, erro)
  throw createError({ statusCode: 500, statusMessage: 'Algo deu errado. Tente de novo.' })
}
