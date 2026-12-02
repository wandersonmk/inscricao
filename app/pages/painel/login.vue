<script setup lang="ts">
import { APP } from '~/constants/app'

// Login do painel em tela dividida: à esquerda a marca (foto da sala com
// degradê violeta, só no computador); à direita o formulário, no tema que a
// equipe escolheu (claro ou escuro). Página sem layout: o público tem os
// brilhos do site e o do painel tem o menu.
definePageMeta({ layout: false })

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

const RECURSOS = [
  { icone: 'fa-user-graduate', titulo: 'Inscrições e matrículas', texto: 'Quem se inscreveu, em qual curso e o status do pagamento.' },
  { icone: 'fa-chart-line', titulo: 'Dashboard de vendas', texto: 'Visitas, funil, vendido e a receber por dia.' },
  { icone: 'fa-book-open', titulo: 'Cursos e links', texto: 'Turmas, valores, Pix e o link de cada matrícula.' }
]
const ano = new Date().getFullYear()
</script>

<template>
  <div class="flex min-h-screen bg-background">
    <!-- ============ Marca (computador) ============ -->
    <aside class="relative hidden flex-col justify-between overflow-hidden bg-[#0d0820] p-10 text-white lg:flex lg:w-[52%] xl:w-[55%] xl:p-14">
      <img
        src="/local/login.webp"
        alt=""
        width="800"
        height="1000"
        decoding="async"
        class="absolute inset-0 h-full w-full object-cover opacity-50"
      >
      <div class="absolute inset-0 bg-gradient-to-br from-[#0d0820]/95 via-[#2e1065]/80 to-[#701a75]/60" aria-hidden="true" />
      <div class="brilho brilho-1" aria-hidden="true" />
      <div class="brilho brilho-2" aria-hidden="true" />
      <div class="grade absolute inset-0" aria-hidden="true" />

      <!-- Logo em branco: as letras originais são escuras e somem no degradê. -->
      <div class="relative">
        <img
          src="/marca/logo-login.webp"
          :alt="APP.nome"
          width="400"
          height="170"
          decoding="async"
          draggable="false"
          class="block h-16 w-auto select-none brightness-0 invert xl:h-[4.5rem]"
        >
      </div>

      <div class="relative max-w-lg">
        <span class="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs text-white/80 ring-1 ring-inset ring-white/15 backdrop-blur">
          <span class="h-1.5 w-1.5 rounded-full bg-emerald-400" aria-hidden="true" />
          Painel da equipe
        </span>
        <p class="mt-6 text-4xl font-medium leading-[1.1] tracking-[-0.03em] [text-wrap:balance] xl:text-5xl">
          Tudo das inscrições da
          <span class="bg-gradient-to-r from-violet-300 via-fuchsia-300 to-pink-300 bg-clip-text text-transparent">Academy</span>
          em um só lugar.
        </p>
        <p class="mt-4 max-w-md text-white/70">Acompanhe as matrículas, os pagamentos e os cursos sem planilha.</p>

        <ul class="mt-10 space-y-4">
          <li v-for="r in RECURSOS" :key="r.titulo" class="flex items-start gap-4">
            <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10 ring-1 ring-inset ring-white/15 backdrop-blur">
              <i class="fa-solid text-sm text-violet-200" :class="r.icone" aria-hidden="true" />
            </span>
            <span>
              <span class="block text-sm font-medium">{{ r.titulo }}</span>
              <span class="block text-sm text-white/60">{{ r.texto }}</span>
            </span>
          </li>
        </ul>
      </div>

      <p class="relative text-xs text-white/45">© {{ ano }} {{ APP.nome }} · {{ APP.local.cidade }}</p>
    </aside>

    <!-- ============ Formulário ============ -->
    <main class="relative flex min-h-screen flex-1 flex-col overflow-hidden">
      <div class="luz pointer-events-none absolute inset-0" aria-hidden="true" />

      <header class="relative flex h-16 items-center justify-between px-5 sm:px-8">
        <!-- Celular: cores originais no claro e branca no escuro. -->
        <img
          src="/marca/logo-login.webp"
          :alt="APP.nome"
          width="400"
          height="170"
          decoding="async"
          draggable="false"
          class="block h-12 w-auto select-none dark:brightness-0 dark:invert lg:invisible"
        >
        <PainelTemaBotao />
      </header>

      <div class="relative flex flex-1 items-center justify-center px-5 pb-16 pt-4 sm:px-8">
        <div class="entrar w-full max-w-[400px]">
          <span class="inline-flex items-center gap-1.5 rounded-full border border-border bg-card/70 px-2.5 py-1 text-xs text-muted-foreground backdrop-blur">
            <i class="fa-solid fa-lock text-[10px]" aria-hidden="true" />
            Acesso restrito à equipe
          </span>
          <h1 class="mt-4 text-[1.7rem] font-semibold leading-tight tracking-tight">Entrar no painel</h1>
          <p class="mt-1.5 text-sm text-muted-foreground">Use o e-mail e a senha da sua conta Agzap.</p>

          <form
            class="mt-7 space-y-4 rounded-2xl border border-border bg-card/80 p-6 shadow-[0_1px_2px_rgb(0_0_0/0.04),0_24px_48px_-20px_rgb(76_29_149/0.35)] backdrop-blur-xl"
            novalidate
            @submit.prevent="aoEntrar"
          >
            <AppInput v-model="email" label="E-mail" type="email" inputmode="email" autocomplete="username" placeholder="voce@empresa.com.br" />
            <AppInput v-model="senha" label="Senha" type="password" autocomplete="current-password" placeholder="Sua senha" />

            <p v-if="erro" role="alert" class="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-red-600 dark:text-red-300">
              <i class="fa-solid fa-circle-exclamation mt-0.5 text-xs" aria-hidden="true" />
              {{ erro }}
            </p>

            <AppButton
              type="submit"
              size="lg"
              block
              :loading="entrando"
              class="!bg-gradient-to-r from-violet-600 to-fuchsia-600 font-normal text-white shadow-[0_10px_24px_-10px_rgb(124_58_237/0.8)] transition hover:brightness-110"
            >
              Entrar
              <i v-if="!entrando" class="fa-solid fa-arrow-right text-xs" aria-hidden="true" />
            </AppButton>
          </form>

          <p class="mt-4 text-center text-xs text-muted-foreground">Esqueceu a senha? Fale com o administrador.</p>

          <div class="mt-6 h-px bg-border" aria-hidden="true" />
          <a href="/" class="mt-4 flex items-center justify-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground">
            <i class="fa-solid fa-arrow-left text-xs" aria-hidden="true" />
            Voltar para o site de inscrição
          </a>
        </div>
      </div>
    </main>
  </div>
