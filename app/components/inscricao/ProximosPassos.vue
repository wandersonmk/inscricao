<script setup lang="ts">
// "O que acontece depois", ao lado (computador) ou abaixo (celular) do formulário.
const props = withDefaults(defineProps<{ tipo?: TipoInscricao }>(), { tipo: 'matricula' })

const passos = computed(() => props.tipo === 'matricula'
  ? [
      { titulo: 'Seus dados', texto: 'Agora: nome, WhatsApp, CPF e endereço.' },
      { titulo: 'Pagamento', texto: 'Pix ou cartão no link seguro da InfinitePay.' },
      { titulo: 'Matrícula confirmada', texto: 'A equipe confere o pagamento e confirma.' }
    ]
  : [
      { titulo: 'Seu interesse', texto: 'Agora: o curso, seu nome e WhatsApp.' },
      { titulo: 'Contato da equipe', texto: 'A equipe fala com você pelo WhatsApp e tira suas dúvidas.' }
    ])
</script>

<template>
  <div>
    <p class="text-[11px] font-medium uppercase tracking-[0.14em] text-slate-400">O que acontece depois</p>
    <ol class="mt-4">
      <li v-for="(passo, i) in passos" :key="passo.titulo" class="relative flex gap-4 pb-6 last:pb-0">
        <span
          v-if="i < passos.length - 1"
          class="absolute left-[11px] top-7 h-[calc(100%-1.75rem)] w-px"
          :class="i === 0 ? 'bg-gradient-to-b from-violet-300 to-slate-200' : 'bg-slate-200'"
          aria-hidden="true"
        />
        <span
          class="relative flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] tabular-nums"
          :class="i === 0 ? 'bg-violet-600 text-white ring-4 ring-violet-100' : 'bg-white text-slate-500 ring-1 ring-inset ring-slate-300'"
        >{{ i + 1 }}</span>
        <div class="-mt-0.5">
          <p class="text-sm font-medium" :class="i === 0 ? 'text-slate-900' : 'text-slate-700'">{{ passo.titulo }}</p>
          <p class="mt-0.5 text-sm text-slate-500">{{ passo.texto }}</p>
        </div>
      </li>
    </ol>
  </div>
</template>
