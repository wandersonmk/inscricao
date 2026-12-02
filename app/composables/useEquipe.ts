export interface MembroEquipe {
  id: string
  email: string
}

/**
 * Login da equipe no painel. Conta do Supabase Auth do Agzap + estar na
 * tabela academy_equipe (conferido pela função academy_eh_equipe).
 */
export function useEquipe() {
  const membro = useState<MembroEquipe | null>('academy-membro', () => null)
  const verificado = useState<boolean>('academy-membro-verificado', () => false)

  async function ehEquipe(): Promise<boolean> {
    const { data, error } = await useSupabase().rpc('academy_eh_equipe')
    return !error && data === true
  }

  /** Confere a sessão guardada no navegador (uma vez por visita). */
  async function carregar(): Promise<MembroEquipe | null> {
    if (verificado.value) return membro.value
    const { data } = await useSupabase().auth.getSession()
    const usuario = data.session?.user
    membro.value = usuario && (await ehEquipe()) ? { id: usuario.id, email: usuario.email ?? '' } : null
    verificado.value = true
    return membro.value
  }

  /** Devolve a mensagem de erro, ou null se entrou. */
  async function entrar(email: string, senha: string): Promise<string | null> {
    const supabase = useSupabase()
    const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password: senha })
    if (error) {
      return error.code === 'invalid_credentials' || /invalid login/i.test(error.message)
        ? 'E-mail ou senha incorretos.'
        : 'Não foi possível entrar agora. Tente de novo em instantes.'
    }
    if (!(await ehEquipe())) {
      await supabase.auth.signOut({ scope: 'local' })
      return 'Esta conta não tem acesso ao painel da Academy.'
    }
    membro.value = { id: data.user.id, email: data.user.email ?? '' }
    verificado.value = true
    return null
  }

  async function sair() {
    // scope local: sai só deste navegador. O padrão (global) derrubaria também
    // a sessão da mesma conta no app do Agzap.
    await useSupabase().auth.signOut({ scope: 'local' })
    membro.value = null
    await navigateTo('/painel/login')
  }

  return { membro, carregar, entrar, sair }
}
