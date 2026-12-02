function formularioVazio(): InscricaoFormulario {
  return {
    nome: '', whatsapp: '', cpf: '', cep: '', rua: '', numero: '', complemento: '',
    bairro: '', cidade: '', uf: '', cursoId: '', cursoSugerido: ''
  }
}

/** UUID v4. crypto.randomUUID só existe em https/localhost; no celular pela rede local cai no fallback. */
function novaChaveEnvio(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  const b = crypto.getRandomValues(new Uint8Array(16))
  b[6] = (b[6]! & 0x0f) | 0x40
  b[8] = (b[8]! & 0x3f) | 0x80
  const h = Array.from(b, x => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}

/** Leva o foco (e a tela) até o primeiro campo com erro. */
async function focarPrimeiroErro() {
  await nextTick()
  const campo = document.querySelector<HTMLElement>('[aria-invalid="true"]')
  campo?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  campo?.focus({ preventScroll: true })
}

/**
 * Estado e envio de um formulário de inscrição.
 * A mesma chave de envio vale até salvar: tocar duas vezes ou tentar de novo
 * depois de uma falha não cria inscrição repetida.
 */
export function useInscricao(
  tipo: TipoInscricao,
  opcoes: { aoCursoIndisponivel?: () => void, cursoInicial?: string } = {}
) {
  // O curso já vem marcado quando a pessoa chega por um link de curso; isso
  // não conta como "começou a preencher" (o observador abaixo nasce depois).
  const form = reactive<InscricaoFormulario>({ ...formularioVazio(), cursoId: opcoes.cursoInicial ?? '' })
  const erros = ref<ErrosInscricao>({})
  const erroGeral = ref('')
  const enviando = ref(false)
  const resultado = ref<ResultadoEnvio | null>(null)
  let chaveEnvio = ''

  // Some o erro de um campo assim que a pessoa mexe nele.
  for (const campo of Object.keys(form) as CampoInscricao[]) {
    watch(() => form[campo], () => {
      if (erros.value[campo]) erros.value = { ...erros.value, [campo]: undefined }
    })
  }

  // Dashboard: a primeira coisa que a pessoa digita ou escolhe conta como
  // "começou a preencher". "Outro curso" marcado sozinho pela tela não conta.
  const pararDeOuvir = watch(
    () => [form.nome, form.whatsapp, form.cpf, form.cep, form.cursoId === OUTRO_CURSO ? form.cursoSugerido : form.cursoId],
    () => {
      registrarEvento('inicio')
      pararDeOuvir()
    }
  )

  async function enviar() {
    if (enviando.value) return
    erroGeral.value = ''
    erros.value = validarInscricao(form, tipo)
    if (temErros(erros.value)) {
      await focarPrimeiroErro()
      return
    }

    chaveEnvio ||= novaChaveEnvio()
    enviando.value = true
    try {
      const corpo: EnvioInscricao = { ...form, tipo, chaveEnvio, visitanteId: visitanteId() }
      resultado.value = await $fetch<ResultadoEnvio>('/api/inscricoes', { method: 'POST', body: corpo })
      chaveEnvio = ''
      window.scrollTo({ top: 0 })
    } catch (erro) {
      const dados = (erro as { data?: { data?: { erros?: ErrosInscricao, cursoIndisponivel?: boolean } } }).data?.data
      if (dados?.cursoIndisponivel) {
        form.cursoId = ''
        opcoes.aoCursoIndisponivel?.()
      }
      if (dados?.erros) {
        erros.value = dados.erros
        await focarPrimeiroErro()
      } else {
        erroGeral.value = 'Não conseguimos salvar seus dados agora. Confira sua internet e toque no botão de novo. Nada do que você preencheu foi perdido.'
      }
    } finally {
      enviando.value = false
    }
  }

  return { form, erros, erroGeral, enviando, resultado, enviar }
}
