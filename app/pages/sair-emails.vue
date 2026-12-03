<script setup lang="ts">
// Página do link "Não quero mais receber" dos e-mails. A pessoa confirma com
// um toque (leitores automáticos de e-mail abrem links sozinhos; por isso o
// descadastro só acontece no botão).
useHead({ title: 'Parar de receber e-mails', meta: [{ name: 'robots', content: 'noindex' }] })

const rota = useRoute()
const e = typeof rota.query.e === 'string' ? rota.query.e : ''
const t = typeof rota.query.t === 'string' ? rota.query.t : ''
const linkValido = !!e && !!t

const enviando = ref(false)
const feito = ref(false)
const erro = ref('')

async function confirmar() {
  if (enviando.value) return
  enviando.value = true
  erro.value = ''
  try {
    await $fetch('/api/email/sair', { method: 'POST', body: { e, t } })
    feito.value = true
  } catch (falha) {
    const codigo = (falha as { statusCode?: number })?.statusCode
    erro.value = codigo === 400
      ? 'Este link não é válido. Abra o link direto do e-mail que você recebeu.'
      : 'Não conseguimos concluir agora. Confira sua internet e toque no botão de novo.'
  } finally {
    enviando.value = false
  }
}
</script>

<template>
  <div class="mx-auto w-full max-w-xl px-4 py-12 sm:py-16">
    <div class="cartao-site p-8 text-center">
      <span class="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-violet-50 text-violet-600 ring-1 ring-inset ring-violet-600/10">
        <i class="fa-regular" :class="feito ? 'fa-circle-check' : 'fa-envelope'" aria-hidden="true" />
      </span>

      <template v-if="feito">
        <h1 class="mt-4 text-xl font-medium text-slate-950">Pronto, você não vai mais receber</h1>
        <p class="mt-2 text-[15px] text-slate-700">Tiramos o seu e-mail da nossa lista de mensagens. Se precisar falar com a gente, é só chamar no WhatsApp.</p>
        <NuxtLink to="/" class="botao-site mt-6 h-12 w-full rounded-xl">Voltar para o site</NuxtLink>
      </template>

      <template v-else-if="linkValido">
        <h1 class="mt-4 text-xl font-medium text-slate-950">Parar de receber nossos e-mails?</h1>
        <p class="mt-2 text-[15px] text-slate-700">Ao confirmar, a Agzap Academy não manda mais mensagens para o seu e-mail.</p>
        <p v-if="erro" role="alert" class="mt-4 flex items-start justify-center gap-1.5 text-sm leading-snug text-red-700">
          <i class="fa-solid fa-circle-exclamation mt-[3px] shrink-0 text-[13px]" aria-hidden="true" />
          <span>{{ erro }}</span>
        </p>
        <AppButton class="mt-6 h-12 w-full" :loading="enviando" @click="confirmar">Não quero mais receber</AppButton>
        <NuxtLink to="/" class="mt-3 inline-flex min-h-[44px] items-center justify-center text-sm text-violet-700 underline underline-offset-4 hover:text-violet-800">Mudei de ideia, quero continuar recebendo</NuxtLink>
      </template>

      <template v-else>
        <h1 class="mt-4 text-xl font-medium text-slate-950">Este link não é válido</h1>
        <p class="mt-2 text-[15px] text-slate-700">Abra o link "Não quero mais receber" direto do e-mail que você recebeu.</p>
        <NuxtLink to="/" class="botao-site mt-6 h-12 w-full rounded-xl">Voltar para o site</NuxtLink>
      </template>
    </div>
  </div>
</template>
