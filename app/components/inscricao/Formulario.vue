<script setup lang="ts">
// Formulário dos dois links públicos (<InscricaoFormulario tipo="..." />).
// Matrícula: CPF e endereço obrigatórios, só cursos com matrícula aberta.
// Pré-matrícula: CPF e endereço opcionais (recolhidos) e a opção "Outro curso".
import { APP } from '~/constants/app'
import type { OpcaoSelect } from '~/components/AppSelect.vue'

const props = defineProps<{
  tipo: TipoInscricao
  cursos: CursoPublico[]
}>()

const emit = defineEmits<{
  enviado: [resultado: ResultadoEnvio]
  cursoIndisponivel: []
}>()

const { form, erros, erroGeral, enviando, resultado, enviar } = useInscricao(props.tipo, {
  aoCursoIndisponivel: () => emit('cursoIndisponivel')
})
watch(resultado, (r) => {
  if (r) emit('enviado', r)
})

const matricula = computed(() => props.tipo === 'matricula')

const opcoesCurso = computed<OpcaoSelect[]>(() => {
  const lista = props.cursos
    .filter(curso => (matricula.value ? curso.aceitaMatricula : curso.aceitaPreMatricula))
    .map(curso => ({
      valor: curso.id,
      rotulo: matricula.value ? `${curso.nome} — ${formatarMoeda(curso.valor)}` : curso.nome
    }))
  return matricula.value ? lista : [...lista, { valor: OUTRO_CURSO, rotulo: 'Outro curso' }]
})

// Pré-matrícula sem curso cadastrado: pergunta direto qual curso a pessoa quer.
const soOutroCurso = computed(() => !matricula.value && opcoesCurso.value.length === 1)
watchEffect(() => {
  if (soOutroCurso.value && form.cursoId !== OUTRO_CURSO) form.cursoId = OUTRO_CURSO
})

const cursoEscolhido = computed(() => props.cursos.find(curso => curso.id === form.cursoId) ?? null)

// Na pré-matrícula, CPF e endereço ficam recolhidos até a pessoa querer informar.
const mostrarEndereco = ref(matricula.value)
watch(erros, (e) => {
  if (e.cpf || e.cep || e.rua || e.numero || e.bairro || e.cidade || e.uf) mostrarEndereco.value = true
})

const opcoesUf = UFS.map(uf => ({ valor: uf, rotulo: uf }))

// CEP completo: preenche rua, bairro, cidade e UF.
const { buscando: buscandoCep, buscar: buscarCep } = useBuscaCep()
watch(() => form.cep, async (cep) => {
  if (cep.replace(/\D/g, '').length !== 8) return
  const endereco = await buscarCep(cep)
  if (!endereco || form.cep !== cep) return
  form.rua = endereco.rua || form.rua
  form.bairro = endereco.bairro || form.bairro
  form.cidade = endereco.cidade || form.cidade
  form.uf = endereco.uf || form.uf
  if (endereco.rua) document.getElementById('campo-numero')?.focus()
})
</script>

