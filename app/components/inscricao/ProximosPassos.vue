<script setup lang="ts">
// "O que acontece depois", ao lado (computador) ou abaixo (celular) do
// formulário. Enxuto: um passo por linha, letra de leitura fácil.
const props = withDefaults(defineProps<{ tipo?: TipoInscricao }>(), { tipo: 'matricula' })

const passos = computed(() => props.tipo === 'matricula'
  ? [
      { titulo: 'Seus dados', texto: 'agora: nome, WhatsApp, CPF e endereço.' },
      { titulo: 'Pagamento', texto: 'Pix ou cartão, aqui mesmo no site.' },
      { titulo: 'Matrícula confirmada', texto: 'assim que o pagamento chegar.' }
    ]
  : [
      { titulo: 'Seu interesse', texto: 'agora: o curso, seu nome e WhatsApp.' },
      { titulo: 'Contato da equipe', texto: 'a equipe fala com você pelo WhatsApp e tira suas dúvidas.' }
    ])
</script>

<template>
  <div>
    <p class="text-sm font-medium text-slate-900">O que acontece depois</p>
    <ol class="mt-2.5 space-y-2">
      <li v-for="(passo, i) in passos" :key="passo.titulo" class="flex items-start gap-2.5">
        <span
          class="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] tabular-nums"
          :class="i === 0 ? 'bg-gradient-to-br from-violet-600 to-fuchsia-500 text-white shadow-[0_3px_8px_-2px_rgb(124_58_237/0.55)]' : 'bg-white text-slate-700 ring-1 ring-inset ring-slate-400'"
          aria-hidden="true"
        >{{ i + 1 }}</span>
        <p class="text-sm leading-snug text-slate-700">
          <span class="font-medium text-slate-950">{{ passo.titulo }}:</span> {{ passo.texto }}
        </p>
      </li>
    </ol>
  </div>
</template>
