import { emailBoasVindas, emailCampanha, emailPagamentoPendente, emailRecuperacao, type EmailPronto } from '../../utils/emails'
import { enviarEmailBrevo } from '../../utils/brevo'
import { linkSairEmails } from '../../utils/emailSair'

// POST /api/email/disparar: envia os e-mails de fluxo que já venceram.
// Quem chama é o agendador do banco (pg_cron), a cada 10 minutos. Não recebe
// dado nenhum e pode ser chamado mais de uma vez: o banco reserva cada e-mail
// antes do envio, então nada sai repetido. Fluxo desligado não envia.

interface ReservaRecuperacao {
  envio_id: string
  passo: number
  nome: string
  email: string
  tipo: 'pre_matricula' | 'matricula'
  curso_id: string | null
  curso_nome: string | null
}

interface ReservaInscricao {
  envio_id: string
  fluxo: 'boas_vindas' | 'pagamento_pendente'
  passo: number
  inscricao_id: string
  nome: string
  email: string
  curso_nome: string | null
  valor: number | string | null
  inicio: string | null
  horario: string | null
  agenda: string | null
}

interface ReservaCampanha {
  envio_id: string
  campanha_id: string
  email: string
  nome: string | null
  assunto: string
  previa: string
  titulo: string
  texto: string
  imagem_url: string | null
  botao_rotulo: string | null
  botao_link: string | null
}

interface Tarefa {
  envioId: string, email: string, nome: string, etiqueta: string, linkSair: string, pronto: EmailPronto
  /** Função do banco que registra o resultado deste envio. */
  marcar: 'academy_email_marcar_envio' | 'academy_email_campanha_marcar'
}

export default defineEventHandler(async () => {
  const { academySegredo, brevoApiKey, siteUrl, emailLimiteDiario } = useRuntimeConfig()
  if (!academySegredo || !brevoApiKey) return { enviados: 0, falhas: 0 }
  const site = String(siteUrl).replace(/\/+$/, '')

  const ler = <T>(funcao: string) => chamarFuncaoSupabase<T[]>(funcao, { dados: { segredo: academySegredo, limite: 20 } })
    .then(lista => lista ?? [])
    .catch((erro) => {
      console.error(`[api/email/disparar] não leu a fila (${funcao}):`, erroDoSupabase(erro)?.message ?? (erro as Error)?.message)
      return [] as T[]
    })
  const [recuperacao, inscricoes] = await Promise.all([
    ler<ReservaRecuperacao>('academy_email_recuperacao_reservar'),
    ler<ReservaInscricao>('academy_email_inscricoes_reservar')
  ])

  const tarefas: Tarefa[] = []
  for (const r of recuperacao) {
    const link = r.tipo === 'matricula'
      ? `${site}/matricula${r.curso_id ? `?curso=${r.curso_id}` : ''}`
      : `${site}/pre-matricula`
    const linkSair = linkSairEmails(site, r.email)
    tarefas.push({
      envioId: r.envio_id,
      email: r.email,
      nome: r.nome,
      etiqueta: `recuperacao-${r.passo}`,
      linkSair,
      marcar: 'academy_email_marcar_envio',
      pronto: emailRecuperacao(r.passo, { nome: r.nome, curso: r.curso_nome, link, linkSair, site })
    })
  }
  for (const r of inscricoes) {
    const linkSair = linkSairEmails(site, r.email)
    const dados = {
      nome: r.nome,
      curso: r.curso_nome,
      valor: r.valor === null ? null : Number(r.valor),
      inicio: r.inicio,
      horario: r.horario,
      agenda: r.agenda,
      linkPagar: `${site}/pagar/${r.inscricao_id}`,
      linkSair,
      site
    }
    tarefas.push({
      envioId: r.envio_id,
      email: r.email,
      nome: r.nome,
      etiqueta: `${r.fluxo}-${r.passo}`,
      linkSair,
      marcar: 'academy_email_marcar_envio',
      pronto: r.fluxo === 'boas_vindas' ? emailBoasVindas(r.passo, dados) : emailPagamentoPendente(r.passo, dados)
    })
  }

  // Campanhas: depois dos fluxos, e só até o limite de envios do dia.
  const campanhas = await chamarFuncaoSupabase<ReservaCampanha[]>('academy_email_campanha_reservar', {
    dados: { segredo: academySegredo, limite: 30, limite_diario: Number(emailLimiteDiario) || 250 }
  }).then(lista => lista ?? []).catch((erro) => {
    console.error('[api/email/disparar] não leu a fila das campanhas:', erroDoSupabase(erro)?.message ?? (erro as Error)?.message)
    return [] as ReservaCampanha[]
  })
  for (const r of campanhas) {
    const linkSair = linkSairEmails(site, r.email)
    tarefas.push({
      envioId: r.envio_id,
      email: r.email,
      nome: r.nome ?? '',
      etiqueta: `campanha-${r.campanha_id}`,
      linkSair,
      marcar: 'academy_email_campanha_marcar',
      pronto: emailCampanha({
        assunto: r.assunto,
        previa: r.previa,
        titulo: r.titulo,
        texto: r.texto,
        imagemUrl: r.imagem_url,
        botaoRotulo: r.botao_rotulo,
        botaoLink: r.botao_link
      }, { nome: r.nome, linkSair, site })
    })
  }

  let enviados = 0
  let falhas = 0
  for (const t of tarefas) {
    let brevoId: string | null = null
    let falha = ''
    try {
      const envio = await enviarEmailBrevo({
        para: t.nome ? { email: t.email, nome: t.nome } : { email: t.email },
        assunto: t.pronto.assunto,
        html: t.pronto.html,
        texto: t.pronto.texto,
        etiqueta: t.etiqueta,
        linkSair: t.linkSair
      })
      brevoId = envio.id
      enviados++
    } catch (erro) {
      falha = (erro as { statusMessage?: string })?.statusMessage ?? 'falha no envio'
      falhas++
    }
    await chamarFuncaoSupabase(t.marcar, {
      dados: { segredo: academySegredo, envio_id: t.envioId, ok: !falha, brevo_id: brevoId ?? '', erro: falha }
    }).catch(erro => console.error('[api/email/disparar] não marcou o envio:', erroDoSupabase(erro)?.message ?? (erro as Error)?.message))
  }
  return { enviados, falhas }
})
