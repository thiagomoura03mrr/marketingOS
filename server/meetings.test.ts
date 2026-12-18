import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { mkdtemp, readFile, readdir, rm, stat } from 'node:fs/promises'
import { createServer, request, type IncomingMessage, type Server } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defaultTerms, maxAudioBytes, type MeetingSummary } from '../src/meetings/types.ts'
import { createMeetingsApi } from './meetings.ts'

const localKey = 'fake-local-key-for-meetings'
const envKey = 'fake-environment-key-for-meetings'
const audio = Buffer.alloc(150_000, Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0, 0xff, 0x7e]))
const title = 'Reunião de Mídia • 12/10'
const result = {
  text: 'Conversão? 5%!',
  words: [
    { type: 'word', text: 'Conversão?', speaker_id: 'speaker_0', start: 0, end: 0.9 },
    { type: 'spacing', text: ' ' },
    { type: 'word', text: '5%!', speaker_id: 'speaker_1', start: 1.2, end: 2 },
  ],
}

describe('API local de reuniões', () => {
  let root: string
  let folder: string
  let origin: string
  let key: string
  let api: ReturnType<typeof createMeetingsApi>
  let server: Server
  const fetcher = vi.fn<typeof fetch>()

  beforeEach(async () => {
    key = ''
    fetcher.mockReset().mockImplementation(async () => Response.json(result))
    root = await mkdtemp(join(tmpdir(), 'marketingos-meetings-test-'))
    folder = join(root, 'store')
    // Only this test's upload folders will appear next to its persistent store.
    vi.stubEnv('TMPDIR', root)
    api = createMeetingsApi(folder, () => key, fetcher)
    server = createServer((req, res) => void api.handle(req, res, origin))
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
    const address = server.address()
    if (!address || typeof address === 'string') throw Error('Servidor local indisponível')
    origin = 'http://127.0.0.1:' + address.port
  })

  afterEach(async () => {
    if (server?.listening) {
      const closed = once(server, 'close')
      server.close()
      server.closeAllConnections()
      await closed
    }
    api?.close()
    vi.unstubAllEnvs()
    if (root) await rm(root, { recursive: true, force: true })
  })

  function restart(summaryEnv?: () => NodeJS.ProcessEnv) {
    api.close()
    api = createMeetingsApi(folder, () => key, fetcher, summaryEnv)
  }

  async function call(
    path = '',
    method = 'GET',
    data?: unknown,
    extra: Record<string, string | undefined> = {},
    signal?: AbortSignal,
  ) {
    const bytes = Buffer.isBuffer(data)
    const headers: Record<string, string | undefined> = {
      origin,
      'x-marketingos': '1',
      'content-type': bytes ? 'application/octet-stream' : 'application/json',
      ...extra,
    }
    for (const name in headers) if (headers[name] === undefined) delete headers[name]
    const req = request(origin + '/api/meetings' + path, { method, headers, signal })
    const response = once(req, 'response')
    req.end(bytes ? data : JSON.stringify(data))
    const res: IncomingMessage = (await response)[0]
    res.setEncoding('utf8')
    let raw = ''
    for await (const chunk of res) raw += chunk
    expect(raw).not.toContain(localKey)
    expect(raw).not.toContain(envKey)
    expect(res.headers['cache-control']).toBe('no-store')
    expect(res.headers['cross-origin-resource-policy']).toBe('same-origin')
    return { status: res.statusCode as number, body: JSON.parse(raw) as unknown }
  }

  function upload(id: string, extra: Record<string, string> = {}, signal?: AbortSignal, body = audio) {
    return call('/transcribe', 'POST', body, {
      'x-meeting-id': id,
      'x-meeting-title': encodeURIComponent(title),
      'x-audio-format': 'webm',
      ...extra,
    }, signal)
  }

  it('restringe leitura e alterações à origem local e ao cliente do MarketingOS', async () => {
    for (const headers of [
      { 'x-marketingos': undefined }, { origin: 'https://example.invalid' },
      { host: 'example.invalid' }, { 'sec-fetch-site': 'cross-site' },
    ]) {
      expect((await call('/settings', 'GET', undefined, headers)).status).toBe(403)
      expect((await call('/key', 'PUT', { key: localKey }, headers)).status).toBe(403)
    }
    expect((await call('/key', 'PUT', { key: localKey }, { origin: undefined })).status).toBe(403)
    expect((await call('/settings', 'GET', undefined, { origin: undefined })).body)
      .toEqual({ credential: 'missing', terms: defaultTerms })
    expect(fetcher).not.toHaveBeenCalled()
  })

  it('grava a chave com acesso privado, prioriza o ambiente e permite remover a chave local', async () => {
    expect((await call('/key', 'PUT', { key: 'curta' })).status).toBe(400)
    expect((await call('/key', 'PUT', { key: localKey })).body).toMatchObject({ credential: 'local' })
    const path = join(folder, 'elevenlabs.key')
    expect((await stat(path)).mode & 0o777).toBe(0o600)
    expect(await readFile(path, 'utf8')).toBe(localKey)
    restart()
    expect((await call('/settings')).body).toMatchObject({ credential: 'local' })
    key = envKey
    expect((await call('/settings')).body).toMatchObject({ credential: 'env' })
    expect((await call('/key', 'PUT', { key: localKey })).status).toBe(409)
    expect((await call('/key', 'DELETE')).status).toBe(409)
    expect((await upload(randomUUID())).status).toBe(201)
    expect(fetcher.mock.calls[0][1]?.headers).toMatchObject({ 'xi-api-key': envKey })
    key = ''
    expect((await call('/key', 'DELETE')).body).toMatchObject({ credential: 'missing' })
    expect(await readdir(folder)).toEqual(['meetings.sqlite'])
    const db = await readFile(join(folder, 'meetings.sqlite'))
    expect(db.includes(localKey) || db.includes(envKey)).toBe(false)
  })

  it('normaliza e persiste o glossário, preservando a última edição em caso de erro', async () => {
    const terms = ['  Murano   Joias ', 'roas', 'ROAS', '', 'Conversão']
    const saved = { credential: 'missing', terms: ['Murano Joias', 'ROAS', 'Conversão'] }
    expect((await call('/terms', 'PUT', { terms })).body).toEqual(saved)
    for (const invalid of [[1], ['[x]'], ['um dois três quatro cinco seis'], ['x'.repeat(51)],
      Array.from({ length: 1001 }, (_, i) => String(i))]) {
      expect((await call('/terms', 'PUT', { terms: invalid })).status).toBe(400)
    }
    restart()
    expect((await call('/settings')).body).toEqual(saved)
    expect((await call('/terms', 'PUT', { terms: [] })).body).toMatchObject({ terms: [] })
    expect(fetcher).not.toHaveBeenCalled()
  })

  it('envia os bytes originais uma vez, permite busca e edição de nomes e exclui o registro', async () => {
    const id = randomUUID()
    const terms = ['Murano Joias', 'CPA']
    await call('/key', 'PUT', { key: localKey })
    await call('/terms', 'PUT', { terms })
    let multipart: FormData | undefined
    fetcher.mockImplementationOnce(async (url, options) => {
      multipart = await new Request(url, options).formData()
      return Response.json(result)
    })
    const created = await upload(id)
    expect(created).toMatchObject({
      status: 201,
      body: { id, title, text: result.text, segments: [
        { speaker: 'speaker_0', text: 'Conversão?', start: 0, end: 0.9 },
        { speaker: 'speaker_1', text: '5%!', start: 1.2, end: 2 },
      ] },
    })
    expect(fetcher.mock.calls[0][1]?.headers).toMatchObject({ 'xi-api-key': localKey })
    expect(multipart?.getAll('keyterms')).toEqual(terms)
    expect(multipart?.get('model_id')).toBe('scribe_v3')
    const file = multipart?.get('file') as File
    expect(file.name).toBe('audio.webm')
    expect(file.type).toBe('audio/webm')
    expect(audio.equals(Buffer.from(await file.arrayBuffer()))).toBe(true)
    expect(await readdir(root)).toEqual(['store'])
    const path = '/' + id
    const speaker = 'speaker_0'
    expect((await call(path, 'PATCH', { speaker: 'speaker_5', name: 'Ana' })).status).toBe(400)
    expect((await call(path, 'PATCH', { speaker, name: 'Ana\nB' })).status).toBe(400)
    expect((await call(path, 'PATCH', { speaker, name: ' Ana ' })).body).toEqual({ [speaker]: 'Ana' })
    restart()
    const saved = await call(path)
    expect(saved.body).toMatchObject({ id, title, text: result.text, speakerNames: { [speaker]: 'Ana' } })
    expect(await upload(id)).toEqual(saved)
    expect(fetcher).toHaveBeenCalledTimes(1)
    for (const q of ['conversao', 'MIDIA']) {
      expect((await call('?q=' + q)).body).toEqual([{ id, title, createdAt: expect.any(String) }])
    }
    expect((await call('?q=semresultado')).body).toEqual([])
    expect((await call(path, 'PATCH', { speaker, name: '' })).body).toEqual({})
    expect((await call(path, 'DELETE')).body).toEqual({ deleted: true })
    restart()
    expect((await call(path)).status).toBe(404)
    expect((await call()).body).toEqual([])
    expect(await readdir(root)).toEqual(['store'])
  })

  it('recusa envios inválidos antes de consultar a ElevenLabs e remove arquivos vazios', async () => {
    const id = randomUUID()
    expect((await upload(id)).status).toBe(503)
    key = envKey
    expect((await upload('invalid-id')).status).toBe(400)
    expect((await upload(id, { 'x-meeting-title': '%ZZ' })).status).toBe(400)
    expect((await upload(id, { 'x-audio-format': '__proto__' })).status).toBe(400)
    expect((await upload(id, { 'x-audio-format': 'txt' })).status).toBe(400)
    expect((await upload(id, {}, undefined, Buffer.from('documento renomeado'))).status).toBe(400)
    expect((await upload(id, {}, undefined, Buffer.alloc(0))).status).toBe(400)
    expect((await upload(id, { 'content-length': String(maxAudioBytes + 1) }, undefined, Buffer.alloc(1))).status)
      .toBe(413)
    expect(fetcher).not.toHaveBeenCalled()
    expect(await readdir(root)).toEqual(['store'])
  })

  it('descarta áudio após falha da API e só persiste a nova tentativa bem-sucedida', async () => {
    const id = randomUUID()
    key = envKey
    fetcher.mockResolvedValueOnce(new Response(envKey, { status: 429 }))
    expect((await upload(id)).status).toBe(429)
    expect(await readdir(root)).toEqual(['store'])
    expect((await call()).body).toEqual([])
    expect((await upload(id)).status).toBe(201)
    expect(fetcher).toHaveBeenCalledTimes(2)
  })

  it('recusa uma segunda chamada concorrente e apaga o áudio se o cliente desconectar', async () => {
    key = envKey
    const controller = new AbortController()
    let aborted = false
    fetcher.mockImplementationOnce((_url, options) => new Promise((_resolve, reject) => {
      options?.signal?.addEventListener('abort', () => {
        aborted = true
        reject(new Error('cancelado'))
      }, { once: true })
    }))
    const first = upload(randomUUID(), {}, controller.signal)
    const canceled = expect(first).rejects.toMatchObject({ name: 'AbortError' })
    try {
      await vi.waitFor(() => expect(fetcher).toHaveBeenCalledTimes(1))
      expect(await readdir(root)).toHaveLength(2)
      expect((await upload(randomUUID())).status).toBe(409)
      expect(fetcher).toHaveBeenCalledTimes(1)
    } finally {
      controller.abort()
      await canceled
    }
    await vi.waitFor(async () => {
      expect(aborted).toBe(true)
      expect(await readdir(root)).toEqual(['store'])
    })
    expect((await call()).body).toEqual([])
    expect((await upload(randomUUID())).status).toBe(201)
  })

  describe('resumo e tarefas de uma transcrição', () => {
    const env = {
      OPENROUTER_API_KEY: 'fake-openrouter-key-for-summaries',
      STUDIO_AI_PROVIDER: 'openrouter',
      STUDIO_AI_MODEL: 'openai/gpt-5-mini',
      STUDIO_AI_TIMEOUT_MS: '5000',
      STUDIO_AI_BUDGET_USD: '0.10',
      STUDIO_AI_INPUT_USD_PER_MILLION: '0.25',
      STUDIO_AI_OUTPUT_USD_PER_MILLION: '2.00',
    }
    const speeches = [
      'A conversão do checkout chegou a 5%.',
      'Decidimos manter a campanha de CRM.',
      'Vou revisar o checkout até 23/12/2026.',
      'Precisamos comparar o CPA dos anúncios.',
    ]
    const notes = {
      summary: [{ text: speeches[0], segment: 0 }],
      decisions: [{ text: speeches[1], segment: 1 }],
      actionItems: [
        { text: 'Revisar o checkout.', segment: 2, ownerId: 'speaker_0', due: '2026-12-23' },
        { text: 'Comparar o CPA dos anúncios.', segment: 3, ownerId: null, due: null },
      ],
    }
    function completion(content = notes) {
      return Response.json({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(content) } }] })
    }

    const id = randomUUID()
    const path = '/' + id
    const summaryPath = path + '/summary'
    beforeEach(async () => {
      key = envKey
      restart(() => env)
      fetcher.mockResolvedValueOnce(Response.json({
        text: speeches.join(' '),
        words: speeches.map((text, i) => ({
          type: 'word', text, speaker_id: 'speaker_' + (i % 2), start: i * 5, end: i * 5 + 4,
        })),
      }))
      expect((await upload(id)).status).toBe(201)
      fetcher.mockClear()
    })

    async function generate() {
      fetcher.mockResolvedValueOnce(completion())
      const created = await call(summaryPath, 'POST')
      expect(created.status).toBe(200)
      return created.body as MeetingSummary
    }

    it('gera sob demanda, persiste a conclusão da tarefa e exclui o resumo junto com a reunião', async () => {
      await call(path, 'PATCH', { speaker: 'speaker_0', name: 'Nome privado' })
      const original = await call(path)
      expect(original.body).not.toHaveProperty('summary')
      expect(fetcher).not.toHaveBeenCalled()
      const summary = await generate()
      expect(summary).toMatchObject({
        model: env.STUDIO_AI_MODEL,
        generatedAt: expect.any(String),
        summary: notes.summary,
        decisions: notes.decisions,
        actionItems: [
          { ...notes.actionItems[0], id: expect.any(String), done: false },
          { text: notes.actionItems[1].text, segment: 3, id: expect.any(String), done: false },
        ],
      })
      const [first, second] = summary.actionItems
      expect(first.id).not.toBe(second.id)
      const [url, options] = fetcher.mock.calls[0]
      expect(url).toBe('https://openrouter.ai/api/v1/chat/completions')
      expect(new Headers(options?.headers).get('authorization')).toBe('Bearer ' + env.OPENROUTER_API_KEY)
      expect(options?.body).not.toContain('Nome privado')
      expect(options?.body).not.toContain(envKey)
      const completed = { ...summary, actionItems: [{ ...first, done: true }, second] }
      expect(await call(summaryPath, 'PATCH', { actionId: first.id, done: true }))
        .toEqual({ status: 200, body: completed })
      restart()
      expect((await call(path)).body).toEqual({ ...(original.body as object), summary: completed })
      expect((await call(summaryPath, 'PATCH', { actionId: first.id, done: false })).body).toEqual(summary)
      expect((await call(path, 'DELETE')).status).toBe(200)
      restart(() => env)
      expect((await call(path)).status).toBe(404)
      expect((await call(summaryPath, 'POST')).status).toBe(404)
      expect(fetcher).toHaveBeenCalledTimes(1)
      // Reuse the UUID to detect an orphaned summary even if reads require the meeting to exist.
      expect((await upload(id)).status).toBe(201)
      expect((await call(path)).body).not.toHaveProperty('summary')
    })

    it('barra chamadas sem autorização local ou sem OpenRouter antes de enviar a transcrição', async () => {
      expect((await call(summaryPath, 'POST', undefined, { origin: undefined })).status).toBe(403)
      expect((await call(summaryPath, 'PATCH', {}, { 'x-marketingos': undefined })).status).toBe(403)
      restart(() => ({}))
      expect((await call(summaryPath, 'POST')).status).toBe(503)
      expect((await call(path)).body).not.toHaveProperty('summary')
      expect(fetcher).not.toHaveBeenCalled()
    })

    it('recusa alterações inválidas e ações de outro tipo sem modificar o resumo ou cobrar nova geração', async () => {
      const summary = await generate()
      const actionId = summary.actionItems[0].id
      for (const data of [{ actionId }, { done: true }, { actionId, done: 'false' }, { actionId: 1, done: true }]) {
        expect((await call(summaryPath, 'PATCH', data)).status).toBe(400)
      }
      for (const other of [randomUUID(), summary.decisions[0].id]) {
        expect((await call(summaryPath, 'PATCH', { actionId: other, done: true })).status).toBe(404)
      }
      expect((await call(path)).body).toMatchObject({ summary })
      expect(fetcher).toHaveBeenCalledTimes(1)
    })

    it('preserva o resumo e as tarefas concluídas quando o provedor falha ou cita fala inexistente', async () => {
      const summary = await generate()
      const actionId = summary.actionItems[0].id
      const saved = await call(summaryPath, 'PATCH', { actionId, done: true })
      expect(saved.status).toBe(200)
      fetcher.mockResolvedValueOnce(new Response(env.OPENROUTER_API_KEY, { status: 429 }))
      const limited = await call(summaryPath, 'POST')
      expect(limited.status).toBe(429)
      expect(JSON.stringify(limited.body)).not.toContain(env.OPENROUTER_API_KEY)
      fetcher.mockResolvedValueOnce(completion({ ...notes, summary: [{ text: speeches[0], segment: 4 }] }))
      expect((await call(summaryPath, 'POST')).status).toBe(502)
      restart()
      expect((await call(path)).body).toMatchObject({ text: speeches.join(' '), summary: saved.body })
    })

    it('ao refazer o resumo, mantém a conclusão apenas da mesma tarefa mesmo se a ordem mudar', async () => {
      const previous = await generate()
      for (const action of previous.actionItems) {
        expect((await call(summaryPath, 'PATCH', { actionId: action.id, done: true })).status).toBe(200)
      }
      const [unchanged, changed] = notes.actionItems
      fetcher.mockResolvedValueOnce(completion({
        ...notes, actionItems: [{ ...changed, text: 'Comparar o CPA.' }, unchanged],
      }))
      const refreshed = await call(summaryPath, 'POST')
      expect(refreshed).toMatchObject({
        status: 200,
        body: { actionItems: [{ text: 'Comparar o CPA.', done: false }, { ...unchanged, done: true }] },
      })
      restart()
      expect((await call(path)).body).toMatchObject({ summary: refreshed.body })
    })

    it('recusa geração duplicada e edição durante o processamento e mantém a versão anterior legível', async () => {
      const summary = await generate()
      let finish!: (response: Response) => void
      fetcher.mockReturnValueOnce(new Promise((resolve) => { finish = resolve }))
      const generating = call(summaryPath, 'POST')
      try {
        await vi.waitFor(() => expect(fetcher).toHaveBeenCalledTimes(2))
        expect((await call(summaryPath, 'POST')).status).toBe(409)
        const actionId = summary.actionItems[0].id
        expect((await call(summaryPath, 'PATCH', { actionId, done: true })).status).toBe(409)
        expect((await call(path)).body).toMatchObject({ summary })
        expect(fetcher).toHaveBeenCalledTimes(2)
      } finally {
        finish(completion())
        expect((await generating).status).toBe(200)
      }
    })
  })
})
