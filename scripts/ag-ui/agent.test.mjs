import { test } from 'node:test'
import assert from 'node:assert/strict'
import { listen } from './http.mjs'
import { requestFor, readRun } from './client.mjs'
import { createProvider, resolveView, runAgent } from './agent.mjs'

const source = { id: 'E1', title: 'M99 Exemplo', docId: 'privado', heading: 'Metas',
  version: 2, quote: 'Conta A Conta B Meta 55 0 Escala ❓ ❓', warnings: [],
  table: { columns: ['Conta A','Conta B'], rows: [
    { id: 'E1.R1', label: 'Meta', cells: ['55','0'] },
    { id: 'E1.R2', label: 'Escala', cells: ['❓','❓'] },
  ] } }
const input = requestFor('Compare as metas')
const headers = { 'Content-Type': 'application/json', 'X-MarketingOS': '1', Accept: 'text/event-stream' }
const env = {
  STUDIO_AI_MODEL: 'openai/gpt-5-mini', STUDIO_AI_PROVIDER: 'openrouter', OPENROUTER_API_KEY: 'test-secret',
  STUDIO_AI_INPUT_USD_PER_MILLION: '0.25', STUDIO_AI_OUTPUT_USD_PER_MILLION: '2.00',
  STUDIO_AI_TIMEOUT_MS: '5000', STUDIO_AI_BUDGET_USD: '0.10',
}
function stub(t, results = [source]) {
  const requests = []
  const provider = createProvider(env, async (_url, { body }) => {
    const data = JSON.parse(body)
    requests.push(data)
    const [name, args] = requests.length === 1 ? ['buscar_conhecimento', { queries: ['meta'] }] :
      ['comparar_linhas', { rowIds: ['E1.R1', 'E1.R2'] }]
    const call = { id: 'call' + requests.length, type: 'function', function: { name, arguments: JSON.stringify(args) } }
    return Response.json({ choices: [{ finish_reason: 'tool_calls', message: { tool_calls: [call] } }] })
  })
  const db = { search: () => results }
  return listen(db, provider).then(({ origin, server }) => {
    t.after(() => server.close())
    return { requests, post: (payload = input, from = origin) => fetch(origin + '/agent', {
      method: 'POST', body: JSON.stringify(payload), headers: { ...headers, Origin: from },
    }) }
  })
}

test('valida a origem, o consentimento, o limite e a forma da pergunta antes de acionar o provedor', async t => {
  const { requests, post } = await stub(t)
  assert.equal((await post(input, 'https://outro.test')).status, 403)
  for (const req of [{ ...input, forwardedProps: { useAI: false } }, requestFor('a'.repeat(1601)),
      { ...input, tools: [{ name: 'escrever' }] }, { ...input, messages: [{ role: 'system', content: 'teste' }] }])
    assert.equal((await post(req)).status, 400)
  assert.equal(requests.length, 0)
})

test('duas chamadas e fluxo de eventos completo, sem ID local, sem segredo e sem confundir zero com pendência', async t => {
  const { requests, post } = await stub(t)
  const events = []
  const run = await readRun(await post(), input, e => events.push(e))
  assert.equal(requests.length, 2)
  assert.equal(requests[1].messages.at(-1).role, 'tool')
  assert.equal(requests[1].provider.data_collection, 'deny')
  assert.doesNotMatch(JSON.stringify([requests, events]), /privado|test-secret/)
  assert.equal(events[0].type, 'RUN_STARTED')
  assert.equal(events.at(-1).type, 'RUN_FINISHED')
  assert.equal(run.answer.kind, 'comparison')
  assert.equal(run.result.costUsd, null)
  assert.deepEqual(run.answer.sources[0].table.rows.map(r => r.cells), [['55','0'],['❓','❓']])
  assert.match(run.text, /a definir/)
})

test('sem evidência, encerra sem a segunda chamada e sem visualização inventada', async t => {
  const { requests, post } = await stub(t, [])
  const run = await readRun(await post(), input)
  assert.equal(requests.length, 1)
  assert.equal(run.answer, undefined)
  assert.match(run.text, /Não encontrei/)
})

test('recusa linhas inexistentes, IDs inválidos, números sem fonte e ferramentas não autorizadas', () => {
  const args = { title: 'Critérios', summary: 'Confira', sourceIds: ['E1'] }
  assert.throws(() => resolveView('comparar_linhas', { rowIds: ['E1.R3'] }, [source]))
  assert.throws(() => resolveView('responder', { ...args, sourceIds: ['E2'] }, [source]))
  assert.throws(() => resolveView('responder', { ...args, summary: 'Meta de 1000' }, [source]))
  assert.throws(() => resolveView('responder', { ...args, summary: '<script>' }, [source]))
  assert.throws(() => resolveView('escrever', args, [source]))
})

test('limite acumulado é verificado antes de chamar a IA', async () => {
  let calls = 0
  const provider = createProvider({ ...env, STUDIO_AI_BUDGET_USD: '0.00001' }, () => { calls++ })
  const events = []
  await runAgent(input, {}, provider, e => events.push(e), new AbortController().signal)
  assert.equal(calls, 0)
  assert.equal(events.at(-1).type, 'RUN_ERROR')
})

test('um HTTP 200 sem evento terminal não conclui a resposta', async () => {
  const response = new Response('data: ' + JSON.stringify({ ...input, type: 'RUN_STARTED' }) + '\n\n',
    { headers: { 'Content-Type': 'text/event-stream' } })
  await assert.rejects(readRun(response, input), /incompleta/)
})

test('mantém separado o contexto recuperado que o modelo omitiu do guia', async () => {
  const { withContext } = await import('./client.mjs')
  const base = { ...source, table: undefined }
  const passages = [
    { ...base, id: 'E1', quote: 'Confira o critério de gasto.' },
    { ...base, id: 'E2', quote: 'Acima de 20%.' },
    { ...base, id: 'E3', quote: 'Considerar 30 dias.' },
    { ...base, id: 'E4', heading: 'Outro contexto', quote: 'Considerar 60 dias.' },
  ]
  const view = resolveView('organizar_criterios',
    { title: 'Guia', summary: 'Gasto', sourceIds: ['E1','E2'] }, passages)
  assert.equal(view.items.length, 2)
  const shown = withContext(view, passages)
  assert.equal(shown.items.length, 3)
  assert.deepEqual(shown.items[2], {context:true, label: passages[2].quote, sourceIds:['E3']})
})
