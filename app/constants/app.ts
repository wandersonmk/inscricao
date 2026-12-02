import type { StatusInscricao, TipoInscricao } from '#shared/types/academy'

// Nome e textos fixos do app. Troque aqui e muda em todas as telas.
export const APP = {
  nome: 'Agzap Academy',
  /** Local das aulas (grades horárias dos cursos). */
  local: {
    endereco: 'Av. Dom Pedro II, 131 · Centro',
    cidade: 'Salto/SP',
    cep: '13320-240'
  }
} as const

export const TIPOS: Record<TipoInscricao, string> = {
  pre_matricula: 'Pré-matrícula',
  matricula: 'Matrícula'
}

export const STATUS: Record<StatusInscricao, { rotulo: string, classe: string }> = {
  novo_interesse: { rotulo: 'Novo interesse', classe: 'border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300' },
  em_contato: { rotulo: 'Em contato', classe: 'border-violet-500/30 bg-violet-500/10 text-violet-700 dark:text-violet-300' },
  aguardando_pagamento: { rotulo: 'Aguardando pagamento', classe: 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300' },
  pagamento_confirmado: { rotulo: 'Pagamento confirmado', classe: 'border-green-500/30 bg-green-500/10 text-green-700 dark:text-green-300' }
}

/** Status possíveis de cada tipo, na ordem do fluxo. */
export const STATUS_DO_TIPO: Record<TipoInscricao, StatusInscricao[]> = {
  pre_matricula: ['novo_interesse', 'em_contato'],
  matricula: ['aguardando_pagamento', 'pagamento_confirmado']
}
