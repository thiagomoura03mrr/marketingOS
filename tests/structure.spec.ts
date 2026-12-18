import { expect, test, type Page } from '@playwright/test'
import { fixture, source, second, unlinked } from './notion-fixture'
import type { MethodMap } from '../src/notion/types'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const press = (page: Page, name: string) => button(page, name).click()
const edit = (page: Page) => press(page, 'Estrutura do mapa')
const current = (page: Page) => page.getByTestId('map-path').locator('[aria-current=location]')
const dialog = (page: Page) => page.getByRole('dialog', { name: 'Estrutura do mapa' })
const combo = (page: Page, name: string) => page.getByRole('combobox', { name, exact: true })

test.use({ reducedMotion: 'reduce' })

test.beforeEach(async ({ page }) => {
  await fixture(page, 'expanded')
  const data: MethodMap = {
    sources: [source, second, unlinked],
    methods: [
      { id: source.id, name: source.title, code: 'M01', related: [second.id], summary: 'Texto importante' },
    ],
    excerpts: { [source.id]: [{ heading: 'Objetivo', text: 'Texto importante' }] },
    links: [{ from: second.id, to: source.id, origin: 'code', type: 'Sugestão por código' }],
    catalog: {
      properties: [
        { id: 'st', name: 'Status', role: 'status', type: 'status' },
        { id: 'kind', name: 'Camada', role: 'layer', type: 'select' },
        { id: 'front', name: 'Frente', role: 'fronts', type: 'multi_select' },
        { id: 'owner', name: 'Equipe responsável', role: 'owners', type: 'people' },
      ],
      views: [
        { id: 'one', name: 'Em elaboração', levels: ['kind'], pageIds: [second.id] },
        { id: 'two', name: 'Painel geral', levels: ['front', 'kind'] },
        { id: 'three', name: 'Fórmulas', levels: [], warning: 'Filtro não disponível.' },
      ],
    },
  }
  await page.route('**/api/notion/methods', (r) => r.fulfill({ json: data }))
  await page.goto('/#metodologias')
  await expect(current(page)).toHaveText('Marketing')
})

test('cria, reordena, persiste e exclui uma visão sem restaurar definições antigas pelo histórico', async ({
  page,
}) => {
  await edit(page)
  await press(page, 'Personalizada')
  await page.getByLabel('Nome da visão').fill('Por equipe')
  await page.getByRole('button', { name: /Reordenar Status/ }).press('ArrowDown')
  await press(page, 'Remover Frente')
  await combo(page, 'Adicionar nível').selectOption('owner')
  await expect(page.locator('.structure-path span')).toHaveText([
    'Camada',
    'Status',
    'Equipe responsável',
    'Documento',
  ])
  await press(page, 'Salvar e aplicar')
  await expect(current(page)).toHaveText('Por equipe')
  await page.reload()
  await expect(current(page)).toHaveText('Por equipe')
  await press(page, 'Mostrar detalhes')
  for (const name of ['Metodologia', 'Aprovado', 'Equipe', 'M01 · Guia de teste']) {
    await press(page, 'Explorar ' + name)
    await expect(current(page)).toHaveText(name)
  }
  const position = await page.getByTestId('map-zoom').innerText()
  await press(page, 'Abrir M01')
  await expect(page.locator('.notion-markdown')).toContainText('Texto importante')
  await press(page, 'Fechar documento')
  await expect(current(page)).toHaveText('M01 · Guia de teste')
  await expect(page.getByTestId('map-zoom')).toHaveText(position)
  await edit(page)
  await press(page, 'Excluir visão')
  await press(page, 'Excluir')
  await expect(current(page)).toHaveText('Marketing')
  await press(page, 'Avançar')
  await expect(page.locator('.notion-markdown')).toBeVisible()
  await press(page, 'Fechar documento')
  await expect(current(page)).toHaveText('Marketing')
  await press(page, 'Voltar')
  await expect(current(page)).toHaveText('Marketing')
  await edit(page)
  await press(page, 'Personalizada')
  await expect(combo(page, 'Visões salvas')).toHaveCount(0)
})

