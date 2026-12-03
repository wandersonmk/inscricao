<script setup lang="ts">
// Janela "Visualizar curso" do painel (<PainelCursoVisualizar v-model :curso @editar />):
// tudo do curso num lugar só (situação, valor, turma, pagamento e o link da
// matrícula), sem editar. O botão "Editar curso" abre o formulário.
const aberto = defineModel<boolean>({ default: false })
const props = defineProps<{ curso: Curso | null }>()
const emit = defineEmits<{ editar: [curso: Curso] }>()

const { copiar } = useCopiar()
const copiado = ref<'link' | 'pagamento' | 'pix' | null>(null)
let espera: ReturnType<typeof setTimeout> | undefined
async function copiarItem(qual: 'link' | 'pagamento' | 'pix', texto: string) {
  if (!(await copiar(texto))) return
  copiado.value = qual
  clearTimeout(espera)
  espera = setTimeout(() => { copiado.value = null }, 2500)
}
onBeforeUnmount(() => clearTimeout(espera))
watch(aberto, () => { copiado.value = null })

const linkMatricula = computed(() => (props.curso && import.meta.client ? linkDaMatricula(props.curso) : ''))
const parcelamento = computed(() => (props.curso ? textoParcelas({ parcelas: props.curso.parcelas, parcelasMax: props.curso.parcelas_max, valor: props.curso.valor }) : ''))
</script>

