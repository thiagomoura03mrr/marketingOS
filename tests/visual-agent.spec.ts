import { expect, test, type Page } from '@playwright/test'
import type { Evidence, MaterialAnswer } from '../src/notion/answers'
import { fixture, source } from './notion-fixture'

const model = 'teste/modelo'
const columns = ['Conta 04', 'Conta 05']
const rows = [
  { id: 'E1.R1', label: 'CPA alvo', cells: ['R$ 41,20', 'R$ 37,80'] },
  { id: 'E1.R2', label: 'ROAS de pausa', cells: ['4', '8'] },
  { id: 'E1.R3', label: 'ROAS para escalar', cells: ['❓', '❓'] },
]
const cells = [['Métrica', ...columns], ...rows.map((row) => [row.label, ...row.cells])]
const table: Evidence = {
  id: 'E1',
  docId: source.id,
  title: 'M04 Metas de teste',
  version: 2,
  heading: 'Metas por conta',
  quote: cells.flat().join(' '),
  table: { columns, rows },
  warnings: [],
  hits: 2,
  total: 3,
}
const document = {
  ...source,
  title: table.title,
  version: table.version,
  versions: [2, 3].map((version) => ({ version, importedAt: source.importedAt })),
  warnings: [],
  markdown: [
    '## ' + table.heading,
    '',
    '<table header-row="true" header-column="true">',
    ...cells.map((row) => '<tr><td>' + row.join('</td><td>') + '</td></tr>'),
    '</table>',
  ].join('\n'),
}

function comparison(rowIds = rows.map((r) => r.id)): MaterialAnswer {
  return {
    model,
    evidence: [table],
    claims: [{ text: 'Metas documentadas por conta.', sourceIds: ['E1'] }],
    visual: { kind: 'comparison', sourceId: 'E1', rowIds, mode: 'chart' },
  }
}

const criteria: Evidence[] = [
  { ...table, table: undefined, heading: 'Investimento', quote: 'Avaliar a verba da campanha.' },
  {
    ...table,
    table: undefined,
    id: 'E2',
    title: 'M08 Critérios de teste',
    docId: '2'.repeat(32),
    heading: 'Pendências',
    quote: 'O valor de ROAS ainda precisa ser definido.',
    warnings: ['O trecho contém uma pendência.'],
  },
  { ...table, table: undefined, id: 'E3', heading: 'Investimento', quote: 'Consultar os últimos 14 dias.' },
]
const guide: MaterialAnswer = {
  model,
  evidence: criteria,
  claims: [{ text: 'Confira o investimento e o limite pendente.', sourceIds: ['E1', 'E2'] }],
  visual: { kind: 'guide', title: 'Critérios de avaliação', sourceIds: ['E1', 'E2'], contextIds: ['E3'] },
}

type Run = {
  threadId: string
  runId: string
  forwardedProps: { useAI: boolean; previousRunId?: string }
  messages: { role: string; content: string }[]
}

async function chat(page: Page, width: number, results: MaterialAnswer[]) {
  await page.setViewportSize({ width, height: 840 })
  if (width === 360) await page.emulateMedia({ reducedMotion: 'reduce' })
  await fixture(page, 'empty')
  const runs: Run[] = []
  const local: boolean[] = []
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.route('**/api/notion/ask', (route) => {
    const request = route.request()
    if (request.method() === 'GET') return route.fulfill({ json: { model, agent: true } })
    local.push(request.postDataJSON().useAI)
    return route.fulfill({ json: { model: null, claims: [], evidence: [criteria[0]] } })
  })
  await page.route('**/api/notion/agent', (route) => {
    const request = route.request()
    expect(request.method()).toBe('POST')
    expect(request.headers().accept).toContain('text/event-stream')
    const input: Run = request.postDataJSON()
    const { runId, threadId } = input
    const result = results[runs.length]
    runs.push(input)
    const stepName = 'Conferindo os trechos'
    const events = [
      { type: 'RUN_STARTED', threadId, runId, protocolVersion: '1.0' },
      { type: 'STEP_STARTED', stepName },
      { type: 'STEP_FINISHED', stepName },
      { type: 'RUN_FINISHED', threadId, runId, result },
    ]
    return route.fulfill({
      contentType: 'text/event-stream; charset=utf-8',
      body: events.map((event) => 'data: ' + JSON.stringify(event) + '\n\n').join(''),
    })
  })
  await page.goto('/#notion')
  await page.getByRole('button', { name: 'Perguntar', exact: true }).click()
  const ai = page.getByRole('switch', { name: 'Usar IA' })
  await expect(ai).toHaveAttribute('aria-checked', 'true')
  const input = page.getByRole('textbox', { name: 'Sua pergunta' })
  async function ask(question: string) {
    await input.fill(question)
    await input.press('Enter')
  }
  return { ask, ai, runs, local, errors }
}

