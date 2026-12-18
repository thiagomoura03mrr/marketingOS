import { describe, expect, it, vi } from 'vitest'
import { ScribeError, transcribeScribe } from './scribe.ts'

const input = {
  apiKey: 'fake-private-scribe-key',
  audio: new Blob(['áudio de teste'], { type: 'audio/webm' }),
  filename: 'reuniao.webm',
  terms: ['Murano Joias', 'ROAS', 'Meta Ads'],
  signal: new AbortController().signal,
}

function word(text: string, speaker_id?: string, start?: number, end?: number) {
  return { type: 'word', text, speaker_id, start, end, logprob: -0.1 }
}

const meeting = {
  language_code: 'por',
  language_probability: 0.99,
  text: 'O ROAS, em Meta Ads, foi 5?\n“Sim, foi 5!”',
  words: [
    word('O', 'speaker_0', 0, 0.2),
    { type: 'spacing', text: ' ', speaker_id: null, start: 0.2, end: 0.3 },
    word('ROAS,', 'speaker_0', 0.3, 0.6),
    word('em', 'speaker_0', 0.7, 0.9),
    word('Meta', 'speaker_0', 1, 1.2),
    word('Ads,', 'speaker_0', 1.3, 1.5),
    word('foi', 'speaker_0', 1.6, 1.9),
    word('5', 'speaker_0', 2, 2.2),
    word('?'),
    { type: 'spacing', text: '\n', speaker_id: 'speaker_1', start: 2.2, end: 2.5 },
    word('Sim,', 'speaker_1', 2.5, 2.8),
    word('foi', 'speaker_1', 2.9, 3.1),
    word('5!', 'speaker_1', 3.2, 3.4),
  ],
}

function transcribe(response: unknown) {
  return transcribeScribe(input, async () => Response.json(response))
}

