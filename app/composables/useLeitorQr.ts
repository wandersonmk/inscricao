// Leitor de QR Code pela câmera (painel: entrada das palestras).
//
// Usa o BarcodeDetector do navegador quando existe (Chrome do Android). Onde
// não existe, como no Safari do iPhone, lê os quadros do vídeo num canvas e
// decodifica com o jsQR (o pacote só carrega quando a câmera abre).
//
// Uso:
//   const leitor = useLeitorQr({ aoLer: texto => { ... } })
//   const { video } = leitor          // <video ref="video" muted playsinline />
//   await leitor.abrir()              // pede a câmera e começa a ler
//   leitor.pausar() / leitor.retomar() / leitor.fechar()
//
// A câmera desliga sozinha ao sair da página e quando a aba fica oculta (e
// volta quando a aba aparece de novo).

/** Por que a câmera não abriu. */
export type ErroCamera = 'https' | 'sem-suporte' | 'permissao' | 'sem-camera' | 'ocupada' | 'leitor' | 'outro'

/** Texto para a equipe (com a saída: digitar o código). */
export function mensagemErroCamera(erro: ErroCamera): string {
  return {
    https: 'A câmera só abre em conexão segura (endereço com https://). Abra o painel pelo link com https ou digite o código do ingresso.',
    'sem-suporte': 'Este navegador não abre a câmera. Use o Safari ou o Chrome atualizados, ou digite o código do ingresso.',
    permissao: 'A permissão da câmera foi negada. Libere a câmera para este site nas configurações do navegador (no iPhone: Ajustes > Safari > Câmera) e tente de novo, ou digite o código do ingresso.',
    'sem-camera': 'Não encontramos nenhuma câmera neste aparelho. Digite o código do ingresso.',
    ocupada: 'A câmera está sendo usada por outro aplicativo. Feche o outro aplicativo e tente de novo, ou digite o código do ingresso.',
    leitor: 'Não deu para carregar o leitor de QR Code. Confira a internet e tente de novo, ou digite o código do ingresso.',
    outro: 'Não deu para abrir a câmera. Tente de novo ou digite o código do ingresso.'
  }[erro]
}

interface OpcoesLeitorQr {
  /** Chamado com o texto de cada QR Code lido. A leitura espera ele terminar. */
  aoLer: (texto: string) => void | Promise<void>
  /** O mesmo QR na frente da câmera só conta de novo depois disso (ms). */
  repetirDepoisDe?: number
  /** Espera entre uma leitura e outra (ms): ~8 a 10 por segundo. */
  intervalo?: number
}

type Decodificar = (video: HTMLVideoElement) => Promise<string | null>

/** BarcodeDetector (ainda não está nos tipos do TypeScript). */
interface DetectorNativo { detect: (fonte: HTMLVideoElement) => Promise<{ rawValue: string }[]> }
interface ClasseDetectorNativo {
  new (opcoes: { formats: string[] }): DetectorNativo
  getSupportedFormats?: () => Promise<string[]>
}

/** Lado máximo da imagem que vai para o jsQR (mais que isso só deixa lento). */
const LADO_MAXIMO = 640

async function decodificadorNativo(): Promise<Decodificar | null> {
  const Classe = (window as unknown as { BarcodeDetector?: ClasseDetectorNativo }).BarcodeDetector
  if (!Classe) return null
  try {
    const formatos = await Classe.getSupportedFormats?.()
    if (formatos && !formatos.includes('qr_code')) return null
    const detector = new Classe({ formats: ['qr_code'] })
    return async (video) => {
      const achados = await detector.detect(video)
      return achados[0]?.rawValue ?? null
    }
  } catch {
    return null
  }
}

async function decodificadorJsQr(): Promise<Decodificar> {
  type FuncaoJsQr = typeof import('jsqr').default
  // Pacote CommonJS: conforme o empacotador, a função vem em default ou em default.default.
  const mod = (await import('jsqr')) as unknown as { default: FuncaoJsQr | { default: FuncaoJsQr } }
  const jsQR = typeof mod.default === 'function' ? mod.default : mod.default.default
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('canvas indisponível')
  return async (video) => {
    const largura = video.videoWidth
    const altura = video.videoHeight
    if (!largura || !altura) return null
    // Só o quadrado do meio: é o que aparece na tela (vídeo quadrado, object-cover).
    const lado = Math.min(largura, altura)
    const tamanho = Math.round(lado * Math.min(1, LADO_MAXIMO / lado))
    if (canvas.width !== tamanho) {
      canvas.width = tamanho
      canvas.height = tamanho
    }
    ctx.drawImage(video, (largura - lado) / 2, (altura - lado) / 2, lado, lado, 0, 0, tamanho, tamanho)
    const imagem = ctx.getImageData(0, 0, tamanho, tamanho)
    // O ingresso é sempre escuro sobre branco: não precisa tentar a cor invertida.
    return jsQR(imagem.data, tamanho, tamanho, { inversionAttempts: 'dontInvert' })?.data ?? null
  }
}

function erroDaCamera(e: unknown): ErroCamera {
  const nome = e instanceof DOMException || e instanceof Error ? e.name : ''
  if (nome === 'NotAllowedError' || nome === 'PermissionDeniedError' || nome === 'SecurityError') return 'permissao'
  if (nome === 'NotFoundError' || nome === 'DevicesNotFoundError' || nome === 'OverconstrainedError') return 'sem-camera'
  if (nome === 'NotReadableError' || nome === 'TrackStartError') return 'ocupada'
  return 'outro'
}

