import { z } from 'zod'
import type { AparenciaFormulario, CampoFormulario, TipoCampo } from '#shared/types/formularios'
import { CORES_FORMULARIO, LISTA_TIPOS_CAMPO, TIPOS_CAMPO, normalizarAparencia, normalizarCampos } from '#shared/utils/formularios'
import { falhaClaude, gerarComFormato } from '../../utils/claude'
import { carregarCursosPublicos } from '../../utils/cursos'
import { exigirEquipe } from '../../utils/equipe'

// POST /api/ia/formulario (equipe): cria um formulário a partir de um pedido
// em texto ou ajusta o formulário aberto no editor. Não salva: o editor
// mostra o resultado e a equipe decide se guarda.

const CampoIA = z.object({
  tipo: z.enum(LISTA_TIPOS_CAMPO as [TipoCampo, ...TipoCampo[]]),
  rotulo: z.string(),
  ajuda: z.string(),
  obrigatorio: z.boolean(),
  opcoes: z.array(z.string()),
  min: z.number().int(),
  max: z.number().int(),
  rotulo_min: z.string(),
  rotulo_max: z.string()
})

const FormularioIA = z.object({
  nome: z.string(),
  titulo: z.string(),
  descricao: z.string(),
  campos: z.array(CampoIA),
  cor: z.string(),
  botao: z.string(),
  sucesso_titulo: z.string(),
  sucesso_texto: z.string(),
  explicacao: z.string()
})

interface Atual {
  nome?: string
  titulo?: string
  descricao?: string | null
  campos?: CampoFormulario[]
  aparencia?: AparenciaFormulario
}

function semAcento(texto: string): string {
  return texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim()
}

export default defineEventHandler(async (event) => {
  await exigirEquipe(event)
  const corpo = await readBody<{ pedido?: unknown, atual?: Atual } | null>(event).catch(() => null)
  const pedido = String(corpo?.pedido ?? '').trim()
  if (pedido.length < 3) throw createError({ statusCode: 400, statusMessage: 'Escreva o que você quer no formulário.' })
  if (pedido.length > 2000) throw createError({ statusCode: 400, statusMessage: 'Pedido muito longo (até 2.000 caracteres).' })

  const atual = corpo?.atual && Array.isArray(corpo.atual.campos) ? corpo.atual : null
  const cursos = await carregarCursosPublicos().catch(() => [])
  const tipos = LISTA_TIPOS_CAMPO.map(t => `- ${t}: ${TIPOS_CAMPO[t].rotulo}. ${TIPOS_CAMPO[t].dica}`).join('\n')

  const sistema = `Você cria formulários de captação de leads para a Agzap Academy, escola de cursos presenciais em Salto/SP (tecnologia, aplicativos e inteligência artificial). Os formulários são abertos por um link curto, quase sempre no celular, vindos de anúncios e redes sociais.

Boas práticas:
- Tudo em português do Brasil, com perguntas curtas, simpáticas e fáceis de responder.
- Normalmente de 4 a 8 campos. Comece por nome (tipo "nome") e WhatsApp (tipo "whatsapp"), ambos obrigatórios, a não ser que o pedido diga outra coisa.
- Inclua perguntas que revelem o interesse da pessoa (qual curso ou tema interessa, objetivo, nível de experiência, quando pretende começar, melhor período). Prefira escolhas (escolha, multipla, lista, sim_nao, escala): são mais rápidas e facilitam a análise.
- Use um campo "cidade" quando a região importar.
- Obrigatório só o essencial.
- Opções: curtas, sem repetir, de 2 a 6 na maioria das vezes.

Tipos de campo permitidos:
${tipos}

Preenchimento dos campos da resposta:
- "ajuda": uma frase curta de apoio ou "" (vazio).
- "opcoes": só para escolha, multipla e lista; nos outros tipos, [].
- "min"/"max": só para escala (ex.: 0 e 10); nos outros tipos, 0 e 0. "rotulo_min"/"rotulo_max": textos das pontas da escala ou "".
- "nome": nome interno curto para a equipe achar o formulário. "titulo": título que a pessoa vê. "descricao": 1 ou 2 frases convidativas.
- "cor": uma destas cores: ${CORES_FORMULARIO.join(', ')}. "botao": texto curto do botão (ex.: "Quero saber mais"). "sucesso_titulo" e "sucesso_texto": mensagem depois de enviar.
- "explicacao": 1 ou 2 frases para a equipe dizendo o que você fez.

Cursos que a escola tem hoje (use os nomes reais quando fizer sentido):
${cursos.length ? cursos.map(c => `- ${c.nome}${c.subtitulo ? `: ${c.subtitulo}` : ''}`).join('\n') : '- (nenhum curso publicado)'}`

  const pedidoCompleto = atual
    ? `Este é o formulário atual (JSON):\n${JSON.stringify({ nome: atual.nome, titulo: atual.titulo, descricao: atual.descricao, campos: atual.campos, aparencia: atual.aparencia })}\n\nAplique o pedido abaixo e devolva o formulário COMPLETO. Mantenha sem mudança tudo o que o pedido não mencionar (mesmos rótulos, ordem e opções).\n\nPedido: ${pedido}`
    : `Crie um formulário novo. Pedido: ${pedido}`

  let gerado: z.infer<typeof FormularioIA>
  try {
    gerado = await gerarComFormato({ schema: FormularioIA, sistema, pedido: pedidoCompleto, esforco: 'medium' })
  } catch (erro) {
    falhaClaude(erro, 'api/ia/formulario')
  }

  // Campos que continuam (mesmo rótulo) mantêm o id: as respostas antigas seguem ligadas.
  const idsAntigos = new Map((atual?.campos ?? []).map(c => [semAcento(c.rotulo), c.id]))
  const campos = normalizarCampos(gerado.campos.map(c => ({
    id: idsAntigos.get(semAcento(c.rotulo)),
    tipo: c.tipo,
    rotulo: c.rotulo,
    ajuda: c.ajuda,
    obrigatorio: c.obrigatorio,
    opcoes: c.opcoes,
    min: c.tipo === 'escala' ? c.min : undefined,
    max: c.tipo === 'escala' ? c.max : undefined,
    rotuloMin: c.rotulo_min,
    rotuloMax: c.rotulo_max
  })))
  if (!campos.length) throw createError({ statusCode: 502, statusMessage: 'A IA não montou nenhum campo. Tente descrever de outro jeito.' })

  return {
    nome: gerado.nome.trim().slice(0, 120) || atual?.nome || 'Formulário',
    titulo: gerado.titulo.trim().slice(0, 160) || atual?.titulo || 'Formulário',
    descricao: gerado.descricao.trim().slice(0, 1000) || null,
    campos,
    aparencia: normalizarAparencia({
      ...atual?.aparencia,
      cor: gerado.cor,
      botao: gerado.botao,
      sucessoTitulo: gerado.sucesso_titulo,
      sucessoTexto: gerado.sucesso_texto
    }),
    explicacao: gerado.explicacao.trim()
  }
})
