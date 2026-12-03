import type { ErrosInscricao, InscricaoFormulario, TipoInscricao } from '../types/academy'

/** Valor do seletor de curso para "Outro curso" (só na pré-matrícula). */
export const OUTRO_CURSO = 'outro'

export const UFS = [
  'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA',
  'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO'
] as const

export function somenteDigitos(valor: string | null | undefined): string {
  return (valor ?? '').replace(/\D/g, '')
}

/** E-mail com cara de e-mail (nome@dominio.com). Mesma regra do banco. */
export function emailValido(email: string): boolean {
  const e = email.trim()
  return e.length <= 254 && /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(e)
}

/** CPF com os dois dígitos verificadores certos. Mesma regra de academy_cpf_valido no banco. */
export function cpfValido(cpf: string): boolean {
  const d = somenteDigitos(cpf)
  if (d.length !== 11 || d === d[0]!.repeat(11)) return false
  const digito = (quantos: number) => {
    let soma = 0
    for (let i = 0; i < quantos; i++) soma += Number(d[i]) * (quantos + 1 - i)
    const resto = (soma * 10) % 11
    return resto === 10 ? 0 : resto
  }
  return digito(9) === Number(d[9]) && digito(10) === Number(d[10])
}

/**
 * Confere o formulário. Roda na tela (aviso na hora) e no servidor; o banco
 * confere de novo em academy_enviar_inscricao.
 * Nome, WhatsApp e e-mail: obrigatórios nos dois tipos.
 * Matrícula: CPF e endereço obrigatórios. Pré-matrícula: opcionais, mas se
 * vierem precisam estar certos.
 */
export function validarInscricao(f: InscricaoFormulario, tipo: TipoInscricao): ErrosInscricao {
  const erros: ErrosInscricao = {}
  const matricula = tipo === 'matricula'
  const texto = (v: string) => v.trim().replace(/\s+/g, ' ')

  const nome = texto(f.nome)
  if (nome.split(' ').filter(Boolean).length < 2) erros.nome = 'Informe nome e sobrenome.'
  else if (nome.length > 120) erros.nome = 'Use no máximo 120 caracteres.'

  const whatsapp = somenteDigitos(f.whatsapp)
  if (whatsapp.length < 10 || whatsapp.length > 11) erros.whatsapp = 'Informe o WhatsApp com DDD.'

  // E-mail é obrigatório (matrícula e pré-matrícula) e precisa estar certo.
  if (!f.email.trim()) erros.email = 'Informe o seu e-mail.'
  else if (!emailValido(f.email)) erros.email = 'Confira o e-mail. Exemplo: maria@gmail.com.'

  const cpf = somenteDigitos(f.cpf)
  if (cpf && !cpfValido(cpf)) erros.cpf = 'CPF inválido. Confira os números.'
  else if (!cpf && matricula) erros.cpf = 'Informe o CPF.'

  const cep = somenteDigitos(f.cep)
  if (cep && cep.length !== 8) erros.cep = 'O CEP tem 8 números.'
  else if (!cep && matricula) erros.cep = 'Informe o CEP.'

  const obrigatorios = [
    ['rua', 'Informe a rua.', 200],
    ['numero', 'Informe o número.', 20],
    ['bairro', 'Informe o bairro.', 100],
    ['cidade', 'Informe a cidade.', 100]
  ] as const
  for (const [campo, mensagem, limite] of obrigatorios) {
    const valor = texto(f[campo])
    if (!valor && matricula) erros[campo] = mensagem
    else if (valor.length > limite) erros[campo] = `Use no máximo ${limite} caracteres.`
  }
  if (texto(f.complemento).length > 100) erros.complemento = 'Use no máximo 100 caracteres.'

  const uf = f.uf.trim().toUpperCase()
  if (uf && !(UFS as readonly string[]).includes(uf)) erros.uf = 'Escolha a UF.'
  else if (!uf && matricula) erros.uf = 'Escolha a UF.'

  if (!f.cursoId || (matricula && f.cursoId === OUTRO_CURSO)) {
    erros.cursoId = 'Escolha um curso.'
  } else if (f.cursoId === OUTRO_CURSO) {
    const sugerido = texto(f.cursoSugerido)
    if (!sugerido) erros.cursoSugerido = 'Conte qual curso você gostaria de fazer.'
    else if (sugerido.length > 200) erros.cursoSugerido = 'Use no máximo 200 caracteres.'
  }

  return erros
}

export function temErros(erros: ErrosInscricao): boolean {
  return Object.values(erros).some(Boolean)
}
