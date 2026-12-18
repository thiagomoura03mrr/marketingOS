type ScribeInput = {
  apiKey: string
  audio: Blob
  filename: string
  terms: string[]
  signal: AbortSignal
}

type Segment = { speaker: string; start: number | null; end: number | null; text: string }
type Transcript = { text: string; segments: Segment[] }

export class ScribeError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = 'ScribeError'
    this.status = status
  }
}

function invalidResponse(): never {
  throw new ScribeError(502, 'O Scribe devolveu uma transcrição inválida ou incompleta.')
}

function timestamp(value: unknown) {
  if (value == null) return null
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) invalidResponse()
  return value
}

function transcript(data: unknown, key: string): Transcript {
  if (!data || typeof data !== 'object' || !('text' in data) || !('words' in data)) invalidResponse()
  const { text, words } = data
  if (typeof text !== 'string' || text.includes(key) || !Array.isArray(words)) invalidResponse()

  // Slice the original transcript so punctuation, spacing and mixed-language
  // expressions survive even when the timing tokens omit separators.
  const segments: Segment[] = []
  let current: Segment | undefined
  let from = 0
  let cursor = 0
  const spoken = /[\p{L}\p{N}]/u
  let hasEvent = false
  for (const word of words) {
    if (typeof word?.text !== 'string') invalidResponse()
    if (word.type === 'audio_event') {
      hasEvent = true
      continue
    }
    if (word.type === 'spacing') continue
    if (word.type !== 'word') invalidResponse()
    const token = word.text.trim()
    if (!spoken.test(token)) continue
    const index = text.indexOf(token, cursor)
    if (index < 0 || spoken.test(text.slice(cursor, index))) invalidResponse()

    const start = timestamp(word.start)
    const end = timestamp(word.end)
    if (start !== null && end !== null && end < start) invalidResponse()
    const speaker =
      typeof word.speaker_id === 'string' && /^speaker_\d+$/.test(word.speaker_id)
        ? word.speaker_id
        : 'unknown'

    if (current) {
      const pause = start !== null && current.end !== null && start - current.end >= 2
      const duration = start !== null && current.start !== null ? start - current.start : 0
      const length = index - from
      const atSentence =
        (duration >= 20 || length >= 250) && /[.!?…][”’"')]*\s*$/u.test(text.slice(from, index))
      if (speaker !== current.speaker || pause || duration >= 45 || length >= 600 || atSentence) {
        // Keep closing punctuation on the previous turn and opening quotes on the next.
        const gap = text.slice(cursor, index)
        const boundary = cursor + (gap.match(/^[.,;:!?…%”’")\]]*/u)?.[0].length ?? 0)
        current.text = text.slice(from, boundary).trim()
        from = boundary
        current = undefined
      }
    }
    if (!current) {
      current = { speaker, start, end, text: '' }
      segments.push(current)
    }
    if (current.start !== null && end !== null && end < current.start) invalidResponse()
    current.end = end
    cursor = index + token.length
  }
  if (!current) {
    if (!hasEvent && spoken.test(text)) invalidResponse()
    throw new ScribeError(422, 'O Scribe não identificou fala na gravação.')
  }
  if (spoken.test(text.slice(cursor))) invalidResponse()
  current.text = text.slice(from).trim()
  return { text, segments }
}

function providerError(status: number) {
  switch (status) {
    case 401:
    case 403:
      return new ScribeError(status, 'A ElevenLabs recusou a chave ou o acesso à transcrição.')
    case 402:
      return new ScribeError(status, 'A ElevenLabs informou saldo insuficiente para a transcrição.')
    case 413:
      return new ScribeError(status, 'O arquivo ultrapassa o limite de tamanho da ElevenLabs.')
    case 400:
    case 415:
    case 422:
      return new ScribeError(status, 'A ElevenLabs recusou a solicitação. Confira o áudio e os termos.')
    case 429:
      return new ScribeError(status, 'Limite de solicitações da ElevenLabs atingido. Tente mais tarde.')
    default:
      return new ScribeError(502, 'A ElevenLabs não conseguiu concluir a transcrição.')
  }
}

export async function transcribeScribe(input: ScribeInput, fetcher: typeof fetch = fetch): Promise<Transcript> {
  const { audio, filename, terms, signal } = input
  const key = input.apiKey.trim()
  if (!key) throw new ScribeError(503, 'Configure a chave da ElevenLabs no servidor.')
  if (!audio.size) throw new ScribeError(422, 'A gravação está vazia.')
  if (
    terms.length > 1000 ||
    terms.some((term) =>
      !term.trim() || term.length > 50 || term.trim().split(/\s+/u).length > 5 || /[<>{}\[\]\\]/u.test(term),
    )
  )
    throw new ScribeError(400, 'Confira o tamanho e os caracteres dos termos de transcrição.')

  const body = new FormData()
  body.append('model_id', 'scribe_v3')
  body.append('language_code', 'pt')
  body.append('secondary_language_codes', 'en')
  body.append('numbers_format', 'digits')
  body.append('diarize', 'true')
  body.append('timestamps_granularity', 'word')
  body.append('tag_audio_events', 'false')
  for (const term of terms) body.append('keyterms', term.trim())
  body.append('file', audio, filename)

  try {
    signal.throwIfAborted()
    const response = await fetcher('https://api.elevenlabs.io/v1/speech-to-text', {
      method: 'POST',
      headers: { 'xi-api-key': key },
      redirect: 'error',
      signal,
      body,
    })
    if (!response.ok) {
      await response.body?.cancel()
      throw providerError(response.status)
    }
    const data: unknown = await response.json()
    signal.throwIfAborted()
    return transcript(data, key)
  } catch (error) {
    if (signal.aborted) {
      if (signal.reason?.name === 'TimeoutError')
        throw new ScribeError(504, 'A transcrição excedeu o tempo limite.')
      throw new ScribeError(499, 'A transcrição foi cancelada.')
    }
    if (error instanceof ScribeError) throw error
    if (error instanceof SyntaxError) invalidResponse()
    throw new ScribeError(502, 'Não foi possível conectar à ElevenLabs ou receber a transcrição.')
  }
}
