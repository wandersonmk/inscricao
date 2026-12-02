<template>
  <div class="relative flex min-h-screen flex-col bg-background">
    <!-- Brilhos roxos de fundo, como nas telas públicas do Agzap -->
    <div class="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
      <div class="absolute left-0 top-0 h-96 w-96 -translate-x-1/2 -translate-y-1/2 rounded-full bg-gradient-to-br from-purple-900/30 via-purple-800/20 to-transparent blur-3xl" />
      <div class="absolute right-0 top-0 h-80 w-80 -translate-y-1/3 translate-x-1/3 rounded-full bg-gradient-to-bl from-violet-900/25 via-purple-700/15 to-transparent blur-3xl" />
      <div class="absolute bottom-0 left-0 h-72 w-72 -translate-x-1/3 translate-y-1/3 rounded-full bg-gradient-to-tr from-indigo-900/20 via-purple-800/15 to-transparent blur-3xl" />
      <div class="absolute bottom-0 right-0 h-96 w-96 translate-x-1/4 translate-y-1/4 rounded-full bg-gradient-to-tl from-purple-900/25 via-violet-800/20 to-transparent blur-3xl" />
    </div>

    <AppHeader />

    <main class="relative flex-1">
      <slot />
    </main>

    <AppFooter class="relative" />
  </div>
</template>
