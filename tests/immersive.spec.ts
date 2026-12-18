import { expect, test, type Page } from '@playwright/test'
import { fixture, second, source, unlinked } from './notion-fixture'

const current = (page: Page) => page.getByTestId('map-path').locator('[aria-current=location]')
const stage = (page: Page) => page.getByRole('application')
const zoom = (page: Page) => page.getByTestId('map-zoom')
const documentPanel = (page: Page) => page.getByRole('dialog', { name: 'Documento', exact: true })
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const press = (page: Page, name: string) => button(page, name).click()

test.describe('Navegação direta no mapa imersivo', () => {
  test.use({ viewport: { width: 1280, height: 720 }, reducedMotion: 'reduce' })

  test.beforeEach(async ({ page }) => {
    await fixture(page, 'expanded')
    await page.goto('/')
    await expect(stage(page)).toHaveAttribute('data-zoomed', 'false')
    await expect(stage(page)).toHaveAccessibleName(/9 metodologias e 10 documentos no mapa/)
    await page.evaluate(() => document.fonts.ready)
  })

  test('cliques no centro do mapa abrem a frente, a metodologia, o documento e a leitura em Markdown', async ({
    page,
  }) => {
    const map = stage(page)
    const { width, height } = (await map.boundingBox())!
    const center = { x: width / 2, y: height / 2 }
    await map.hover({ position: center })
    await expect(map.locator('[data-open=true]')).toContainText('Origem')
    await map.click({ position: center })
    await expect(current(page)).toHaveText('Origem')
    await map.hover({ position: center })
    await expect(map.locator('[data-open=true]')).toContainText('Guia 5')
    await map.click({ position: center })
    await expect(current(page)).toHaveText('M05 · Guia 5')
    await map.click({ position: center })
    await expect(current(page)).toHaveText('M05')
    await expect(page.getByTestId('map-detail')).toBeHidden()
    await page.mouse.move(3, 3)
    await expect(map.locator('[data-open=true]')).toHaveCount(0)
    const canvas = await map.locator('canvas').first().elementHandle()
    const level = await zoom(page).innerText()
    await press(page, 'Abrir M05')
    await expect(documentPanel(page).locator('.notion-markdown')).toContainText('Página 5')
    expect(await canvas.evaluate((node) => node.isConnected)).toBe(true)
    await press(page, 'Fechar documento')
    await expect(documentPanel(page)).toBeHidden()
    await expect(button(page, 'Abrir M05')).toBeFocused()
    await expect(zoom(page)).toHaveText(level)
    await expect(current(page)).toHaveText('M05')
    await press(page, 'Avançar')
    await expect(documentPanel(page).locator('.notion-markdown')).toContainText('Página 5')
    await page.keyboard.press('Escape')
    await expect(documentPanel(page)).toBeHidden()
    await expect(current(page)).toHaveText('M05')
    await expect(zoom(page)).toHaveText(level)
    await press(page, 'Voltar')
    await expect(current(page)).toHaveText('M05 · Guia 5')
    await press(page, 'Avançar')
    await expect(current(page)).toHaveText('M05')
  })

  test('roda, arraste, minimapa e retorno da lista preservam o enquadramento', async ({ page }) => {
    const map = stage(page)
    const mini = map.locator('canvas[aria-label="Minimapa"]')
    const frame = () => mini.evaluate((c: HTMLCanvasElement) => c.toDataURL())
    await page.mouse.move(640, 360)
    await page.mouse.wheel(0, -360)
    await expect(zoom(page)).toHaveText('2.2×')
    const before = await frame()
    await page.mouse.down()
    await page.mouse.move(570, 320, { steps: 6 })
    await expect(map).toHaveAttribute('data-dragging', 'true')
    await page.mouse.up()
    await expect.poll(async () => (await frame()) !== before).toBe(true)
    const dragged = await frame()
    const box = (await mini.boundingBox())!
    await mini.click({ position: { x: box.width * 0.75, y: box.height * 0.3 } })
    await expect.poll(async () => (await frame()) !== dragged).toBe(true)
    await page.mouse.move(3, 3)
    await page.evaluate(
      () =>
        new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
    )
    const position = await frame()
    await press(page, 'Lista')
    await expect(map).toBeHidden()
    await expect(page.locator('.ns-row:visible')).toHaveCount(11)
    await press(page, 'Voltar')
    await expect(map).toBeVisible()
    await expect(zoom(page)).toHaveText('2.2×')
    await expect.poll(async () => (await frame()) === position).toBe(true)
    await press(page, 'Avançar')
    await expect(page.locator('.ns-row:visible')).toHaveCount(11)
    await press(page, 'Mapa')
    await expect(map).toBeVisible()
    await expect(zoom(page)).toHaveText('2.2×')
    await expect.poll(async () => (await frame()) === position).toBe(true)
    await press(page, 'Enquadrar tudo')
    await expect(current(page)).toHaveText('Marketing')
    await expect(zoom(page)).toHaveText('1.0×')
  })

  test('avisos, apoios vinculados e documentos sem vínculo usam apenas a coleção do Notion', async ({
    page,
  }) => {
    await press(page, 'Só com avisos')
    await expect(stage(page)).toHaveAccessibleName(/1 metodologia e 2 documentos no mapa/)
    await press(page, 'Só com avisos')
    await press(page, 'Mostrar detalhes')
    const detail = page.getByTestId('map-detail')
    await expect(detail).toContainText('9 de 10')
    await expect(detail).toContainText('Apoio sem vínculo')
    await press(page, unlinked.title)
    await expect(documentPanel(page).locator('article h1')).toHaveText(unlinked.title)
    await press(page, 'Fechar documento')
    await expect(documentPanel(page)).toBeHidden()
    await expect(detail).toBeVisible()
    await expect(button(page, unlinked.title)).toBeFocused()
    await press(page, 'Explorar Origem')
    await press(page, 'Explorar M01 · ' + source.title)
    await press(page, 'Explorar Rotina · ' + second.title)
    await press(page, 'Abrir Rotina')
    await expect(documentPanel(page).locator('article h1')).toHaveText(second.title)
    await page.keyboard.press('Escape')
    await expect(documentPanel(page)).toBeHidden()
    await expect(detail).toBeVisible()
    await expect(current(page)).toHaveText('Rotina')
  })

  test('os atalhos do mapa abrem a lista com a camada solicitada e mantêm o caminho do mapa', async ({
    page,
  }) => {
    await press(page, 'Mostrar detalhes')
    await press(page, 'Explorar Origem')
    await press(page, 'Ocultar detalhes')
    for (const [layer, title] of [
      ['Governança', unlinked.title],
      ['Rotina', second.title],
    ]) {
      await press(page, layer + ' 1')
      await expect(stage(page)).toBeHidden()
      await expect(page.locator('.ns-row:visible')).toHaveCount(1)
      await expect(page.locator('.ns-row:visible')).toContainText(title)
      await press(page, 'Mapa')
      await expect(stage(page)).toBeVisible()
      await expect(current(page)).toHaveText('Origem')
    }
  })
})

