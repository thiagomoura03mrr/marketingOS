import { maxAudioBytes } from './types'

const durationLimit = 3 * 60 * 60 * 1000

type Recording = {
  stop: () => Promise<File>
  discard: () => void
  level: () => number
}

export async function startRecording(
  mode: 'mic' | 'call',
  onEnded: (message: string) => void,
  signal: AbortSignal,
): Promise<Recording> {
  signal.throwIfAborted()
  const devices = navigator.mediaDevices
  if (!devices?.getUserMedia || typeof MediaRecorder === 'undefined' || typeof AudioContext === 'undefined') {
    throw new Error('Este navegador não permite gravar áudio. Abra o MarketingOS no Chrome ou no Safari atualizado.')
  }
  if (mode === 'call' && !devices.getDisplayMedia) {
    throw new Error('Este navegador não permite compartilhar a chamada. Abra o MarketingOS no Chrome.')
  }
  const mimeType = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].find((type) =>
    MediaRecorder.isTypeSupported(type),
  )
  if (!mimeType) throw new Error('O navegador precisa suportar gravação de áudio em WebM ou MP4.')

  const context = new AudioContext()
  const lifetime = new AbortController()
  const tracks: MediaStreamTrack[] = []
  const chunks: Blob[] = []
  let recorder: MediaRecorder | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  let discarded = false

  function release(reason?: Error) {
    if (lifetime.signal.aborted) return
    lifetime.abort(reason)
    clearTimeout(timer)
    signal.removeEventListener('abort', discard)
    if (recorder && recorder.state !== 'inactive') recorder.stop()
    for (const track of tracks) track.stop()
    void context.close().catch(() => {})
  }

  function discard() {
    discarded = true
    chunks.length = 0
    release()
  }

  function interrupt(message: string) {
    if (lifetime.signal.aborted) return
    release(new Error(message))
    if (recorder) onEnded(message)
  }

  async function capture(display: boolean): Promise<MediaStream> {
    let stream: MediaStream
    try {
      stream = display
        ? await devices.getDisplayMedia({ video: { frameRate: 1 }, audio: true })
        : await devices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true } })
    } catch (error) {
      if (display) throw new Error('Compartilhamento cancelado ou bloqueado. Permita compartilhar a aba da chamada com áudio.')
      if (error instanceof DOMException && error.name === 'NotAllowedError') {
        throw new Error('Permita o acesso ao microfone no navegador e nos ajustes de privacidade do sistema.')
      }
      throw new Error('Não foi possível abrir o microfone. Verifique o dispositivo e as permissões.')
    }
    // The browser's permission prompt can outlive cancellation or the panel itself.
    if (lifetime.signal.aborted) {
      for (const track of stream.getTracks()) track.stop()
      throw lifetime.signal.reason
    }
    tracks.push(...stream.getTracks())
    if (!stream.getAudioTracks().some((track) => track.readyState === 'live')) {
      throw new Error(display
        ? 'A chamada veio sem áudio. Escolha a aba da reunião no Chrome e marque “Compartilhar áudio da aba”.'
        : 'O microfone está indisponível. Confira se está conectado.')
    }
    const message = display ? 'O compartilhamento da chamada terminou.' : 'O microfone foi desconectado.'
    for (const track of stream.getTracks()) {
      if (track.readyState === 'ended') throw new Error(message)
      track.addEventListener('ended', () => interrupt(message), { signal: lifetime.signal })
    }
    return stream
  }

  async function inputs() {
    // getDisplayMedia requires transient user activation, so request it first.
    const display = mode === 'call' ? await capture(true) : null
    const mic = await capture(false)
    return display ? [display, mic] : [mic]
  }

  signal.addEventListener('abort', discard, { once: true })
  try {
    const cancelled = new Promise<never>((_, reject) => {
      lifetime.signal.addEventListener('abort', () => reject(lifetime.signal.reason), { once: true })
    })
    const [streams] = await Promise.race([Promise.all([inputs(), context.resume()]), cancelled])
    lifetime.signal.throwIfAborted()

    // Keep the display track alive for the browser's share controls. Only mixed
    // mono audio reaches MediaRecorder, with no path to the user's speakers.
    const output = context.createMediaStreamDestination()
    tracks.push(...output.stream.getTracks())
    output.channelCount = 1
    const mix = context.createGain()
    mix.gain.value = streams.length === 2 ? 0.7 : 1
    for (const stream of streams) context.createMediaStreamSource(stream).connect(mix)
    const analyser = context.createAnalyser()
    analyser.fftSize = 1024
    const samples = new Float32Array(analyser.fftSize)
    mix.connect(analyser)
    analyser.connect(output)

    const encoder = new MediaRecorder(output.stream, { mimeType, audioBitsPerSecond: 64_000 })
    recorder = encoder
    let bytes = 0
    const startedAt = Date.now()
    const finished = new Promise<void>((resolve) => {
      encoder.onstop = () => {
        resolve()
        interrupt('O navegador interrompeu a gravação.')
      }
    })
    encoder.ondataavailable = ({ data }) => {
      if (discarded || !data.size) return
      chunks.push(data)
      bytes += data.size
      // Leave room for the last chunk emitted after stop().
      if (bytes >= maxAudioBytes - 128 * 1024) interrupt('A gravação atingiu o limite de 200 MiB.')
    }
    encoder.onerror = () => interrupt('O navegador encontrou um erro durante a gravação.')
    encoder.start(1000)
    timer = setTimeout(() => interrupt('A gravação atingiu o limite de 3 horas.'), durationLimit)

    let file: Promise<File> | undefined
    return {
      stop() {
        release()
        file ??= finished.then(() => {
          if (discarded) throw new DOMException('Gravação descartada.', 'AbortError')
          if (!chunks.length) throw new Error('A gravação ficou vazia. Verifique o áudio e tente novamente.')
          const mp4 = mimeType.startsWith('audio/mp4')
          const result = new File(chunks, `reuniao-${startedAt}.${mp4 ? 'mp4' : 'webm'}`, {
            type: mp4 ? 'audio/mp4' : 'audio/webm',
          })
          chunks.length = 0
          return result
        })
        return file
      },
      discard,
      level() {
        if (lifetime.signal.aborted) return 0
        analyser.getFloatTimeDomainData(samples)
        let energy = 0
        for (const sample of samples) energy += sample * sample
        return Math.min(1, Math.sqrt(energy / samples.length) * 5)
      },
    }
  } catch (error) {
    discard()
    throw error
  }
}
