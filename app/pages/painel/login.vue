<script setup lang="ts">
import { APP } from '~/constants/app'

useHead({ title: 'Entrar no painel', meta: [{ name: 'robots', content: 'noindex, nofollow' }] })

const rota = useRoute()
const { carregar, entrar } = useEquipe()

const email = ref('')
const senha = ref('')
const erro = ref('')
const entrando = ref(false)

/** Só volta para páginas do próprio painel. */
function destino() {
  const voltar = rota.query.voltar
  return typeof voltar === 'string' && voltar.startsWith('/painel') ? voltar : '/painel'
}

// Já está logado: vai direto para o painel.
onMounted(async () => {
  if (await carregar()) await navigateTo(destino(), { replace: true })
})

async function aoEntrar() {
  erro.value = ''
  if (!email.value.trim() || !senha.value) {
    erro.value = 'Informe e-mail e senha.'
    return
  }
  entrando.value = true
  const falha = await entrar(email.value, senha.value)
  entrando.value = false
  if (falha) erro.value = falha
  else await navigateTo(destino(), { replace: true })
}
</script>

<template>
  <div class="mx-auto flex w-full max-w-sm flex-col px-4 py-16 sm:py-24">
    <h1 class="text-2xl font-semibold">Painel da equipe</h1>
    <p class="mt-2 text-sm text-muted-foreground">Entre com a sua conta para ver as inscrições da {{ APP.nome }}.</p>

    <form class="mt-8 space-y-5 rounded-2xl border border-border bg-card p-6" novalidate @submit.prevent="aoEntrar">
      <AppInput v-model="email" label="E-mail" type="email" inputmode="email" autocomplete="username" />
      <AppInput v-model="senha" label="Senha" type="password" autocomplete="current-password" />

      <p v-if="erro" role="alert" class="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-red-300">
        {{ erro }}
      </p>

      <AppButton type="submit" size="lg" block :loading="entrando">Entrar</AppButton>
    </form>
  </div>
</template>
