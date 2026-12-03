import { enviarWhatsAppAgzap } from '../../utils/agzap'
import { exigirEquipe } from '../../utils/equipe'
import { tabelaSupabase } from '../../utils/supabase'

// POST /api/prospeccao/enviar-mensagem (equipe): envia a mensagem de WhatsApp
// para um contato da Prospecção pela API do Agzap (POST <agzapApiUrl>/send),
// com o token da instância (NUXT_AGZAP_TOKEN, só no servidor). O número vem do
// cadastro do contato no banco (lido com o login da pessoa), não da tela.
// Depois de enviada, a mensagem é gravada em academy_prospeccao_mensagens
// (aparece no histórico do contato).

export default defineEventHandler(async (event): Promise<{ enviada: true, registrada: boolean }> => {
  const login = await exigirEquipe(event)
  const corpo = await readBody<{ contatoId?: unknown, texto?: unknown, atendenteId?: unknown } | null>(event).catch(() => null)
  const contatoId = typeof corpo?.contatoId === 'string' ? corpo.contatoId : ''
  const texto = typeof corpo?.texto === 'string' ? corpo.texto.trim() : ''
  const atendenteId = typeof corpo?.atendenteId === 'string' && /^[0-9a-f-]{36}$/i.test(corpo.atendenteId) ? corpo.atendenteId : null
  if (!/^[0-9a-f-]{36}$/i.test(contatoId)) throw createError({ statusCode: 400, statusMessage: 'Contato inválido.' })
  if (!texto) throw createError({ statusCode: 400, statusMessage: 'Escreva a mensagem antes de enviar.' })
  if (texto.length > 1500) throw createError({ statusCode: 400, statusMessage: 'Mensagem muito longa (até 1.500 caracteres).' })

  const linhas = await tabelaSupabase<{ whatsapp: string }[]>(
    `academy_prospeccao_contatos?id=eq.${contatoId}&select=whatsapp`, login
  ).catch(() => null)
  const whatsapp = (linhas?.[0]?.whatsapp ?? '').replace(/\D/g, '')
  if (!linhas) throw createError({ statusCode: 502, statusMessage: 'Não foi possível ler o contato. Tente de novo.' })
  if (whatsapp.length < 10) throw createError({ statusCode: 404, statusMessage: 'Contato não encontrado.' })

  await enviarWhatsAppAgzap(whatsapp, texto, 'api/prospeccao/enviar-mensagem')

  // A mensagem já saiu: se o registro falhar, a tela avisa, mas o envio valeu.
  const registrada = await tabelaSupabase('academy_prospeccao_mensagens', login, {
    method: 'POST',
    body: { contato_id: contatoId, texto, atendente_id: atendenteId }
  }).then(() => true).catch(() => false)
  if (!registrada) console.error('[api/prospeccao/enviar-mensagem] enviada, mas não gravou no histórico')
  return { enviada: true, registrada }
})
