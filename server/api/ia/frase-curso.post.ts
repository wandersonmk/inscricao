import { z } from 'zod'
import { falhaClaude, gerarComFormato } from '../../utils/claude'
import { exigirEquipe } from '../../utils/equipe'

// POST /api/ia/frase-curso (equipe): sugere a frase que aparece abaixo do nome
// do curso no site, a partir do nome (e de detalhes opcionais da turma). Não
// salva: o cadastro do curso preenche o campo e a equipe decide.

const Frase = z.object({ frase: z.string() })

/** Tira aspas, espaços sobrando e o ponto final; corta em palavra inteira se passar de 160. */
function limparFrase(texto: string): string {
  let frase = texto
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^["'“”‘’«»]+|["'“”‘’«»]+$/g, '')
    .trim()
    .replace(/(?<!\.)\.$/, '')
    .trim()
  if (frase.length > 160) {
    const corte = frase.slice(0, 160).lastIndexOf(' ')
    frase = frase.slice(0, corte > 80 ? corte : 160).replace(/[\s,;:–—-]+$/, '')
  }
  return frase
}

export default defineEventHandler(async (event): Promise<{ frase: string }> => {
  await exigirEquipe(event)
  const corpo = await readBody<{ nome?: unknown, detalhes?: unknown } | null>(event).catch(() => null)
  const nome = String(corpo?.nome ?? '').replace(/\s+/g, ' ').trim()
  if (nome.length < 2 || nome.length > 120) {
    throw createError({ statusCode: 400, statusMessage: 'Escreva o nome do curso (de 2 a 120 caracteres).' })
  }
  const detalhes = typeof corpo?.detalhes === 'string' ? corpo.detalhes.replace(/\s+/g, ' ').trim().slice(0, 1000) : ''

  const sistema = `Você escreve a frase curta que aparece abaixo do nome de um curso no site da Agzap Academy, escola de cursos presenciais em Salto/SP (tecnologia, aplicativos e inteligência artificial).

Regras da frase:
- Português do Brasil, uma frase só, de 40 a 110 caracteres (nunca mais de 160).
- Tom profissional e convidativo: diga de forma concreta o que a pessoa aprende ou passa a conseguir fazer.
- Sem aspas, sem emojis, sem hashtags e sem ponto final. Não repita o nome do curso ao pé da letra.
- Não invente preço, datas, carga horária, certificado nem promessas de resultado (emprego, renda, garantia).
- Use os detalhes só se ajudarem. Se vier uma frase atual, escreva outra, diferente dela.`

  const pedido = `Nome do curso: ${nome}${detalhes ? `\nDetalhes: ${detalhes}` : ''}`

  let saida: z.infer<typeof Frase>
  try {
    saida = await gerarComFormato({ schema: Frase, sistema, pedido, esforco: 'low' })
  } catch (erro) {
    falhaClaude(erro, 'api/ia/frase-curso')
  }

  const frase = limparFrase(saida.frase)
  if (frase.length < 2) throw createError({ statusCode: 502, statusMessage: 'A IA não gerou a frase. Tente de novo.' })
  return { frase }
})
