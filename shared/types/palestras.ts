// Palestras: tipos usados pela página pública (/p/<codigo>), pelo servidor e
// pelo painel. Nome e WhatsApp são fixos (primeiro passo da inscrição); os
// campos extras usam o mesmo formato dos formulários (CampoFormulario).
import type { CobrancaPix, MeioPagamento } from './academy'
import type { AparenciaFormulario, CampoFormulario } from './formularios'

/** Para o público: aberta, lotada (vagas acabaram), encerrada (já aconteceu) ou fechada (desligada). */
export type SituacaoPalestra = 'aberta' | 'lotada' | 'encerrada' | 'fechada'

/**
 * iniciada = deixou nome e WhatsApp e não terminou; aguardando_pagamento =
 * palestra paga, respondeu tudo e falta pagar; concluida = tem ingresso.
 */
export type StatusInscricaoPalestra = 'iniciada' | 'aguardando_pagamento' | 'concluida'

/** Linha de public.academy_palestrantes (cadastro reaproveitado entre palestras). */
export interface Palestrante {
  id: string
  nome: string
  /** Quem é (ex.: "Fundador da Agzap, especialista em IA"). */
  sobre: string | null
}

/** O que o público vê de cada palestrante (card do início e página da palestra). */
export type PalestranteInfo = Pick<Palestrante, 'nome' | 'sobre'>

/** Palestrante escolhido no editor (id vazio = novo, criado ao salvar a palestra). */
export interface PalestranteEscolhido {
  id: string | null
  nome: string
  sobre: string
  /** "Quem é" como estava no cadastro (para salvar só se mudou). */
  sobreOriginal?: string | null
}

/** Linha de public.academy_palestras (painel). */
export interface Palestra {
  id: string
  codigo: string
  titulo: string
  descricao: string | null
  /** Nomes dos palestrantes juntos ("A, B e C"): ingresso, painel e IA. */
  palestrante: string | null
  /** Ids dos palestrantes (academy_palestrantes), na ordem escolhida. */
  palestrantes: string[]
  /** Começo (ISO, com fuso). */
  data_hora: string
  /** Duração em minutos (vazio = 2 horas). */
  duracao_min: number | null
  local: string | null
  endereco: string | null
  /** Link do Google Maps (https://). */
  link_mapa: string | null
  /** Link do grupo da palestra (https://). Só quem concluiu vê (junto do ingresso). */
  link_grupo: string | null
  /** Vazio = sem limite. Cada inscrição concluída ocupa uma vaga. */
  vagas: number | null
  /** Valor da inscrição em reais (pago pelo Asaas). Vazio = palestra gratuita. */
  valor: number | null
  /** Campos extras escolhidos pela equipe. */
  campos: CampoFormulario[]
  aparencia: AparenciaFormulario
  /** false = inscrições encerradas (continua no site, sem aceitar inscrição). */
  ativo: boolean
  /** Oculta do site: some do início e o link não inscreve. */
  oculto: boolean
  criado_em: string
  atualizado_em: string
}

/** Linha da view academy_palestras_painel: a palestra com as contagens. */
export interface PalestraPainel extends Palestra {
  concluidas: number
  /** Todas as que não terminaram (inclui quem está preenchendo agora). */
  iniciadas: number
  /** Não terminaram e pararam há mais de 30 minutos. */
  desistiram: number
  presentes: number
  /** Palestra paga: responderam tudo e ainda não pagaram. */
  aguardando_pagamento: number
  /** Palestra paga: quantas pagaram. */
  pagas: number
  /** Palestra paga: total recebido (R$). */
  arrecadado: number
}

/** O que a página pública /p/<codigo> recebe. */
export interface PalestraPublica {
  id: string
  codigo: string
  titulo: string
  descricao: string | null
  palestrante: string | null
  data_hora: string
  duracao_min: number | null
  local: string | null
  endereco: string | null
  link_mapa: string | null
  /** Vazio quando a inscrição não está aberta. */
  campos: CampoFormulario[]
  aparencia: AparenciaFormulario
  vagas_restantes: number | null
  /** Valor da inscrição (R$). Vazio = gratuita. */
  valor: number | null
  /** Quem vai falar, na ordem da palestra (vazio: só o texto de "palestrante"). */
  palestrantes?: PalestranteInfo[]
  situacao: SituacaoPalestra
  /** Inscrições fora do ar: a próxima palestra com inscrições abertas (se houver). */
  proxima?: ProximaPalestra | null
}

