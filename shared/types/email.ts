/** Resposta do GET /api/email/situacao: como está a conta da Brevo. */
export interface SituacaoEmail {
  /** A chave da Brevo está no servidor (NUXT_BREVO_API_KEY). */
  conectado: boolean
  /** Texto para a equipe quando a Brevo recusou ou não respondeu. */
  erro: string | null
  conta: { empresa: string | null, plano: string | null, creditos: number | null } | null
  remetentes: { nome: string, email: string, ativo: boolean }[]
  dominios: { nome: string, autenticado: boolean }[]
  /** E-mails de fluxo dos últimos 30 dias; null quando a Brevo não informou. */
  envios: { enviados: number, entregues: number, abertos: number, cliques: number, devolvidos: number, descadastros: number } | null
}

/** Linha de public.academy_inscricoes_iniciadas (painel). */
export interface InscricaoIniciada {
  id: string
  tipo: 'pre_matricula' | 'matricula'
  nome: string
  whatsapp: string
  email: string | null
  curso_id: string | null
  curso_nome: string | null
  etapa: string | null
  inscricao_id: string | null
  concluida_em: string | null
  criada_em: string
  atualizada_em: string
}