</template>

<style scoped>
/* Brilhos que flutuam devagar no painel da marca. */
.brilho {
  position: absolute;
  border-radius: 9999px;
  filter: blur(80px);
  opacity: 0.55;
  pointer-events: none;
}
.brilho-1 {
  width: 28rem;
  height: 28rem;
  top: -6rem;
  right: -8rem;
  background: radial-gradient(circle, rgb(167 139 250 / 0.9), transparent 70%);
}
.brilho-2 {
  width: 24rem;
  height: 24rem;
  bottom: -8rem;
  left: -6rem;
  background: radial-gradient(circle, rgb(232 121 249 / 0.7), transparent 70%);
}
.grade {
  background-image:
    linear-gradient(to right, rgb(255 255 255 / 0.05) 1px, transparent 1px),
    linear-gradient(to bottom, rgb(255 255 255 / 0.05) 1px, transparent 1px);
  background-size: 48px 48px;
  mask-image: radial-gradient(ellipse 80% 70% at 30% 40%, black 20%, transparent 80%);
}

/* Luz em degradê atrás do formulário (claro e escuro). */
.luz {
  background:
    radial-gradient(40rem 26rem at 85% -10%, rgb(139 92 246 / 0.16), transparent 70%),
    radial-gradient(30rem 22rem at 0% 110%, rgb(217 70 239 / 0.10), transparent 70%);
}

.entrar {
  animation: subir 0.5s ease-out both;
}
@keyframes subir {
  from { opacity: 0; transform: translateY(12px); }
  to { opacity: 1; transform: translateY(0); }
}

@media (prefers-reduced-motion: no-preference) {
  .brilho-1 { animation: flutuar 14s ease-in-out infinite; }
  .brilho-2 { animation: flutuar 18s ease-in-out infinite reverse; }
}
@keyframes flutuar {
  0%, 100% { transform: translate(0, 0) scale(1); }
  50% { transform: translate(-30px, 24px) scale(1.08); }
}
@media (prefers-reduced-motion: reduce) {
  .entrar { animation: none; }
}
</style>