/** A próxima palestra com inscrições abertas, oferecida quando esta encerrou. */
export type ProximaPalestra = Pick<PalestraPublica, 'codigo' | 'titulo' | 'palestrante' | 'data_hora' | 'duracao_min' | 'local'> & {
  valor?: number | null
}

/** Linha de public.academy_palestra_inscricoes (painel; sem a chave). */
export interface InscricaoPalestra {
  id: string
  palestra_id: string
  nome: string
  whatsapp: string
  respostas: Record<string, string | number | boolean | string[]>
  status: StatusInscricaoPalestra
  ingresso: string | null
  presente_em: string | null
  origem: string | null
  dispositivo: 'celular' | 'computador' | 'tablet' | null
  /** Palestra paga: valor cobrado (depois de pago, o valor que entrou). */
  valor: number | null
  pagamento_meio: MeioPagamento | null
  /** Palestra paga: quando o pagamento foi confirmado. */
  pago_em: string | null
  criado_em: string
  atualizado_em: string
  concluido_em: string | null
}

/** Ingresso aberto pelo QR Code (GET /api/p/ingresso/<codigo>). */
export interface IngressoPalestra {
  ingresso: string
  nome: string
  presente_em: string | null
  concluido_em: string | null
  /** Palestra paga: o pagamento (para o comprovante). Gratuita: vazio. */
  pagamento?: { valor: number, meio: MeioPagamento | null, pago_em: string } | null
  palestra: Pick<Palestra, 'codigo' | 'titulo' | 'palestrante' | 'data_hora' | 'duracao_min' | 'local' | 'endereco' | 'link_mapa' | 'aparencia'> & {
    /** Link do grupo (vazio = a palestra não tem grupo). */
    link_grupo?: string | null
  }
}

/** Inscrição concluída: o ingresso e o link do grupo (botão "Entrar no grupo"). */
export interface IngressoNovoPalestra {
  ingresso: string
  link_grupo: string | null
}

/** Pagamento aprovado: a inscrição virou ingresso. */
export interface PagamentoPalestraPago extends IngressoNovoPalestra {
  pago: true
}

/** Palestra paga esperando o pagamento: o valor e o Pix (vazio se o Asaas falhou). */
export interface PagamentoPalestraAberto {
  pago: false
  valor: number
  /** Só quando a tela pediu para gerar (POST /api/p/concluir ou /api/p/pagamento com gerarPix). */
  pix?: CobrancaPix | null
}

/** Resposta do POST /api/p/pagamento (e do concluir de palestra paga). */
export type PagamentoPalestra = PagamentoPalestraPago | PagamentoPalestraAberto

/** Resposta do POST /api/p/concluir: o ingresso (gratuita) ou o pagamento (paga). */
export type ConclusaoPalestra = IngressoNovoPalestra | { pagamento: PagamentoPalestra }

/** Resposta do POST /api/p/iniciar (primeiro passo). */
export interface InicioInscricaoPalestra {
  status: StatusInscricaoPalestra
  /** Sem id e chave quando o WhatsApp já se inscreveu em outro aparelho. */
  id?: string
  chave?: string
  ingresso?: string | null
  /** Já inscrito com este WhatsApp em outro aparelho: o ingresso não volta aqui. */
  outroAparelho?: boolean
}

/** Palestra montada pela IA (POST /api/ia/palestra): a equipe confere e salva. */
export interface RascunhoPalestra {
  titulo: string
  descricao: string | null
  palestrante: string | null
  /** "AAAA-MM-DD" (null = a equipe escolhe). */
  data: string | null
  /** "HH:MM" (null = a equipe escolhe). */
  hora: string | null
  duracao_min: number | null
  local: string | null
  endereco: string | null
  vagas: number | null
  /** Link do grupo, se veio no pedido (o sistema tira do texto, não a IA). */
  link_grupo: string | null
  campos: CampoFormulario[]
  cor: string | null
  /** O que a IA fez, para a equipe. */
  explicacao: string
}

/** Palestra na vitrine do site (início, junto das turmas abertas): GET /api/palestras. */
export interface PalestraVitrine {
  codigo: string
  titulo: string
  descricao: string | null
  palestrante: string | null
  palestrantes: PalestranteInfo[]
  data_hora: string
  duracao_min: number | null
  local: string | null
  endereco: string | null
  link_mapa: string | null
  /** Vazio = gratuita. */
  valor: number | null
  vagas_restantes: number | null
  /** encerrada = a equipe encerrou as inscrições (continua à mostra, sem inscrever). */
  situacao: 'aberta' | 'lotada' | 'encerrada'
}
