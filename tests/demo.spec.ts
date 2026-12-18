import { test, expect, type Page } from '@playwright/test'

test.use({ reducedMotion: 'reduce' })

async function visit(page: Page, path = '') {
  await page.goto('/#mvp' + (path ? '/' + path : ''))
  await expect(page.locator('.mo-demo main h1').first()).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
}
async function checkWidth(page: Page) {
  const broken = await page
    .locator('.ds-preview, .ds-canvas, .ds-content, .ds-modal[open], .mo-sheet-body, .mo-head, .mo-row, .ds-bar')
    .evaluateAll((els) =>
      els
        .filter((node) => node.clientWidth && node.scrollWidth > node.clientWidth + 1)
        .map((node) => [node.className, node.clientWidth, node.scrollWidth]),
    )
  expect.soft(broken, page.url()).toEqual([])
}
async function shot(page: Page, name: string) {
  if (!process.env.MVP_SHOTS) return
  await page.screenshot({ path: process.env.MVP_SHOTS + '/' + name + '.png', animations: 'disabled' })
}
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const dialog = (page: Page) => page.locator('dialog[open]').last()

for (const width of [1440, 1280, 970, 768, 390, 320]) {
  test('telas e painéis cabem em ' + width, async ({ page }) => {
    test.setTimeout(120000)
    const errors: string[] = []
    const calls: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('request', (req) => {
      if (req.url().includes('/api/') || req.method() !== 'GET') calls.push(req.url())
    })
    await page.setViewportSize({ width, height: width >= 1400 ? 900 : width >= 960 ? 740 : 844 })
    for (const path of [
      '',
      'criativos',
      'decisoes',
      'decisoes/conceitos',
      'decisoes/vencedor',
      'decisoes/frequencia',
      'decisoes/cro',
      'decisoes/crm',
      'mapa',
      'mapa/meta',
      'mapa/lista',
      'reunioes',
      'reunioes/midia',
      'fontes',
      'murano',
      'resultados',
      'assistente',
    ]) {
      await visit(page, path)
      await checkWidth(page)
      if (
        width === 1440 ||
        width === 390 ||
        (width === 1280 && ['', 'criativos', 'decisoes/conceitos'].includes(path))
      )
        await shot(page, width + '-' + (path || 'hoje').replace('/', '-'))
      if (path === 'criativos') {
        await page.locator('.mo-ad').nth(1).click()
        await expect(dialog(page)).toContainText('Salvar classificação')
        await checkWidth(page)
        if ([1440, 390].includes(width)) await shot(page, width + '-ad')
        await page.keyboard.press('Escape')
      }
      if (path === 'decisoes/conceitos') {
        await button(page, 'Preparar tarefa').click()
        await checkWidth(page)
        if ([1440, 390].includes(width)) await shot(page, width + '-task')
        await page.keyboard.press('Escape')
      }
    }
    expect(errors).toEqual([])
    expect(calls).toEqual([])
  })
}

test('classificar pelo caso atualiza gráfico, galeria, resposta e registro da sessão', async ({ page }) => {
  const calls: string[] = []
  page.on('request', (req) => {
    if (req.url().includes('/api/') || req.method() !== 'GET') calls.push(req.url())
  })
  await visit(page)
  await page.locator('.mo-case-row').first().click()
  await expect(page.locator('.mo-mix')).toContainText('60%')
  await page.getByLabel('Base de cálculo').selectOption('Só classificados')
  await expect(page.locator('.mo-mix')).toContainText('72,3%')
  await page.getByRole('button', { name: /Elos que ficam/ }).click()
  await button(page, 'Presente').click()
  await expect(button(page, 'Salvar classificação')).toBeDisabled()
  await dialog(page).getByRole('checkbox').check()
  await button(page, 'Salvar classificação').click()
  await page.getByLabel('Base de cálculo').selectOption('Total rastreado')
  await expect(page.locator('.mo-mix')).toContainText('71%')
  await button(page, 'Perguntar ao assistente').click()
  await button(page, 'Quanto ainda falta classificar?').click()
  await expect(dialog(page).locator('.dsx-answer')).toContainText('71%')
  await expect(dialog(page).locator('.dsx-answer')).toContainText('A23')
  await page.keyboard.press('Escape')
  await page.reload()
  await expect(page.locator('.mo-mix')).toContainText('71%')
  await page.getByRole('link', { name: 'Ver todas' }).click()
  await page.getByLabel('Filtrar por conceito').selectOption('Pendente')
  await expect(page.locator('.mo-ad')).toHaveCount(1)
  await expect(page.locator('.mo-ad')).toContainText('A23')
  await button(page, 'Demonstração').click()
  await button(page, 'Reiniciar exemplo').click()
  await button(page, 'Reiniciar demonstração').click()
  await expect(page.locator('.mo-feature')).toContainText('60%')
  expect(calls).toEqual([])
})

