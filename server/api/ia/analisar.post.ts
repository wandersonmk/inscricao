import { z } from 'zod'
import type { Formulario, RespostaFormulario } from '#shared/types/formularios'
import { normalizarCampos, respostaEmTexto } from '#shared/utils/formularios'
import { falhaClaude, gerarComFormato } from '../../utils/claude'
import { exigirEquipe } from '../../utils/equipe'
import { tabelaSupabase } from '../../utils/supabase'

// POST /api/ia/analisar (equipe): a IA lê as respostas de um formulário e
// classifica o interesse de cada lead (alto, médio, baixo), com nota, temas,
// resumo e próximo passo. Vai de LOTE em LOTE; o painel chama de novo
// enquanto houver respostas sem análise. Nome, WhatsApp e e-mail não vão
// para a IA (não ajudam a medir interesse).

const LOTE = 25
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const Analises = z.object({
  leads: z.array(z.object({
    id: z.string(),
    interesse: z.enum(['alto', 'medio', 'baixo']),
    pontuacao: z.number().int(),
    temas: z.array(z.string()),
    resumo: z.string(),
    proximo_passo: z.string()
  }))
})

export default defineEventHandler(async (event) => {
  const token = await exigirEquipe(event)
  const corpo = await readBody<{ formulario?: unknown, ids?: unknown } | null>(event).catch(() => null)
  const formularioId = String(corpo?.formulario ?? '')
  if (!UUID.test(formularioId)) throw createError({ statusCode: 400, statusMessage: 'Formulário inválido.' })
  const ids = Array.isArray(corpo?.ids) ? corpo.ids.map(String).filter(id => UUID.test(id)).slice(0, LOTE) : []

  const [formulario] = await tabelaSupabase<Pick<Formulario, 'id' | 'nome' | 'titulo' | 'descricao' | 'campos'>[]>(
    `academy_formularios?id=eq.${formularioId}&select=id,nome,titulo,descricao,campos`, token)
  if (!formulario) throw createError({ statusCode: 404, statusMessage: 'Formulário não encontrado.' })

  const filtro = ids.length ? `&id=in.(${ids.join(',')})` : '&analise=is.null'
  const respostas = await tabelaSupabase<Pick<RespostaFormulario, 'id' | 'respostas' | 'cidade' | 'uf' | 'origem' | 'criado_em'>[]>(
    `academy_formulario_respostas?formulario_id=eq.${formularioId}${filtro}&select=id,respostas,cidade,uf,origem,criado_em&order=criado_em.desc&limit=${LOTE}`, token)
  if (!respostas.length) return { analisadas: 0, restantes: 0 }

  const campos = normalizarCampos(formulario.campos).filter(c => !['nome', 'whatsapp', 'email'].includes(c.tipo))
  const leads = respostas.map((r) => {
    const linhas = campos
      .map(c => [c.rotulo, respostaEmTexto(c, r.respostas[c.id])] as const)
      .filter(([, valor]) => valor)
      .map(([pergunta, valor]) => `- ${pergunta}: ${valor}`)
    const local = [r.cidade, r.uf].filter(Boolean).join('/')
    return `<lead id="${r.id}">\n${linhas.join('\n') || '- (respondeu só os dados de contato)'}${local ? `\n- Região: ${local}` : ''}${r.origem ? `\n- Veio de: ${r.origem}` : ''}\n</lead>`
  })

  const sistema = `Você analisa leads da Agzap Academy, escola de cursos presenciais em Salto/SP (tecnologia, aplicativos e IA). Para cada lead, avalie o interesse real em fazer um curso, só com base no que ele respondeu.

- interesse: "alto" (quer começar logo, tem objetivo claro, demonstra intenção de compra), "medio" (interessado, mas sem pressa ou com dúvidas), "baixo" (curiosidade, respostas vagas ou sem fit).
- pontuacao: de 0 a 100, coerente com o interesse (alto ≥ 70, médio 40–69, baixo < 40).
- temas: de 1 a 4 temas de interesse, curtos e em minúsculas (ex.: "inteligência artificial", "criar aplicativos", "marketing digital"), padronizados entre os leads para dar para contar.
- resumo: uma frase sobre quem é o lead e o que ele quer.
- proximo_passo: uma ação prática para a equipe (ex.: "Chamar no WhatsApp hoje e mandar o link da turma de janeiro").
Devolva um item para cada lead, com o mesmo id.`

  const pedido = `Formulário: ${formulario.titulo}${formulario.descricao ? ` — ${formulario.descricao}` : ''}\n\n${leads.join('\n\n')}`

  let resultado: z.infer<typeof Analises>
  try {
    resultado = await gerarComFormato({ schema: Analises, sistema, pedido, esforco: 'low' })
  } catch (erro) {
    falhaClaude(erro, 'api/ia/analisar')
  }

  const doLote = new Set(respostas.map(r => r.id))
  const itens = resultado.leads
    .filter(l => doLote.has(l.id))
    .map(l => ({
      id: l.id,
      analise: {
        interesse: l.interesse,
        pontuacao: Math.max(0, Math.min(100, l.pontuacao)),
        temas: [...new Set(l.temas.map(t => t.trim().toLowerCase()).filter(Boolean))].slice(0, 4).map(t => t.slice(0, 40)),
        resumo: l.resumo.trim().slice(0, 400),
        proximo_passo: l.proximo_passo.trim().slice(0, 300)
      }
    }))

  const analisadas = await chamarFuncaoSupabase<number>('academy_formulario_salvar_analises', { itens }, token).catch((erro) => {
    console.error('[api/ia/analisar] não salvou:', erroDoSupabase(erro) ?? erro)
    throw createError({ statusCode: 502, statusMessage: 'A análise foi feita, mas não deu para salvar. Tente de novo.' })
  })

  const pendentes = await tabelaSupabase<{ id: string }[]>(
    `academy_formulario_respostas?formulario_id=eq.${formularioId}&analise=is.null&select=id&limit=1000`, token).catch(() => [])
  return { analisadas, restantes: ids.length ? 0 : pendentes.length }
})
