// Prospecção: registrar o resultado de um contato (vai para o histórico e o
// banco copia para o contato) e desfazer o último registro (apaga e devolve o
// contato como estava). Usado na lista (marcação rápida) e no contato aberto.
import type { NivelInteresse } from '#shared/types/formularios'
import type { ContatoProspeccao, RegistroProspeccao, ResultadoProspeccao } from '#shared/types/prospeccao'

export const COLUNAS_CONTATO = 'id, whatsapp, nome, email, cidade, observacao_origem, curso_id, ultimo_resultado, status, interesse, retorno_em, retorno_mes, observacao, ultima_observacao, mensagem, tentativas, ultimo_contato_em, atendente_id, importacao_id, criado_em, atualizado_em'
export const COLUNAS_REGISTRO = 'id, contato_id, resultado, interesse, curso_id, retorno_em, retorno_mes, atendente_id, observacao, criado_em'

/** Tudo o que um registro leva (a foto do contato naquela hora: vazio limpa). */
export interface NovoRegistro {
  resultado: ResultadoProspeccao
  interesse: NivelInteresse | null
  curso_id: string | null
  retorno_em: string | null
  retorno_mes: boolean
  atendente_id: string | null
  observacao: string | null
}

export interface Registrado {
  registro: RegistroProspeccao
  /** O contato depois do registro. */
  contato: ContatoProspeccao
  /** Como estava antes (para desfazer). */
  antes: ContatoProspeccao
}

/** O registro com o que o contato já tem (interesse, curso, retorno e quem ligou). */
export function registroDoContato(c: ContatoProspeccao, resultado: ResultadoProspeccao, atendente: string | null): NovoRegistro {
  return {
    resultado,
    interesse: c.interesse,
    curso_id: c.curso_id,
    retorno_em: c.retorno_em,
    retorno_mes: c.retorno_mes,
    atendente_id: atendente,
    observacao: null
  }
}

export function useProspeccao() {
  const supabase = useSupabase()

  async function registrar(contato: ContatoProspeccao, dados: NovoRegistro): Promise<Registrado> {
    const { data, error } = await supabase
      .from('academy_prospeccao_historico')
      .insert({ contato_id: contato.id, ...dados, retorno_mes: dados.retorno_mes && !!dados.retorno_em })
      .select(COLUNAS_REGISTRO)
      .single()
    if (error || !data) throw error ?? new Error('sem resposta')
    const { data: atual } = await supabase.from('academy_prospeccao_contatos').select(COLUNAS_CONTATO).eq('id', contato.id).maybeSingle()
    return {
      registro: data as RegistroProspeccao,
      contato: (atual as ContatoProspeccao | null) ?? contato,
      antes: { ...contato }
    }
  }

  /** Apaga o registro e devolve o contato ao que era antes. */
  async function desfazer(r: Registrado): Promise<ContatoProspeccao> {
    const { error } = await supabase.from('academy_prospeccao_historico').delete().eq('id', r.registro.id)
    if (error) throw error
    const a = r.antes
    const { data, error: erroContato } = await supabase
      .from('academy_prospeccao_contatos')
      .update({
        ultimo_resultado: a.ultimo_resultado,
        interesse: a.interesse,
        curso_id: a.curso_id,
        retorno_em: a.retorno_em,
        retorno_mes: a.retorno_mes,
        atendente_id: a.atendente_id,
        ultima_observacao: a.ultima_observacao,
        tentativas: a.tentativas,
        ultimo_contato_em: a.ultimo_contato_em
      })
      .eq('id', a.id)
      .select(COLUNAS_CONTATO)
      .maybeSingle()
    if (erroContato) throw erroContato
    return (data as ContatoProspeccao | null) ?? a
  }

  return { registrar, desfazer }
}
