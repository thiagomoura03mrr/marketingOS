// The lab deliberately scopes each request to a single, independent question.
export const examples = [
  'Compare as contas 04 e 05 em um gráfico de CPA alvo, ROAS de referência, ROAS mínimo de pausa e ROAS para escalar.',
  'Monte um guia para decidir se um criativo é vencedor. Onde M04 e M08 divergem sobre o ROAS?',
  'Compare a frequência de Prospecting e Remarketing em 7, 14 e 30 dias.',
]

export function requestFor(question) {
  return { protocolVersion: '1.0', threadId: crypto.randomUUID(), runId: crypto.randomUUID(),
    messages: [{ role: 'user', id: crypto.randomUUID(), content: question }], forwardedProps: { useAI: true } }
}

// Keep contextual excerpts that the model saw but omitted. Mark them separately so
// a person can distinguish local evidence from the model's selection.
export function withContext(answer, evidence) {
  if (answer?.kind !== 'guide') return answer
  const context = evidence.filter(s => {
    if (s.table || answer.sources.some(ref => ref.id === s.id)) return false
    const term = s.quote.match(/^([^:]{3,64}):/)?.[1].toLowerCase()
    return answer.sources.some(ref => s.title === ref.title && s.version === ref.version &&
      s.heading === ref.heading && (term ? ref.quote.toLowerCase().includes(term)
        : /\b\d+ (?:dias?|horas?|semanas?|meses)\b/i.test(s.quote)))
  })
  return { ...answer, sources: answer.sources.concat(context), items: answer.items.concat(
    context.map(s => ({ label: s.quote, sourceIds: [s.id], context: true }))) }
}

export async function readRun(response, input, onEvent = (_event) => {}) {
  if (!response.ok || !response.headers.get('content-type')?.startsWith('text/event-stream'))
    throw Error(response.status === 409 ? 'Já existe uma consulta em andamento.' : 'O laboratório recusou esta consulta.')
  let buffer = '', started = false, result, text = '', answer, evidence = []
  const tools = new Map(), closed = new Set()
  const fail = () => { throw Error('A transmissão foi interrompida ou está incompleta.') }
  for await (const chunk of response.body.pipeThrough(new TextDecoderStream())) {
    buffer += chunk
    const frames = buffer.split('\n\n')
    buffer = frames.pop()
    for (const frame of frames) {
      const lines = frame.split('\n').filter(line => line.startsWith('data:'))
      if (!lines.length) continue
      const e = JSON.parse(lines.map(line => line.slice(5).trimStart()).join('\n'))
      onEvent(e)
      if (e.type === 'RUN_ERROR') throw Error(e.message)
      if (result || (!started && e.type !== 'RUN_STARTED')) fail()
      if (e.type === 'RUN_STARTED' || e.type === 'RUN_FINISHED') {
        if (e.runId !== input.runId || e.threadId !== input.threadId) fail()
        if (e.type === 'RUN_STARTED') {
          if (started) fail()
          started = true
        } else {
          if (tools.size) fail()
          result = e.result
        }
      } else if (e.type === 'TOOL_CALL_START') {
        tools.set(e.toolCallId, e.toolCallName)
      } else if (e.type === 'TOOL_CALL_END') {
        closed.add(e.toolCallId)
      } else if (e.type === 'TOOL_CALL_RESULT') {
        if (!closed.has(e.toolCallId) || !tools.has(e.toolCallId)) fail()
        if (tools.get(e.toolCallId) === 'buscar_conhecimento') evidence = JSON.parse(e.content)
        if (['organizar_criterios', 'comparar_linhas', 'responder'].includes(tools.get(e.toolCallId)))
          answer = JSON.parse(e.content)
        tools.delete(e.toolCallId)
      } else if (e.type === 'TEXT_MESSAGE_CONTENT') text += e.delta
    }
  }
  if (!result || buffer.trim() || !text || (answer && answer.summary !== text)) fail()
  return { question: input.messages[0].content, answer: withContext(answer, evidence), text, result }
}
