<script setup lang="ts">
// Selos das formas de pagamento aceitas (o link da InfinitePay aceita as duas).
</script>

<template>
  <ul class="flex flex-wrap items-center gap-2" aria-label="Formas de pagamento">
    <li><AppSelo icone="fa-brands fa-pix" cor-icone="text-teal-500">Pix</AppSelo></li>
    <li><AppSelo icone="fa-regular fa-credit-card" cor-icone="text-slate-500">Cartão de crédito</AppSelo></li>
  </ul>
</template>
