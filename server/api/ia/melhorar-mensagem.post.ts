import { z } from 'zod'
import { falhaClaude, gerarComFormato } from '../../utils/claude'
import { exigirEquipe } from '../../utils/equipe'

// POST /api/ia/melhorar-mensagem (equipe): melhora a mensagem de WhatsApp que
// a equipe escreveu para um contato da Prospecção. Mantém o que foi dito, sem
// inventar nada. Não salva: a tela mostra a sugestão e a pessoa escolhe usar
// ou manter a dela.

const Mensagem = z.object({ mensagem: z.string() })

/** Tira aspas nas pontas e espaços sobrando; mantém as quebras de linha (até 2 seguidas). */
function limparMensagem(texto: string): string {
  return texto
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .replace(/^["“”]+|["“”]+$/g, '')
    .trim()
    .slice(0, 2000)
}

export default defineEventHandler(async (event): Promise<{ mensagem: string }> => {
  await exigirEquipe(event)
  const corpo = await readBody<{ texto?: unknown, nome?: unknown } | null>(event).catch(() => null)
  const texto = typeof corpo?.texto === 'string' ? corpo.texto.trim() : ''
  if (texto.length < 3) throw createError({ statusCode: 400, statusMessage: 'Escreva a mensagem antes de pedir para a IA melhorar.' })
  if (texto.length > 1500) throw createError({ statusCode: 400, statusMessage: 'Mensagem muito longa (até 1.500 caracteres).' })
  // Só o primeiro nome, só letras (vai no pedido como contexto).
  const nome = typeof corpo?.nome === 'string'
    ? (corpo.nome.trim().split(/\s+/)[0] ?? '').replace(/[^\p{L}'-]/gu, '').slice(0, 30)
    : ''

  const sistema = `Você revisa mensagens de WhatsApp que a equipe da Agzap Academy (escola de cursos presenciais em Salto/SP: tecnologia, aplicativos e inteligência artificial) manda para pessoas que podem se interessar pelos cursos.

Reescreva a mensagem da equipe para ficar mais clara, cordial e natural, pronta para enviar.

Regras:
- Português do Brasil, tom próximo e educado, sem exagero de vendedor.
- Curta: no máximo uns 500 caracteres. Se a original já for curta, continue curta.
- Mantenha o sentido e todas as informações da mensagem original.
- NUNCA invente nada que não esteja no texto: preço, valor, desconto, parcelas, datas, horários, vagas, prazos, links, nomes de cursos, bônus, certificado ou promessas de resultado. Se faltar alguma informação, não complete.
- Se vier o nome da pessoa, pode cumprimentar pelo primeiro nome. Não assine com nome de ninguém, a não ser que a assinatura já esteja no texto.
- No máximo um emoji, e só se combinar; pode ficar sem nenhum. Sem hashtags, sem markdown, sem aspas em volta.
- Pode usar quebras de linha para separar o cumprimento do resto.
- Devolva em "mensagem" só o texto final, pronto para colar no WhatsApp.`

  const pedido = `${nome ? `Nome da pessoa: ${nome}\n` : ''}Mensagem da equipe:\n${texto}`

  let saida: z.infer<typeof Mensagem>
  try {
    saida = await gerarComFormato({ schema: Mensagem, sistema, pedido, esforco: 'low' })
  } catch (erro) {
    falhaClaude(erro, 'api/ia/melhorar-mensagem')
  }

  const mensagem = limparMensagem(saida.mensagem)
  if (mensagem.length < 2) throw createError({ statusCode: 502, statusMessage: 'A IA não devolveu a mensagem. Tente de novo.' })
  return { mensagem }
})
