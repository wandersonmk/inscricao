import { emailValido } from '#shared/utils/inscricao'

// POST /api/inscricoes/iniciada: guarda quem começou a inscrição e ainda não
// enviou (nome, WhatsApp, e-mail e curso; sem CPF e sem endereço). Serve para
// a equipe e o e-mail de recuperação chamarem a pessoa de volta. Não é
// crítico: se falhar, o formulário segue normalmente.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export default defineEventHandler(async (event) => {
  const corpo = await readBody<Record<string, unknown> | null>(event).catch(() => null)
  const id = String(corpo?.id ?? '')
  const tipo = corpo?.tipo
  const nome = String(corpo?.nome ?? '').trim().slice(0, 120)
  const whatsapp = somenteDigitos(String(corpo?.whatsapp ?? ''))
  if (!UUID.test(id) || (tipo !== 'pre_matricula' && tipo !== 'matricula') || !nome || whatsapp.length < 10 || whatsapp.length > 11) {
    throw createError({ statusCode: 400, statusMessage: 'Dados inválidos' })
  }

  const { academySegredo } = useRuntimeConfig()
  if (academySegredo) {
    const email = String(corpo?.email ?? '').trim()
    const cursoId = String(corpo?.cursoId ?? '')
    const visitante = String(corpo?.visitanteId ?? '')
    try {
      await chamarFuncaoSupabase('academy_salvar_inscricao_iniciada', {
        dados: {
          segredo: academySegredo,
          id,
          tipo,
          nome,
          whatsapp,
          email: emailValido(email) ? email : '',
          curso_id: UUID.test(cursoId) ? cursoId : '',
          etapa: String(corpo?.etapa ?? '').slice(0, 30),
          visitante: UUID.test(visitante) ? visitante : ''
        }
      })
    } catch (erro) {
      // Só a mensagem: o erro completo traz o pedido (com o segredo).
      console.error('[api/inscricoes/iniciada] não guardou:', erroDoSupabase(erro)?.message ?? (erro as Error)?.message)
    }
  }
  setResponseStatus(event, 204)
  return null
})
