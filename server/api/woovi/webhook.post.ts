// POST /api/woovi/webhook — aviso da Woovi de que um Pix foi pago
// (evento OPENPIX:CHARGE_COMPLETED). Cadastre esta URL no painel da Woovi.
//
// O corpo é só um aviso: o servidor consulta a cobrança na própria Woovi (com
// o AppID) e só então confirma a matrícula. Assim, um aviso falso não confirma
// nada. Responde 200 para tudo que não é desta Academy (inclusive o teste que a
// Woovi manda ao cadastrar); erro nosso responde 5xx e a Woovi tenta de novo.
export default defineEventHandler(async (event) => {
  const corpo = await readBody<{ event?: string, charge?: { correlationID?: string } } | null>(event).catch(() => null)
  const id = corpo?.charge?.correlationID

  if (!wooviAtivo() || corpo?.event !== 'OPENPIX:CHARGE_COMPLETED' || !ehUuid(id)) {
    return { ok: true }
  }

  const cobranca = await consultarCobrancaPix(id)
  if (cobranca) await confirmarSePago(id, cobranca)
  return { ok: true }
})
