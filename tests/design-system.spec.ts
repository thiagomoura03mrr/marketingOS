import { expect, test, type Locator, type Page } from '@playwright/test'
import { fixture } from './notion-fixture'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const appearance = (control: Locator) =>
  control.evaluate((node) => {
    const css = getComputedStyle(node)
    return [css.backgroundColor, css.color, css.height, css.borderRadius, css.font, css.letterSpacing]
  })

test.use({ reducedMotion: 'reduce' })

test('as ações do mapa e da biblioteca compartilham o tema, inclusive nos painéis', async ({ page }) => {
  await fixture(page, 'expanded')
  await page.goto('/')
  const ask = button(page, 'Perguntar')
  const search = button(page, 'Buscar no conhecimento')
  await expect(ask).toBeVisible()
  await page.evaluate(() => {
    document.documentElement.style.setProperty('--primary', 'rgb(241 248 255)')
    document.documentElement.style.setProperty('--surface', 'rgb(21 24 27)')
  })
  await expect(ask).toHaveCSS('background-color', 'rgb(241, 248, 255)')
  await expect(page.getByRole('application')).toHaveCSS('background-color', 'rgb(21, 24, 27)')
  const primary = await appearance(ask)
  await search.click()
  await expect(page.getByRole('textbox', { name: 'Buscar documentos' })).toBeFocused()
  await expect(page.locator('.ns-row')).toHaveCount(11)
  expect(await appearance(ask)).toEqual(primary)
  await ask.click()
  await expect(page.getByRole('dialog')).toHaveCSS('background-color', 'rgb(21, 24, 27)')
  await page.keyboard.press('Escape')
  await expect(ask).toBeFocused()
  await page.keyboard.press('Control+k')
  await expect(page.getByRole('textbox', { name: 'Buscar documentos' })).toBeFocused()
})

test('o menu flutuante aceita o teclado e devolve o foco ao fechar o painel no celular', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await fixture(page, 'expanded')
  await page.goto('/')
  const toggle = button(page, 'Configurações')
  await toggle.press('Enter')
  const settings = page.getByRole('dialog', { name: 'Configurações' })
  await expect(settings).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(settings).toBeHidden()
  await expect(toggle).toBeFocused()
  await button(page, 'Mapa').press('ArrowRight')
  await expect(button(page, 'Lista')).toHaveAttribute('aria-pressed', 'true')
  await expect(button(page, 'Lista')).toBeFocused()
  await expect(page.locator('.ns-row:visible')).toHaveCount(11)
  const row = page.locator('.ns-row').first()
  await row.press('Enter')
  await expect(page.locator('.notion-markdown')).toBeVisible()
  await button(page, 'Fechar documento').click()
  await expect(row).toBeFocused()
  await button(page, 'Lista').press('ArrowLeft')
  await expect(button(page, 'Mapa')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('application')).toBeVisible()
  await expect(button(page, 'Mapa')).toBeFocused()
})

