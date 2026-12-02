export interface EnderecoDoCep {
  rua: string
  bairro: string
  cidade: string
  uf: string
}

/**
 * Busca o endereço pelo CEP no ViaCEP (gratuito). Se não achar ou a busca
 * falhar, devolve null e a pessoa preenche à mão.
 */
export function useBuscaCep() {
  const buscando = ref(false)

  async function buscar(cep: string): Promise<EnderecoDoCep | null> {
    const d = cep.replace(/\D/g, '')
    if (d.length !== 8) return null
    buscando.value = true
    try {
      const r = await $fetch<{ erro?: boolean, logradouro?: string, bairro?: string, localidade?: string, uf?: string }>(
        `https://viacep.com.br/ws/${d}/json/`,
        { timeout: 6000 }
      )
      if (r.erro) return null
      return { rua: r.logradouro ?? '', bairro: r.bairro ?? '', cidade: r.localidade ?? '', uf: r.uf ?? '' }
    } catch {
      return null
    } finally {
      buscando.value = false
    }
  }

  return { buscando, buscar }
}