test('rascunho, evidência alterada, aprovação, revisão e conclusão', async ({ page }) => {
  await visit(page, 'decisoes/vencedor')
  await page.getByLabel('Modelo de atribuição').selectOption('Last click da loja')
  await expect(page.locator('.mo-evidence')).toContainText('Não atingido')
  await page.getByLabel('Simular orçamento histórico').selectOption('8000')
  await expect(page.locator('.mo-evidence')).toContainText('15%')
  await button(page, 'Preparar tarefa').click()
  await dialog(page).getByLabel('Responsável').fill('Pessoa de teste')
  await button(page, 'Salvar rascunho').click()
  await expect(page.locator('.mo-next')).toContainText('Pessoa de teste')
  await page.getByLabel('Modelo de atribuição').selectOption('Meta Ads')
  await expect(button(page, 'Revisar e aprovar')).toHaveCount(0)
  await button(page, 'Editar rascunho').click()
  await button(page, 'Salvar rascunho').click()
  await button(page, 'Revisar e aprovar').click()
  await button(page, 'Aprovar tarefa').click()
  await button(page, 'Revisar tarefa').click()
  await button(page, 'Salvar rascunho').click()
  await button(page, 'Revisar e aprovar').click()
  await button(page, 'Aprovar tarefa').click()
  await button(page, 'Registrar resultado').click()
  await dialog(page).getByLabel('Resultado observado e mudanças simultâneas').fill('Mudança de janela')
  await dialog(page).getByLabel('Conclusão e próximo passo').fill('Refazer a comparação')
  await button(page, 'Concluir decisão').click()
  await expect(page.locator('.mo-next')).toContainText('Inconclusivo')
  await expect(page.locator('.mo-history')).toContainText('Last click da loja')
  await button(page, 'Reabrir decisão').click()
  await expect(button(page, 'Preparar tarefa')).toBeVisible()
})

test('consulta M07 a partir do mapa e alterna público e janela sem substituir a falta de alcance por zero', async ({
  page,
}) => {
  await visit(page, 'mapa')
  const stage = page.getByRole('application')
  await expect(stage).toHaveAccessibleName(/10 metodologias e 10 documentos no mapa/)
  await button(page, 'Mostrar detalhes').click()
  await button(page, 'Explorar Meta Ads').click()
  await button(page, 'Explorar M07 · Gerenciamento de frequência').click()
  await expect(stage).toHaveAttribute('data-zoomed', 'true')
  await shot(page, 'metodologia')
  await button(page, 'Abrir M07').click()
  await expect(dialog(page).getByRole('table')).toContainText('até 15×')
  await button(page, 'Aplicação').click()
  await dialog(page)
    .getByRole('link', { name: /campanha/ })
    .click()
  await expect(page.locator('.mo-meter')).toContainText('Alcance pendente')
  await button(page, 'Simular coleta de alcance').click()
  await expect(page.locator('.mo-meter')).toContainText('Acima da faixa')
  await page.getByLabel('Público da campanha').selectOption('Remarketing')
  await expect(page.locator('.mo-meter')).toContainText('Dentro da faixa')
  await page.getByLabel('Janela de frequência').selectOption('30')
  await expect(page.locator('.mo-meter')).toContainText('até 15×')
  await page.getByRole('button', { name: /Gerenciamento de frequência/ }).click()
  await expect(dialog(page).locator('[data-mark="true"]')).toHaveText('até 15×')
})

