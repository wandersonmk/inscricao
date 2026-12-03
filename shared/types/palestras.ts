// Palestras: tipos usados pela página pública (/p/<codigo>), pelo servidor e
// pelo painel. Nome e WhatsApp são fixos (primeiro passo da inscrição); os
// campos extras usam o mesmo formato dos formulários (CampoFormulario).
import type { AparenciaFormulario, CampoFormulario } from './formularios'

/** Para o público: aberta, lotada (vagas acabaram), encerrada (já aconteceu) ou fechada (desligada). */
export type SituacaoPalestra = 'aberta' | 'lotada' | 'encerrada' | 'fechada'

/** iniciada = deixou nome e WhatsApp e não terminou; concluida = tem ingresso. */
export type StatusInscricaoPalestra = 'iniciada' | 'concluida'

/** Linha de public.academy_palestras (painel). */
export interface Palestra {
  id: string
  codigo: string
  titulo: string
  descricao: string | null
  palestrante: string | null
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
  /** Campos extras escolhidos pela equipe. */
  campos: CampoFormulario[]
  aparencia: AparenciaFormulario
  ativo: boolean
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
  situacao: SituacaoPalestra
  /** Inscrições fora do ar: a próxima palestra com inscrições abertas (se houver). */
  proxima?: ProximaPalestra | null
}

/** A próxima palestra com inscrições abertas, oferecida quando esta encerrou. */
export type ProximaPalestra = Pick<PalestraPublica, 'codigo' | 'titulo' | 'palestrante' | 'data_hora' | 'duracao_min' | 'local'>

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
  palestra: Pick<Palestra, 'codigo' | 'titulo' | 'palestrante' | 'data_hora' | 'duracao_min' | 'local' | 'endereco' | 'link_mapa' | 'aparencia'> & {
    /** Link do grupo (vazio = a palestra não tem grupo). */
    link_grupo?: string | null
  }
}

/** Resposta do POST /api/p/concluir. */
export interface ConclusaoPalestra {
  ingresso: string
  /** Link do grupo da palestra (para o botão "Entrar no grupo"). */
  link_grupo: string | null
}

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
