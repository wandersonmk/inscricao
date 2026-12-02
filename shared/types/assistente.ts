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

/** Corpo do POST /api/assistente. */
export interface PedidoAssistente {
  mensagens: MensagemAssistente[]
  /** Código da conversa (gerado pela tela). */
  conversa: string
  /** Código anônimo do navegador. */
  visitante: string
  pagina?: string
  /** Teste pelo painel (com o login da equipe): funciona desligado e não fica salvo. */
  teste?: boolean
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
}
