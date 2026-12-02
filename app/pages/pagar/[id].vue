<script setup lang="ts">
// Link de pagamento que a equipe envia pelo WhatsApp (/pagar/:id): a mesma tela
// de pagamento da matrícula (Pix e cartão aqui no site), que confirma sozinha.
// Carrega só no navegador: a prévia do link no WhatsApp não gera cobrança.
useHead({ title: 'Pagamento da matrícula', meta: [{ name: 'robots', content: 'noindex, nofollow' }] })

const rota = useRoute()
const id = String(rota.params.id ?? '')

const { data: resultado, error, status, refresh } = await useFetch<ResultadoEnvio>(`/api/pagamentos/${id}/link`, {
  server: false,
  key: `pagar-${id}`
})

const mensagemErro = computed(() => {
  const codigo = error.value?.statusCode
  if (codigo === 404) return 'Este link de pagamento não existe. Confira se ele veio completo na mensagem.'
  if (codigo === 410) return 'Esta matrícula não está mais aguardando pagamento.'
  return 'Não conseguimos abrir o pagamento agora.'
})
</script>

<template>
  <div class="min-h-full border-t border-slate-900/[0.04] bg-gradient-to-b from-slate-50/60 via-slate-50/80 to-violet-50/50">
    <div class="mx-auto w-full max-w-5xl px-4 pb-10 pt-4 sm:px-6 sm:pt-6 lg:pb-14 lg:pt-8">
      <div class="mx-auto max-w-[620px]">
        <!-- Carregando -->
        <div v-if="status === 'pending' || status === 'idle'" class="cartao-site p-8" role="status">
          <span class="sr-only">Carregando o pagamento…</span>
          <div class="mx-auto h-12 w-12 rounded-full bg-slate-200 motion-safe:animate-pulse" />
          <div class="mx-auto mt-4 h-6 w-48 rounded bg-slate-200 motion-safe:animate-pulse" />
          <div class="mx-auto mt-2 h-4 w-72 max-w-full rounded bg-slate-100 motion-safe:animate-pulse" />
          <div class="mt-8 h-40 rounded-xl bg-slate-100 motion-safe:animate-pulse" />
        </div>

        <InscricaoConfirmacao v-else-if="resultado" :resultado="resultado" link />

        <div v-else class="cartao-site p-8 text-center">
          <span class="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-violet-50 text-violet-600 ring-1 ring-inset ring-violet-600/10">
            <i class="fa-solid fa-link-slash" aria-hidden="true" />
          </span>
          <p class="mt-4 text-[15px] text-slate-800">{{ mensagemErro }}</p>
          <AppButton v-if="error?.statusCode !== 404 && error?.statusCode !== 410" class="mt-4" variant="outline" @click="refresh()">
            Tentar de novo
          </AppButton>
          <NuxtLink v-else to="/" class="botao-site mt-6 h-12 w-full rounded-xl">Ir para o início</NuxtLink>
        </div>
      </div>
    </div>
  </div>
</template>