<template>
  <form class="space-y-5" novalidate @submit.prevent="enviar">
    <!-- Curso -->
    <section class="space-y-5 rounded-2xl border border-border bg-card p-5 sm:p-7">
      <h2 class="text-base font-medium">Curso</h2>

      <AppInput
        v-if="soOutroCurso"
        v-model="form.cursoSugerido"
        label="Qual curso você gostaria de fazer?"
        name="curso_sugerido"
        placeholder="Ex.: Marketing digital"
        :erro="erros.cursoSugerido || erros.cursoId"
      />

      <template v-else>
        <AppSelect
          v-model="form.cursoId"
          :label="matricula ? 'Curso' : 'Curso de interesse'"
          name="curso"
          placeholder="Escolha um curso"
          :opcoes="opcoesCurso"
          :erro="erros.cursoId"
        />

        <div
          v-if="matricula && cursoEscolhido"
          class="flex items-center justify-between gap-4 rounded-xl border border-primary/30 bg-primary/10 px-4 py-3"
        >
          <span class="text-sm text-muted-foreground">Valor do curso</span>
          <span class="text-lg font-medium text-foreground">{{ formatarMoeda(cursoEscolhido.valor) }}</span>
        </div>

        <AppInput
          v-if="!matricula && form.cursoId === OUTRO_CURSO"
          v-model="form.cursoSugerido"
          label="Qual curso você gostaria de fazer?"
          name="curso_sugerido"
          placeholder="Ex.: Marketing digital"
          :erro="erros.cursoSugerido"
        />

        <p v-if="matricula" class="text-sm text-muted-foreground">
          Não encontrou o curso que procura?
          <NuxtLink to="/pre-matricula" class="text-primary underline-offset-4 hover:underline">Faça uma pré-matrícula</NuxtLink>.
        </p>
      </template>
    </section>

    <!-- Dados pessoais -->
    <section class="space-y-5 rounded-2xl border border-border bg-card p-5 sm:p-7">
      <h2 class="text-base font-medium">Seus dados</h2>

      <AppInput
        v-model="form.nome"
        label="Nome completo"
        name="nome"
        autocomplete="name"
        placeholder="Seu nome e sobrenome"
        :erro="erros.nome"
      />
      <AppInput
        v-model="form.whatsapp"
        label="WhatsApp com DDD"
        name="whatsapp"
        type="tel"
        inputmode="tel"
        autocomplete="tel-national"
        placeholder="(11) 91234-5678"
        :formatar="formatarTelefone"
        :erro="erros.whatsapp"
      />

      <button
        v-if="!mostrarEndereco"
        type="button"
        class="flex min-h-12 w-full items-center justify-between gap-3 rounded-xl border border-dashed border-border px-4 py-3 text-left text-sm text-muted-foreground transition-colors hover:border-primary/50 hover:text-foreground"
        @click="mostrarEndereco = true"
      >
        <span>Quero informar CPF e endereço agora <span class="text-xs">(opcional)</span></span>
        <i class="fa-solid fa-plus text-xs" aria-hidden="true" />
      </button>
    </section>

    <!-- CPF e endereço -->
    <section v-if="mostrarEndereco" class="space-y-5 rounded-2xl border border-border bg-card p-5 sm:p-7">
      <div class="flex items-baseline justify-between gap-3">
        <h2 class="text-base font-medium">CPF e endereço</h2>
        <span v-if="!matricula" class="text-xs text-muted-foreground">Opcional</span>
      </div>

      <AppInput
        v-model="form.cpf"
        label="CPF"
        name="cpf"
        inputmode="numeric"
        placeholder="000.000.000-00"
        :formatar="formatarCpf"
        :erro="erros.cpf"
      />

      <div class="relative">
        <AppInput
          v-model="form.cep"
          label="CEP"
          name="cep"
          inputmode="numeric"
          autocomplete="postal-code"
          placeholder="00000-000"
          :formatar="formatarCep"
          :erro="erros.cep"
        />
        <span
          v-if="buscandoCep"
          class="absolute right-3 top-[2.35rem] h-4 w-4 animate-spin rounded-full border-2 border-muted-foreground border-t-transparent"
          aria-label="Buscando endereço"
        />
      </div>

      <AppInput v-model="form.rua" label="Rua" name="rua" autocomplete="address-line1" :erro="erros.rua" />

      <div class="grid gap-5 sm:grid-cols-2">
        <AppInput
          id="campo-numero"
          v-model="form.numero"
          label="Número"
          name="numero"
          inputmode="numeric"
          :erro="erros.numero"
        />
        <AppInput
          v-model="form.complemento"
          label="Complemento (opcional)"
          name="complemento"
          autocomplete="address-line2"
          placeholder="Apto, bloco, casa..."
          :erro="erros.complemento"
        />
      </div>

      <AppInput v-model="form.bairro" label="Bairro" name="bairro" :erro="erros.bairro" />

      <div class="grid gap-5 sm:grid-cols-[1fr_8rem]">
        <AppInput v-model="form.cidade" label="Cidade" name="cidade" autocomplete="address-level2" :erro="erros.cidade" />
        <AppSelect
          v-model="form.uf"
          label="UF"
          name="uf"
          autocomplete="address-level1"
          placeholder="UF"
          :opcoes="opcoesUf"
          :erro="erros.uf"
        />
      </div>
    </section>

    <!-- Envio -->
    <div class="space-y-4 pt-1">
      <p class="flex gap-2 text-xs leading-relaxed text-muted-foreground">
        <i class="fa-solid fa-lock mt-0.5" aria-hidden="true" />
        <span>Ao enviar, você concorda que a {{ APP.nome }} use estes dados para acompanhar sua solicitação e entrar em contato com você.</span>
      </p>

      <p
        v-if="erroGeral"
        role="alert"
        class="rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-red-300"
      >
        {{ erroGeral }}
      </p>

      <AppButton type="submit" size="lg" block :loading="enviando">
        <template v-if="erroGeral">Tentar novamente</template>
        <template v-else-if="matricula">Salvar matrícula e ir para pagamento</template>
        <template v-else>Enviar pré-matrícula</template>
      </AppButton>
    </div>
  </form>
</template>
