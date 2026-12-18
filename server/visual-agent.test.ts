import { EventEmitter } from 'node:events'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { Readable } from 'node:stream'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { MaterialAnswer } from '../src/notion/answers.ts'
import type { NotionPage } from './notion.ts'
import { Storage } from './storage.ts'
import { createVisualAgent } from './visual-agent.ts'

const env = {
  OPENROUTER_API_KEY: 'private-test-key',
  STUDIO_AI_PROVIDER: 'openrouter',
  STUDIO_AI_MODEL: 'openai/gpt-5-mini',
  STUDIO_AI_TIMEOUT_MS: '2000',
  STUDIO_AI_BUDGET_USD: '0.10',
  STUDIO_AI_INPUT_USD_PER_MILLION: '0.25',
  STUDIO_AI_OUTPUT_USD_PER_MILLION: '2.00',
}

const goals: NotionPage = {
  id: 'a'.repeat(32),
  title: 'M04 Metas',
  status: 'Aprovado',
  layer: 'Metodologia',
  url: 'https://example.org/private',
  owners: ['Pessoa privada'],
  tags: [],
  area: ['Marketing'],
  fronts: [],
  verification: '',
  warnings: [],
  lastEdited: '2026-12-12T00:00:00Z',
  markdown: `## Metas
<table header-row="true">
<tr><td>Métrica</td><td>Conta A</td><td>Conta B</td></tr>
<tr><td>Meta</td><td>0</td><td>12</td></tr>
<tr><td>Escala</td><td>❓</td><td>8</td></tr>
</table>`,
}
const rules = {
  ...goals,
  id: 'b'.repeat(32),
  title: 'M08 Escala',
  markdown: [
    '## Condições',
    'Analisar os últimos 14 dias.',
    'Investimento relevante: acima de 20%.',
    'Critério principal: exigir investimento relevante.',
    '## Arquivo',
    'Avaliar 30 dias.',
  ].join('\n\n'),
}
const changed = { ...goals, markdown: goals.markdown!.replace('12', '42') }

function tool(id: string, name: string, args: object) {
  const call = { id, type: 'function', function: { name, arguments: JSON.stringify(args) } }
  const message = { tool_calls: [call], reasoning: 'raciocínio privado' }
  return Response.json({ choices: [{ finish_reason: 'tool_calls', message }] })
}
const search = (...queries: string[]) => tool('search', 'buscar_conhecimento', { queries })
const compare = (...rowIds: string[]) => tool('compare', 'comparar_linhas', { rowIds })

type Options = {
  question?: string
  runId?: string
  threadId?: string
  previousRunId?: string
  documentId?: string
  useAI?: boolean
}

function client(db: Storage, settings = env) {
  const fetcher = vi.fn<typeof fetch>()
  const gate = { pending: false }
  const handle = createVisualAgent(db, () => settings, fetcher, gate)
  const body = (index: number) => JSON.parse(String(fetcher.mock.calls[index][1]?.body))
  async function run(options: Options = {}, stream = new EventEmitter()) {
    const { question = 'Compare as metas da M04', runId = 'first', threadId = 'thread', ...props } = options
    const input = {
      protocolVersion: '1.0',
      threadId,
      runId,
      tools: [],
      messages: [{ id: 'q', role: 'user', content: question }],
      forwardedProps: { useAI: true, ...props },
    }
    const req = Object.assign(Readable.from([Buffer.from(JSON.stringify(input))]), {
      headers: { 'content-type': 'application/json' },
    })
    const chunks: string[] = []
    const res = Object.assign(stream, {
      status: 0,
      destroyed: false,
      writeHead(status: number) {
        this.status = status
        return this
      },
      write(chunk: string) {
        chunks.push(chunk)
      },
      end: vi.fn(),
    })
    await handle(req as unknown as IncomingMessage, res as unknown as ServerResponse)
    const events = chunks.map((chunk) => {
      expect(chunk).toMatch(/^data: \{.*\}\n\n$/)
      return JSON.parse(chunk.slice(6))
    })
    const types = events.map((event) => event.type)
    const answer = events.at(-1)?.result as MaterialAnswer
    return { answer, events, types, status: res.status }
  }
  return { fetcher, run, body, gate }
}