for (const width of [320, 390, 1280]) {
  test('menu flutuante e painel de leitura sem sobreposição a ' + width + 'px', async ({ page }) => {
    await page.setViewportSize({ width, height: 720 })
    await fixture(page, 'expanded')
    await page.goto('/')
    const views = page.getByRole('group', { name: 'Visualização', exact: true })
    const map = page.getByRole('application')
    const list = page.locator('.ns-scroll')
    const reader = page.getByRole('dialog', { name: 'Documento', exact: true })
    const checkMenu = async (view: 'Mapa' | 'Lista') => {
      await expect(views).toBeVisible()
      await expect(page.locator('.ds-workspace > .ds-sidebar')).toHaveCount(width > 960 ? 1 : 0)
      await expect(button(page, 'Abrir menu')).toHaveCount(width > 960 ? 0 : 1)
      await expect(
        page.getByRole('button', { name: /^(Notion|Fontes|POPs|Abrir navegação|(?:Sair do )?modo foco)$/i }),
      ).toHaveCount(0)
      const modes = ['Mapa', 'Lista']
      await expect(views.getByRole('button')).toHaveCount(modes.length)
      for (const name of modes) {
        const control = views.getByRole('button', { name, exact: true })
        await expect(control).toHaveAttribute('aria-pressed', String(view === name))
      }
      for (const name of [...modes, 'Ajuda e atalhos', 'Configurações', 'Perguntar']) {
        const control = button(page, name)
        await expect(control).toBeInViewport({ ratio: 1 })
        await control.click({ trial: true })
      }
      await expect
        .poll(() =>
          page
            .locator('main, .ns-scroll:visible')
            .evaluateAll((nodes) => nodes.every((node) => node.scrollWidth <= node.clientWidth + 1)),
        )
        .toBe(true)
    }
    await expect(map).toBeVisible()
    await checkMenu('Mapa')
    await button(page, 'Lista').click()
    await expect(map).toBeHidden()
    await expect(list).toBeVisible()
    await checkMenu('Lista')
    const row = page.locator('.ns-row').first()
    await row.click()
    await expect(reader).toBeVisible()
    await expect(reader.locator('.notion-reader__scroll')).toBeVisible()
    await expect(reader).toHaveAttribute('data-side', 'right')
    await expect(views).toBeHidden()
    await expect(list).toBeVisible()
    const box = (await reader.boundingBox())!
    expect(Math.abs(box.x + box.width - width)).toBeLessThan(2)
    expect(box.height).toBeCloseTo(720, 0)
    await expect.poll(() =>
      reader.evaluate((dialog) => [dialog, ...dialog.querySelectorAll('.notion-reader__tools, .notion-reader__scroll')]
        .every((node) => node.scrollWidth <= node.clientWidth + 1)),
    ).toBe(true)
    for (const name of ['Leitura', 'Markdown', 'Perguntar', 'Copiar Markdown', 'Fechar documento']) {
      const control = reader.getByRole('button', { name, exact: true })
      await expect(control).toBeInViewport({ ratio: 1 })
      await control.click({ trial: true })
    }
    await reader.getByRole('link', { name: 'Abrir no Notion' }).click({ trial: true })
    if (width === 1280) {
      expect(box.x).toBeGreaterThan(0)
      await button(page, 'Expandir documento').click()
      await expect.poll(async () => (await reader.boundingBox())?.width).toBeGreaterThan(box.width)
      await button(page, 'Recolher documento').click()
      await expect.poll(async () => (await reader.boundingBox())?.width).toBe(box.width)
    }
    await button(page, 'Fechar documento').click()
    await expect(reader).toBeHidden()
    await expect(row).toBeFocused()
    await button(page, 'Avançar').click()
    await expect(reader.locator('.notion-markdown')).toBeVisible()
    if (width === 1280) await page.mouse.click(8, 360)
    else await page.keyboard.press('Escape')
    await expect(reader).toBeHidden()
    await expect(page).toHaveURL(/#documentos$/)
    await checkMenu('Lista')
    await button(page, 'Mapa').click()
    await expect(map).toBeVisible()
  })
}

test('Perguntar abre sobre o documento e Esc fecha apenas o painel superior', async ({ page }) => {
  await fixture(page)
  await page.goto('/#documentos')
  const row = page.locator('.ns-row').first()
  await row.click()
  const reader = page.getByRole('dialog', { name: 'Documento', exact: true })
  const ask = reader.getByRole('button', { name: 'Perguntar', exact: true })
  await reader.getByRole('button', { name: 'Markdown', exact: true }).click()
  await ask.click()
  const panel = page.getByRole('dialog', { name: 'Perguntar', exact: true })
  await expect(panel.getByRole('switch', { name: 'Só este documento' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(panel).toBeHidden()
  await expect(reader.locator('.notion-reader__raw')).toBeVisible()
  await expect(ask).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(reader).toBeHidden()
  await expect(row).toBeFocused()
  await expect(page).toHaveURL(/#documentos$/)
})

test('os controles de zoom aceitam setas e o minimapa deixa os filtros livres', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await fixture(page, 'expanded')
  await page.goto('/')
  const plus = button(page, 'Aumentar zoom')
  await button(page, 'Diminuir zoom').press('ArrowRight')
  await expect(plus).toBeFocused()
  await plus.press('Enter')
  await expect(page.getByRole('application')).toHaveAttribute('data-zoomed', 'true')
  const mini = page.locator('canvas[aria-label="Minimapa"]')
  const filters = page.getByRole('group', { name: 'Visualização', exact: true })
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 720 })
    await expect
      .poll(async () => {
        const [a, b] = await Promise.all([mini.boundingBox(), filters.boundingBox()])
        return a && b && (
          a.y + a.height <= b.y || b.y + b.height <= a.y ||
          a.x + a.width <= b.x || b.x + b.width <= a.x
        )
      })
      .toBe(true)
    const crumb = page.getByTestId('map-path')
    await expect.poll(() => crumb.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true)
  }
})

test('o atalho para ler a metodologia fica livre entre o minimapa e o zoom', async ({ page }) => {
  await fixture(page, 'fronts')
  await page.goto('/')
  await button(page, 'Mostrar detalhes').click()
  await button(page, 'Explorar Origem').click()
  await page.getByRole('button', { name: /^Explorar M01/ }).click()
  await button(page, 'Ocultar detalhes').click()
  const dock = page.getByRole('group', { name: 'Visualização', exact: true })
  const read = button(page, 'Abrir M01')
  const zoom = page.getByRole('group', { name: 'Zoom do mapa' })
  const mini = page.locator('canvas[aria-label="Minimapa"]')
  for (const width of [320, 390, 630, 631, 640, 730, 836, 1024]) {
    await page.setViewportSize({ width, height: 780 })
    await expect.poll(async () => {
      const [a, b, c, d] = await Promise.all([mini, dock, read, zoom].map((item) => item.boundingBox()))
      return !!(a && b && c && d && (a.y + a.height <= b.y || a.x + a.width <= b.x)
        && (d.y + d.height <= c.y || c.x + c.width <= d.x))
    }).toBe(true)
    await read.click({ trial: true })
  }
})
