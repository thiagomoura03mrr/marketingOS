import type { MaterialAnswer } from './answers'

type AgentOptions = {
  question: string
  threadId: string
  documentId?: string
  previousRunId?: string
  signal: AbortSignal
  onStep: (step: string) => void
}

class AgentError extends Error {}

function check(valid: unknown): asserts valid {
  if (!valid) throw new AgentError('A resposta do agente está incompleta. Tente de novo.')
}

function nonempty(value: unknown): value is string {
  return typeof value === 'string' && !!value.trim()
}

function checkAnswer(answer: MaterialAnswer, documentId?: string) {
  check(Array.isArray(answer?.evidence) && Array.isArray(answer.claims))
  check(answer.model === null || nonempty(answer.model))
  check(answer.notice === undefined || nonempty(answer.notice))
  const ids = new Set<string>()
  for (const source of answer.evidence) {
    check(nonempty(source?.id) && !ids.has(source.id))
    check(nonempty(source.docId) && (!documentId || source.docId === documentId))
    check(
      Number.isInteger(source.version) &&
        source.version > 0 &&
        Array.isArray(source.warnings) &&
        source.warnings.every(nonempty),
    )
    check(nonempty(source.title) && nonempty(source.heading) && nonempty(source.quote))
    ids.add(source.id)
  }
  for (const claim of answer.claims) {
    check(nonempty(claim?.text) && Array.isArray(claim.sourceIds) && claim.sourceIds.length)
    check(claim.sourceIds.every((id) => ids.has(id)))
  }
  const view = answer.visual
  if (view !== undefined) check(answer.model && answer.claims.length)
  if (view?.kind === 'comparison') {
    const table = answer.evidence.find((source) => source.id === view.sourceId)?.table
    check(table && Array.isArray(table.columns) && Array.isArray(table.rows))
    check(
      table.columns.length &&
        table.columns.every(nonempty) &&
        new Set(table.columns).size === table.columns.length,
    )
    check(view.mode === 'chart' || view.mode === 'table')
    check(
      Array.isArray(view.rowIds) &&
        view.rowIds.length &&
        new Set(view.rowIds).size === view.rowIds.length &&
        view.rowIds.every(
          (id) =>
            nonempty(id) &&
            table.rows.some(
              (row) =>
                row.id === id &&
                nonempty(row.label) &&
                Array.isArray(row.cells) &&
                row.cells.length === table.columns.length &&
                row.cells.every(nonempty),
            ),
        ),
    )
  } else if (view !== undefined) {
    check(view.kind === 'guide' && Array.isArray(view.sourceIds) && Array.isArray(view.contextIds))
    check(
      nonempty(view.title) &&
        view.sourceIds.length &&
        (view.localSummary === undefined || typeof view.localSummary === 'boolean'),
    )
    const linked = [...view.sourceIds, ...view.contextIds]
    check(new Set(linked).size === linked.length && linked.every((id) => ids.has(id)))
    check(answer.claims.every((c) => c.sourceIds.every((id) => view.sourceIds.includes(id))))
  }
}

// Decode UTF-8 before splitting frames. A read may end mid-character or mid-CRLF.
async function* events(body: ReadableStream<Uint8Array>, signal: AbortSignal) {
  const decoder = new TextDecoder('utf-8', { fatal: true })
  const reader = body.getReader()
  const cancel = () => void reader.cancel().catch(() => {})
  signal.addEventListener('abort', cancel, { once: true })
  let buffer = ''
  try {
    while (true) {
      signal.throwIfAborted()
      const { value, done } = await reader.read()
      if (done) break
      const frames = (buffer + decoder.decode(value, { stream: true })).split(/\r?\n\r?\n/)
      buffer = frames.pop()!
      for (const frame of frames) {
        signal.throwIfAborted()
        const data = frame.split(/\r?\n/).filter((line) => line.startsWith('data:'))
        if (!data.length) continue
        const event = JSON.parse(data.map((line) => line.slice(5).trimStart()).join('\n'))
        check(nonempty(event?.type))
        yield event
      }
    }
    check(!(buffer + decoder.decode()).trim())
  } finally {
    signal.removeEventListener('abort', cancel)
    cancel()
  }
}