test('busca e reunião deixam proposta separada do documento vigente', async ({ page }) => {
  await visit(page)
  await page.keyboard.press('Control+k')
  const search = dialog(page).getByRole('searchbox')
  await search.fill('M01')
  await expect(dialog(page).getByRole('button', { name: /M01/ })).toHaveCount(2)
  await dialog(page)
    .getByRole('button', { name: /Públicos de CRM/ })
    .click()
  await expect(dialog(page)).toContainText('sem conteúdo')
  await page.keyboard.press('Escape')
  await expect(search).toHaveValue('M01')
  await search.fill('revisao de midia')
  await search.press('Enter')
  await button(page, 'Vincular fala à decisão').click()
  await button(page, 'Propor revisão').click()
  await dialog(page).getByLabel('Texto proposto').fill('Conferir a margem da oferta.')
  await button(page, 'Salvar proposta').click()
  await button(page, 'Ver proposta').click()
  await button(page, 'Marcar para o Notion').click()
  await button(page, 'Consultar M04 v2').click()
  await expect(dialog(page)).toContainText('ROAS acima de 5')
  await expect(dialog(page)).not.toContainText('Conferir a margem da oferta.')
  await page.keyboard.press('Escape')
  await page.getByRole('link', { name: /Já podemos escalar/ }).click()
  await expect(page.locator('.mo-history')).toContainText('Fala vinculada')
  await expect(page.locator('.mo-history')).toContainText('Para o Notion')
})

for (const width of [320, 1280]) {
  test('retorno ao mapa preserva a busca, a aplicação e o leitor em ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 710 })
    await visit(page, 'mapa/lista')
    await page.getByRole('searchbox', { name: 'Buscar documento' }).fill('frequencia')
    await page.locator('.mo-method').click()
    await checkWidth(page)
    await button(page, 'Aplicação').click()
    await dialog(page)
      .getByRole('link', { name: /campanha/ })
      .click()
    await expect(page.locator('.mo-meter')).toBeVisible()
    if (width === 320) await page.locator('.ds-crumb').click()
    else await page.keyboard.press('Escape')
    await expect(dialog(page).getByRole('button', { name: 'Aplicação' })).toHaveAttribute('aria-pressed', 'true')
    await page.keyboard.press('Escape')
    await expect(page.getByRole('searchbox', { name: 'Buscar documento' })).toHaveValue('frequencia')
    await expect(page.locator('.mo-method')).toHaveCount(1)
  })
}
test('fontes, cobertura parcial e edição do contexto recalculam a campanha', async ({ page }) => {
  await visit(page, 'criativos')
  await button(page, 'Origem dos dados').click()
  await button(page, 'Simular página ausente').click()
  await page.keyboard.press('Escape')
  await expect(page.locator('.mo-mix')).toHaveCount(0)
  await expect(page.locator('.mo-ad')).toHaveCount(3)
  await button(page, 'Conferir coleta').click()
  await button(page, 'Restaurar coleta').click()
  await page.keyboard.press('Escape')
  await expect(page.locator('.mo-ad')).toHaveCount(6)
  await page.getByRole('link', { name: 'Sobre a Murano' }).click()
  await button(page, 'Editar contexto').click()
  await dialog(page).getByLabel('Oferta de Natal').fill('Entrega especial de Natal')
  await button(page, 'Salvar contexto').click()
  await page.getByRole('link', { name: 'Ver campanha' }).click()
  await expect(page.locator('.mo-campaign')).toContainText('Entrega especial de Natal')
  await page.getByRole('link', { name: 'Fontes de informação' }).click()
  await button(page, 'Adicionar nota').click()
  await dialog(page).getByLabel('Título').fill('Nota sintética')
  await dialog(page).getByLabel('Nota de exemplo').fill('Texto de teste')
  await button(page, 'Salvar para revisão').click()
  await expect(page.locator('.dsx-manual').locator('..')).toContainText('Nota sintética')
})

test('adiar exige data, dispensar exige motivo e os dois permitem retomar', async ({ page }) => {
  await visit(page, 'decisoes/crm')
  await page.getByLabel('Excluir compras recentes').selectOption('7')
  await expect(page.locator('.mo-evidence')).toContainText('1.860 contatos')
  await button(page, 'Adiar').click()
  await dialog(page).getByLabel('Motivo').fill('Aguardar revisão')
  await dialog(page).getByLabel('Retomar em').fill('2026-12-20')
  await button(page, 'Confirmar data').click()
  await expect(page.locator('.mo-next')).toContainText('20/12/2026')
  await button(page, 'Retomar agora').click()
  await button(page, 'Não agir').click()
  await expect(button(page, 'Salvar decisão')).toBeDisabled()
  await dialog(page).getByLabel('Motivo').fill('Sem campanha aprovada')
  await dialog(page).getByLabel('O que justificaria reabrir?').fill('a aprovação chegar')
  await button(page, 'Salvar decisão').click()
  await expect(page.locator('.mo-next')).toContainText('Dispensada')
  await button(page, 'Reabrir decisão').click()
  await expect(button(page, 'Preparar tarefa')).toBeVisible()
})

