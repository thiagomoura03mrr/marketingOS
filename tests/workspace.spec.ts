import { expect, test, type Page } from '@playwright/test'
import { fixture, source } from './notion-fixture'

const errors = new WeakMap<Page, string[]>()
const desktops = [
  [1024, 680],
  [1280, 720],
  [1389, 917],
  [1440, 900],
  [1728, 1117],
] as const
const stage = (page: Page) => page.getByRole('application')
const canvas = (page: Page) => stage(page).locator('canvas').first()
const mini = (page: Page) => stage(page).locator('[aria-label="Minimapa"]')
const zoom = (page: Page) => page.getByTestId('map-zoom')
const current = (page: Page) => page.getByTestId('map-path').locator('[aria-current="location"]')
const detail = (page: Page) => page.getByTestId('map-detail')
const explore = (page: Page, name: string) =>
  detail(page)
    .getByRole('button', { name: 'Explorar ' + name })
    .click()

function button(page: Page, name: string) {
  return page.getByRole('button', { name, exact: true })
}
const click = (page: Page, name: string) => button(page, name).click()
const shot = async (page: Page, name: string) => {
  if (!process.env.VISUAL) return
  await page.mouse.move(2, 10)
  await page.waitForTimeout(380)
  await page.screenshot({ path: '/private/tmp/murano-' + name + '.png' })
}

test.describe('imersão inicial', { tag: '@imersivo' }, () => {
  test.use({ reducedMotion: 'reduce' })

  test.beforeEach(async ({ page, baseURL }) => {
    const messages: string[] = []
    errors.set(page, messages)
    page.on('pageerror', (err) => messages.push(err.message))
    page.on('console', (m) => {
      if (m.type() === 'error' || m.type() === 'warning') messages.push(m.text())
    })
    page.on('request', (r) => {
      if (!r.url().startsWith(baseURL + '/') && !r.url().startsWith('data:')) messages.push(r.url())
    })
    await fixture(page, 'expanded')
    await page.goto('/')
    await expect(canvas(page)).toBeVisible()
    await expect(stage(page)).toHaveAccessibleName(/9 metodologias e 10 documentos no mapa/)
    await expect(current(page)).toHaveText('Marketing')
    await page.evaluate(() => document.fonts.ready)
  })
  test.afterEach(async ({ page }) => expect(errors.get(page)).toEqual([]))
  for (const [width, height] of desktops) {
    test.describe(width + ' × ' + height, () => {
      test.use({ viewport: { width, height } })
      test('mapa ocupa toda a área de trabalho e o painel opcional preserva o nível atual', async ({ page }) => {
        const fullCanvas = async () => {
          const rail = page.getByRole('complementary', { name: 'Menu do MarketingOS' })
          const bar = page.locator('main > .ds-bar')
          await expect(rail).toBeVisible()
          await expect(bar).toBeVisible()
          const side = (await rail.boundingBox())!
          const top = (await bar.boundingBox())!
          expect(side).toEqual({ x: 0, y: 0, width: Math.min(408, Math.max(304, width / 4)), height })
          expect(top.x).toBe(side.width)
          expect(top.y).toBe(0)
          expect(top.width).toBe(width - side.width)
          await expect(detail(page)).toBeHidden()
          await expect.poll(() => canvas(page).boundingBox()).toEqual({
            x: side.width, y: top.height, width: width - side.width, height: height - top.height,
          })
          await expect
            .poll(() =>
              page.evaluate(() => [
                document.documentElement.scrollWidth,
                document.documentElement.scrollHeight,
              ]),
            )
            .toEqual([width, height])
          await expect(current(page)).toBeInViewport({ ratio: 1 })
        }
        await fullCanvas()
        await shot(page, 'immersive' + width)
        for (const name of [
          'Configurações',
          'Transcrição',
          'Ajuda e atalhos',
          'Mapa',
          'Mostrar detalhes',
          'Buscar no conhecimento',
          'Perguntar',
          'Lista',
          'Iniciar tour',
          'Aumentar zoom',
          'Diminuir zoom',
          'Enquadrar tudo',
        ]) {
          const control = button(page, name)
          await expect(control).toBeInViewport({ ratio: 1 })
          // Garante que um controle flutuante não intercepta o clique de outro.
          if (await control.isEnabled()) await control.click({ trial: true })
        }
        await click(page, 'Mostrar detalhes')
        await expect(detail(page)).toBeInViewport({ ratio: 1 })
        await expect(detail(page)).toContainText('9 de 10')
        await explore(page, 'Origem')
        await expect(current(page)).toHaveText('Origem')
        await explore(page, 'M01 · ' + source.title)
        await expect(current(page)).toHaveText('M01 · ' + source.title)
        await expect(detail(page)).toContainText('1 de 2')
        if (width === 1024 || width === 1440) await shot(page, 'immersive-panel' + width)
        await click(page, 'Ocultar detalhes')
        await fullCanvas()
        await expect(current(page)).toHaveText('M01 · ' + source.title)
        await expect(mini(page)).toBeInViewport()
        const level = await zoom(page).innerText()
        await click(page, 'Lista')
        await expect(stage(page)).toBeHidden()
        await expect(page.locator('.ns-row:visible')).toHaveCount(11)
        await click(page, 'Mapa')
        await fullCanvas()
        await expect(current(page)).toHaveText('M01 · ' + source.title)
        await expect(zoom(page)).toHaveText(level)
        await click(page, 'Enquadrar tudo')
        await expect(zoom(page)).toHaveText('1.0×')
        await expect(current(page)).toHaveText('Marketing')
      })
    })
  }
})

