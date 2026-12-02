// POST /api/inscricoes: salva uma pré-matrícula ou matrícula.
// A matrícula é salva ANTES de mostrar o botão de pagamento (PRD): assim a
// equipe encontra a pessoa mesmo que ela não pague.

const CAMPOS: CampoInscricao[] = [
  'nome', 'whatsapp', 'cpf', 'cep', 'rua', 'numero', 'complemento',
  'bairro', 'cidade', 'uf', 'cursoId', 'cursoSugerido'
]

// Campo que o banco recusou (detail do erro) -> campo do formulário.
const CAMPO_DO_BANCO: Record<string, CampoInscricao> = {
  nome: 'nome', whatsapp: 'whatsapp', cpf: 'cpf', cep: 'cep', rua: 'rua', numero: 'numero',
  bairro: 'bairro', cidade: 'cidade', uf: 'uf', curso: 'cursoId', identificador: 'cursoId'
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

interface LinhaResultado {
  id: string
  tipo: TipoInscricao
  status: StatusInscricao
  curso_nome: string | null
  curso_sugerido: string | null
  valor: number | null
  link_pagamento: string | null
}

export default defineEventHandler(async (event): Promise<ResultadoEnvio> => {
  const corpo = await readBody<Partial<EnvioInscricao> | null>(event)

  const tipo = corpo?.tipo
  if (tipo !== 'pre_matricula' && tipo !== 'matricula') {
    throw createError({ statusCode: 400, statusMessage: 'Tipo de inscrição inválido' })
  }
  const chaveEnvio = String(corpo?.chaveEnvio ?? '')
  if (!UUID.test(chaveEnvio)) {
    throw createError({ statusCode: 400, statusMessage: 'Envio sem identificação' })
  }

  const form = {} as InscricaoFormulario
  for (const campo of CAMPOS) form[campo] = String(corpo?.[campo] ?? '')
  const erros = validarInscricao(form, tipo)
  if (temErros(erros)) {
    throw createError({ statusCode: 400, statusMessage: 'Dados inválidos', data: { erros } })
  }

  const outro = form.cursoId === OUTRO_CURSO
  try {
    const r = await chamarFuncaoSupabase<LinhaResultado>('academy_enviar_inscricao', {
      dados: {
        chave_envio: chaveEnvio,
        tipo,
        nome: form.nome,
        whatsapp: form.whatsapp,
        cpf: form.cpf,
        cep: form.cep,
        rua: form.rua,
        numero: form.numero,
        complemento: form.complemento,
        bairro: form.bairro,
        cidade: form.cidade,
        uf: form.uf,
        curso_id: outro ? null : form.cursoId,
        curso_sugerido: outro ? form.cursoSugerido : null
      }
    })
    return {
      id: r.id,
      tipo: r.tipo,
      status: r.status,
      cursoNome: r.curso_nome,
      cursoSugerido: r.curso_sugerido,
      valor: r.valor === null ? null : Number(r.valor),
      linkPagamento: r.link_pagamento
    }
  } catch (erro) {
    const pg = erroDoSupabase(erro)
    if (pg?.message === 'curso_indisponivel') {
      throw createError({
        statusCode: 409,
        statusMessage: 'Curso indisponível',
        data: { erros: { cursoId: 'Este curso não está mais disponível. Escolha outro.' }, cursoIndisponivel: true }
      })
    }
    if (pg?.message === 'dados_invalidos') {
      const campo = CAMPO_DO_BANCO[pg.details ?? '']
      if (campo) {
        throw createError({ statusCode: 400, statusMessage: 'Dados inválidos', data: { erros: { [campo]: 'Confira este campo.' } } })
      }
    }
    console.error('[api/inscricoes] não salvou:', pg ?? erro)
    throw createError({ statusCode: 502, statusMessage: 'Não foi possível salvar agora' })
  }
})