describe('Scribe v3 para reuniões', () => {
  it('envia multipart com áudio, termos repetidos, idiomas e diarização em uma única chamada', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(Response.json(meeting))
    await transcribeScribe(input, fetcher)
    expect(fetcher).toHaveBeenCalledTimes(1)
    const [url, options] = fetcher.mock.calls[0]
    expect(url).toBe('https://api.elevenlabs.io/v1/speech-to-text')
    expect(options?.method).toBe('POST')
    expect(options?.redirect).toBe('error')
    expect(options?.signal).toBe(input.signal)
    expect(options?.headers).toEqual({ 'xi-api-key': input.apiKey })
    const request = new Request(url, options)
    expect(request.headers.get('content-type')).toMatch(/^multipart\/form-data; boundary=/)
    const body = await request.formData()
    expect(body.getAll('keyterms')).toEqual(input.terms)
    expect(body.getAll('secondary_language_codes')).toEqual(['en'])
    expect(Object.fromEntries(body)).toMatchObject({
      model_id: 'scribe_v3',
      language_code: 'pt',
      numbers_format: 'digits',
      diarize: 'true',
      timestamps_granularity: 'word',
      tag_audio_events: 'false',
    })
    expect(body.has('transcript_edit')).toBe(false)
    expect(body.has('translate')).toBe(false)
    const file = body.get('file') as File
    expect(file.name).toBe(input.filename)
    expect(file.type).toBe(input.audio.type)
    expect(await file.text()).toBe(await input.audio.text())
  })

  it('mantém o texto original, a pontuação e os limites reais de cada fala', async () => {
    expect(await transcribe(meeting)).toEqual({
      text: meeting.text,
      segments: [
        { speaker: 'speaker_0', start: 0, end: 2.2, text: 'O ROAS, em Meta Ads, foi 5?' },
        { speaker: 'speaker_1', start: 2.5, end: 3.4, text: '“Sim, foi 5!”' },
      ],
    })
  })

  it('preserva falas sem identificação e sem tempos, inclusive se não houver termos', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(Response.json({
      text: 'É isso. Certo!',
      words: [word('É'), word('isso.', undefined, 1, 1.2), word('Certo!', 'speaker_2')],
    }))
    const { segments } = await transcribeScribe({ ...input, terms: [] }, fetcher)
    expect((fetcher.mock.calls[0][1]?.body as FormData).has('keyterms')).toBe(false)
    expect(segments).toEqual([
      { speaker: 'unknown', start: null, end: 1.2, text: 'É isso.' },
      { speaker: 'speaker_2', start: null, end: null, text: 'Certo!' },
    ])
  })

  it('separa pausas e falas longas sem omitir nem repetir palavras', async () => {
    const words = Array.from({ length: 50 }, (_, i) => word('ROAS', 'speaker_0', i, i + 0.9))
    words[19].text += '.'
    words.push(word('Ok.', 'speaker_0', 52, 53))
    const text = words.map((w) => w.text).join(' ')
    const { segments } = await transcribe({ words, text })
    expect(segments.map(({ start, end }) => [start, end])).toEqual([[0, 19.9], [20, 49.9], [52, 53]])
    expect(segments.map((s) => s.text).join(' ')).toBe(text)

    const untimed = Array.from({ length: 400 }, () => word('CAC'))
    const longText = untimed.map((w) => w.text).join(' ')
    const long = await transcribe({ words: untimed, text: longText })
    expect(long.segments.length).toBeGreaterThan(1)
    expect(long.segments.map((s) => s.text).join(' ')).toBe(longText)
  })

  it.each([
    { text: '', words: [] },
    { text: '(risos)', words: [{ type: 'audio_event', text: '(risos)' }] },
    { text: '...', words: [word('...')] },
  ])('sinaliza gravação sem fala detectada', async (payload) => {
    await expect(transcribe(payload)).rejects.toMatchObject({ status: 422, message: expect.stringMatching(/fala/) })
  })

  it.each([
    null,
    { text: 'Olá' },
    { text: 'Olá', words: [] },
    { text: 'Olá', words: [null] },
    { text: 'Olá', words: [word('Olá', 'speaker_1', 2, 1)] },
    { text: 'Olá', words: [word('Olá', 'speaker_1', -1, 0)] },
    {
      text: 'Tudo bem? Sim!',
      words: [word('Tudo', 'speaker_0', 2, 3), word('bem?', 'speaker_0', 0, 1), word('Sim!', 'speaker_1', 3, 4)],
    },
    { text: 'Olá, pessoal', words: [word('Olá')] },
    { text: input.apiKey, words: [word(input.apiKey)] },
  ])('rejeita resposta malformada, truncada ou com a chave', async (payload) => {
    await expect(transcribe(payload)).rejects.toMatchObject({ status: 502 })
  })

  it.each([401, 402, 403, 413, 422, 429, 500])('protege o conteúdo do erro HTTP %i', async (status) => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response(input.apiKey, { status }))
    const result = transcribeScribe(input, fetcher)
    await expect(result).rejects.toBeInstanceOf(ScribeError)
    await expect(result).rejects.toMatchObject({
      status: status === 500 ? 502 : status,
      message: expect.not.stringContaining(input.apiKey),
    })
    expect(fetcher).toHaveBeenCalledTimes(1)
  })

  it('não expõe exceções de rede, JSON inválido ou motivo de cancelamento', async () => {
    const fetcher = vi.fn<typeof fetch>()
      .mockRejectedValueOnce(new TypeError(input.apiKey))
      .mockResolvedValueOnce(new Response(input.apiKey))
    for (const signal of [input.signal, input.signal, AbortSignal.abort(input.apiKey)]) {
      await expect(transcribeScribe({ ...input, signal }, fetcher)).rejects.toMatchObject({
        status: signal.aborted ? 499 : 502,
        message: expect.not.stringContaining(input.apiKey),
      })
    }
    const timeout = AbortSignal.abort(new DOMException('Tempo esgotado', 'TimeoutError'))
    await expect(transcribeScribe({ ...input, signal: timeout }, fetcher)).rejects.toMatchObject({ status: 504 })
    expect(fetcher).toHaveBeenCalledTimes(2)
  })

  it('recusa chave ausente, áudio vazio e termos fora do contrato antes de usar a rede', async () => {
    const fetcher = vi.fn<typeof fetch>()
    for (const value of [
      { apiKey: '  ' }, { audio: new Blob() }, { terms: ['<ROAS>'] }, { terms: ['x'.repeat(51)] },
      { terms: ['a b c d e f'] }, { terms: Array<string>(1001).fill('CAC') },
    ]) {
      await expect(transcribeScribe({ ...input, ...value }, fetcher)).rejects.toBeInstanceOf(ScribeError)
    }
    expect(fetcher).not.toHaveBeenCalled()
  })
})