const demo = /amostra|prévia local|restaurar prévia|simulaç|fonte simulada|fictício|\bPOPs\b|rascunho antigo/i

for (const hash of ['#amostra', '#desconhecido']) {
  test('o endereço antigo ' + hash + ' abre só as metodologias da API', async ({ page }) => {
    await fixture(page)
    await page.addInitScript(() => {
      localStorage.setItem(
        'murano.preview.v1',
        JSON.stringify({ simulate: true, hideMini: true, drafts: { M05: { text: 'Rascunho antigo' } } }),
      )
    })
    await page.goto('/' + hash)
    await expect(page).toHaveURL(/#metodologias$/)
    await expect(stage(page)).toHaveAccessibleName(/1 metodologia e 2 documentos no mapa/)
    await click(page, 'Mostrar detalhes')
    await explore(page, 'Origem')
    await expect(detail(page)).toContainText(source.title)
    await expect(page.locator('body')).not.toContainText(demo)
    await click(page, 'Lista')
    await expect(page.locator('.ns-row')).toHaveCount(2)
    await expect(page.locator('body')).not.toContainText(demo)
    await page.keyboard.press('Control+k')
    const search = page.getByRole('textbox', { name: 'Buscar documentos' })
    await expect(search).toBeFocused()
    await search.fill('Rascunho antigo')
    await expect(page.getByText('Nenhum documento com esses filtros')).toBeVisible()
    await expect(page.locator('.ns-row')).toHaveCount(0)
  })
}

for (const mode of ['missing', 'empty'] as const) {
  test('sem conteúdo importado, o mapa orienta a próxima ação · ' + mode, async ({ page }) => {
    await fixture(page, mode)
    await page.goto('/')
    await expect(page).toHaveURL(/#metodologias$/)
    const action = mode === 'missing' ? 'Abrir configurações' : 'Ver documentos'
    await expect(button(page, action)).toBeVisible()
    await expect(stage(page)).toHaveCount(0)
    await expect(page.locator('body')).not.toContainText(demo)
    // Local meetings remain available without a Notion connection or any imported pages.
    await click(page, 'Transcrição')
    await page.getByRole('menuitem', { name: 'Gravar presencialmente' }).click()
    await expect(button(page, 'Importar áudio')).toBeVisible()
    await click(page, 'Fechar painel')
    await click(page, action)
    if (mode === 'missing') {
      const settings = page.getByRole('dialog', { name: 'Configurações' })
      await expect(settings.getByRole('heading', { name: 'Conectar o Notion' })).toBeVisible()
      await expect(settings.getByRole('button', { name: 'Importar do Notion' })).toBeVisible()
    } else {
      await expect(page).toHaveURL(/#documentos$/)
      await expect(page.getByRole('heading', { name: 'Nenhuma página ativa encontrada' })).toBeVisible()
    }
    await expect(page.locator('.ns-row')).toHaveCount(0)
    await expect(page.locator('body')).not.toContainText(demo)
  })
}

test('se a API local falhar, o mapa permite tentar de novo sem carregar dados de exemplo', async ({
  page,
}) => {
  await fixture(page)
  await page.route('**/api/notion/status', (route) => route.abort())
  await page.goto('/')
  await expect(page).toHaveURL(/#metodologias$/)
  await expect(button(page, 'Tentar novamente')).toBeVisible()
  await expect(stage(page)).toHaveCount(0)
  await expect(page.locator('body')).not.toContainText(demo)
  await page.unroute('**/api/notion/status')
  await click(page, 'Tentar novamente')
  await expect(stage(page)).toHaveAccessibleName(/1 metodologia e 2 documentos no mapa/)
})

test('ajuda e configurações não oferecem exemplos, simulação ou restauração de dados', async ({ page }) => {
  await fixture(page)
  await page.goto('/#documentos')
  await expect(page.locator('.ns-row')).toHaveCount(2)
  await click(page, 'Configurações')
  const settings = page.getByRole('dialog', { name: 'Configurações' })
  await expect(settings).toContainText('Notion')
  await expect(settings).not.toContainText(demo)
  await expect(button(page, 'Abrir M05')).toHaveCount(0)
  const hideMini = settings.getByRole('switch', { name: 'Ocultar minimapa' })
  await hideMini.click()
  await expect(hideMini).toBeChecked()
  await page.keyboard.press('Escape')
  await expect(settings).toBeHidden()
  await click(page, 'Ajuda e atalhos')
  const help = page.getByRole('dialog', { name: 'Ajuda e atalhos' })
  await expect(help).toBeVisible()
  await expect(help).not.toContainText(demo)
  await expect(help).not.toContainText(/sete anúncios|editar|reorganizar|modo foco|alternar foco|menu lateral/i)
  await page.keyboard.press('Escape')
  await expect(help).toBeHidden()
  await page.reload()
  await click(page, 'Configurações')
  await expect(hideMini).toBeChecked()
})
