import { afterEach, describe, expect, it, vi } from 'vitest'
import { startRecording } from './recorder'

function stream(...kinds: string[]) {
  const tracks = kinds.map((kind) =>
    Object.assign(new EventTarget(), { kind, readyState: 'live', stop: vi.fn() }),
  )
  return { getTracks: () => tracks, getAudioTracks: () => tracks.filter((track) => track.kind === 'audio') }
}

function setup(display = stream('video', 'audio')) {
  const mic = stream('audio')
  const mixed = stream('audio')
  const close = vi.fn(async () => {})
  const getUserMedia = vi.fn(async () => mic)
  const getDisplayMedia = vi.fn(async () => display)
  const sources = vi.fn(() => ({ connect: vi.fn() }))
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia, getDisplayMedia } })
  vi.stubGlobal('AudioContext', class {
    close = close
    resume = async () => {}
    createMediaStreamDestination = () => ({ stream: mixed })
    createMediaStreamSource = sources
    createGain = () => ({ gain: {}, connect: vi.fn() })
    createAnalyser = () => ({ connect: vi.fn(), getFloatTimeDomainData: (b: Float32Array) => b.fill(0.1) })
  })
  vi.stubGlobal('MediaRecorder', class {
    static isTypeSupported = () => true
    state = 'inactive'
    ondataavailable!: (event: { data: Blob }) => void
    onstop!: () => void
    constructor(input: unknown) {
      expect(input).toBe(mixed)
    }
    start() { this.state = 'recording' }
    stop() {
      this.state = 'inactive'
      // The encoder flushes the final bytes asynchronously, after stop() returns.
      Promise.resolve().then(() => {
        this.ondataavailable({ data: new Blob(['último trecho']) })
        this.onstop()
      })
    }
  })
  return {
    controller: new AbortController(), ended: vi.fn(), mic, display, mixed, close,
    getUserMedia, getDisplayMedia, sources,
  }
}

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('gravação de reuniões', () => {
  it('mistura o áudio e preserva o trecho final quando o usuário para de compartilhar', async () => {
    const { controller, ended, mic, display, mixed, close, sources } = setup()
    const session = await startRecording('call', ended, controller.signal)
    expect(sources).toHaveBeenCalledWith(display)
    expect(sources).toHaveBeenCalledWith(mic)
    expect(session.level()).toBeCloseTo(0.5)
    expect(display.getTracks()[0].stop).not.toHaveBeenCalled()
    display.getTracks()[0].dispatchEvent(new Event('ended'))
    expect(ended).toHaveBeenCalledOnce()
    const file = await session.stop()
    expect(await session.stop()).toBe(file)
    expect(await file.text()).toBe('último trecho')
    expect(file.type).toBe('audio/webm')
    expect(session.level()).toBe(0)
    for (const source of [display, mic, mixed]) {
      for (const track of source.getTracks()) expect(track.stop).toHaveBeenCalledOnce()
    }
    expect(close).toHaveBeenCalledOnce()
    expect(ended).toHaveBeenCalledOnce()
  })

  it('recusa uma chamada sem áudio remoto antes de pedir o microfone', async () => {
    const { controller, ended, display, getUserMedia, close } = setup(stream('video'))
    await expect(startRecording('call', ended, controller.signal)).rejects.toThrow('sem áudio')
    expect(getUserMedia).not.toHaveBeenCalled()
    expect(display.getTracks()[0].stop).toHaveBeenCalledOnce()
    expect(close).toHaveBeenCalledOnce()
    expect(ended).not.toHaveBeenCalled()
  })

  it('libera as faixas recebidas depois de o usuário cancelar uma permissão pendente', async () => {
    const { controller, ended, mic, display, getUserMedia, close } = setup()
    let grant!: (value: typeof mic) => void
    const pending = new Promise<typeof mic>((resolve) => { grant = resolve })
    getUserMedia.mockReturnValue(pending)
    const started = startRecording('call', ended, controller.signal)
    await vi.waitFor(() => expect(getUserMedia).toHaveBeenCalledOnce())
    controller.abort()
    await expect(started).rejects.toMatchObject({ name: 'AbortError' })
    for (const track of display.getTracks()) expect(track.stop).toHaveBeenCalledOnce()
    expect(close).toHaveBeenCalledOnce()
    grant(mic)
    await pending
    expect(mic.getTracks()[0].stop).toHaveBeenCalledOnce()
    expect(ended).not.toHaveBeenCalled()
  })

  it('descarta os dados sem chamar o encerramento automático', async () => {
    const { controller, ended, getDisplayMedia, mic } = setup()
    const session = await startRecording('mic', ended, controller.signal)
    session.discard()
    await expect(session.stop()).rejects.toMatchObject({ name: 'AbortError' })
    expect(mic.getTracks()[0].stop).toHaveBeenCalledOnce()
    expect(getDisplayMedia).not.toHaveBeenCalled()
    expect(ended).not.toHaveBeenCalled()
  })

  it('avisa uma vez ao atingir três horas e permite salvar a reunião', async () => {
    vi.useFakeTimers()
    const { controller, ended } = setup()
    const session = await startRecording('mic', ended, controller.signal)
    vi.advanceTimersByTime(3 * 60 * 60 * 1000)
    expect(ended).toHaveBeenCalledWith(expect.stringContaining('3 horas'))
    expect((await session.stop()).size).toBeGreaterThan(0)
    expect(ended).toHaveBeenCalledOnce()
  })
})