describe('Agente de visualizações com provedor injetado', () => {
  let db: Storage
  const save = (...pages: NotionPage[]) => db.apply(pages, () => {})
  beforeEach(async () => {
    db = new Storage()
    await save(goals, rules)
  })
  afterEach(() => db.db.close())

  it('usa vínculos somente entre os documentos pedidos e bloqueia conteúdo incompleto antes de consultar', async () => {
    const linked = {
      ...rules,
      fields: { dependency: [{ id: goals.id, name: 'Rótulo privado' }] },
    }
    await db.apply([goals, linked], () => {}, undefined, {
      views: [],
      properties: [{ id: 'dependency', type: 'relation', name: 'Depende de' }],
    })
    const { fetcher, run, body } = client(db)
    fetcher.mockResolvedValueOnce(search('M04', 'M08')).mockResolvedValueOnce(
      tool('result', 'responder', {
        summary: 'A M08 depende da M04.',
        sourceIds: ['E1', 'E2'],
      }),
    )
    const { answer } = await run({ question: 'Compare M04 e M08' })
    expect(answer.model).toBe(env.STUDIO_AI_MODEL)
    const local = JSON.parse(body(1).messages.at(-1).content)
    expect(local[1].links).toEqual([{ to: 'E1', type: 'Depende de', origin: 'relation' }])
    expect(JSON.stringify(local)).not.toMatch(/a{32}|b{32}|Rótulo privado|dependency/)
    await save({ ...goals, markdown: goals.markdown + '\n<unknown />' }, linked)
    expect((await run()).answer.evidence).toEqual([])
    expect(fetcher).toHaveBeenCalledTimes(2)
  })

  it('resolve a divergência explícita com os dois trechos sem segunda chamada', async () => {
    await save(
      {
        ...goals,
        markdown: '## Dicionário\n\nCriativo vencedor: investimento relevante com ROAS acima de 5.',
      },
      { ...rules, markdown: '## Pendências\n\nDefinir o ROAS para considerar um criativo vencedor.' },
    )
    const { fetcher, run } = client(db)
    fetcher.mockResolvedValueOnce(search('M04 ROAS', 'M08 ROAS'))
    const { answer } = await run({
      question: 'Monte um guia para o criativo vencedor. Onde M04 e M08 divergem sobre o ROAS?',
    })
    expect(fetcher).toHaveBeenCalledOnce()
    expect(answer.visual).toMatchObject({ kind: 'guide', localSummary: true, title: 'Criativo vencedor' })
    expect(answer.claims[0].text).toContain('M04 menciona “ROAS acima de 5”. M08 deixa o valor em aberto.')
    expect(answer.claims[0].sourceIds).toEqual(['E1', 'E2'])
  })

  it('faz duas chamadas, emite eventos AG-UI e lê da tabela as linhas na ordem escolhida', async () => {
    const { fetcher, run, body } = client(db)
    fetcher.mockResolvedValueOnce(search('M04')).mockResolvedValueOnce(compare('E1.R2', 'E1.R1'))
    const { answer, events, types, status } = await run()
    expect(status).toBe(200)
    expect(types[0]).toBe('RUN_STARTED')
    expect(types.at(-1)).toBe('RUN_FINISHED')
    expect(types.filter((t) => t === 'TOOL_CALL_RESULT')).toHaveLength(2)
    expect(events.filter((e) => e.type === 'TOOL_CALL_START').map((e) => e.toolCallName)).toEqual([
      'buscar_conhecimento',
      'comparar_linhas',
    ])
    expect(fetcher).toHaveBeenCalledTimes(2)
    expect(body(0).tools).toMatchObject([{ function: { name: 'buscar_conhecimento' } }])
    expect(body(1).messages.at(-1)).toMatchObject({ role: 'tool', tool_call_id: 'search' })
    expect(body(1).provider).toMatchObject({ data_collection: 'deny', require_parameters: true })
    expect(JSON.stringify(body(1))).not.toMatch(/a{32}|Pessoa privada|example\.org|private-test-key/)
    expect(JSON.stringify(events)).not.toMatch(/raciocínio privado|private-test-key/)
    expect(answer.model).toBe(env.STUDIO_AI_MODEL)
    expect(answer.visual).toEqual({
      kind: 'comparison',
      sourceId: 'E1',
      rowIds: ['E1.R2', 'E1.R1'],
      mode: 'chart',
    })
    expect(answer.claims).toEqual([
      { text: 'Escala · Conta A ❓ · Conta B 8', sourceIds: ['E1'] },
      { text: 'Meta · Conta A 0 · Conta B 12', sourceIds: ['E1'] },
    ])
  })

  it.each([
    ['linha inexistente', 'comparar_linhas', { rowIds: ['E1.RX'] }],
    ['linha repetida', 'comparar_linhas', { rowIds: ['E1.R1', 'E1.R1'] }],
    ['célula injetada', 'comparar_linhas', { rowIds: ['E1.R1'], cells: ['999'] }],
    ['valor inventado', 'responder', { sourceIds: ['E1'], summary: 'A meta é 999.' }],
    ['valor extraído só do código', 'responder', { sourceIds: ['E1'], summary: 'A meta é 04.' }],
    ['marcação HTML', 'responder', { sourceIds: ['E1'], summary: '<b>Meta</b>' }],
    ['URL', 'responder', { sourceIds: ['E1'], summary: 'Veja https://example.org' }],
    ['ferramenta desconhecida', 'sobrescrever', { rowIds: ['E1.R1'] }],
    ['texto sem fonte', 'responder', { sourceIds: [], summary: 'Afirmação sem base.' }],
  ])('descarta %s antes de publicar a resposta', async (_, name, args) => {
    const { fetcher, run } = client(db)
    fetcher.mockResolvedValueOnce(search('M04')).mockResolvedValueOnce(tool('bad', name, args))
    const { answer, events } = await run()
    expect(answer).toMatchObject({ model: null, claims: [], notice: expect.any(String) })
    expect(answer.evidence).toHaveLength(1)
    expect(answer.visual).toBeUndefined()
    expect(events.some((event) => event.toolCallId === 'bad')).toBe(false)
    const output = events.map(({ delta, content, result }) => [delta, content, result])
    expect(JSON.stringify(output)).not.toMatch(/E1\.RX|999|sobrescrever|Afirmação sem base/)
  })

  it('inclui a janela e a definição omitidas pelo modelo apenas como contexto do guia', async () => {
    const { fetcher, run } = client(db)
    fetcher.mockResolvedValueOnce(search('M08 critério principal')).mockResolvedValueOnce(
      tool('guide', 'organizar_criterios', {
        title: 'Escala',
        summary: 'O critério exige investimento relevante.',
        sourceIds: ['E1'],
      }),
    )
    const { answer } = await run({ question: 'Monte um guia da M08' })
    expect(answer.visual).toEqual({
      kind: 'guide',
      title: 'Escala',
      sourceIds: ['E1'],
      contextIds: ['E2', 'E3'],
    })
    expect(answer.evidence.map((e) => e.quote)).toEqual([
      'Critério principal: exigir investimento relevante.',
      'Analisar os últimos 14 dias.',
      'Investimento relevante: acima de 20%.',
    ])
  })

  it('não envia perguntas sem uso de IA, sem documento elegível ou com código ambíguo', async () => {
    const { run, fetcher } = client(db)
    expect((await run({ useAI: false })).status).toBe(400)
    expect((await run({ documentId: 'c'.repeat(32) })).answer.evidence).toEqual([])
    await save(goals, { ...rules, title: 'M04 Escala' })
    expect((await run({ question: 'Mostre a M04 em um gráfico' })).answer.notice).toContain('mais de um')
    expect(fetcher).not.toHaveBeenCalled()
  })

  it('recusa um código incompatível com o recorte ou inexistente antes de chamar a IA', async () => {
    const { fetcher, run } = client(db)
    const { answer } = await run({ documentId: rules.id })
    expect(answer).toMatchObject({ model: null, claims: [], evidence: [] })
    expect((await run({ question: 'Mostre a M99 em tabela' })).answer.evidence).toEqual([])
    expect((await run({ question: 'Compare M04 e M99' })).answer.evidence).toEqual([])
    expect(fetcher).not.toHaveBeenCalled()
  })

  it('mantém o recorte sem segunda chamada quando os termos não existem no documento aberto', async () => {
    const { fetcher, run } = client(db)
    fetcher.mockResolvedValueOnce(search('M04'))
    const { answer } = await run({ documentId: rules.id, question: 'Compare as metas por conta' })
    expect(answer).toMatchObject({ model: null, claims: [], evidence: [] })
    expect(fetcher).toHaveBeenCalledOnce()
  })

  it('recupera o documento solicitado se o plano da IA nomear outra página', async () => {
    const { fetcher, run, body } = client(db)
    fetcher.mockResolvedValueOnce(search('M08')).mockResolvedValueOnce(compare('E1.R1'))
    const { answer } = await run()
    expect(answer.model).toBe(env.STUDIO_AI_MODEL)
    expect(answer.evidence).toMatchObject([{ docId: goals.id }])
    const sent = JSON.parse(body(1).messages.at(-1).content)
    expect(sent.map((s: { title: string }) => s.title)).toEqual([goals.title])
  })

  it('respeita o título do código duplicado antes de usar o documento aberto ou a proposta da IA', async () => {
    const accounts = { ...goals, title: 'M01 Contas de anúncio' }
    const crm = { ...rules, title: 'M01 Públicos de CRM' }
    await save(accounts, crm)
    const { fetcher, run } = client(db)
    expect((await run({ question: 'M01 CRM', documentId: accounts.id })).answer.evidence).toEqual([])
    expect(fetcher).not.toHaveBeenCalled()
    fetcher.mockResolvedValueOnce(search('M01 CRM')).mockResolvedValueOnce(compare('E1.R1'))
    const { answer } = await run({ question: 'Compare M01 de contas de anúncio' })
    expect(answer.evidence).toMatchObject([{ docId: accounts.id }])
    expect(answer.model).toBe(env.STUDIO_AI_MODEL)
    await save(accounts, { ...crm, markdown: '' })
    expect((await run({ question: 'M01 CRM' })).answer.evidence).toEqual([])
    expect(fetcher).toHaveBeenCalledTimes(2)
  })

  it('não usa números de conta ou janelas para validar códigos em resumo ou título', async () => {
    await save({ ...goals, markdown: goals.markdown!.replace('Conta B', 'Conta 05') }, rules)
    const { fetcher, run } = client(db)
    fetcher
      .mockResolvedValueOnce(search('M04'))
      .mockResolvedValueOnce(
        tool('result', 'responder', { sourceIds: ['E1'], summary: 'A M05 define a meta.' }),
      )
    expect((await run()).answer.model).toBeNull()
    fetcher.mockResolvedValueOnce(search('M08 critério principal')).mockResolvedValueOnce(
      tool('guide', 'organizar_criterios', {
        title: 'Critério da M-14',
        summary: 'Avaliar o investimento.',
        sourceIds: ['E1', 'E2'],
      }),
    )
    expect((await run({ question: 'Guia da M08' })).answer.model).toBeNull()
  })

  it('exige referências dos dois documentos de uma comparação, inclusive quando o plano omite um deles', async () => {
    const { fetcher, run } = client(db)
    const question = 'Compare M04 e M08'
    const summary = 'A M04 registra as metas e a M08 trata da escala.'
    for (const sourceIds of [['E1'], ['E1', 'E2']]) {
      fetcher.mockResolvedValueOnce(search('M04')).mockResolvedValueOnce(
        tool('result', 'responder', {
          sourceIds,
          summary: sourceIds.length === 1 ? 'A M04 registra metas.' : summary,
        }),
      )
      const { answer } = await run({ question })
      expect(new Set(answer.evidence.map((s) => s.docId))).toEqual(new Set([goals.id, rules.id]))
      if (sourceIds.length === 1) expect(answer.model).toBeNull()
      else expect(answer.claims).toEqual([{ text: summary, sourceIds }])
    }
  })

  it('preserva desigualdades numéricas no guia e confere definições sem exigir acentos iguais', async () => {
    await save({
      ...rules,
      markdown: [
        '## Regras',
        'Custo máximo: abaixo de 2.',
        'ROAS acima de 5 e custo maximo abaixo de 2.',
      ].join('\n\n'),
    })
    const { fetcher, run } = client(db)
    const summary = 'A M08 exige ROAS > 5 e custo <2.'
    fetcher
      .mockResolvedValueOnce(search('M08 ROAS'))
      .mockResolvedValueOnce(
        tool('guide', 'organizar_criterios', { title: 'Critérios', summary, sourceIds: ['E1'] }),
      )
    const { answer } = await run({ question: 'Guia da M08' })
    expect(answer.claims[0].text).toBe(summary)
    expect(answer.visual).toMatchObject({ kind: 'guide', contextIds: ['E2'] })
  })

  it('reconsulta as fontes dentro da conversa e recusa outra conversa, escopo ou versão', async () => {
    const { run, fetcher, body } = client(db)
    fetcher
      .mockResolvedValueOnce(search('M04'))
      .mockResolvedValueOnce(compare('E1.R1'))
      .mockResolvedValueOnce(compare('E1.R2'))
    const first = await run()
    const next = { runId: 'second', previousRunId: 'first', question: 'Agora mostre a escala em tabela' }
    const second = await run(next)
    expect(second.answer.visual).toMatchObject({ mode: 'table', rowIds: ['E1.R2'] })
    expect(JSON.parse(body(2).messages.at(-1).content).previous).toEqual(first.answer.visual)
    expect(JSON.stringify(body(2))).not.toMatch(/a{32}|Pessoa privada|example\.org/)
    for (const change of [
      { threadId: 'other' },
      { documentId: goals.id },
      { question: 'Agora mostre a M08' },
    ]) {
      const { answer } = await run({ ...next, ...change })
      expect(answer).toMatchObject({ model: null, claims: [], evidence: [] })
    }
    await save(changed, rules)
    const { answer } = await run({ ...next, runId: 'third', previousRunId: 'second' })
    expect(answer).toMatchObject({
      model: null,
      claims: [],
      evidence: [],
      notice: expect.stringMatching(/mudaram/),
    })
    expect(fetcher).toHaveBeenCalledTimes(3)
  })

  it('não publica a visualização se a fonte mudar durante a geração', async () => {
    const { fetcher, run } = client(db)
    fetcher.mockResolvedValueOnce(search('M04')).mockImplementationOnce(async () => {
      await save(changed, rules)
      return compare('E1.R1')
    })
    const { answer, events } = await run()
    expect(answer).toMatchObject({
      model: null,
      claims: [],
      evidence: [],
      notice: expect.stringMatching(/mudaram/),
    })
    expect(events.some((event) => event.toolCallId === 'compare')).toBe(false)
  })

  it('aplica o orçamento acumulado antes da segunda chamada', async () => {
    const { run, fetcher } = client(db, {
      ...env,
      STUDIO_AI_INPUT_USD_PER_MILLION: '0.0001',
      STUDIO_AI_BUDGET_USD: '0.004',
    })
    fetcher.mockResolvedValueOnce(search('M04'))
    const { answer } = await run()
    expect(answer.notice).toContain('limite')
    expect(answer.model).toBeNull()
    expect(fetcher).toHaveBeenCalledOnce()
  })

  it('aborta a requisição ao fechar a conexão e libera o bloqueio compartilhado', async () => {
    const { run, fetcher, gate } = client(db)
    gate.pending = true
    expect((await run()).status).toBe(409)
    gate.pending = false
    const stream = new EventEmitter()
    fetcher.mockImplementationOnce(async () => {
      Object.assign(stream, { destroyed: true })
      stream.emit('close')
      return search('M04')
    })
    const { types } = await run({}, stream)
    expect(fetcher).toHaveBeenCalledOnce()
    expect(fetcher.mock.calls[0][1]?.signal?.aborted).toBe(true)
    expect(types).not.toContain('RUN_FINISHED')
    expect(gate.pending).toBe(false)
  })
})
