// Cidades sugeridas na pergunta "cidade" dos formulários: Salto e região
// primeiro, depois as vizinhas em ordem alfabética. A pessoa pode buscar na
// lista ou escrever outra cidade ("Minha cidade não está na lista").
// A resposta vai como "Salto - SP": o banco separa a cidade e o estado para o
// mapa de regiões.

export interface CidadeSugerida {
  nome: string
  uf: string
  /** Texto na lista, quando difere do nome (ex.: "São Paulo (capital)"). */
  rotulo?: string
}

const PRINCIPAIS: CidadeSugerida[] = [
  { nome: 'Salto', uf: 'SP' },
  { nome: 'Itu', uf: 'SP' },
  { nome: 'Indaiatuba', uf: 'SP' },
  { nome: 'Sorocaba', uf: 'SP' },
  { nome: 'Campinas', uf: 'SP' },
  { nome: 'Cabreúva', uf: 'SP' },
  { nome: 'São Paulo', uf: 'SP', rotulo: 'São Paulo (capital)' }
]

const VIZINHAS = [
  'Alumínio', 'Americana', 'Araçariguama', 'Araçoiaba da Serra', 'Barueri', 'Boituva', 'Campo Limpo Paulista',
  'Capivari', 'Cerquilho', 'Elias Fausto', 'Hortolândia', 'Iperó', 'Itapetininga', 'Itupeva', 'Jarinu', 'Jundiaí',
  'Louveira', 'Mairinque', 'Monte Mor', 'Nova Odessa', 'Paulínia', 'Piracicaba', 'Pirapora do Bom Jesus',
  'Porto Feliz', 'Rafard', 'Rio das Pedras', 'Salto de Pirapora', 'Santa Bárbara d’Oeste', 'Santana de Parnaíba',
  'São Roque', 'Sumaré', 'Tatuí', 'Tietê', 'Valinhos', 'Várzea Paulista', 'Vinhedo', 'Votorantim'
]

export const CIDADES_REGIAO: CidadeSugerida[] = [
  ...PRINCIPAIS,
  ...VIZINHAS.map(nome => ({ nome, uf: 'SP' }))
]

/** Valor salvo na resposta: "Salto - SP" (só "Salto" quando não tem estado). */
export function valorDaCidade(c: CidadeSugerida) {
  return c.uf ? `${c.nome} - ${c.uf}` : c.nome
}

/** A lista padrão, uma cidade por linha, como fica no editor. */
export const LISTA_PADRAO_CIDADES = CIDADES_REGIAO.map(valorDaCidade)

/**
 * Arruma uma linha da lista: "salto/sp", "Salto, SP" e "Salto-SP" viram
 * "Salto - SP". Sem estado, fica só o nome.
 */
export function arrumarLinhaCidade(linha: string) {
  const limpa = linha.replace(/\s+/g, ' ').trim()
  const nome = (texto: string) => texto.charAt(0).toLocaleUpperCase('pt-BR') + texto.slice(1)
  const partes = limpa.match(/^(.+?)\s*[-/,]\s*([A-Za-z]{2})$/)
  return partes ? `${nome(partes[1]!.trim())} - ${partes[2]!.toUpperCase()}` : nome(limpa)
}

/**
 * Cidades da pergunta: a lista que a equipe montou no painel ou, sem ela,
 * a padrão. A cidade que também está na padrão mantém o nome de exibição
 * (ex.: "São Paulo (capital)").
 */
export function cidadesDaLista(opcoes?: string[] | null): CidadeSugerida[] {
  if (!opcoes?.length) return CIDADES_REGIAO
  return opcoes.map((linha) => {
    const valor = arrumarLinhaCidade(linha)
    const conhecida = CIDADES_REGIAO.find(c => valorDaCidade(c) === valor)
    if (conhecida) return conhecida
    const partes = valor.match(/^(.+) - ([A-Z]{2})$/)
    return partes ? { nome: partes[1]!, uf: partes[2]! } : { nome: valor, uf: '' }
  })
}

/** Para comparar sem acento, maiúscula ou apóstrofo diferente. */
export function chaveDeBusca(texto: string) {
  return texto
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[’'`´]/g, '')
    .toLowerCase()
    .trim()
}
