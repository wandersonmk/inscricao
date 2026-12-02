import { z } from 'zod'
import type { Formulario, InsightsFormulario, MetricasFormularios, RespostaFormulario } from '#shared/types/formularios'
import { normalizarCampos, respostaEmTexto } from '#shared/utils/formularios'
import { falhaClaude, gerarComFormato } from '../../utils/claude'
import { exigirEquipe } from '../../utils/equipe'
import { tabelaSupabase } from '../../utils/supabase'

// POST /api/ia/insights (equipe): a IA lê os números e as respostas de um
// formulário (últimos 90 dias) e escreve o que a equipe precisa saber: quem
// são os leads, o que mais interessa e o que fazer. Fica salvo no formulário.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const Leitura = z.object({
  resumo: z.string(),
  destaques: z.array(z.string()),
  recomendacoes: z.array(z.string())
})

export default defineEventHandler(async (event): Promise<{ insights: InsightsFormulario, em: string }> => {
  const token = await exigirEquipe(event)
  const corpo = await readBody<{ formulario?: unknown } | null>(event).catch(() => null)
  const formularioId = String(corpo?.formulario ?? '')
  if (!UUID.test(formularioId)) throw createError({ statusCode: 400, statusMessage: 'Formulário inválido.' })

  const fim = new Date()
  const inicio = new Date(fim.getTime() - 90 * 86_400_000)
  const [[formulario], respostas, metricas] = await Promise.all([
    tabelaSupabase<Pick<Formulario, 'id' | 'titulo' | 'descricao' | 'campos'>[]>(
      `academy_formularios?id=eq.${formularioId}&select=id,titulo,descricao,campos`, token),
    tabelaSupabase<Pick<RespostaFormulario, 'respostas' | 'analise' | 'status'>[]>(
      `academy_formulario_respostas?formulario_id=eq.${formularioId}&criado_em=gte.${inicio.toISOString()}&select=respostas,analise,status&order=criado_em.desc&limit=1000`, token),
    chamarFuncaoSupabase<MetricasFormularios>('academy_formularios_metricas',
      { formulario: formularioId, inicio: inicio.toISOString(), fim: fim.toISOString() }, token)
  ])
  if (!formulario) throw createError({ statusCode: 404, statusMessage: 'Formulário não encontrado.' })
  if (!respostas.length) throw createError({ statusCode: 400, statusMessage: 'Ainda não há respostas para analisar.' })

  // Contagem das respostas de escolha (o que mais marcaram em cada pergunta).
  const campos = normalizarCampos(formulario.campos).filter(c => !['nome', 'whatsapp', 'email'].includes(c.tipo))
  const distribuicoes = campos.map((campo) => {
    const contagem = new Map<string, number>()
    for (const r of respostas) {
      const valor = r.respostas[campo.id]
      const itens = Array.isArray(valor) ? valor : valor === undefined || valor === '' ? [] : [respostaEmTexto(campo, valor)]
      for (const item of itens) contagem.set(String(item).slice(0, 80), (contagem.get(String(item).slice(0, 80)) ?? 0) + 1)
    }
    const top = [...contagem].sort((a, b) => b[1] - a[1]).slice(0, campo.opcoes || campo.tipo === 'escala' || campo.tipo === 'sim_nao' ? 12 : 15)
    return `- ${campo.rotulo}: ${top.map(([valor, n]) => `"${valor}" (${n})`).join(', ') || 'sem respostas'}`
  })

  const resumos = respostas.filter(r => r.analise).slice(0, 150)
    .map(r => `- [${r.analise!.interesse}, ${r.analise!.pontuacao}] ${r.analise!.resumo}`)

  const numeros = {
    visitantes: metricas.visitantes,
    comecaram: metricas.inicios,
    respostas: metricas.respostas,
    conversao: metricas.visitantes ? `${Math.round((metricas.respostas / metricas.visitantes) * 100)}%` : 'sem visitas registradas',
    interesse: metricas.interesse,
    temas: metricas.temas.slice(0, 10),
    estados: metricas.por_uf.slice(0, 8),
    cidades: metricas.por_cidade.slice(0, 8),
    origens: metricas.por_origem.slice(0, 8),
    dispositivos: metricas.por_dispositivo,
    status_dos_leads: metricas.por_status
  }

  const sistema = `Você é analista de marketing da Agzap Academy, escola de cursos presenciais em Salto/SP (tecnologia, aplicativos e IA). Leia os dados de um formulário de captação e escreva para a equipe comercial, em português do Brasil, de forma direta e prática.
- resumo: 2 a 4 frases sobre quem são os leads e o que mais querem.
- destaques: de 3 a 6 achados concretos, com números quando houver (região, origem, temas, nível de interesse, horários, conversão).
- recomendacoes: de 3 a 5 ações práticas (ex.: qual curso oferecer, onde anunciar, como abordar no WhatsApp, o que mudar no formulário).
Use só os dados enviados; não invente números.`

  const pedido = `Formulário: ${formulario.titulo}${formulario.descricao ? ` — ${formulario.descricao}` : ''}
Período: últimos 90 dias.

Números (JSON): ${JSON.stringify(numeros)}

Respostas mais marcadas em cada pergunta:
${distribuicoes.join('\n')}

Resumo de cada lead já analisado (interesse, nota, resumo):
${resumos.join('\n') || '- nenhum lead analisado ainda'}`

  let leitura: z.infer<typeof Leitura>
  try {
    leitura = await gerarComFormato({ schema: Leitura, sistema, pedido, esforco: 'medium' })
  } catch (erro) {
    falhaClaude(erro, 'api/ia/insights')
  }

  const insights: InsightsFormulario = {
    resumo: leitura.resumo.trim().slice(0, 1200),
    destaques: leitura.destaques.map(d => d.trim()).filter(Boolean).slice(0, 6),
    recomendacoes: leitura.recomendacoes.map(d => d.trim()).filter(Boolean).slice(0, 5)
  }
  const em = new Date().toISOString()
  await tabelaSupabase(`academy_formularios?id=eq.${formularioId}`, token, { method: 'PATCH', body: { insights, insights_em: em } })
    .catch(erro => console.error('[api/ia/insights] não salvou:', erroDoSupabase(erro) ?? erro))
  return { insights, em }
})
