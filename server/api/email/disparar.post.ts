import { emailRecuperacao } from '../../utils/emails'
import { enviarEmailBrevo } from '../../utils/brevo'
import { linkSairEmails } from '../../utils/emailSair'

// POST /api/email/disparar: envia os e-mails de fluxo que já venceram.
// Quem chama é o agendador do banco (pg_cron), a cada 10 minutos. Não recebe
// dado nenhum e pode ser chamado mais de uma vez: o banco reserva cada e-mail
// antes do envio, então nada sai repetido. Com o fluxo desligado, não faz nada.

interface Reserva {
  envio_id: string
  passo: number
  nome: string
  email: string
  tipo: 'pre_matricula' | 'matricula'
  curso_id: string | null
  curso_nome: string | null
}

export default defineEventHandler(async () => {
  const { academySegredo, brevoApiKey, siteUrl } = useRuntimeConfig()
  if (!academySegredo || !brevoApiKey) return { enviados: 0, falhas: 0 }

  let fila: Reserva[] = []
  try {
    fila = await chamarFuncaoSupabase<Reserva[]>('academy_email_recuperacao_reservar', {
      dados: { segredo: academySegredo, limite: 20 }
    }) ?? []
  } catch (erro) {
    console.error('[api/email/disparar] não leu a fila:', erroDoSupabase(erro)?.message ?? (erro as Error)?.message)
    throw createError({ statusCode: 502, statusMessage: 'Fila indisponível' })
  }

  const site = String(siteUrl).replace(/\/+$/, '')
  let enviados = 0
  let falhas = 0
  for (const r of fila) {
    const destino = r.tipo === 'matricula'
      ? `${site}/matricula${r.curso_id ? `?curso=${r.curso_id}` : ''}`
      : `${site}/pre-matricula`
    const linkSair = linkSairEmails(site, r.email)
    const email = emailRecuperacao(r.passo, { nome: r.nome, curso: r.curso_nome, link: destino, linkSair, site })
    let brevoId: string | null = null
    let falha = ''
    try {
      const envio = await enviarEmailBrevo({
        para: { email: r.email, nome: r.nome },
        assunto: email.assunto,
        html: email.html,
        texto: email.texto,
        etiqueta: `recuperacao-${r.passo}`,
        linkSair
      })
      brevoId = envio.id
      enviados++
    } catch (erro) {
      falha = (erro as { statusMessage?: string })?.statusMessage ?? 'falha no envio'
      falhas++
    }
    await chamarFuncaoSupabase('academy_email_marcar_envio', {
      dados: { segredo: academySegredo, envio_id: r.envio_id, ok: !falha, brevo_id: brevoId ?? '', erro: falha }
    }).catch(erro => console.error('[api/email/disparar] não marcou o envio:', erroDoSupabase(erro)?.message ?? (erro as Error)?.message))
  }
  return { enviados, falhas }
})
