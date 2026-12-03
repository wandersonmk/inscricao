// Palestras no painel: textos e cores da situação da palestra e de cada
// inscrição, mensagem do WhatsApp e planilha (CSV). Usado na página
// Palestras, no detalhe da palestra e na aba Palestras de Leads.
import { origemDosFormularios } from '~/components/painel/formularios/LinkCurto.vue'

/** Parou há mais que isso sem terminar: conta como desistência. */
export const MINUTOS_DESISTENCIA = 30

export type EstadoInscricaoPalestra = 'concluida' | 'preenchendo' | 'desistiu'

export const ESTADO_INSCRICAO_PALESTRA: Record<EstadoInscricaoPalestra, { rotulo: string, icone: string, classe: string }> = {
  concluida: { rotulo: 'Concluiu', icone: 'fa-circle-check', classe: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' },
  preenchendo: { rotulo: 'Preenchendo', icone: 'fa-pen', classe: 'border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300' },
  desistiu: { rotulo: 'Desistiu', icone: 'fa-person-walking-arrow-right', classe: 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300' }
}

export const SITUACAO_PALESTRA_PAINEL: Record<SituacaoPalestra, { rotulo: string, classe: string, ponto: string }> = {
  aberta: { rotulo: 'Inscrições abertas', classe: 'border-green-500/30 bg-green-500/10 text-green-700 dark:text-green-300', ponto: 'bg-green-500' },
  lotada: { rotulo: 'Lotada', classe: 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300', ponto: 'bg-rose-500' },
  encerrada: { rotulo: 'Já aconteceu', classe: 'border-border text-muted-foreground', ponto: 'bg-muted-foreground/50' },
  fechada: { rotulo: 'Inscrições encerradas', classe: 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300', ponto: 'bg-amber-500' }
}

/** Concluiu, ainda preenchendo (parou há pouco) ou desistiu. */
export function estadoDaInscricaoPalestra(i: Pick<InscricaoPalestra, 'status' | 'atualizado_em'>, agora = Date.now()): EstadoInscricaoPalestra {
  if (i.status === 'concluida') return 'concluida'
  return agora - new Date(i.atualizado_em).getTime() < MINUTOS_DESISTENCIA * 60_000 ? 'preenchendo' : 'desistiu'
}

/** Endereço público da palestra (/p/<codigo>). */
export function linkDaPalestra(codigo: string): string {
  return `${origemDosFormularios()}/p/${codigo}`
}

/** Endereço do ingresso (o mesmo do QR Code). */
export function linkDoIngressoNoPainel(codigo: string, ingresso: string): string {
  return linkDoIngresso(origemDosFormularios(), codigo, ingresso)
}

/** Texto pronto para chamar a pessoa no WhatsApp (ingresso ou lembrete para terminar). */
export function mensagemInscricaoPalestra(
  i: Pick<InscricaoPalestra, 'nome' | 'status' | 'ingresso'>,
  p: Pick<Palestra, 'titulo' | 'codigo' | 'data_hora'> & { link_grupo?: string | null }
): string {
  const primeiro = primeiroNomeContato(i.nome)
  const oi = primeiro ? `Olá, ${primeiro}!` : 'Olá!'
  const quando = `${diaDaPalestra(p.data_hora, true).toLowerCase()}, às ${horaDaPalestra(p.data_hora)}`
  if (i.status === 'concluida' && i.ingresso) {
    const grupo = p.link_grupo ? ` Entre também no grupo da palestra para receber os avisos: ${p.link_grupo}` : ''
    return `${oi} Sua inscrição na palestra "${p.titulo}" (${quando}) está confirmada. Seu ingresso com o QR Code: ${linkDoIngressoNoPainel(p.codigo, i.ingresso)}${grupo}`
  }
  return `${oi} Vi que você começou a inscrição na palestra "${p.titulo}" (${quando}). Ainda dá tempo de garantir sua vaga: ${linkDaPalestra(p.codigo)}`
}

/** Texto seguro para o Excel: o que começa com = + - @ não vira fórmula. */
function celula(valor: unknown): string {
  const texto = String(valor ?? '')
  const seguro = /^[=+\-@\t\r]/.test(texto) ? `'${texto}` : texto
  return `"${seguro.replace(/"/g, '""')}"`
}

/** Baixa uma planilha CSV (separada por ponto e vírgula, abre certo no Excel). */
export function baixarCsvPalestras(linhas: unknown[][], arquivo: string) {
  const csv = linhas.map(l => l.map(celula).join(';')).join('\r\n')
  const blob = new Blob([`﻿${csv}`], { type: 'text/csv;charset=utf-8' })
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = arquivo
  link.click()
  URL.revokeObjectURL(link.href)
}

/** "AB12CD34" de um código digitado ou do link do QR Code (…?ingresso=AB12CD34). */
export function codigoDoIngressoDigitado(texto: string): string | null {
  const t = texto.trim()
  const doLink = /[?&]ingresso=([A-Za-z0-9]{8})/.exec(t)?.[1]
  const codigo = (doLink ?? t.replace(/[\s-]/g, '')).toUpperCase()
  return CODIGO_INGRESSO.test(codigo) ? codigo : null
}