test('segue as páginas e níveis do Notion e recusa uma visão incompatível', async ({ page }) => {
  await edit(page)
  await press(page, 'Notion')
  await expect(dialog(page)).toContainText('1 documento único')
  await combo(page, 'Visualização no Notion').selectOption('three')
  await expect(button(page, 'Aplicar')).toBeDisabled()
  await expect(dialog(page)).toContainText('Filtro não disponível')
  await combo(page, 'Visualização no Notion').selectOption('one')
  await press(page, 'Aplicar')
  await expect(current(page)).toHaveText('Em elaboração')
  await expect(page.getByRole('application')).toHaveAccessibleName(/1 documento no mapa/)
  await press(page, 'Mostrar detalhes')
  await press(page, 'Explorar Rotina')
  await expect(current(page)).toHaveText('Rotina')
  await edit(page)
  await combo(page, 'Visualização no Notion').selectOption('two')
  await press(page, 'Aplicar')
  await expect(current(page)).toHaveText('Painel geral')
  await expect(page.getByRole('application')).toHaveAccessibleName(/3 documentos no mapa/)
  await press(page, 'Voltar')
  await expect(current(page)).toHaveText('Rotina')
})

test('a direção dos vínculos e a opção de ocultar sugestões são respeitadas no mapa e nos detalhes', async ({
  page,
}) => {
  await edit(page)
  await press(page, 'Relações')
  await expect(dialog(page).getByRole('switch')).toBeChecked()
  await press(page, 'Do destino à origem')
  await press(page, 'Aplicar')
  await expect(current(page)).toContainText('sugestões por código')
  await press(page, 'Mostrar detalhes')
  await press(page, 'Explorar ' + source.title)
  await expect(page.getByTestId('map-detail')).toContainText('Vem de · Sugestão por código')
  await edit(page)
  await dialog(page).getByRole('switch').click()
  await press(page, 'Aplicar')
  await expect(current(page)).toHaveText('Relações')
  await press(page, 'Explorar Sem vínculos')
  await press(page, 'Explorar M01 · Guia de teste')
  await expect(page.getByTestId('map-detail')).not.toContainText('Sugestão por código')
})

test('no celular, a prévia mantém filtros e permite trocar de estrutura', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await press(page, 'Só com avisos')
  await edit(page)
  await press(page, 'Personalizada')
  await expect(dialog(page)).toContainText('1 documento único')
  expect(await dialog(page).evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
  await press(page, 'Salvar e aplicar')
  await expect(page.getByRole('application')).toHaveAccessibleName(/1 documento no mapa/)
  await edit(page)
  await press(page, 'Metodologias')
  await press(page, 'Aplicar')
  await expect(current(page)).toHaveText('Marketing')
  for (const width of [320, 360, 375, 390]) {
    await page.setViewportSize({ width, height: 640 })
    const nav = await page.getByRole('group', { name: 'Navegação', exact: true }).boundingBox()
    const settings = await button(page, 'Configurações').boundingBox()
    expect(nav!.x + nav!.width).toBeLessThanOrEqual(settings!.x)
  }
})

test('mantém várias visões e permite reparar uma propriedade excluída sem perder as outras', async ({
  page,
}) => {
  await edit(page)
  await press(page, 'Personalizada')
  await page.getByLabel('Nome da visão').fill('Editorial')
  await press(page, 'Salvar e aplicar')
  await edit(page)
  await combo(page, 'Visões salvas').selectOption({ label: 'Nova visão' })
  await page.getByLabel('Nome da visão').fill('editorial')
  await expect(button(page, 'Salvar e aplicar')).toBeDisabled()
  await page.getByLabel('Nome da visão').fill('Responsáveis')
  await combo(page, 'Adicionar nível').selectOption('owner')
  await press(page, 'Salvar e aplicar')
  await expect(current(page)).toHaveText('Responsáveis')
  await page.route('**/api/notion/methods', (route) =>
    route.fulfill({
      json: {
        sources: [source],
        methods: [],
        excerpts: {},
        catalog: {
          views: [],
          properties: [
            { id: 'st', name: 'Situação', type: 'status', role: 'status' },
            { id: 'kind', name: 'Camada', type: 'select', role: 'layer' },
            { id: 'front', name: 'Frente', type: 'multi_select', role: 'fronts' },
          ],
        },
      },
    }),
  )
  await page.reload()
  await expect(page.getByText(/Uma propriedade desta visão/)).toBeVisible()
  await edit(page)
  await expect(button(page, 'Salvar e aplicar')).toBeDisabled()
  await expect(button(page, 'Remover Situação')).toBeVisible()
  await press(page, 'Remover Propriedade indisponível')
  await press(page, 'Salvar e aplicar')
  await expect(current(page)).toHaveText('Responsáveis')
  await edit(page)
  await combo(page, 'Visões salvas').selectOption({ label: 'Editorial' })
  await press(page, 'Salvar e aplicar')
  await expect(current(page)).toHaveText('Editorial')
})
