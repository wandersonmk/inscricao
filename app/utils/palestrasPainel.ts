// Palestras no painel: textos e cores da situação da palestra e de cada
// inscrição e mensagem do WhatsApp (exportar: utils/relatorios). Usado na página
// Palestras, no detalhe da palestra e na aba Palestras de Leads.
import { origemDosFormularios } from '~/components/painel/formularios/LinkCurto.vue'

/** Parou há mais que isso sem terminar: conta como desistência. */
export const MINUTOS_DESISTENCIA = 30

export type EstadoInscricaoPalestra = 'concluida' | 'aguardando' | 'preenchendo' | 'desistiu'

export const ESTADO_INSCRICAO_PALESTRA: Record<EstadoInscricaoPalestra, { rotulo: string, icone: string, classe: string }> = {
  concluida: { rotulo: 'Concluiu', icone: 'fa-circle-check', classe: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' },
  aguardando: { rotulo: 'Aguardando pagamento', icone: 'fa-hourglass-half', classe: 'border-violet-500/30 bg-violet-500/10 text-violet-700 dark:text-violet-300' },
  preenchendo: { rotulo: 'Preenchendo', icone: 'fa-pen', classe: 'border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300' },
  desistiu: { rotulo: 'Desistiu', icone: 'fa-person-walking-arrow-right', classe: 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300' }
}

export const SITUACAO_PALESTRA_PAINEL: Record<SituacaoPalestra, { rotulo: string, classe: string, ponto: string }> = {
  aberta: { rotulo: 'Inscrições abertas', classe: 'border-green-500/30 bg-green-500/10 text-green-700 dark:text-green-300', ponto: 'bg-green-500' },
  lotada: { rotulo: 'Lotada', classe: 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300', ponto: 'bg-rose-500' },
  encerrada: { rotulo: 'Já aconteceu', classe: 'border-border text-muted-foreground', ponto: 'bg-muted-foreground/50' },
  fechada: { rotulo: 'Inscrições encerradas', classe: 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300', ponto: 'bg-amber-500' }
}

/** Concluiu, aguardando o pagamento (palestra paga), ainda preenchendo (parou há pouco) ou desistiu. */
export function estadoDaInscricaoPalestra(i: Pick<InscricaoPalestra, 'status' | 'atualizado_em'>, agora = Date.now()): EstadoInscricaoPalestra {
  if (i.status === 'concluida') return 'concluida'
  if (i.status === 'aguardando_pagamento') return 'aguardando'
  return agora - new Date(i.atualizado_em).getTime() < MINUTOS_DESISTENCIA * 60_000 ? 'preenchendo' : 'desistiu'
}

/** "Gratuita" ou "R$ 10,00" (selo da palestra no painel). */
export function textoValorPalestra(valor: number | null | undefined): string {
  return valor === null || valor === undefined ? 'Gratuita' : formatarMoeda(Number(valor))
}

/** Endereço público da palestra (/p/<codigo>). */
export function linkDaPalestra(codigo: string): string {
  return `${origemDosFormularios()}/p/${codigo}`
}

/** Endereço do ingresso (o mesmo do QR Code). */
export function linkDoIngressoNoPainel(codigo: string, ingresso: string): string {
  return linkDoIngresso(origemDosFormularios(), codigo, ingresso)
}

/** Texto pronto para chamar a pessoa no WhatsApp (ingresso, lembrete para pagar ou para terminar). */
export function mensagemInscricaoPalestra(
  i: Pick<InscricaoPalestra, 'nome' | 'status' | 'ingresso'>,
  p: Pick<Palestra, 'titulo' | 'codigo' | 'data_hora'> & { link_grupo?: string | null }
): string {
  const primeiro = primeiroNomeContato(i.nome)
  const oi = primeiro ? `Olá, ${primeiro}! 👋` : 'Olá! 👋'
  // Formato do WhatsApp: *negrito*, uma informação por linha.
  const dados = [
    `🎤 *Palestra:* ${p.titulo}`,
    `📅 *Quando:* ${diaDaPalestra(p.data_hora, true)}, às ${horaDaPalestra(p.data_hora)}`
  ]
  const fim = 'Qualquer dúvida, é só chamar por aqui!'
  if (i.status === 'concluida' && i.ingresso) {
    return [
      oi, '',
      'A sua inscrição está *confirmada*! ✅', '',
      ...dados, '',
      '🎟️ *Seu ingresso (QR Code):*',
      linkDoIngressoNoPainel(p.codigo, i.ingresso), '',
      ...(p.link_grupo ? ['👥 *Grupo da palestra (avisos):*', p.link_grupo, ''] : []),
      'É só mostrar o QR Code na entrada. Até lá!'
    ].join('\n')
  }
  if (i.status === 'aguardando_pagamento') {
    return [
      oi, '',
      'Vi que você fez a inscrição na palestra, mas o pagamento ainda não caiu.', '',
      ...dados, '',
      '👉 *Link para pagar e receber o ingresso:*',
      linkDaPalestra(p.codigo), '',
      'Entre com o mesmo nome e WhatsApp da inscrição.', '',
      fim
    ].join('\n')
  }
  return [
    oi, '',
    'Vi que você começou a inscrição na palestra e não terminou. Ainda dá tempo de garantir a sua vaga!', '',
    ...dados, '',
    '👉 *Link para concluir a inscrição:*',
    linkDaPalestra(p.codigo), '',
    fim
  ].join('\n')
}

/** "AB12CD34" de um código digitado ou do link do QR Code (…?ingresso=AB12CD34). */
export function codigoDoIngressoDigitado(texto: string): string | null {
  const t = texto.trim()
  const doLink = /[?&]ingresso=([A-Za-z0-9]{8})/.exec(t)?.[1]
  const codigo = (doLink ?? t.replace(/[\s-]/g, '')).toUpperCase()
  return CODIGO_INGRESSO.test(codigo) ? codigo : null
}
