// Formulários de captação de leads: tipos usados pela tela, pelo servidor e
// pela IA. As regras de cada tipo de campo são conferidas também no banco
// (função academy_formulario_responder).

export type TipoCampo =
  | 'nome'
  | 'whatsapp'
  | 'email'
  | 'cidade'
  | 'texto'
  | 'texto_longo'
  | 'numero'
  | 'escolha'
  | 'multipla'
  | 'lista'
  | 'sim_nao'
  | 'escala'
  | 'data'

export interface CampoFormulario {
  /** Chave da resposta (não muda depois de publicado). */
  id: string
  tipo: TipoCampo
  rotulo: string
  ajuda?: string
  placeholder?: string
  obrigatorio: boolean
  /** escolha, multipla e lista. Na "cidade": a lista de cidades sugeridas ("Salto - SP"); sem ela, a padrão. */
  opcoes?: string[]
  /** escala: de min a max (padrão 0 a 10). */
  min?: number
  max?: number
  rotuloMin?: string
  rotuloMax?: string
}

export interface AparenciaFormulario {
  /** Cor de destaque (hex). */
  cor?: string
  /** Segunda cor (hex): com ela, botões e barra ficam em degradê da 1ª para a 2ª. */
  cor2?: string
  /** Texto do botão de enviar. */
  botao?: string
  sucessoTitulo?: string
  sucessoTexto?: string
  /** Botão "Falar no WhatsApp" na tela final (DDD + número). */
  whatsapp?: string
  /** Abre este endereço depois de enviar (https://). */
  redirecionar?: string
}

/** Linha de public.academy_formularios (painel). */
export interface Formulario {
  id: string
  codigo: string
  nome: string
  titulo: string
  descricao: string | null
  campos: CampoFormulario[]
  aparencia: AparenciaFormulario
  ativo: boolean
  insights: InsightsFormulario | null
  insights_em: string | null
  criado_em: string
  atualizado_em: string
}

/** O que a página pública /f/<codigo> recebe. */
export interface FormularioPublico {
  id: string
  codigo: string
  titulo: string
  descricao: string | null
  campos: CampoFormulario[]
  aparencia: AparenciaFormulario
}

export type NivelInteresse = 'alto' | 'medio' | 'baixo'

/** Análise de interesse de um lead, feita pela IA. */
export interface AnaliseLead {
  interesse: NivelInteresse
  /** 0 a 100. */
  pontuacao: number
  temas: string[]
  resumo: string
  proximo_passo: string
}

export type StatusLead = 'novo' | 'em_contato' | 'convertido' | 'descartado'

/** Linha de public.academy_formulario_respostas (painel). */
export interface RespostaFormulario {
  id: string
  formulario_id: string
  respostas: Record<string, string | number | boolean | string[]>
  nome: string | null
  whatsapp: string | null
  email: string | null
  cidade: string | null
  uf: string | null
  pais: string | null
  ddd: string | null
  origem: string | null
  utm: Record<string, string> | null
  dispositivo: 'celular' | 'computador' | 'tablet' | null
  status: StatusLead
  analise: AnaliseLead | null
  analisada_em: string | null
  criado_em: string
}

/** Leitura da IA sobre todas as respostas de um formulário. */
export interface InsightsFormulario {
  resumo: string
  destaques: string[]
  recomendacoes: string[]
}

/** Retorno de academy_formularios_metricas. */
export interface MetricasFormularios {
  visitantes: number
  inicios: number
  respostas: number
  analisadas: number
  pontuacao_media: number | null
  anterior: { visitantes: number, respostas: number }
  por_dia: { dia: string, visitas: number, respostas: number }[]
  por_uf: { uf: string, total: number }[]
  por_cidade: { cidade: string, uf: string | null, total: number }[]
  por_origem: { origem: string, visitas: number, respostas: number }[]
  por_dispositivo: { dispositivo: string, total: number }[]
  por_hora: { hora: number, total: number }[]
  por_status: Partial<Record<StatusLead, number>>
  interesse: Partial<Record<NivelInteresse | 'sem_analise', number>>
  temas: { tema: string, total: number }[]
  por_formulario: { id: string, nome: string, codigo: string, visitantes: number, respostas: number }[] | null
}

/** Corpo do POST /api/f/responder. */
export interface EnvioFormulario {
  formulario: string
  chaveEnvio: string
  respostas: Record<string, unknown>
  visitante?: string
  origem?: string
  utm?: Record<string, string>
}