test('briefing liga duas promessas da mesma peça à conclusão humana', async ({ page }) => {
  await visit(page, 'decisoes/conceitos')
  await button(page, 'Preparar tarefa').click()
  const reader = dialog(page)
  await reader.getByLabel('Peça de referência').selectOption('A17')
  await reader.getByLabel('B · Uso pessoal').fill('Hoje o presente é seu.')
  await button(page, 'Salvar rascunho').click()
  await button(page, 'Revisar e aprovar').click()
  await expect(reader.locator('.mo-brief')).toContainText('Hoje o presente é seu.')
  await expect(reader.locator('.mo-brief')).toContainText('A17')
  await shot(page, 'comparacao')
  await button(page, 'Aprovar tarefa').click()
  await button(page, 'Registrar resultado').click()
  await button(page, 'Usar resultado de exemplo').click()
  await expect(button(page, 'Concluir decisão')).toBeDisabled()
  await reader.getByLabel('Conclusão e próximo passo').fill('Repetir com disponibilidade equivalente')
  await button(page, 'Concluir decisão').click()
  await expect(page.locator('.mo-history')).toContainText('A17')
  await expect(page.locator('.mo-next')).toContainText('Repetir com disponibilidade equivalente')
})

test('entrada pelo catálogo, tela móvel, gráfico e fontes do assistente', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/#design-system')
  await page.getByRole('link', { name: 'Abrir MVP' }).click()
  await expect(page.locator('.mo-feature')).toBeVisible()
  await button(page, 'Abrir menu').click()
  await dialog(page).getByRole('link', { name: 'Resultados', exact: true }).click()
  await button(page, 'Mês anterior').click()
  await button(page, 'Investimento').click()
  await expect(dialog(page)).toContainText('Novembro de 2026')
  await page.keyboard.press('Escape')
  await button(page, 'Abrir menu').click()
  await dialog(page).getByRole('link', { name: 'Assistente' }).click()
  await button(page, 'Simular ditado').click()
  await button(page, 'Enviar pergunta').click()
  await expect(page.locator('.dsx-answer')).toContainText('72,3%')
  await checkWidth(page)
  await button(page, 'Frequência').click()
  await expect(page.locator('.dsx-answer')).toContainText('M07 v1')
  await page.locator('.mo-citations button').first().click()
  await button(page, 'Perguntar ao assistente').click()
  await page.getByRole('combobox', { name: 'Escopo da pergunta' }).selectOption('Documento')
  await button(page, 'Ver critério').click()
  await expect(dialog(page)).toContainText('teto de 15×')
  await checkWidth(page)
})

test('catálogo e MVP compartilham os mesmos estilos de controles, textos e resumo', async ({ page }) => {
  const styles = () =>
    page.evaluate(() => {
      const sample = (selector: string) => {
        const el = document.querySelector(selector)!
        const s = getComputedStyle(el)
        return [
          s.fontFamily,
          s.fontSize,
          s.lineHeight,
          s.letterSpacing,
          s.color,
          s.backgroundColor,
          s.borderRadius,
          s.borderColor,
          s.fontWeight,
          // The catalog places h1 in a flex row. Verify the rendered box, including text line height.
          el.getBoundingClientRect().height,
          ...(el.matches('button') ? [s.minHeight, s.paddingInline, s.paddingBlock] : []),
        ]
      }
      return [
        '.ds-preview',
        '.ds-sidebar',
        '.ds-snapshot',
        '.ds-caption',
        '.ds-revenue',
        '.ds-button.ds-search',
        '.ds-preview h1',
      ].map(sample)
    })
  await page.goto('/#design-system')
  await expect(page.locator('.ds-covers')).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  const expected = await styles()
  await page.getByRole('link', { name: 'Abrir MVP' }).click()
  await expect(page.locator('.mo-feature')).toBeVisible()
  expect(await styles()).toEqual(expected)
  await button(page, 'Recolher menu').click()
  await expect(page.locator('.ds-sidebar')).toHaveCount(0)
  await button(page, 'Abrir menu').click()
  await expect(page.locator('.ds-sidebar')).toBeVisible()
  await button(page, 'Demonstração').click()
  await dialog(page).getByRole('link', { name: 'Design System' }).click()
  await expect(page.locator('.ds-covers')).toBeVisible()
  expect(await styles()).toEqual(expected)
})
