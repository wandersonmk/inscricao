// Assistente do site (Claude): tipos usados pela tela e pelo servidor.

export interface MensagemAssistente {
  role: 'user' | 'assistant'
  content: string
}

/** O que o botão do site precisa (GET /api/assistente/config). */
export interface AssistentePublico {
  ativo: boolean
  nome: string
  saudacao: string
  sugestoes: string[]
}

/** Nome e WhatsApp (só números, com DDD) pedidos antes da primeira pergunta no site. */
export interface ContatoAssistente {
  nome: string
  whatsapp: string
}

/** Corpo do POST /api/assistente. */
export interface PedidoAssistente {
  mensagens: MensagemAssistente[]
  /** Código da conversa (gerado pela tela). */
  conversa: string
  /** Código anônimo do navegador. */
  visitante: string
  pagina?: string
  /** Quem está conversando (obrigatório no site; o teste do painel não manda). */
  contato?: ContatoAssistente
  /** Teste pelo painel (com o login da equipe): funciona desligado e não fica salvo. */
  teste?: boolean
}

/** Corpo do POST /api/assistente/contato. */
export interface PedidoContatoAssistente extends ContatoAssistente {
  visitante: string
  /** Página onde a pessoa estava. */
  pagina?: string
}

export type CategoriaConhecimento = 'cursos' | 'datas' | 'local' | 'valores' | 'pagamento' | 'duvidas' | 'outros'

/** Linha de public.academy_assistente_conhecimento (painel). */
export interface ConhecimentoAssistente {
  id: string
  categoria: CategoriaConhecimento
  titulo: string
  conteudo: string
  curso_id: string | null
  ativo: boolean
  ordem: number
  criado_em: string
  atualizado_em: string
}

/** Linha de public.academy_assistente (painel). */
export interface ConfigAssistente {
  ativo: boolean
  nome: string
  saudacao: string
  instrucoes: string
  sugestoes: string[]
  whatsapp: string | null
  atualizado_em: string
}

/** Linha de public.academy_assistente_conversas (painel). */
export interface ConversaAssistente {
  id: string
  visitante: string
  pagina: string | null
  mensagens: MensagemAssistente[]
  perguntas: number
  criado_em: string
  atualizado_em: string
  /** Quem conversou (nome e WhatsApp), quando deixou o contato. */
  lead_id?: string | null
  lead?: { id: string, nome: string, whatsapp: string } | null
}

/** Linha da view public.academy_assistente_leads_painel (página Leads). */
export interface LeadAssistente {
  id: string
  visitante: string
  nome: string
  /** Só números, com DDD. */
  whatsapp: string
  /** Página onde a pessoa estava ao deixar o contato. */
  pagina: string | null
  criado_em: string
  /** Última conversa (ou a última vez que deixou o contato). */
  atualizado_em: string
  conversas: number
  /** Mensagens que a pessoa mandou (somando as conversas). */
  mensagens: number
}
