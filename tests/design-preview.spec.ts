import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { fixture } from './notion-fixture'

test.use({ reducedMotion: 'reduce' })

test('a prévia abre nas configurações e preserva a visualização e o tema da lista', async ({ page }) => {
  await fixture(page)
  await page.goto('/#documentos')
  const settings = page.getByRole('button', { name: 'Configurações' })
  await expect(settings).toBeVisible()
  const initial = await settings.evaluate(el => getComputedStyle(el).backgroundColor)
  await settings.click()
  await page.getByRole('link', { name: 'Design System' }).click()
  await expect(page.getByRole('heading', { name: 'Design System' })).toBeVisible()
  await expect(page.locator('.ds-preview')).toHaveCSS('background-color', 'rgb(32, 31, 31)')
  await expect(page.locator('.ds-sidebar')).toHaveCSS('background-color', 'rgb(41, 40, 40)')
  await page.getByRole('link', { name: 'Voltar ao MarketingOS' }).click()
  await expect(page).toHaveURL(/#documentos$/)
  // The catalog return link now occupies the same location as the workspace footer.
  await settings.hover()
  await expect(settings).toHaveCSS('background-color', 'rgb(52, 51, 50)')
  await page.mouse.move(2, 2)
  await expect(settings).toHaveCSS('background-color', initial)
  await expect(page.locator('.ds-workspace .ds-sidebar')).toHaveCSS('background-color', 'rgb(41, 40, 40)')
  await expect(page.locator('.ds-preview')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Lista', exact: true })).toHaveAttribute('aria-pressed', 'true')
})

test('busca, cópia, filtro e download usam os tokens da prévia', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto('/#design-system')
  await expect(page.locator('.ds-covers')).toBeVisible()
  await page.keyboard.press('Control+k')
  const field = page.getByRole('searchbox', { name: 'Buscar seções ou tokens' })
  await expect(field).toBeFocused()
  await field.fill('midia')
  await expect(page.getByRole('dialog').getByRole('link', { name: 'Análise de mídia' })).toBeVisible()
  await field.press('Escape')
  await expect(field).toBeHidden()
  await page.keyboard.press('Control+k')
  await field.fill('--surface-page')
  await field.press('Enter')
  await expect(page.getByRole('status')).toHaveText('Copiado')
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe('var(--surface-page)')
  await page.locator('.ds-covers a').first().click()
  await page.getByRole('searchbox', { name: 'Filtrar cores' }).fill('status-error-text')
  await expect(page.locator('.ds-token')).toHaveCount(1)
  await page.getByTitle('Copiar valor de status-error-text').click()
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe('#e6918f')
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Baixar tokens CSS' }).click()
  const css = await readFile(await (await download).path(), 'utf8')
  expect(css).toContain(':root {')
  expect(css).not.toContain('.ds-preview')
  const theme = await readFile('src/design-system/preview/tokens.css', 'utf8')
  expect(css).toBe(theme)
})

test('a análise, as campanhas e o resumo usam o mesmo período e respeitam privacidade', async ({ page }) => {
  await page.goto('/#design-system/analise')
  await page.getByRole('button', { name: 'Mês anterior' }).click()
  await expect(page.locator('.ds-snapshot')).toContainText('Nov 2026')
  await expect(page.locator('.ds-revenue')).toHaveText(await page.locator('.dsa-kpis dd').first().innerText())
  await page.getByRole('button', { name: 'Ver campanha' }).click()
  await expect(page.locator('.dsa-child')).toHaveCount(2)
  await page.getByRole('button', { name: 'Ocultar valores' }).click()
  await expect(page.locator('.ds-revenue')).toHaveText('R$ ••••••')
  await expect(page.getByRole('table')).not.toContainText(/\d,\d\d/)
  await expect(page.locator('.dsa-kpis svg')).toHaveCount(0)
  await page.locator('.ds-sidebar').getByRole('link', { name: 'Componentes' }).click()
  await expect(page.locator('.ds-editorial')).toContainText('Indicadores de novembro')
  await expect(page.locator('.ds-figure svg')).toHaveCount(0)
})

test('assistente e fonte manual são simulações locais', async ({ page }) => {
  const requests: string[] = []
  page.on('request', request => { if (request.method() !== 'GET') requests.push(request.url()) })
  await page.goto('/#design-system/assistente')
  await page.getByRole('button', { name: 'Criativos' }).click()
  await page.getByRole('textbox', { name: 'Pergunta de exemplo' }).press('Enter')
  await expect(page.getByText('Resposta de exemplo')).toBeVisible()
  await page.getByRole('link', { name: 'Briefing de criativos' }).click()
  await page.getByRole('button', { name: 'Adicionar fonte' }).click()
  await page.getByRole('textbox', { name: 'Nome da fonte' }).fill('Guia de teste')
  await page.getByRole('button', { name: 'Adicionar', exact: true }).click()
  await page.getByRole('button', { name: 'Remover Guia de teste' }).click()
  await expect(page.getByText('Guia de teste')).toHaveCount(0)
  expect(requests).toEqual([])
})

for (const width of [320, 390]) {
  test('menu móvel sem rolagem horizontal em ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 760 })
    await page.goto('/#design-system')
    const pages = {
      cores: 'Cores', tipografia: 'Tipografia', layout: 'Espaçamento e layout', componentes: 'Componentes',
      assistente: 'Assistente', analise: 'Análise de mídia', fontes: 'Fontes de informação',
    }
    for (const [id, label] of Object.entries(pages)) {
      await page.getByRole('button', { name: 'Abrir menu' }).click()
      const menu = page.getByRole('dialog', { name: 'Navegação' })
      await menu.getByRole('link', { name: label, exact: true }).click()
      await expect(menu).toBeHidden()
      await expect(page).toHaveURL(url => url.hash === '#design-system/' + id)
      await expect(page.locator('.ds-canvas')).toHaveAttribute('data-page', id)
      await expect.poll(() => page.locator('.ds-canvas').evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0)
    }
  })
}
