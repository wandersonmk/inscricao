import { enviarWhatsAppAgzap } from '../../utils/agzap'
import { exigirEquipe } from '../../utils/equipe'

// POST /api/whatsapp/enviar (equipe): envia uma mensagem de WhatsApp pelo
// Agzap para o número informado (inscrições, leads, palestras, turmas...).
// A Prospecção usa /api/prospeccao/enviar-mensagem, que também grava no histórico.

export default defineEventHandler(async (event): Promise<{ enviada: true }> => {
  await exigirEquipe(event)
  const corpo = await readBody<{ numero?: unknown, texto?: unknown } | null>(event).catch(() => null)
  const numero = typeof corpo?.numero === 'string' ? corpo.numero : ''
  const texto = typeof corpo?.texto === 'string' ? corpo.texto.trim() : ''
  if (!texto) throw createError({ statusCode: 400, statusMessage: 'Escreva a mensagem antes de enviar.' })
  if (texto.length > 1500) throw createError({ statusCode: 400, statusMessage: 'Mensagem muito longa (até 1.500 caracteres).' })
  await enviarWhatsAppAgzap(numero, texto, 'api/whatsapp/enviar')
  return { enviada: true }
})