for (const width of [1280, 360]) {
  test('Agente visual · gráfico, tabela, continuação e linha citada a ' + width + 'px', async ({ page }) => {
    let version: string | null = null
    const { ask, runs, local, errors } = await chat(page, width, [comparison(), comparison(['E1.R2'])])
    await page.route('**/api/notion/documents/' + source.id + '*', (route) => {
      version = new URL(route.request().url()).searchParams.get('version')
      return route.fulfill({ json: document })
    })
    await ask('Compare em um gráfico as contas 04 e 05')
    const visuals = page.locator('.knowledge-visual')
    const visual = visuals.first()
    const chart = visual.getByRole('button', { name: 'Gráfico', exact: true })
    const matrix = visual.getByRole('button', { name: 'Tabela', exact: true })
    await expect(chart).toHaveAttribute('aria-pressed', 'true')
    await expect(visual.getByRole('img', { name: /Conta 04.*41,20.*Conta 05.*37,80/ })).toBeVisible()
    const metric = visual.getByRole('combobox', { name: 'Métrica' })
    await metric.selectOption({ label: rows[1].label })
    await expect(visual.getByRole('img', { name: /Conta 04.*4.*Conta 05.*8/ })).toBeVisible()
    await matrix.click()
    await expect(matrix).toHaveAttribute('aria-pressed', 'true')
    const grid = visual.getByRole('table')
    await expect(grid).toBeVisible()
    const pending = grid.getByRole('row').filter({ hasText: 'ROAS para escalar' })
    await expect(pending.getByRole('cell', { name: /A definir/ })).toHaveCount(2)
    expect(await visual.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThan(2)
    await chart.click()
    await expect(chart).toHaveAttribute('aria-pressed', 'true')
    expect(runs).toHaveLength(1)
    expect(runs[0].forwardedProps.useAI).toBe(true)
    expect(runs[0].forwardedProps.previousRunId).toBeUndefined()

    const followup = 'Agora só o ROAS de pausa'
    await ask(followup)
    await expect(visuals).toHaveCount(2)
    expect(runs).toHaveLength(2)
    expect(runs[1].threadId).toBe(runs[0].threadId)
    expect(runs[1].runId).not.toBe(runs[0].runId)
    expect(runs[1].forwardedProps.previousRunId).toBe(runs[0].runId)
    expect(runs[1].messages.map((msg) => msg.content)).toEqual([followup])
    await visuals
      .last()
      .getByRole('button', { name: 'Abrir linha de ' + rows[1].label })
      .click()
    const reader = page.getByRole('dialog', { name: 'Documento', exact: true })
    await expect(reader.locator('article h1')).toHaveText(table.title)
    const marks = reader.locator('mark[data-citation]')
    await expect(marks.first()).toBeVisible()
    expect((await marks.allTextContents()).join('')).toBe('ROAS de pausa48')
    expect(version).toBe('2')
    expect(local).toEqual([])
    expect(errors).toEqual([])
  })

  test(
    'Agente visual · critérios, contexto, origens e consulta local a ' + width + 'px',
    async ({ page }) => {
      const { ask, ai, runs, local, errors } = await chat(page, width, [guide])
      await ask('Monte um guia para avaliar um criativo vencedor.')
      const visual = page.locator('.knowledge-visual')
      await expect(visual).toContainText('Critérios de avaliação')
      const triggers = visual.locator('button[aria-expanded][aria-controls]')
      await expect(triggers.nth(1)).toBeVisible()
      await triggers.nth(1).click()
      await expect(triggers.nth(1)).toHaveAttribute('aria-expanded', 'true')
      await expect(visual).toContainText(criteria[1].quote)
      await expect(visual).toContainText(criteria[2].quote)
      expect(await visual.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThan(2)
      await page.getByRole('button', { name: 'Origem da resposta' }).click()
      const sources = page.getByRole('dialog', { name: 'Origem da resposta' })
      await expect(sources).toBeVisible()
      await expect(sources.getByRole('treeitem', { name: /M08 Critérios de teste/ })).toBeVisible({
        timeout: 8000,
      })
      await page.keyboard.press('Escape')
      await expect(sources).toBeHidden()
      await ai.click()
      await expect(ai).toHaveAttribute('aria-checked', 'false')
      await ask('Mostre o investimento em uma tabela.')
      const last = page.locator('.material-result').last()
      await expect(last).toContainText('Busca local')
      await expect(last).toContainText(criteria[0].quote)
      await expect(last.locator('.knowledge-visual')).toHaveCount(0)
      expect(local).toEqual([false])
      expect(runs).toHaveLength(1)
      expect(errors).toEqual([])
    },
  )
}

test('Agente visual · o atalho prepara a pergunta e cancelar preserva o texto', async ({ page }) => {
  const { runs, local, errors } = await chat(page, 390, [comparison()])
  const input = page.getByRole('textbox', { name: 'Sua pergunta' })
  const example = page.getByRole('button', { name: /Comparar as contas 04 e 05/ })
  await example.click()
  await expect(input).toHaveValue(/Compare as contas/)
  expect(runs).toHaveLength(0)
  expect(local).toHaveLength(0)
  const question = await input.inputValue()
  let release!: () => void
  const hold = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route('**/api/notion/agent', async (route) => {
    await hold
    await route.abort()
  })
  const requested = page.waitForRequest('**/api/notion/agent')
  await input.press('Enter')
  await requested
  try {
    await page.getByRole('button', { name: 'Cancelar', exact: true }).click()
    await expect(input).toHaveValue(question)
    await expect(page.getByRole('button', { name: 'Enviar pergunta' })).toBeEnabled()
  } finally {
    release()
  }
  await expect(page.locator('.material-result')).toHaveCount(0)
  expect(errors).toEqual([])
})
