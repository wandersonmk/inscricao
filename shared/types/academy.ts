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
  /** A equipe fechou a matrícula: o curso segue no site com "Matrículas encerradas". */
  matriculasEncerradas: boolean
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
  /** Parcelas sem juros no cartão, por conta da escola (só com matrícula aberta). */
  parcelas: number | null
  /** Máximo de parcelas no cartão; acima de `parcelas`, o aluno paga a taxa. Vazio = igual a `parcelas`. */
  parcelasMax: number | null
  /** Vagas da turma (vazio = sem limite; o site não mostra). */
  vagas: number | null
  /** Quantas vagas restam: cada pagamento confirmado ocupa uma. Vazio = sem limite. */
  vagasRestantes: number | null
  /** Link público do PDF da grade do curso (botão de baixar na matrícula). Vazio = sem grade. */
  gradeUrl: string | null
}

/** O que a pessoa preenche. `cursoId` é o id do curso, "outro" ou vazio. */
export interface InscricaoFormulario {
  nome: string
  whatsapp: string
  /** Opcional: para os avisos da inscrição por e-mail. */
  email: string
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
  /** Código da inscrição começada (academy_inscricoes_iniciadas), para dar baixa ao enviar. */
  rascunhoId?: string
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
  /** Pix do Asaas (só na matrícula, com o Asaas ligado). */
  pix: CobrancaPix | null
  /** Cartão pelo Asaas (só na matrícula, com o Asaas ligado). Sem Pix e sem cartão, vale o link e a chave do curso. */
  cartao: OpcaoCartao | null
}

/** Pix da matrícula gerado pelo Asaas: QR Code e copia e cola. */
export interface CobrancaPix {
  /** Código "copia e cola". */
  brCode: string
  /** Imagem do QR Code (data:image/png;base64,...). */
  qrCode: string | null
  /** Até quando dá para pagar (ISO). */
  expiraEm: string | null
}

/** Uma opção de parcelamento no cartão. */
export interface ParcelaCartao {
  parcelas: number
  /** Total que o aluno paga (com a taxa do cartão quando `juros`). */
  total: number
  /** true = o aluno paga a taxa do cartão; false = sem juros (por conta da escola). */
  juros: boolean
}

/** Cartão de crédito da matrícula: a pessoa escolhe as parcelas e paga na página segura do Asaas. */
export interface OpcaoCartao {
  /** Opções de 1x até o máximo do curso, calculadas pelo servidor. */
  opcoes: ParcelaCartao[]
  /** Assinado pelo servidor: libera criar a cobrança no cartão desta matrícula. */
  token: string
}

/** Cartão digitado no nosso site (checkout transparente). Vai direto ao Asaas; nunca é guardado. */
export interface CartaoDigitado {
  numero: string
  /** Nome como está impresso no cartão. */
  nome: string
  /** "MM/AA". */
  validade: string
  cvv: string
  /** E-mail do titular (o Asaas exige). */
  email: string
  /** Só quando o cartão é de outra pessoa (senão, vale o CPF da matrícula). */
  cpfTitular: string
}

export type CampoCartao = keyof CartaoDigitado
export type ErrosCartao = Partial<Record<CampoCartao, string>>

/** Corpo do POST /api/pagamentos/[id]/cartao-direto. */
export interface PedidoCartaoDireto {
  token: string
  parcelas: number
  cartao: CartaoDigitado
}

/** Resposta do POST /api/pagamentos/[id]/cartao-direto. */
export type RespostaCartaoDireto =
  | { pago: SituacaoPagamento }
  /** Aprovado pelo banco e em análise de risco no Asaas: a tela segue conferindo. */
  | { analise: true }

/** Como a matrícula foi paga. */
export type MeioPagamento = 'pix' | 'cartao' | 'dinheiro' | 'outro'

/** Resposta do GET /api/pagamentos/[id]. */
export interface SituacaoPagamento {
  status: 'aguardando' | 'pago'
  meio: MeioPagamento | null
  /** Parcelas no cartão (1 = à vista). */
  parcelas: number | null
  /** Total pago (com a taxa do cartão, quando o aluno pagou os juros). */
  total: number | null
}

/** Linha de public.academy_cursos (painel). */
export interface Curso {
  id: string
  nome: string
  valor: number | null
  link_pagamento: string | null
  mostrar_na_pre_matricula: boolean
  matricula_aberta: boolean
  /** Oculto do site: some das listas e o link não aceita inscrição. */
  oculto: boolean
  ordem: number
  subtitulo: string | null
  carga_horas: number | null
  encontros: number | null
  inicio: string | null
  agenda: string | null
  horario: string | null
  nivel: string | null
  professor: string | null
  /** Parcelas sem juros no cartão (por conta da escola). */
  parcelas: number | null
  /** Máximo de parcelas no cartão; acima de `parcelas`, o aluno paga a taxa do Asaas. */
  parcelas_max: number | null
  /** Vagas da turma (vazio = sem limite). Ocupadas = inscrições com pagamento confirmado. */
  vagas: number | null
  chave_pix: string | null
  pix_titular: string | null
  /** DDD + número, só dígitos. */
  whatsapp_comprovante: string | null
  /** Link público do PDF da grade do curso (bucket academy-grades). */
  grade_url: string | null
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
  email: string | null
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
  /** Quem confirmou. Vazio com o status confirmado = automático (Asaas). */
  pagamento_confirmado_por: string | null
  /** Como foi pago (Asaas grava pix/cartao; a equipe escolhe ao aprovar). */
  pagamento_meio: MeioPagamento | null
  /** Id da cobrança ou do parcelamento no Asaas (só na confirmação automática). */
  pagamento_ref: string | null
  /** Observação da equipe ao aprovar um pagamento presencial. */
  pagamento_obs: string | null
  criada_em: string
  atualizada_em: string
}
