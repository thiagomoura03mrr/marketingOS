import { afterEach, describe, expect, it, vi } from 'vitest'
import { askAgent } from './agent-client'
import type { MaterialAnswer } from './answers'

const options = {
  question: 'Compare o CPA das contas',
  threadId: 'conversa',
  documentId: 'a'.repeat(32),
  previousRunId: 'anterior',
  signal: new AbortController().signal,
  onStep: vi.fn(),
}
const answer: MaterialAnswer = {
  model: 'teste',
  evidence: [
    {
      id: 'E1',
      docId: options.documentId,
      version: 1,
      title: 'Metas',
      heading: 'Referência',
      quote: 'Conta A Conta B CPA 10 20',
      warnings: [],
      hits: 1,
      total: 2,
      table: { columns: ['Conta A', 'Conta B'], rows: [{ id: 'r1', label: 'CPA', cells: ['10', '20'] }] },
    },
  ],
  claims: [{ text: 'Metas por conta', sourceIds: ['E1'] }],
  visual: { kind: 'comparison', sourceId: 'E1', rowIds: ['r1'], mode: 'chart' },
}
const headers = { 'Content-Type': 'text/event-stream; charset=utf-8' }
const frame = (event: unknown) => 'data: ' + JSON.stringify(event) + '\r\n\r\n'

function respond(makeStream: (start: string, end: string) => string, result: unknown = answer) {
  const fetcher = vi.fn(async (_url: string, init: RequestInit) => {
    const { runId, threadId } = JSON.parse(String(init.body))
    const stream = makeStream(
      frame({ type: 'RUN_STARTED', runId, threadId }),
      frame({ type: 'RUN_FINISHED', runId, threadId, result }),
    )
    return new Response(
      new ReadableStream({
        start(controller) {
          // One byte per read splits UTF-8 accents, JSON and CRLF boundaries.
          for (const byte of new TextEncoder().encode(stream)) controller.enqueue(Uint8Array.of(byte))
          controller.close()
        },
      }),
      { headers },
    )
  })
  vi.stubGlobal('fetch', fetcher)
  return fetcher
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

describe('cliente AG-UI do chat', () => {
  it('envia apenas a pergunta, conversa e escopo e usa o resultado terminal verificado', async () => {
    const stepName = 'Buscando evidências'
    const toolCallId = 'busca'
    const fetcher = respond(
      (start, end) =>
        ': ping\r\n\r\n' +
        start +
        [
          { type: 'STEP_STARTED', stepName },
          { type: 'TOOL_CALL_START', toolCallId, toolCallName: 'buscar' },
          { type: 'TOOL_CALL_ARGS', toolCallId, delta: '{}' },
          { type: 'TOOL_CALL_END', toolCallId },
          { type: 'TOOL_CALL_RESULT', toolCallId, messageId: 'f', content: 'Não exibir' },
          { type: 'STEP_FINISHED', stepName },
          { type: 'TEXT_MESSAGE_START', messageId: 'm' },
          { type: 'TEXT_MESSAGE_CONTENT', messageId: 'm', delta: 'Síntese' },
          { type: 'TEXT_MESSAGE_END', messageId: 'm' },
        ]
          .map(frame)
          .join('') +
        end,
    )
    const output = await askAgent(options)
    const [url, init] = fetcher.mock.calls[0]
    expect(url).toBe('/api/notion/agent')
    expect(init).toMatchObject({
      method: 'POST',
      mode: 'same-origin',
      headers: { 'X-MarketingOS': '1', 'Content-Type': 'application/json', Accept: 'text/event-stream' },
    })
    expect(JSON.parse(String(init.body))).toEqual({
      protocolVersion: '1.0',
      threadId: options.threadId,
      runId: output.runId,
      messages: [{ role: 'user', content: options.question, id: expect.any(String) }],
      forwardedProps: { useAI: true, documentId: options.documentId, previousRunId: options.previousRunId },
    })
    expect(output.answer).toEqual(answer)
    expect(options.onStep).toHaveBeenCalledExactlyOnceWith(stepName)
  })

  it('aceita fallback local sem mensagens intermediárias e quadros LF', async () => {
    const local = { evidence: [], claims: [], model: null, notice: 'Sem trechos.' }
    respond((start, end) => (start + end).replaceAll('\r\n', '\n'), local)
    expect((await askAgent(options)).answer).toEqual(local)
  })

  it.each([
    ['ausência de término', (s: string) => s],
    ['início ausente', (_s: string, e: string) => e],
    ['término duplicado', (s: string, e: string) => s + e + e],
    ['outra conversa', (s: string, e: string) => s + e.replace('conversa', 'outra')],
    ['outra execução', (s: string, e: string) => s.replace('"runId":"', '"runId":"x') + e],
    [
      'mensagem aberta',
      (s: string, e: string) => s + frame({ type: 'TEXT_MESSAGE_START', messageId: 'm' }) + e,
    ],
    [
      'ferramenta sem resultado',
      (s: string, e: string) =>
        s +
        frame({ type: 'TOOL_CALL_START', toolCallId: 'x', toolCallName: 'busca' }) +
        frame({ type: 'TOOL_CALL_END', toolCallId: 'x' }) +
        e,
    ],
    [
      'resultado avulso',
      (s: string, e: string) =>
        s + frame({ type: 'TOOL_CALL_RESULT', toolCallId: 'x', messageId: 'm', content: 'resultado' }) + e,
    ],
    ['resposta truncada', (s: string, e: string) => s + e.slice(0, -3)],
  ] as const)('rejeita fluxo inválido com %s', async (_, makeStream) => {
    respond(makeStream)
    await expect(askAgent(options)).rejects.toThrow(/incompleta/)
  })

  it.each([
    { ...answer, evidence: [] },
    { ...answer, visual: { ...answer.visual, rowIds: ['inexistente'] } },
    { ...answer, visual: { ...answer.visual, rowIds: ['r1', 'r1'] } },
    { ...answer, visual: { ...answer.visual, mode: 'html' } },
    { ...answer, visual: { kind: 'guide', title: 'Inválido', sourceIds: [], contextIds: [] } },
    { ...answer, evidence: [{ ...answer.evidence[0], docId: 'outro' }] },
  ])('recusa referências ausentes ou fora do documento selecionado', async (invalid) => {
    respond((start, end) => start + end, invalid)
    await expect(askAgent(options)).rejects.toThrow(/incompleta/)
  })

  it('não repassa detalhes internos de RUN_ERROR', async () => {
    respond((start) => start + frame({ type: 'RUN_ERROR', message: 'dados brutos' }))
    await expect(askAgent(options)).rejects.toThrow('O agente não conseguiu concluir a consulta.')
  })

  it('interrompe a leitura mesmo quando a conexão não envia mais eventos', async () => {
    const abort = new AbortController()
    const cancel = vi.fn()
    vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
      const { runId, threadId } = JSON.parse(String(init.body))
      const body = new ReadableStream({
        start(controller) {
          const frames =
            frame({ type: 'RUN_STARTED', runId, threadId }) +
            frame({ type: 'STEP_STARTED', stepName: 'Buscando' })
          controller.enqueue(new TextEncoder().encode(frames))
        },
        cancel,
      })
      return new Response(body, { headers })
    })
    await expect(
      askAgent({ ...options, signal: abort.signal, onStep: () => abort.abort() }),
    ).rejects.toMatchObject({ name: 'AbortError' })
    expect(cancel).toHaveBeenCalledOnce()
  })
})
