// Turmas do painel: os números de cada curso (aprovados, aguardando,
// pré-matrículas, vagas e receita) e a lista em CSV. Usado na página Turmas
// e no detalhe da turma.

export type CursoTurma = Pick<Curso, 'id' | 'nome' | 'valor' | 'vagas' | 'matricula_aberta' | 'inicio' | 'agenda' | 'horario' | 'professor' | 'carga_horas' | 'encontros' | 'ordem'>
export type AlunoTurma = Pick<Inscricao, 'id' | 'nome' | 'whatsapp' | 'tipo' | 'status' | 'curso_id' | 'valor' | 'pagamento_meio' | 'pagamento_confirmado_em' | 'criada_em'>

export interface Turma {
  curso: CursoTurma
  /** Pagamento aprovado, na ordem em que pagaram. */
  aprovados: AlunoTurma[]
  /** Matrícula feita, pagamento ainda não caiu (mais recentes primeiro). */
  aguardando: AlunoTurma[]
  /** Interesse sem pagamento (mais recentes primeiro). */
  pre: AlunoTurma[]
  receita: number
  restantes: number | null
  /** 0 a 100: ocupação pelas vagas (null sem limite). */
  ocupacao: number | null
  situacao: { texto: string, classe: string }
}

export const MEIO_PAGAMENTO: Record<string, string> = { pix: 'Pix', cartao: 'Cartão', dinheiro: 'Dinheiro', maquininha: 'Maquininha', outro: 'Outro' }

/** Hoje em São Paulo, "AAAA-MM-DD" (para saber se a turma já começou). */
export function hojeSaoPaulo(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
}

function maisRecentes(a: AlunoTurma, b: AlunoTurma) {
  return b.criada_em.localeCompare(a.criada_em)
}

export function montarTurma(curso: CursoTurma, inscricoes: AlunoTurma[], hoje: string): Turma {
  const doCurso = inscricoes.filter(i => i.curso_id === curso.id)
  const aprovados = doCurso
    .filter(i => i.tipo === 'matricula' && i.status === 'pagamento_confirmado')
    .sort((a, b) => (a.pagamento_confirmado_em ?? a.criada_em).localeCompare(b.pagamento_confirmado_em ?? b.criada_em))
  const aguardando = doCurso.filter(i => i.tipo === 'matricula' && i.status === 'aguardando_pagamento').sort(maisRecentes)
  const pre = doCurso.filter(i => i.tipo === 'pre_matricula').sort(maisRecentes)
  const receita = aprovados.reduce((t, a) => t + Number(a.valor ?? 0), 0)
  const restantes = curso.vagas === null ? null : Math.max(curso.vagas - aprovados.length, 0)
  const ocupacao = curso.vagas ? Math.min(Math.round((aprovados.length / curso.vagas) * 100), 100) : null
  const comecou = !!curso.inicio && curso.inicio < hoje

  let situacao = { texto: 'Matrícula aberta', classe: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' }
  if (restantes === 0) situacao = { texto: 'Esgotada', classe: 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300' }
  else if (comecou) situacao = { texto: 'Em andamento', classe: 'border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300' }
  else if (!curso.matricula_aberta) situacao = { texto: 'Matrícula fechada', classe: 'border-border bg-muted text-muted-foreground' }

  return { curso, aprovados, aguardando, pre, receita, restantes, ocupacao, situacao }
}

/** Baixa uma lista de alunos em CSV (abre no Excel, com acentos). */
export function baixarCsvAlunos(alunos: AlunoTurma[], nomeArquivo: string) {
  const linhas = [
    ['Nome', 'WhatsApp', 'Situação', 'Pagamento', 'Valor', 'Inscrição em', 'Pago em'],
    ...alunos.map(a => [
      a.nome,
      formatarTelefone(a.whatsapp),
      a.tipo === 'pre_matricula' ? 'Pré-matrícula' : a.status === 'pagamento_confirmado' ? 'Pagamento aprovado' : 'Aguardando pagamento',
      a.pagamento_meio ? MEIO_PAGAMENTO[a.pagamento_meio] ?? '' : '',
      a.valor === null ? '' : formatarMoeda(a.valor),
      formatarDataHora(a.criada_em),
      a.pagamento_confirmado_em ? formatarDataHora(a.pagamento_confirmado_em) : ''
    ])
  ]
  const csv = linhas.map(l => l.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(';')).join('\r\n')
  const arquivo = new Blob([`﻿${csv}`], { type: 'text/csv;charset=utf-8' })
  const link = document.createElement('a')
  link.href = URL.createObjectURL(arquivo)
  link.download = `${nomeArquivo.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}.csv`
  link.click()
  URL.revokeObjectURL(link.href)
}
