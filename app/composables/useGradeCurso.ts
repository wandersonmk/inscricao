/**
 * Grade do curso em PDF no Supabase Storage (bucket público academy-grades).
 * Só no painel: a equipe envia, troca e apaga (regras do banco: só a equipe);
 * o site usa só o link público, que fica em academy_cursos.grade_url.
 *
 * const { conferir, enviar, apagar } = useGradeCurso()
 */
const BUCKET = 'academy-grades'
/** Limite do bucket: 10 MB. */
const TAMANHO_MAXIMO = 10 * 1024 * 1024

export function useGradeCurso() {
  const supabase = useSupabase()
  const { supabaseUrl } = useRuntimeConfig().public
  /** Começo do link público dos arquivos do bucket. */
  const inicioPublico = `${String(supabaseUrl).replace(/\/+$/, '')}/storage/v1/object/public/${BUCKET}/`

  /** Mensagem de erro para o arquivo escolhido; vazio = pode enviar. */
  function conferir(arquivo: File): string {
    const ehPdf = arquivo.type === 'application/pdf' || (!arquivo.type && /\.pdf$/i.test(arquivo.name))
    if (!ehPdf) return 'Escolha um arquivo em PDF.'
    if (!arquivo.size) return 'Esse PDF está vazio. Escolha outro arquivo.'
    if (arquivo.size > TAMANHO_MAXIMO) {
      return `Esse PDF tem ${formatarTamanho(arquivo.size)}. O limite é 10 MB: diminua o arquivo e tente de novo.`
    }
    return ''
  }

  /**
   * Envia o PDF e devolve o link público. Cada envio vai para um caminho novo
   * (id do curso + sufixo aleatório), então ninguém vê uma versão antiga em cache.
   */
  async function enviar(arquivo: File, cursoId: string, nomeCurso: string): Promise<string> {
    const nome = ['grade', paraCaminho(nomeCurso), crypto.randomUUID().slice(0, 8)].filter(Boolean).join('-')
    const caminho = `${cursoId}/${nome}.pdf`
    const { error } = await supabase.storage.from(BUCKET).upload(caminho, arquivo, {
      contentType: 'application/pdf',
      cacheControl: '31536000',
      upsert: false
    })
    if (error) throw new Error(mensagemDoEnvio(error))
    return supabase.storage.from(BUCKET).getPublicUrl(caminho).data.publicUrl
  }

  /** Caminho do arquivo dentro do bucket, se o link for do nosso bucket (senão, null). */
  function caminhoDaGrade(url: string | null | undefined): string | null {
    if (!url?.startsWith(inicioPublico)) return null
    const caminho = decodeURI(url.slice(inicioPublico.length).split(/[?#]/)[0] ?? '')
    return caminho || null
  }

  /** Apaga o arquivo do bucket (só se o link for do nosso bucket). Falhar não trava a tela. */
  async function apagar(url: string | null | undefined): Promise<void> {
    const caminho = caminhoDaGrade(url)
    if (!caminho) return
    const { error } = await supabase.storage.from(BUCKET).remove([caminho])
    if (error) console.error('[grade do curso] não apagou o PDF antigo:', error.message)
  }

  return { conferir, enviar, apagar, caminhoDaGrade }
}

/** "1,8 MB" / "320 KB". */
function formatarTamanho(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} MB`
  return `${Math.max(1, Math.round(bytes / 1024))} KB`
}

/** Nome do curso em letras simples para o nome do arquivo ("Curso Máster" -> "curso-master"). */
function paraCaminho(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/, '')
}

/** Erro do Storage em pt-BR. */
function mensagemDoEnvio(erro: { message?: string, statusCode?: string, status?: number }): string {
  const texto = `${erro.message ?? ''}`.toLowerCase()
  const codigo = String(erro.statusCode ?? erro.status ?? '')
  if (codigo === '413' || texto.includes('maximum allowed size') || texto.includes('too large')) {
    return 'O PDF passou do limite de 10 MB. Diminua o arquivo e tente de novo.'
  }
  if (texto.includes('mime type') || texto.includes('not supported')) return 'Só dá para enviar arquivo em PDF.'
  if (codigo === '403' || codigo === '401' || texto.includes('row-level security') || texto.includes('unauthorized')) {
    return 'Sua conta não tem permissão para enviar arquivos. Entre de novo no painel e tente outra vez.'
  }
  return 'Não foi possível enviar o PDF. Confira a internet e tente de novo.'
}