for (const width of [390, 1280]) {
  test('Mapa e Lista preservam a posição, o filtro e as frentes recolhidas a ' + width + 'px', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.setViewportSize({ width, height: 640 })
    await fixture(page, 'fronts')
    await page.goto('/#documentos')
    const list = page.locator('.ns-scroll')
    const shared = page.getByRole('button', { name: /^CRM \+ Origem/ })
    await press(page, 'Status')
    await page.getByRole('menuitem', { name: 'Aprovado', exact: true }).click()
    await expect(page.locator('.ns-row:visible')).toHaveCount(10)
    await shared.click()
    await expect(shared).toHaveAttribute('aria-expanded', 'false')
    await expect(page.locator('.ns-row:visible')).toHaveCount(9)
    await page.evaluate(() => document.fonts.ready)
    const offset = await list.evaluate((el) => {
      el.scrollTop = 100
      return el.scrollTop
    })
    expect(offset).toBeGreaterThan(0)
    await expect(button(page, 'Mapa')).toBeInViewport({ ratio: 1 })
    await press(page, 'Mapa')
    await expect(stage(page)).toBeVisible()
    await expect(list).toBeHidden()
    await press(page, 'Lista')
    await expect(stage(page)).toBeHidden()
    await expect(shared).toHaveAttribute('aria-expanded', 'false')
    await expect(button(page, 'Aprovado')).toBeVisible()
    await expect(page.locator('.ns-row:visible')).toHaveCount(9)
    await expect(list).toHaveJSProperty('scrollTop', offset)
    const row = page.locator('.ns-row:visible').first()
    await expect(row).toBeInViewport({ ratio: 1 })
    const node = await row.elementHandle()
    await row.click()
    await expect(documentPanel(page).locator('article h1')).toBeVisible()
    expect(await node.evaluate((el) => el.isConnected)).toBe(true)
    await expect(list).toHaveJSProperty('scrollTop', offset)
    await press(page, 'Fechar documento')
    await expect(documentPanel(page)).toBeHidden()
    await expect(row).toBeFocused()
    await expect(list).toHaveJSProperty('scrollTop', offset)
    await expect(shared).toHaveAttribute('aria-expanded', 'false')
    await expect(button(page, 'Aprovado')).toBeVisible()
  })
}

