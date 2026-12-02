// POST /api/inscricoes: salva uma pré-matrícula ou matrícula.
// A matrícula é salva ANTES de mostrar o botão de pagamento (PRD): assim a
// equipe encontra a pessoa mesmo que ela não pague.
import { cobraPeloAsaas, prepararPagamentoOnline } from '../utils/pagamento'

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
  chave_pix: string | null
  pix_titular: string | null
  whatsapp_comprovante: string | null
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

  // Turma lotada (todas as vagas com pagamento confirmado): não abre matrícula nova.
  if (tipo === 'matricula' && !outro) {
    const vagas = await chamarFuncaoSupabase<{ id: string, restantes: number | null }[]>('academy_cursos_vagas')
      .catch(() => [])
    if (vagas.find(v => v.id === form.cursoId)?.restantes === 0) {
      throw createError({
        statusCode: 409,
        statusMessage: 'Turma lotada',
        data: { erros: { cursoId: 'As vagas desta turma acabaram. Escolha outra turma ou faça uma pré-matrícula.' }, cursoIndisponivel: true }
      })
    }
  }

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

    // Dashboard: liga esta inscrição à visita. Se falhar, a inscrição já está salva.
    const visitante = String(corpo?.visitanteId ?? '')
    if (UUID.test(visitante)) {
      await chamarFuncaoSupabase('academy_registrar_evento', {
        dados: { visitante, evento: 'envio', pagina: tipo === 'matricula' ? '/matricula' : '/pre-matricula' }
      }).catch(falha => console.error('[api/inscricoes] não registrou o envio:', erroDoSupabase(falha) ?? falha))
    }

    // Matrícula com o Asaas ligado: gera o Pix (QR Code + copia e cola) e o
    // passe do cartão. Se o Asaas falhar, a matrícula já está salva e a tela
    // usa o link e a chave do curso.
    let status = r.status
    let pix: CobrancaPix | null = null
    let cartao: OpcaoCartao | null = null
    // Abaixo de R$ 5,00 o Asaas recusa Pix e cartão: a tela usa o link e a chave.
    if (r.tipo === 'matricula' && r.status === 'aguardando_pagamento' && cobraPeloAsaas(r.valor === null ? null : Number(r.valor))) {
      const online = await prepararPagamentoOnline({
        inscricaoId: r.id,
        cursoId: form.cursoId,
        cursoNome: r.curso_nome,
        valor: Number(r.valor),
        pessoa: form
      })
      // Mesmo envio repetido depois de pagar: confirma em vez de cobrar de novo.
      if (online.pago) status = 'pagamento_confirmado'
      pix = online.pix
      cartao = online.cartao
    }

    return {
      id: r.id,
      tipo: r.tipo,
      status,
      cursoNome: r.curso_nome,
      cursoSugerido: r.curso_sugerido,
      valor: r.valor === null ? null : Number(r.valor),
      linkPagamento: r.link_pagamento,
      nome: form.nome.trim().replace(/\s+/g, ' '),
      chavePix: r.chave_pix ?? null,
      pixTitular: r.pix_titular ?? null,
      whatsappComprovante: r.whatsapp_comprovante ?? null,
      pix,
      cartao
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
