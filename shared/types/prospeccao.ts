// Prospecção: contatos que a equipe sobe por planilha e liga um a um. Tipos
// do painel (tabelas academy_prospeccao_*). Situação e interesse no mesmo
// padrão dos leads dos formulários (StatusLead e NivelInteresse).
import type { NivelInteresse, StatusLead } from './formularios'

/** Resultado de uma ligação ou mensagem. */
export type ResultadoProspeccao = 'contatado' | 'nao_atendeu' | 'retornar' | 'sem_interesse' | 'perdido' | 'fechou'

/** Linha de public.academy_prospeccao_atendentes (quem liga). */
export interface AtendenteProspeccao {
  id: string
  nome: string
  ativo: boolean
  /** Login do painel ligado a essa pessoa (vem escolhida por padrão). */
  user_id: string | null
}

/** Linha de public.academy_prospeccao_contatos. */
export interface ContatoProspeccao {
  id: string
  /** Só números, com DDD, sem o 55 (único). */
  whatsapp: string
  nome: string | null
  email: string | null
  cidade: string | null
  /** Observação que veio na planilha. */
  observacao_origem: string | null
  curso_id: string | null
  ultimo_resultado: ResultadoProspeccao | null
  /** novo (ninguém ligou ainda), em_contato, convertido (fechou) ou descartado. */
  status: StatusLead
  interesse: NivelInteresse | null
  /** "AAAA-MM-DD": quando ligar de novo ou quando a pessoa quer entrar na turma. */
  retorno_em: string | null
  /** Só mês e ano (retorno_em é o dia 1º). */
  retorno_mes: boolean
  /** Anotações livres da equipe. */
  observacao: string | null
  /** Observação do último registro do histórico que tinha. */
  ultima_observacao: string | null
  /** Mensagem de WhatsApp escrita para a pessoa. */
  mensagem: string | null
  tentativas: number
  ultimo_contato_em: string | null
  /** Quem fez o último contato. */
  atendente_id: string | null
  importacao_id: string | null
  criado_em: string
  atualizado_em: string
}

/** Linha de public.academy_prospeccao_historico. */
/** Linha de public.academy_prospeccao_mensagens: WhatsApp enviado pela Prospecção (API do Agzap). */
export interface MensagemProspeccao {
  id: string
  contato_id: string
  texto: string
  atendente_id: string | null
  criado_em: string
}

export interface RegistroProspeccao {
  id: string
  contato_id: string
  resultado: ResultadoProspeccao
  interesse: NivelInteresse | null
  curso_id: string | null
  retorno_em: string | null
  retorno_mes: boolean
  atendente_id: string | null
  observacao: string | null
  criado_em: string
}

/** Linha de public.academy_prospeccao_importacoes. */
export interface ImportacaoProspeccao {
  id: string
  arquivo: string | null
  linhas: number
  novos: number
  ja_existiam: number
  invalidos: number
  repetidos: number
  curso_id: string | null
  autor: string | null
  criado_em: string
}

/** Uma linha da planilha, pronta para enviar à academy_prospeccao_importar. */
export interface ContatoPlanilha {
  whatsapp: string
  nome?: string
  email?: string
  cidade?: string
  observacao?: string
  curso_id?: string
}

/** O que academy_prospeccao_importar devolve (por lote). */
export interface ResultadoImportacao {
  importacao: string
  novos: number
  ja_existiam: number
  invalidos: number
  repetidos: number
}

/** Linha da view academy_prospeccao_resumo. */
export interface ResumoProspeccao {
  curso_id: string | null
  atendente_id: string | null
  status: StatusLead
  ultimo_resultado: ResultadoProspeccao | null
  interesse: NivelInteresse | null
  total: number
}

/** Linha da view academy_prospeccao_atendimentos. */
export interface AtendimentoProspeccao {
  atendente_id: string | null
  curso_id: string | null
  registros: number
  leads: number
  fechamentos: number
  hoje: number
}