test('o mapa mantém a metodologia aprovada em cinza mesmo com aviso e usa a cor do Notion no apoio', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await fixture(page)
  await page.route('**/api/notion/documents', (route) =>
    route.fulfill({ json: [{ ...source, statusColor: 'blue' }, { ...second, statusColor: 'pink' }] }),
  )
  await page.goto('/')
  const map = stage(page)
  await expect(map).toHaveAccessibleName(/1 metodologia e 2 documentos/)
  const colors = () => map.locator('canvas').first().evaluate((canvas: HTMLCanvasElement) => {
    const { width, height } = canvas
    const { data } = canvas.getContext('2d')!.getImageData(0, 0, width, height)
    // The gap between the two documents shows the methodology background at either zoom.
    const center = 4 * (Math.floor(height * 0.6) * width + Math.floor(width / 2))
    const [red, green, blueChannel, alpha] = data.subarray(center, center + 4)
    if (alpha !== 255 || red !== green || green !== blueChannel) return false
    let blue = 0, pink = 0
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i], g = data[i + 1], b = data[i + 2]
      if (b > g && g > r && b - r > 10) blue++
      if (r > b && b > g && r - g > 10) pink++
    }
    return blue < 1000 && pink > 1000
  })
  await expect.poll(colors).toBe(true)
  await press(page, 'Mostrar detalhes')
  await press(page, 'Explorar Origem')
  await press(page, 'Explorar M01 · ' + source.title)
  const details = page.getByTestId('map-detail')
  await expect(details.getByText('Aprovado', { exact: true })).toBeVisible()
  await expect(details).toContainText('1 de 2')
  await expect.poll(colors).toBe(true)

  // Check the same options in the collection and its document reader.
  await page.route('**/api/notion/documents/' + second.id, route =>
    route.fulfill({ json: { ...second, statusColor: 'pink' } }),
  )
  await press(page, 'Lista')
  const approved = page.locator('.ns-row').filter({ hasText: source.title })
  const draft = page.locator('.ns-row').filter({ hasText: second.title })
  await expect(approved.locator('.ns-status')).toHaveCSS('color', 'rgb(204, 203, 202)')
  await expect(draft.locator('.ns-status')).toHaveCSS('color', 'rgb(245, 141, 194)')
  await draft.click()
  await expect(documentPanel(page).locator('.ns-status')).toHaveCSS('color', 'rgb(245, 141, 194)')
})