export async function askAgent(options: AgentOptions): Promise<{ runId: string; answer: MaterialAnswer }> {
  const { question, threadId, documentId, previousRunId, onStep } = options
  const runId = crypto.randomUUID()
  const signal = AbortSignal.any([options.signal, AbortSignal.timeout(70_000)])
  try {
    signal.throwIfAborted()
    const response = await fetch('/api/notion/agent', {
      method: 'POST',
      mode: 'same-origin',
      redirect: 'error',
      signal,
      headers: { 'X-MarketingOS': '1', 'Content-Type': 'application/json', Accept: 'text/event-stream' },
      body: JSON.stringify({
        protocolVersion: '1.0',
        threadId,
        runId,
        messages: [{ id: crypto.randomUUID(), role: 'user', content: question }],
        forwardedProps: { useAI: true, documentId, previousRunId },
      }),
    })
    if (response.status === 409) throw new AgentError('Já há uma consulta à IA em andamento.')
    check(response.ok && response.body)
    check(/^text\/event-stream(?:;|$)/i.test(response.headers.get('Content-Type') ?? ''))

    let started = false
    let answer: MaterialAnswer | undefined
    const steps = new Set<string>()
    const texts = new Set<string>()
    const tools = new Map<string, 'open' | 'closed' | 'done'>()
    for await (const e of events(response.body, signal)) {
      if (e.type === 'RUN_ERROR') throw new AgentError('O agente não conseguiu concluir a consulta.')
      check(!answer && (started || e.type === 'RUN_STARTED'))
      const { messageId, toolCallId, stepName } = e
      switch (e.type) {
        case 'RUN_STARTED':
          check(!started && e.threadId === threadId && e.runId === runId)
          started = true
          break
        case 'STEP_STARTED':
          check(nonempty(stepName) && !steps.has(stepName))
          steps.add(stepName)
          onStep(stepName)
          break
        case 'STEP_FINISHED':
          check(steps.delete(stepName))
          break
        case 'TOOL_CALL_START':
          check(nonempty(toolCallId) && nonempty(e.toolCallName) && !tools.has(toolCallId))
          tools.set(toolCallId, 'open')
          break
        case 'TOOL_CALL_ARGS':
          check(tools.get(toolCallId) === 'open' && typeof e.delta === 'string')
          break
        case 'TOOL_CALL_END':
          check(tools.get(toolCallId) === 'open')
          tools.set(toolCallId, 'closed')
          break
        case 'TOOL_CALL_RESULT':
          check(tools.get(toolCallId) === 'closed' && nonempty(messageId) && typeof e.content === 'string')
          tools.set(toolCallId, 'done')
          break
        case 'TEXT_MESSAGE_START':
          check(nonempty(messageId) && !texts.has(messageId))
          texts.add(messageId)
          break
        case 'TEXT_MESSAGE_CONTENT':
          check(texts.has(messageId) && typeof e.delta === 'string')
          break
        case 'TEXT_MESSAGE_END':
          check(texts.delete(messageId))
          break
        case 'RUN_FINISHED':
          // Only the terminal result contains the server-validated citations and visualization.
          check(!e.outcome || (e.outcome.type === 'success' && !e.outcome.pendingToolCallIds?.length))
          check(e.threadId === threadId && e.runId === runId && !steps.size && !texts.size)
          check([...tools.values()].every((state) => state === 'done'))
          checkAnswer(e.result, documentId)
          answer = e.result
          break
      }
    }
    signal.throwIfAborted()
    check(answer)
    return { runId, answer }
  } catch (err) {
    options.signal.throwIfAborted()
    if (signal.aborted) throw new AgentError('A consulta ao agente excedeu o tempo limite.')
    if (err instanceof AgentError) throw err
    throw new AgentError('Não foi possível ler a resposta do agente. Tente de novo.')
  }
}
