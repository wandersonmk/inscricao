<script lang="ts">
import type { CampoFormulario, Formulario } from '#shared/types/formularios'
import {
  APARENCIA_PADRAO, CODIGO_FORMULARIO, TIPOS_CAMPO, idDoCampo, normalizarAparencia, normalizarCampos
} from '#shared/utils/formularios'
import { formatarTelefone } from '~/utils/formatos'

// Regras do rascunho de um formulário (o que está na tela ao editar ou ao
// conferir o que a IA montou), usadas pelo editor e pelo modal "Novo formulário".

/** O formulário como está na tela; só vai para o banco ao salvar. */
export interface Rascunho {
  nome: string
  titulo: string
  descricao: string
  /** Link curto (no modal de criação fica vazio: o banco sorteia). */
  codigo: string
  campos: CampoFormulario[]
  /** cor2 vazia: uma cor só (sem degradê). */
  aparencia: { cor: string, cor2: string, botao: string, sucessoTitulo: string, sucessoTexto: string, whatsapp: string, redirecionar: string }
}

export type CampoRascunho = 'nome' | 'titulo' | 'descricao' | 'codigo' | 'campos' | 'botao' | 'whatsapp' | 'redirecionar'
export type ErrosRascunho = Partial<Record<CampoRascunho, string>>

export function rascunhoVazio(): Rascunho {
  return {
    nome: '',
    titulo: '',
    descricao: '',
    codigo: '',
    campos: [],
    aparencia: { cor: APARENCIA_PADRAO.cor, cor2: '', botao: '', sucessoTitulo: '', sucessoTexto: '', whatsapp: '', redirecionar: '' }
  }
}

export function paraRascunho(f: Pick<Formulario, 'nome' | 'titulo' | 'descricao' | 'campos' | 'aparencia'> & { codigo?: string }): Rascunho {
  const a = normalizarAparencia(f.aparencia)
  return {
    nome: f.nome ?? '',
    titulo: f.titulo ?? '',
    descricao: f.descricao ?? '',
    codigo: f.codigo ?? '',
    campos: normalizarCampos(f.campos),
    aparencia: {
      cor: a.cor ?? APARENCIA_PADRAO.cor,
      cor2: a.cor2 ?? '',
      botao: a.botao ?? '',
      sucessoTitulo: a.sucessoTitulo ?? '',
      sucessoTexto: a.sucessoTexto ?? '',
      whatsapp: a.whatsapp ? formatarTelefone(a.whatsapp) : '',
      redirecionar: a.redirecionar ?? ''
    }
  }
}

/**
 * Rascunho no formato do banco (sem o código do link). Campo novo ganha o id a
 * partir da pergunta (ex.: "qual_seu_objetivo"); campo que já estava salvo
 * mantém o id, para as respostas antigas continuarem ligadas a ele.
 */
export function rascunhoParaBanco(r: Rascunho, salvos: Set<string> = new Set()) {
  const usados = new Set(r.campos.filter(c => salvos.has(c.id)).map(c => c.id))
  const campos = r.campos.map((c) => {
    const limpo = { ...c, opcoes: c.opcoes?.map(o => o.trim()).filter(Boolean) }
    if (salvos.has(c.id)) return limpo
    const novoId = idDoCampo(c.rotulo, usados)
    usados.add(novoId)
    return { ...limpo, id: novoId }
  })
  return {
    nome: r.nome.trim(),
    titulo: r.titulo.trim(),
    descricao: r.descricao.trim() || null,
    campos: normalizarCampos(campos),
    aparencia: normalizarAparencia({ ...r.aparencia })
  }
}

