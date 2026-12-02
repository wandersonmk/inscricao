// Tipos usados pela tela e pelo servidor (a pasta shared/ é importada sozinha
// nos dois lados). As tabelas ficam no Supabase do Agzap, com prefixo academy_.

export type TipoInscricao = 'pre_matricula' | 'matricula'

export type StatusInscricao =
  | 'novo_interesse'
  | 'em_contato'
  | 'aguardando_pagamento'
  | 'pagamento_confirmado'

/** Curso como aparece nos formulários públicos (sem o link de pagamento). */
export interface CursoPublico {
  id: string
  nome: string
  valor: number | null
  aceitaMatricula: boolean
  aceitaPreMatricula: boolean
  /** Detalhes da turma (todos opcionais; o site só mostra o que tiver). */
  subtitulo: string | null
  cargaHoras: number | null
  encontros: number | null
  /** Primeiro encontro, "AAAA-MM-DD". */
  inicio: string | null
  agenda: string | null
  horario: string | null
  nivel: string | null
  professor: string | null
  /** Máximo de parcelas sem juros no cartão (só com matrícula aberta). */
  parcelas: number | null
}

/** O que a pessoa preenche. `cursoId` é o id do curso, "outro" ou vazio. */
export interface InscricaoFormulario {
  nome: string
  whatsapp: string
  cpf: string
  cep: string
  rua: string
  numero: string
  complemento: string
  bairro: string
  cidade: string
  uf: string
  cursoId: string
  cursoSugerido: string
}

export type CampoInscricao = keyof InscricaoFormulario

/** Mensagem de erro por campo. Campo sem erro fica de fora. */
export type ErrosInscricao = Partial<Record<CampoInscricao, string>>

/** Corpo do POST /api/inscricoes. */
export interface EnvioInscricao extends InscricaoFormulario {
  tipo: TipoInscricao
  /** Gerada pela página a cada envio: repetir o envio não duplica a inscrição. */
  chaveEnvio: string
  /** Código anônimo do navegador, para o dashboard ligar visita e envio. */
  visitanteId?: string
}

/** Resposta do POST /api/inscricoes. */
export interface ResultadoEnvio {
  id: string
  tipo: TipoInscricao
  status: StatusInscricao
  cursoNome: string | null
  cursoSugerido: string | null
  valor: number | null
  linkPagamento: string | null
  /** Nome de quem se inscreveu (vai na mensagem do comprovante). */
  nome: string
  /** Pix direto do curso (só na matrícula): chave para copiar e WhatsApp do comprovante. */
  chavePix: string | null
  /** Nome de quem recebe o Pix (ex.: Agzap Systems). */
  pixTitular: string | null
  whatsappComprovante: string | null
  /** Cobrança Pix da Woovi (só na matrícula, com a Woovi ligada). Sem ela, vale o link e a chave do curso. */
  pix: CobrancaPix | null
}

/** Pix da matrícula gerado pela Woovi: QR Code e copia e cola. */
export interface CobrancaPix {
  /** Código "copia e cola". */
  brCode: string
  /** Imagem do QR Code (servida pela Woovi). */
  qrCode: string | null
  /** Até quando dá para pagar (ISO). */
  expiraEm: string | null
}

/** Resposta do GET /api/pagamentos/[id]. */
export type StatusPagamentoPix = 'aguardando' | 'pago' | 'expirado'

/** Linha de public.academy_cursos (painel). */
export interface Curso {
  id: string
  nome: string
  valor: number | null
  link_pagamento: string | null
  mostrar_na_pre_matricula: boolean
  matricula_aberta: boolean
  ordem: number
  subtitulo: string | null
  carga_horas: number | null
  encontros: number | null
  inicio: string | null
  agenda: string | null
  horario: string | null
  nivel: string | null
  professor: string | null
  parcelas: number | null
  chave_pix: string | null
  pix_titular: string | null
  /** DDD + número, só dígitos. */
  whatsapp_comprovante: string | null
  criado_em: string
  atualizado_em: string
}

/** Linha de public.academy_inscricoes (painel). */
export interface Inscricao {
  id: string
  tipo: TipoInscricao
  status: StatusInscricao
  nome: string
  whatsapp: string
  cpf: string | null
  cep: string | null
  rua: string | null
  numero: string | null
  complemento: string | null
  bairro: string | null
  cidade: string | null
  uf: string | null
  curso_id: string | null
  curso_nome: string | null
  curso_sugerido: string | null
  valor: number | null
  link_pagamento: string | null
  pagamento_confirmado_em: string | null
  pagamento_confirmado_por: string | null
  criada_em: string
  atualizada_em: string
}
