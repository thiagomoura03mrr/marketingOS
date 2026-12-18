import { EventEmitter } from 'node:events'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { Readable } from 'node:stream'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createNotionApi } from './api.ts'
import { createAsk } from './ask.ts'
import { Storage } from './storage.ts'

const env = {
  OPENROUTER_API_KEY: 'fake-private-key',
  STUDIO_AI_PROVIDER: 'openrouter',
  STUDIO_AI_MODEL: 'openai/gpt-5-mini',
  STUDIO_AI_TIMEOUT_MS: '2000',
  STUDIO_AI_BUDGET_USD: '0.10',
  STUDIO_AI_INPUT_USD_PER_MILLION: '0.25',
  STUDIO_AI_OUTPUT_USD_PER_MILLION: '2.00',
  STUDIO_AI_REASONING_EFFORT: 'low',
}
const origin = 'http://127.0.0.1:5274'
const documentId = 'a'.repeat(32)
const query = { question: 'Qual o limite de anúncios por conjunto?', documentId, useAI: true }
const allDocuments = { question: query.question, useAI: true }
const claim = { text: 'O limite é de cinco anúncios por conjunto.', sourceIds: ['E1'] }
const quote = 'Limite de cinco anúncios por conjunto.'
const exception = { text: 'O limite em testes ainda está em revisão.', sourceIds: ['E3'] }
const insight = {
  summary: 'Até cinco anúncios por conjunto.',
  relevance: 'Um sexto anúncio ultrapassa o limite.',
  sourceIds: ['E1'],
}
const synthesis = {
  text: 'A revisão dos testes ainda não autoriza uma exceção ao limite geral.',
  sourceIds: ['E1', 'E3'],
}
const signal = new AbortController().signal

function request(input: unknown = query) {
  return Object.assign(Readable.from([Buffer.from(JSON.stringify(input))]), {
    url: '/api/notion/ask',
    method: 'POST',
    headers: { origin, host: new URL(origin).host, 'x-marketingos': '1', 'content-type': 'application/json' },
  }) as unknown as IncomingMessage
}

function completion(claims: unknown[], notes: Record<string, unknown> = {}) {
  const message = { content: JSON.stringify({ claims, ...notes }), reasoning: 'Never display this' }
  return Response.json({ choices: [{ finish_reason: 'stop', message }] })
}

async function addExcerpts(db: Storage) {
  const page = db.document(documentId)!
  // Two excerpts from the first document, one from a different document with the same title.
  await db.apply(
    [
      { ...page, markdown: page.markdown + '\n\nRevise o limite de anúncios por conjunto toda semana.' },
      { ...page, id: 'b'.repeat(32), markdown: 'Limite de anúncios por conjunto em testes sob revisão.' },
    ],
    () => {},
  )
}

