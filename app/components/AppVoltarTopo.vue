<script setup lang="ts">
// Botão flutuante "Voltar ao topo" do site público (<AppVoltarTopo />).
// Aparece depois que a pessoa desce um pouco a página e some no topo.
const LIMITE = 600

const visivel = ref(false)
// Com o botão do assistente no canto, este sobe para ficar acima dele.
const comAssistente = useState('assistente-visivel', () => false)
const assistenteAberto = useState('assistente-aberto', () => false)
let agendado = false

function conferir() {
  if (agendado) return
  agendado = true
  requestAnimationFrame(() => {
    visivel.value = window.scrollY > LIMITE
    agendado = false
  })
}

function subir() {
  const semMovimento = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  window.scrollTo({ top: 0, behavior: semMovimento ? 'auto' : 'smooth' })
}

onMounted(() => {
  conferir()
  window.addEventListener('scroll', conferir, { passive: true })
})
onBeforeUnmount(() => window.removeEventListener('scroll', conferir))
</script>

<template>
  <Transition
    enter-active-class="transition duration-200 ease-out motion-reduce:transition-none"
    enter-from-class="translate-y-3 opacity-0"
    leave-active-class="transition duration-150 ease-in motion-reduce:transition-none"
    leave-to-class="translate-y-3 opacity-0"
  >
    <button
      v-if="visivel && !assistenteAberto"
      type="button"
      :class="comAssistente ? 'bottom-[5.25rem] right-6 sm:bottom-[5.75rem] sm:right-7' : 'bottom-5 right-5 sm:bottom-6 sm:right-6'"
      class="group fixed z-40 flex h-12 w-12 items-center justify-center rounded-full bg-white text-slate-700 shadow-[0_1px_2px_rgb(15_23_42/0.06),0_10px_24px_-8px_rgb(76_29_149/0.35)] ring-1 ring-inset ring-slate-900/10 transition-colors hover:bg-violet-600 hover:text-white hover:ring-violet-600 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-violet-500/30"
      aria-label="Voltar ao topo"
      title="Voltar ao topo"
      @click="subir"
    >
      <i class="fa-solid fa-arrow-up text-sm transition-transform motion-safe:group-hover:-translate-y-0.5" aria-hidden="true" />
    </button>
  </Transition>
</template>