export function useLeitorQr(opcoes: OpcoesLeitorQr) {
  const repetirDepoisDe = opcoes.repetirDepoisDe ?? 4000
  const intervalo = opcoes.intervalo ?? 100

  /** Ligue no <video> com ref="video". */
  const video = ref<HTMLVideoElement | null>(null)
  /** Dá para tentar abrir a câmera neste navegador (https e getUserMedia). */
  const suportada = ref(false)
  /** Pedindo a câmera (esperando a permissão). */
  const abrindo = ref(false)
  /** Câmera ligada (mostrando imagem). */
  const ligada = ref(false)
  /** Câmera ligada, mas sem ler (ex.: mostrando o resultado). */
  const pausado = ref(false)
  const erro = ref<ErroCamera | null>(null)

  let fluxo: MediaStream | null = null
  let decodificar: Decodificar | null = null
  let usandoJsQr = false
  let falhas = 0
  let espera: ReturnType<typeof setTimeout> | undefined
  /** Muda a cada abrir/fechar: o que estava em andamento para. */
  let geracao = 0
  let ultimo = { texto: '', em: 0 }
  /** A aba ficou oculta com a câmera ligada: liga de novo quando voltar. */
  let religarAoVoltar = false

  function agendar(ms = intervalo) {
    clearTimeout(espera)
    espera = setTimeout(() => { void passo() }, ms)
  }

  async function passo() {
    const minha = geracao
    const v = video.value
    if (!ligada.value || pausado.value || !v || !decodificar) return
    let texto: string | null = null
    if (v.readyState >= 2) {
      try {
        texto = await decodificar(v)
        falhas = 0
      } catch {
        // Quadro ruim: tenta no próximo. Se o leitor do navegador falha sempre, passa para o jsQR.
        falhas++
        if (falhas >= 5 && !usandoJsQr) {
          try {
            decodificar = await decodificadorJsQr()
            usandoJsQr = true
          } catch { /* segue tentando */ }
          falhas = 0
        }
      }
    }
    if (minha !== geracao || !ligada.value || pausado.value) return
    if (texto && (texto !== ultimo.texto || Date.now() - ultimo.em > repetirDepoisDe)) {
      ultimo = { texto, em: Date.now() }
      try {
        await opcoes.aoLer(texto)
      } catch { /* o erro é da página; a leitura continua */ }
    }
    if (minha === geracao && ligada.value && !pausado.value) agendar()
  }

  function soltarCamera() {
    clearTimeout(espera)
    fluxo?.getTracks().forEach(t => t.stop())
    fluxo = null
    if (video.value) video.value.srcObject = null
  }

  /** Desliga a câmera (fica como estava: pausado ou não). */
  function desligar() {
    geracao++
    soltarCamera()
    ligada.value = false
    abrindo.value = false
  }

  /** Pede a câmera e começa a ler (se não estiver pausado). */
  async function ligar(): Promise<boolean> {
    if (!window.isSecureContext) {
      erro.value = 'https'
      return false
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      erro.value = 'sem-suporte'
      return false
    }
    desligar()
    const minha = geracao
    erro.value = null
    abrindo.value = true
    await nextTick()
    try {
      const novo = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false
      })
      // Fechou (ou abriu de novo) enquanto esperava a permissão.
      if (minha !== geracao || !video.value) {
        novo.getTracks().forEach(t => t.stop())
        return false
      }
      fluxo = novo
      const v = video.value
      v.srcObject = novo
      v.muted = true
      v.setAttribute('playsinline', '')
      await v.play().catch(() => { /* alguns navegadores tocam sozinhos depois */ })
      if (!decodificar) {
        try {
          decodificar = await decodificadorNativo()
          usandoJsQr = !decodificar
          if (!decodificar) decodificar = await decodificadorJsQr()
        } catch {
          if (minha === geracao) {
            desligar()
            erro.value = 'leitor'
          }
          return false
        }
      }
      if (minha !== geracao) return false
      abrindo.value = false
      ligada.value = true
      if (!pausado.value) agendar(0)
      return true
    } catch (e) {
      if (minha === geracao) {
        desligar()
        erro.value = erroDaCamera(e)
      }
      return false
    }
  }

  /** Abre a câmera e já começa a ler. */
  async function abrir(): Promise<boolean> {
    pausado.value = false
    religarAoVoltar = false
    ultimo = { texto: '', em: 0 }
    return ligar()
  }

  /** Para de ler, com a câmera ainda ligada (volta rápido com retomar()). */
  function pausar() {
    pausado.value = true
    clearTimeout(espera)
  }

  /** Volta a ler. O último QR lido só conta de novo depois de um tempo. */
  function retomar() {
    pausado.value = false
    ultimo.em = Date.now()
    const v = video.value
    if (!ligada.value || !v) return
    if (v.paused) void v.play().catch(() => {})
    agendar(150)
  }

  /** Desliga a câmera de vez. */
  function fechar() {
    religarAoVoltar = false
    desligar()
  }

  function aoMudarVisibilidade() {
    if (document.hidden) {
      if (ligada.value || abrindo.value) {
        religarAoVoltar = true
        desligar()
      }
    } else if (religarAoVoltar) {
      religarAoVoltar = false
      void ligar()
    }
  }

  onMounted(() => {
    suportada.value = window.isSecureContext && !!navigator.mediaDevices?.getUserMedia
    document.addEventListener('visibilitychange', aoMudarVisibilidade)
  })
  onBeforeUnmount(() => {
    document.removeEventListener('visibilitychange', aoMudarVisibilidade)
    fechar()
  })

  return { video, suportada, abrindo, ligada, pausado, erro, abrir, pausar, retomar, fechar }
}