test('uma metodologia compartilhada mantém a frente escolhida e conta uma vez no mapa', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await fixture(page, 'fronts')
  await page.goto('/')
  const detail = page.getByTestId('map-detail')
  const path = page.getByTestId('map-path')
  const method = 'M01 · ' + source.title
  await expect(stage(page)).toHaveAccessibleName(/9 metodologias e 10 documentos no mapa/)
  await press(page, 'Mostrar detalhes')
  for (const front of ['Origem', 'CRM']) {
    await expect(detail).toContainText('Marketing')
    await expect(detail).toContainText('9 de 10')
    await expect(button(page, 'Explorar ' + method)).toHaveCount(0)
    await press(page, 'Explorar ' + front)
    await expect(current(page)).toHaveText(front)
    await expect(detail).toContainText(front === 'CRM' ? '1 de 2' : '9 de 10')
    await press(page, 'Explorar ' + method)
    await expect(current(page)).toHaveText(method)
    await press(page, 'Abrir M01')
    await expect(documentPanel(page).locator('article h1')).toHaveText(source.title)
    await press(page, 'Fechar documento')
    await expect(documentPanel(page)).toBeHidden()
    await expect(detail).toBeVisible()
    await expect(current(page)).toHaveText(method)
    await path.getByRole('button', { name: front, exact: true }).click()
    await expect(current(page)).toHaveText(front)
    await stage(page).press('Escape')
    await expect(current(page)).toHaveText('Marketing')
  }

  await press(page, 'Frentes')
  await page.getByRole('menuitem', { name: 'CRM', exact: true }).click()
  await expect(stage(page)).toHaveAccessibleName(/1 metodologia e 2 documentos no mapa/)
  await expect(detail).toBeVisible()
  await expect(button(page, 'Explorar CRM')).toBeVisible()
  await expect(button(page, 'Explorar Origem')).toHaveCount(0)
  await press(page, 'Explorar CRM')
  await expect(button(page, 'Explorar ' + method)).toBeVisible()
  await expect(button(page, 'Explorar M02 · Guia 2')).toHaveCount(0)
})

test('uma frente de mesmo nome mantém a área escolhida após o redimensionamento', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await fixture(page)
  await page.route('**/api/notion/documents', (route) =>
    route.fulfill({ json: [{ ...source, area: ['Marketing', 'Vendas'] }, second] }),
  )
  await page.goto('/')
  await expect(current(page)).toHaveText('Áreas')
  await expect(stage(page)).toHaveAccessibleName(/1 metodologia e 2 documentos no mapa/)
  await press(page, 'Mostrar detalhes')
  await press(page, 'Explorar Vendas')
  await press(page, 'Explorar Origem')
  await press(page, 'Explorar M01 · ' + source.title)
  await expect(current(page)).toHaveText('M01 · ' + source.title)
  await page.setViewportSize({ width: 390, height: 844 })
  for (const parent of ['Origem', 'Vendas', 'Áreas']) {
    await stage(page).press('Escape')
    await expect(current(page)).toHaveText(parent)
  }
})

test('o tour usa os níveis e a rotina da base e retorna ao mapa', async ({ page }) => {
  await fixture(page)
  await page.goto('/')
  await press(page, 'Iniciar tour')
  await expect(current(page)).toHaveText('Origem', { timeout: 6000 })
  await expect(current(page)).toHaveText('M01 · ' + source.title, { timeout: 6000 })
  await expect(current(page)).toHaveText('M01', { timeout: 6000 })
  await expect(current(page)).toHaveText('Rotina', { timeout: 6000 })
  await expect(button(page, 'Iniciar tour')).toBeVisible({ timeout: 8000 })
  await expect(current(page)).toHaveText('Marketing')
  await expect(zoom(page)).toHaveText('1.0×')
})