describe('Respostas fundamentadas no Notion', () => {
  let db: Storage
  beforeEach(async () => {
    db = new Storage()
    await db.apply(
      [
        {
          id: documentId,
          title: 'M02',
          url: 'https://example.com/private',
          area: ['Marketing'],
          fronts: [],
          status: 'Aprovado',
          layer: 'Metodologia',
          tags: [],
          owners: ['Owner'],
          verification: '',
          lastEdited: '2026-12-12T00:00:00Z',
          markdown: '## Regras\n\n' + quote,
          warnings: ['Confira o status.'],
        },
      ],
      () => {},
    )
  })
  afterEach(() => db.db.close())

  it('informa o tipo e o sentido de relações por IDs dos trechos e descarta uma resposta se elas mudarem', async () => {
    const page = db.document(documentId)!
    const support = {
      ...page,
      layer: 'Rotina',
      title: 'R02 Agenda',
      markdown: 'Conferir os anúncios.',
      id: 'b'.repeat(32),
      fields: { internalProperty: [{ id: page.id, name: 'Rótulo privado' }] },
    }
    const save = (name: string) =>
      db.apply([page, support], () => {}, undefined, {
        views: [],
        properties: [{ id: 'internalProperty', type: 'relation', name }],
      })
    await save('Depende de')
    const fetcher = vi.fn<typeof fetch>()
    const answer = { text: 'A rotina R02 depende da M02.', sourceIds: ['E1', 'E2'] }
    fetcher.mockResolvedValueOnce(completion([answer])).mockImplementationOnce(async () => {
      await save('Substitui')
      return completion([answer])
    })
    const ask = createAsk(db, () => env, fetcher)
    const input = { question: 'Quais materiais dependem da M02?', useAI: true }
    expect((await ask.post(request(input), signal))?.claims).toEqual([answer])
    const body = String(fetcher.mock.calls[0][1]?.body)
    expect(body).not.toMatch(/internalProperty|Rótulo privado|a{32}|b{32}|Owner/)
    const [instructions, data] = JSON.parse(body).messages
    expect(instructions.content).toContain('não implicam dependência')
    expect(JSON.parse(data.content).sources).toMatchObject([
      { id: 'E1', title: page.title },
      { id: 'E2', links: [{ to: 'E1', origin: 'relation', type: 'Depende de' }] },
    ])
    expect(await ask.post(request(input), signal)).toMatchObject({
      claims: [],
      evidence: [],
      model: null,
      notice: expect.stringMatching(/mudaram/),
    })
  })

  it('não envia conteúdo de POP legado à IA mesmo quando o usuário informa o id', async () => {
    db.db.prepare("UPDATE versions SET meta=json_set(meta, '$.layer', 'POP') WHERE id=?").run(documentId)
    const fetcher = vi.fn<typeof fetch>()
    const ask = createAsk(db, () => env, fetcher)
    for (const input of [query, { question: query.question, useAI: true }]) {
      const answer = await ask.post(request(input), signal)
      expect(answer).toMatchObject({ model: null, claims: [], evidence: [] })
    }
    expect(fetcher).not.toHaveBeenCalled()
  })

  it('não usa a rede sem escolha explícita e trecho local', async () => {
    const fetcher = vi.fn<typeof fetch>()
    const ask = createAsk(db, () => env, fetcher)
    const answer = await ask.post(request({ ...query, useAI: false }), signal)
    expect(answer).toMatchObject({ model: null, claims: [], evidence: [{ quote, version: 1 }] })
    const missing = await ask.post(request({ ...query, documentId: 'b'.repeat(32) }), signal)
    expect(missing).toMatchObject({ model: null, claims: [], evidence: [] })
    for (const input of [
      { useAI: 'true' },
      { question: ' ' },
      { question: 'a'.repeat(1601) },
      { documentId: 'POP-02' },
      { extra: 'x'.repeat(12500) },
    ])
      expect(await ask.post(request({ ...query, ...input }), signal)).toBeNull()
    expect(fetcher).not.toHaveBeenCalled()
  })

  it('limita os dados e preços enviados e vincula cada afirmação aos IDs locais', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(completion([{ ...claim, quote: 'Inventado' }]))
    const ask = createAsk(db, () => env, fetcher)
    expect(ask.model()).toBe(env.STUDIO_AI_MODEL)
    const result = await ask.post(request(), signal)
    expect(result).toMatchObject({ model: env.STUDIO_AI_MODEL, evidence: [{ id: 'E1', quote }] })
    expect(result?.claims).toEqual([claim])
    expect(JSON.stringify(result)).not.toMatch(/Never display|Inventado|fake-private-key/)
    const [url, options] = fetcher.mock.calls[0]
    expect(url).toBe('https://openrouter.ai/api/v1/chat/completions')
    expect(new Headers(options!.headers).get('authorization')).toBe('Bearer ' + env.OPENROUTER_API_KEY)
    expect(options!.redirect).toBe('error')
    const body = String(options!.body)
    expect(body).not.toMatch(/Owner|https:|fake-private-key|a{32}/)
    expect(body).toContain(quote)
    expect(body).toContain('Confira o status.')
    const [instructions, input] = JSON.parse(body).messages
    expect(JSON.parse(input.content).sources[0].group).toBe('M02')
    expect(instructions.content).toContain('aprovados no Notion')
    expect(JSON.parse(body)).toMatchObject({
      model: env.STUDIO_AI_MODEL,
      max_tokens: 2400,
      provider: {
        data_collection: 'deny',
        require_parameters: true,
        max_price: { prompt: 0.25, completion: 2, request: 0 },
      },
      reasoning: { effort: 'low', exclude: true },
      response_format: { type: 'json_schema', json_schema: { strict: true } },
    })
  })

  it('agrupa trechos por documento e entrega resumos e síntese em uma única consulta', async () => {
    await addExcerpts(db)
    const notes = [
      { ...insight, sourceIds: ['E1', 'E2'] },
      { summary: 'Limite em revisão.', relevance: 'Os testes ainda não têm uma exceção.', sourceIds: ['E3'] },
    ]
    const claims = [{ ...claim, sourceIds: ['E1', 'E2'] }, exception]
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(
      completion(claims, {
        insights: notes.map((note) => ({ ...note, reasoning: 'Privado' })),
        synthesis: { ...synthesis, reasoning: 'Privado' },
      }),
    )
    const result = await createAsk(db, () => env, fetcher).post(request(allDocuments), signal)
    expect(result?.claims).toEqual(claims)
    expect(result?.insights).toEqual(notes)
    expect(result?.synthesis).toEqual(synthesis)
    expect(JSON.stringify(result)).not.toMatch(/Privado|Never display/)
    expect(fetcher).toHaveBeenCalledOnce()
    const body = String(fetcher.mock.calls[0][1]!.body)
    expect(body).not.toMatch(/a{32}|b{32}/)
    const sent = JSON.parse(body)
    expect(JSON.parse(sent.messages[1].content).sources).toMatchObject([
      { id: 'E1', group: 'Material 1' },
      { id: 'E2', group: 'Material 1' },
      { id: 'E3', group: 'Material 2' },
    ])
    expect(sent.response_format.json_schema.schema.required).toEqual(['claims', 'insights', 'synthesis'])
  })

  it('mantém uma ficha por documento e separa fontes apenas consultadas das citações', async () => {
    await addExcerpts(db)
    const unused = {
      summary: 'Limite em revisão.',
      relevance: 'Aplica-se apenas aos testes.',
      sourceIds: ['E3'],
    }
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(
      completion([claim], {
        insights: [
          { ...insight, sourceIds: ['E1', 'E3'] },
          { ...insight, sourceIds: ['E2'] },
          { ...insight, sourceIds: ['E99'] },
          insight,
          { ...insight, summary: 'Duplicado' },
          unused,
        ],
        synthesis,
      }),
    )
    const result = await createAsk(db, () => env, fetcher).post(request(allDocuments), signal)
    expect(result?.claims).toEqual([claim])
    expect(result?.insights).toEqual([insight, unused])
    expect(result?.synthesis).toBeUndefined()
  })

  it('ignora explicações inválidas sem descartar afirmações válidas nem refazer a consulta', async () => {
    await addExcerpts(db)
    const fetcher = vi.fn<typeof fetch>()
    const ask = createAsk(db, () => env, fetcher)
    const claims = [{ ...claim, sourceIds: ['E1', 'E2'] }, exception]
    const invalid = [
      null,
      { ...synthesis, sourceIds: ['E1', 'E2'] },
      { ...synthesis, sourceIds: ['E1', 'E99'] },
      { ...synthesis, text: '  ' + claim.text.toUpperCase() },
      { ...synthesis, text: 'x'.repeat(281) },
    ]
    for (const value of invalid) {
      fetcher.mockResolvedValueOnce(
        completion(claims, {
          insights: [
            null,
            { ...insight, summary: 'x'.repeat(181) },
            { ...insight, relevance: ' ' },
            { ...insight, relevance: insight.summary },
            { ...insight, sourceIds: [] },
          ],
          synthesis: value,
        }),
      )
      const result = await ask.post(request(allDocuments), signal)
      expect(result?.claims).toEqual(claims)
      expect(result?.model).toBe(env.STUDIO_AI_MODEL)
      expect(result?.insights).toBeUndefined()
      expect(result?.synthesis).toBeUndefined()
    }
    expect(fetcher).toHaveBeenCalledTimes(invalid.length)
  })

  it('descarta respostas com citações inválidas, erros, segredos ou saídas incompletas', async () => {
    const fetcher = vi.fn<typeof fetch>()
    const ask = createAsk(db, () => env, fetcher)
    for (const bad of [
      completion([claim, { ...claim, sourceIds: ['E99'] }]),
      completion([{ ...claim, sourceIds: [] }]),
      completion([{ ...claim, text: env.OPENROUTER_API_KEY }]),
      completion([]),
      Response.json({ choices: [{ finish_reason: 'length', message: { content: 'truncated' } }] }),
      new Response(env.OPENROUTER_API_KEY, { status: 401 }),
    ]) {
      fetcher.mockResolvedValueOnce(bad)
      const result = await ask.post(request(), signal)
      expect(result).toMatchObject({
        model: null,
        claims: [],
        evidence: [{ quote }],
        notice: expect.any(String),
      })
      expect(JSON.stringify(result)).not.toContain(env.OPENROUTER_API_KEY)
    }
  })

  it('impede chamadas acima do orçamento, sem configuração ou simultâneas', async () => {
    const fetcher = vi.fn<typeof fetch>()
    for (const config of [
      { ...env, OPENROUTER_API_KEY: '' },
      { ...env, STUDIO_AI_BUDGET_USD: '0.00001' },
    ]) {
      const result = await createAsk(db, () => config, fetcher).post(request(), signal)
      expect(result?.notice).toMatch(/configuração|custo/)
    }
    expect(fetcher).not.toHaveBeenCalled()
    const ask = createAsk(db, () => env, fetcher)
    let finish!: (response: Response) => void
    fetcher.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve
      }),
    )
    const first = ask.post(request(), signal)
    await vi.waitFor(() => expect(fetcher).toHaveBeenCalledOnce())
    const second = await ask.post(request(), signal)
    expect(second?.notice).toMatch(/em andamento/)
    finish(completion([claim]))
    expect((await first)?.claims).toEqual([claim])
    expect(fetcher).toHaveBeenCalledOnce()
  })

  it('interrompe a requisição no prazo configurado e libera a próxima pergunta', async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockImplementationOnce((_url, options) => {
        const controller = options!.signal!
        return new Promise((_, reject) => {
          controller.throwIfAborted()
          controller.addEventListener('abort', () => reject(controller.reason), { once: true })
        })
      })
      .mockResolvedValueOnce(completion([claim]))
    const ask = createAsk(db, () => ({ ...env, STUDIO_AI_TIMEOUT_MS: '10' }), fetcher)
    const result = await ask.post(request(), signal)
    expect(result?.notice).toMatch(/tempo limite/)
    expect(result?.evidence[0].quote).toBe(quote)
    expect((await ask.post(request(), signal))?.claims).toEqual([claim])
  })

  it('recusa origem ou cabeçalho inválido e não carrega a chave no servidor isolado', async () => {
    const fetcher = vi.fn<typeof fetch>()
    const api = createNotionApi(db, () => '', fetcher)
    function handle(method: string, headers: Record<string, string | undefined> = {}) {
      const req = request()
      req.method = method
      Object.assign(req.headers, headers)
      return new Promise((resolve) => {
        let status = 0
        const res = Object.assign(new EventEmitter(), {
          setHeader() {},
          writeHead(code: number) {
            status = code
          },
          end(body: string) {
            resolve({ status, body: JSON.parse(body) })
          },
        })
        api.handle(req, res as unknown as ServerResponse, origin)
      })
    }
    expect(await handle('POST', { origin: undefined })).toMatchObject({ status: 403 })
    expect(await handle('POST', { origin: 'https://example.org' })).toMatchObject({ status: 403 })
    expect(await handle('POST', { 'x-marketingos': undefined })).toMatchObject({ status: 403 })
    expect(await handle('GET')).toEqual({ status: 200, body: { model: null } })
    expect(await handle('POST')).toMatchObject({ status: 200, body: { model: null, evidence: [{ quote }] } })
    expect(fetcher).not.toHaveBeenCalled()
  })
})
