<script setup lang="ts">
import { APP } from '~/constants/app'

const ano = new Date().getFullYear()
</script>

<template>
  <footer class="border-t border-slate-900/[0.06] bg-slate-50/70">
    <div class="mx-auto flex w-full max-w-7xl flex-col items-center gap-5 px-4 py-8 text-center sm:px-6 md:flex-row md:justify-between md:text-left">
      <div class="flex flex-col items-center gap-2 md:items-start">
        <AppLogo class="h-8 opacity-90" />
        <p class="text-xs text-slate-500">© {{ ano }} {{ APP.nome }}. Todos os direitos reservados.</p>
      </div>

      <div class="flex flex-col items-center gap-2.5 md:items-end">
        <AppPagamentos />
        <p class="text-xs text-slate-500">
          <i class="fa-solid fa-lock mr-1 text-[10px]" aria-hidden="true" />
          Seus dados ficam protegidos e só a equipe da Academy tem acesso.
        </p>
      </div>
    </div>
  </footer>
</template>