<template>
  <AppModal v-model="aberto" :titulo="props.curso?.nome ?? 'Curso'" largura="lg">
    <div v-if="props.curso" class="space-y-5 text-sm">
      <!-- Situação e valor -->
      <div class="flex flex-wrap items-end justify-between gap-4">
        <div class="min-w-0">
          <p v-if="props.curso.subtitulo" class="text-muted-foreground">{{ props.curso.subtitulo }}</p>
          <div class="mt-2 flex flex-wrap gap-1.5 text-[11px]">
            <span
              class="inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5"
              :class="cursoNoSite(props.curso) ? 'border-green-500/30 bg-green-500/10 text-green-700 dark:text-green-300' : 'border-border text-muted-foreground'"
            >
              <span class="h-1.5 w-1.5 rounded-full" :class="cursoNoSite(props.curso) ? 'bg-green-500' : 'bg-muted-foreground/50'" aria-hidden="true" />
              {{ props.curso.matricula_aberta ? 'Matrícula aberta' : 'Matrícula fechada' }}
            </span>
            <span
              class="rounded-full border px-2 py-0.5"
              :class="props.curso.mostrar_na_pre_matricula ? 'border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300' : 'border-border text-muted-foreground'"
            >
              {{ props.curso.mostrar_na_pre_matricula ? 'Na pré-matrícula' : 'Fora da pré-matrícula' }}
            </span>
            <span v-if="pendenciaMatricula(props.curso)" class="rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-amber-700 dark:text-amber-300">
              {{ pendenciaMatricula(props.curso) }}: não aparece no site
            </span>
          </div>
        </div>
        <div class="text-right">
          <p class="text-2xl font-medium tracking-tight tabular-nums">{{ props.curso.valor === null ? 'Sem valor' : formatarMoeda(props.curso.valor) }}</p>
          <p v-if="parcelamento" class="text-xs text-muted-foreground">até {{ parcelamento }} no cartão</p>
        </div>
      </div>

      <div class="grid gap-4 sm:grid-cols-2">
        <!-- Turma -->
        <section class="rounded-xl border border-border p-4">
          <h3 class="text-xs text-muted-foreground">Turma</h3>
          <dl v-if="detalhesDaTurma(props.curso).length" class="mt-3 space-y-2.5">
            <div v-for="d in detalhesDaTurma(props.curso)" :key="d.rotulo" class="flex items-start gap-2.5">
              <i class="fa-solid mt-0.5 w-4 text-center text-[13px] text-muted-foreground" :class="d.icone" aria-hidden="true" />
              <div class="min-w-0">
                <dt class="text-[11px] text-muted-foreground">{{ d.rotulo }}</dt>
                <dd class="break-words">{{ d.texto }}</dd>
              </div>
            </div>
          </dl>
          <p v-else class="mt-3 text-xs text-muted-foreground">Sem detalhes da turma.</p>
          <!-- Grade do curso (PDF): o site mostra o botão de baixar na matrícula. -->
          <div class="mt-3 flex items-start gap-2.5 border-t border-border pt-3">
            <i class="fa-regular fa-file-pdf mt-0.5 w-4 text-center text-[13px] text-muted-foreground" aria-hidden="true" />
            <div class="min-w-0">
              <p class="text-[11px] text-muted-foreground">Grade do curso (PDF)</p>
              <a
                v-if="props.curso.grade_url"
                :href="props.curso.grade_url"
                target="_blank"
                rel="noopener"
                class="inline-flex items-center gap-1.5 text-violet-700 underline-offset-2 hover:underline dark:text-violet-300"
              >
                Abrir a grade
                <i class="fa-solid fa-arrow-up-right-from-square text-[10px]" aria-hidden="true" />
                <span class="sr-only">(abre em outra aba)</span>
              </a>
              <p v-else class="text-muted-foreground">Não enviada</p>
            </div>
          </div>
        </section>

        <!-- Pagamento -->
        <section class="rounded-xl border border-border p-4">
          <h3 class="text-xs text-muted-foreground">Pagamento</h3>
          <dl class="mt-3 space-y-3">
            <div>
              <dt class="text-[11px] text-muted-foreground">Link reserva (InfinitePay)</dt>
              <dd v-if="props.curso.link_pagamento" class="flex items-center gap-1.5">
                <span class="min-w-0 flex-1 truncate" :title="props.curso.link_pagamento">{{ props.curso.link_pagamento }}</span>
                <button
                  type="button"
                  class="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
                  :aria-label="copiado === 'pagamento' ? 'Link de pagamento copiado' : 'Copiar link de pagamento'"
                  @click="copiarItem('pagamento', props.curso.link_pagamento)"
                >
                  <i :class="copiado === 'pagamento' ? 'fa-solid fa-check text-green-600 dark:text-green-400' : 'fa-regular fa-copy'" class="text-xs" aria-hidden="true" />
                </button>
              </dd>
              <dd v-else class="text-amber-700 dark:text-amber-300">Não informado</dd>
            </div>
            <div>
              <dt class="text-[11px] text-muted-foreground">Chave Pix</dt>
              <dd v-if="props.curso.chave_pix" class="flex items-center gap-1.5">
                <span class="min-w-0 flex-1 break-all font-mono text-[13px]">{{ formatarChavePix(props.curso.chave_pix) }}</span>
                <button
                  type="button"
                  class="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
                  :aria-label="copiado === 'pix' ? 'Chave Pix copiada' : 'Copiar chave Pix'"
                  @click="copiarItem('pix', props.curso.chave_pix)"
                >
                  <i :class="copiado === 'pix' ? 'fa-solid fa-check text-green-600 dark:text-green-400' : 'fa-regular fa-copy'" class="text-xs" aria-hidden="true" />
                </button>
              </dd>
              <dd v-else class="text-muted-foreground">Não informada</dd>
              <dd v-if="props.curso.pix_titular" class="text-xs text-muted-foreground">Titular: {{ props.curso.pix_titular }}</dd>
            </div>
            <div v-if="props.curso.whatsapp_comprovante">
              <dt class="text-[11px] text-muted-foreground">WhatsApp do comprovante</dt>
              <dd>{{ formatarTelefone(props.curso.whatsapp_comprovante) }}</dd>
            </div>
          </dl>
        </section>
      </div>

      <!-- Link da matrícula -->
      <section v-if="cursoNoSite(props.curso)" class="rounded-xl border border-border bg-muted/30 p-4">
        <h3 class="text-xs text-muted-foreground">Link da matrícula (já abre com este curso)</h3>
        <div class="mt-2 flex flex-wrap items-center gap-2">
          <span class="min-w-0 flex-1 truncate font-mono text-xs" :title="linkMatricula">{{ linkMatricula }}</span>
          <AppButton variant="outline" size="sm" @click="copiarItem('link', linkMatricula)">
            <i :class="copiado === 'link' ? 'fa-solid fa-check text-green-600 dark:text-green-400' : 'fa-regular fa-copy'" class="text-xs" aria-hidden="true" />
            {{ copiado === 'link' ? 'Copiado!' : 'Copiar' }}
          </AppButton>
          <a
            :href="linkMatricula"
            target="_blank"
            rel="noopener"
            class="inline-flex h-9 items-center gap-2 rounded-lg px-3 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <i class="fa-solid fa-arrow-up-right-from-square text-xs" aria-hidden="true" />
            Abrir
          </a>
        </div>
      </section>
      <p class="sr-only" aria-live="polite">{{ copiado ? 'Copiado' : '' }}</p>
    </div>

    <template #rodape>
      <AppButton variant="ghost" @click="aberto = false">Fechar</AppButton>
      <AppButton v-if="props.curso" @click="emit('editar', props.curso)">
        <i class="fa-solid fa-pen text-xs" aria-hidden="true" /> Editar curso
      </AppButton>
    </template>
  </AppModal>
</template>