/** O que falta ou está errado. `codigo`: confere também o link curto. */
export function errosDoRascunho(r: Rascunho, opcoes: { codigo?: boolean } = {}): ErrosRascunho {
  const e: ErrosRascunho = {}
  if (r.nome.trim().length < 2) e.nome = 'Dê um nome ao formulário (pelo menos 2 letras).'
  if (r.titulo.trim().length < 2) e.titulo = 'Escreva o título que a pessoa vê.'
  if (r.descricao.trim().length > 1000) e.descricao = 'A descrição pode ter até 1.000 caracteres.'
  if (opcoes.codigo && !CODIGO_FORMULARIO.test(r.codigo)) {
    e.codigo = 'Use de 3 a 40 letras minúsculas, números ou hífen, sem acento nem espaço. Comece e termine com letra ou número.'
  }
  if (!r.campos.length) e.campos = 'Adicione pelo menos uma pergunta.'
  else if (r.campos.some(c => !c.rotulo.trim())) e.campos = 'Há pergunta sem texto. Escreva a pergunta ou remova o campo.'
  else {
    const semOpcao = r.campos.find(c => TIPOS_CAMPO[c.tipo].opcoes && !(c.opcoes ?? []).some(o => o.trim()))
    if (semOpcao) e.campos = `"${semOpcao.rotulo}" precisa de pelo menos uma opção.`
  }
  const botao = r.aparencia.botao.trim()
  if (botao.length === 1) e.botao = 'Use pelo menos 2 letras (ou deixe vazio para "Enviar").'
  else if (botao.length > 40) e.botao = 'O texto do botão pode ter até 40 letras.'
  const whats = r.aparencia.whatsapp.replace(/\D/g, '')
  if (whats && !/^[1-9]{2}9?\d{8}$/.test(whats)) e.whatsapp = 'Informe o WhatsApp com DDD. Ex.: (11) 91234-5678.'
  const url = r.aparencia.redirecionar.trim()
  if (url && !/^https:\/\/\S+$/i.test(url)) e.redirecionar = 'Use o endereço completo, começando com https://'
  return e
}

/** Erros que só aparecem depois de tentar salvar ("falta preencher"). */
export const ERROS_DE_FALTA: CampoRascunho[] = ['nome', 'titulo', 'campos']

/** O rascunho como a prévia mostra. */
export function previaDoRascunho(r: Rascunho) {
  return {
    titulo: r.titulo.trim() || 'Sem título',
    descricao: r.descricao.trim() || null,
    campos: r.campos,
    aparencia: normalizarAparencia({ ...r.aparencia })
  }
}
</script>

<script setup lang="ts">
// Nome, título e descrição do formulário (<PainelFormulariosEditorTextos
// v-model="rascunho" :erros />). Só os campos, sem cartão em volta.
withDefaults(defineProps<{ erros?: ErrosRascunho }>(), { erros: () => ({}) })
const rascunho = defineModel<Rascunho>({ required: true })
const idDescricao = useId()
</script>

<template>
  <div class="space-y-3">
    <div class="grid gap-3 sm:grid-cols-2">
      <AppInput v-model="rascunho.nome" label="Nome (só a equipe vê)" :maxlength="120" :erro="erros.nome" />
      <AppInput v-model="rascunho.titulo" label="Título" :maxlength="160" :erro="erros.titulo" />
    </div>
    <div>
      <label :for="idDescricao" class="mb-1.5 block text-sm text-muted-foreground">Descrição (opcional)</label>
      <textarea
        :id="idDescricao"
        v-model="rascunho.descricao"
        rows="3"
        maxlength="1000"
        placeholder="1 ou 2 frases convidando a pessoa a responder."
        class="w-full resize-y rounded-lg border bg-secondary px-3 py-2.5 text-sm leading-relaxed placeholder:text-muted-foreground/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
        :class="erros.descricao ? 'border-destructive' : 'border-border'"
        :aria-invalid="erros.descricao ? true : undefined"
        :aria-describedby="`${idDescricao}-ajuda`"
      />
      <p v-if="erros.descricao" class="mt-1.5 text-xs text-red-600 dark:text-red-400">{{ erros.descricao }}</p>
      <p :id="`${idDescricao}-ajuda`" class="mt-1.5 text-xs text-muted-foreground">
        Com descrição, o formulário abre com uma tela de boas-vindas e o botão "Começar".
      </p>
    </div>
  </div>
</template>
