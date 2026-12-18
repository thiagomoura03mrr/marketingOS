import { test, expect } from '@playwright/test'
import type { Evidence } from '../src/notion/answers'
import type { NotionDocument } from '../src/notion/types'
import { fixture } from './notion-fixture'

test.beforeEach(async ({ page }) => {
  await fixture(page, 'empty')
})

const doc: NotionDocument = {
  id: 'a'.repeat(32),
  title: 'Guia de anúncios',
  status: 'Aprovado',
  active: true,
  version: 2,
  area: ['Marketing'],
  fronts: ['Meta Ads'],
  layer: 'Metodologia',
  owners: [],
  tags: [],
  warnings: [],
  importedAt: '2026-12-14T12:00:00Z',
  lastEdited: '',
  verification: '',
  url: '',
  images: {},
  markdown: '## Limite\n\nMáximo de 5<b> anúncios</b> por conjunto.',
  versions: [
    { version: 2, importedAt: '2026-12-14T12:00:00Z' },
    { version: 3, importedAt: '2026-12-15T12:00:00Z' },
  ],
}
const passage: Evidence = {
  id: 'E1',
  docId: doc.id,
  title: doc.title,
  heading: 'Limite',
  version: 2,
  quote: 'Máximo de 5 anúncios por conjunto.',
  hits: 2,
  total: 3,
  warnings: [],
}
for (const width of [1280, 360]) {
  test('Perguntar · árvore, fontes e versão consultada a ' + width + 'px', async ({ page }) => {
    await page.setViewportSize({ width, height: 840 })
    if (width === 360) await page.emulateMedia({ reducedMotion: 'reduce' })
    const posts: boolean[] = []
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    let version: string | null = null
    await page.route('**/api/notion/ask', (route) => {
      const req = route.request()
      if (req.method() === 'GET') return route.fulfill({ json: { model: 'teste/modelo' } })
      const { useAI } = req.postDataJSON()
      posts.push(useAI)
      return route.fulfill({
        json: {
          model: useAI ? 'teste/modelo' : null,
          evidence: [
            passage,
            {
              ...passage,
              id: 'E2',
              docId: 'b'.repeat(32),
              title: 'Outra fonte',
              heading: 'Prazos',
              quote: 'Comece no sábado.',
            },
          ],
          claims: useAI ? [{ text: 'O limite é cinco.', sourceIds: ['E1'] }] : [],
          insights: useAI
            ? [
                {
                  summary: 'Há um teto de cinco anúncios.',
                  relevance: 'Sete anúncios excedem o teto do conjunto.',
                  sourceIds: ['E1'],
                },
              ]
            : [],
        },
      })
    })
    await page.route('**/api/notion/documents/' + doc.id + '*', (route) => {
      version = new URL(route.request().url()).searchParams.get('version')
      return route.fulfill({ json: doc })
    })
    await page.goto('/#notion')
    const button = (name: string) => page.getByRole('button', { name, exact: true })
    await button('Perguntar').click()
    const ai = page.getByRole('switch', { name: 'Usar IA' })
    await expect(ai).toHaveAttribute('aria-checked', 'true')
    const input = page.getByRole('textbox', { name: 'Sua pergunta' })
    await input.fill('Posso usar 7 anúncios?')
    await input.press('Enter')
    await expect(page.locator('.material-result')).toContainText('O limite é cinco.')
    expect(posts).toEqual([true])
    await ai.click()
    await expect(ai).toHaveAttribute('aria-checked', 'false')
    await input.fill('Quantos anúncios por conjunto?')
    await input.press('Enter')
    await expect(page.locator('.material-result').last()).toContainText(passage.quote)
    await button('Origem da resposta').first().click()
    const panel = page.getByRole('dialog', { name: 'Origem da resposta' })
    await expect(panel).toBeVisible()
    await expect(button('Rever')).toBeVisible({ timeout: 8000 })
    const tree = panel.getByRole('tree')
    await expect(tree.getByRole('treeitem')).toHaveCount(5)
    await expect(tree.locator('[data-path]')).toHaveCount(3)
    const material = tree.getByRole('treeitem', { name: /Guia de anúncios/ })
    await expect(material).toContainText('Há um teto de cinco anúncios.')
    await expect(material).toContainText('Sete anúncios excedem o teto do conjunto.')
    await expect(tree.getByRole('treeitem', { name: /Outra fonte/ })).toContainText('Sem citação na resposta')
    await expect(panel.getByRole('region', { name: 'Síntese entre documentos' })).toHaveCount(0)
    await expect(panel.locator('blockquote')).toHaveText(passage.quote)
    if (process.env.VISUAL) await page.screenshot({ path: '/private/tmp/murano-tree-' + width + '.png' })
    await tree.getByRole('treeitem', { name: /Prazos/ }).click()
    await expect(panel.locator('blockquote')).toHaveText('Comece no sábado.')
    await expect(panel).toContainText('não citado')
    await tree.getByRole('treeitem', { name: /Prazos/ }).press('End')
    await page.keyboard.press('Enter')
    await expect(panel.locator('blockquote')).toHaveText(passage.quote)
    expect(await panel.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThan(2)
    await button('Reiniciar').click()
    await button('Próxima etapa').click()
    await expect(button('Reproduzir')).toBeVisible()
    await button('2×').click()
    await button('Reproduzir').click()
    await expect(button('Rever')).toBeVisible({ timeout: 6000 })
    await button('Abrir versão').click()
    const reader = page.getByRole('dialog', { name: 'Documento', exact: true })
    await expect(reader.locator('article h1')).toHaveText(doc.title)
    const marks = reader.locator('mark[data-citation]')
    await expect(marks.first()).toBeVisible()
    expect((await marks.allTextContents()).join('')).toBe(passage.quote)
    expect(version).toBe('2')
    await expect(panel).toBeHidden()
    await reader.getByRole('button', { name: 'Fechar documento' }).click()
    await expect(reader).toBeHidden()
    await expect(page).toHaveURL(/#documentos$/)
    expect(posts).toEqual([true, false])
    expect(errors).toEqual([])
  })
}

test('Perguntar aguarda a configuração e inicia uma nova conversa com a IA ativa', async ({ page }) => {
  let release!: () => void
  const ready = new Promise<void>((resolve) => {
    release = resolve
  })
  const posts: boolean[] = []
  await page.route('**/api/notion/ask', async (route) => {
    const req = route.request()
    if (req.method() === 'GET') {
      await ready
      return route.fulfill({ json: { model: 'teste/modelo' } })
    }
    posts.push(req.postDataJSON().useAI)
    return route.fulfill({
      json: {
        model: 'teste/modelo',
        evidence: [passage],
        claims: [{ text: 'O limite é cinco.', sourceIds: ['E1'] }],
      },
    })
  })
  await page.goto('/#notion')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await button('Perguntar').click()
  const prompts = page.locator('.prompts button')
  const input = page.getByRole('textbox', { name: 'Sua pergunta' })
  const send = button('Enviar pergunta')
  const ai = page.getByRole('switch', { name: 'Usar IA' })
  const question = 'Quantos anúncios por conjunto?'
  try {
    await expect(prompts).toHaveCount(0)
    await input.fill(question)
    await expect(send).toBeDisabled()
    await input.press('Enter')
    await expect(input).toHaveValue(question)
    expect(posts).toEqual([])
  } finally {
    release()
  }
  await expect(ai).toHaveAttribute('aria-checked', 'true')
  await expect(prompts).toHaveCount(0)
  await expect(send).toBeEnabled()
  await send.click()
  await expect(page.locator('.material-result')).toContainText('O limite é cinco.')
  await ai.click()
  await expect(ai).toHaveAttribute('aria-checked', 'false')
  await button('Nova conversa').click()
  await expect(ai).toHaveAttribute('aria-checked', 'true')
  await expect(page.locator('.material-result')).toHaveCount(0)
  expect(posts).toEqual([true])
})

test('Perguntar mantém a busca local disponível sem modelo configurado', async ({ page }) => {
  const posts: boolean[] = []
  await page.route('**/api/notion/ask', (route) => {
    const req = route.request()
    if (req.method() === 'GET') return route.fulfill({ json: { model: null } })
    posts.push(req.postDataJSON().useAI)
    return route.fulfill({ json: { model: null, evidence: [passage], claims: [] } })
  })
  await page.goto('/#notion')
  await page.getByRole('button', { name: 'Perguntar', exact: true }).click()
  const input = page.getByRole('textbox', { name: 'Sua pergunta' })
  await input.fill('Quantos anúncios por conjunto?')
  await page.getByRole('button', { name: 'Enviar pergunta' }).click()
  await expect(page.locator('.material-result')).toContainText(passage.quote)
  expect(posts).toEqual([false])
})

test('Síntese conecta documentos citados e permite inspecionar cada referência sem repetir a consulta', async ({
  page,
}) => {
  let posts = 0
  const other = {
    ...passage,
    id: 'E2',
    docId: 'b'.repeat(32),
    title: 'M02 Plano de mídia',
    heading: 'Meta semanal',
    quote: 'A campanha exige sete anúncios ativos.',
  }
  const extra = {
    ...passage,
    id: 'E3',
    heading: 'Conjuntos',
    quote: 'Cada anúncio pertence a um único conjunto.',
  }
  await page.route('**/api/notion/ask', (route) => {
    if (route.request().method() === 'GET') return route.fulfill({ json: { model: 'teste/modelo' } })
    expect(route.request().postDataJSON().useAI).toBe(true)
    posts++
    return route.fulfill({
      json: {
        model: 'teste/modelo',
        evidence: [passage, other, extra],
        claims: [{ text: 'São necessários dois conjuntos.', sourceIds: ['E1', 'E2', 'E3'] }],
        insights: [
          {
            summary: 'Cada anúncio entra em um conjunto de até cinco.',
            relevance: 'O limite vale por conjunto, não por campanha.',
            sourceIds: ['E3', 'E1'],
          },
          {
            summary: 'O plano pede sete anúncios.',
            relevance: 'A meta é da campanha inteira.',
            sourceIds: ['E2'],
          },
        ],
        synthesis: {
          text: 'Com cinco anúncios no primeiro conjunto, sobram dois para o segundo.',
          sourceIds: ['E1', 'E2'],
        },
      },
    })
  })
  await page.goto('/#notion')
  await page.getByRole('button', { name: 'Perguntar', exact: true }).click()
  await expect(page.getByRole('switch', { name: 'Usar IA' })).toHaveAttribute('aria-checked', 'true')
  const input = page.getByRole('textbox', { name: 'Sua pergunta' })
  await input.fill('Quantos conjuntos para a campanha?')
  await input.press('Enter')
  await page.getByRole('button', { name: 'Origem da resposta' }).click()
  const panel = page.getByRole('dialog', { name: 'Origem da resposta' })
  const synthesis = panel.getByRole('region', { name: 'Síntese entre documentos' })
  await expect(synthesis).toBeVisible({ timeout: 10000 })
  await expect(synthesis).toContainText('sobram dois')
  await panel.getByRole('treeitem', { name: /Guia de anúncios/ }).click()
  await expect(panel.locator('blockquote')).toHaveText(extra.quote)
  await panel
    .getByRole('region', { name: 'Detalhe da fonte' })
    .getByRole('button', { name: /Ver trecho 1/ })
    .click()
  await expect(panel.locator('blockquote')).toHaveText(passage.quote)
  await synthesis.getByRole('button', { name: /Ver trecho 2/ }).click()
  await expect(panel.locator('blockquote')).toHaveText(other.quote)
  await expect(panel.getByRole('treeitem', { name: /Meta semanal/ })).toHaveAttribute('aria-selected', 'true')
  await panel.getByRole('button', { name: 'Reiniciar' }).click()
  await expect(synthesis).toBeHidden()
  expect(posts).toBe(1)
})
