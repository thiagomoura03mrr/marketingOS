import { expect, it } from 'vitest'
import type { KnowledgeCard, KnowledgeGroup } from '../knowledge'
import type { MethodOverview, Source } from '../notion/types'
import { PEOPLE, WorkModel } from './zoom-data'

function source(id: string, fields: Partial<Source> = {}): Source {
  return {
    id,
    title: id,
    layer: 'Metodologia',
    active: true,
    status: 'Aprovado',
    version: 1,
    area: [],
    fronts: [],
    owners: [],
    tags: [],
    url: '',
    warnings: [],
    verification: '',
    importedAt: '',
    lastEdited: '',
    ...fields,
  }
}

function method(id: string, related: string[] = []): MethodOverview {
  return { id, code: '', name: id, summary: '', related }
}

const card = (id: string, related: string[] = []): KnowledgeCard => ({
  kind: 'card', ...method(id, related),
})
const group = (key: string, children: KnowledgeGroup['children']): KnowledgeGroup => ({
  kind: 'group', key, name: key, label: 'Categoria', children,
})

it('preserva a ordem da visão, os IDs do caminho e os totais em grupos mistos com referências', () => {
  const pages = [
    source('a', { layer: 'Playbook' }),
    source('b', { layer: 'Experimento', status: 'Em teste', statusColor: 'blue', warnings: ['Verificar'] }),
    source('c', { layer: 'Arquivo', active: false }),
    source('d', { layer: 'Campanha' }),
  ]
  const branch = group('ramo', [card('b'), { ...card('a'), reference: true }])
  const parent = { ...group('página/a', [card('a'), branch]), sourceId: 'a' }
  const tree: KnowledgeGroup = {
    ...group('raiz', [card('d'), group('vazio', [card('c'), card('sem fonte')]), parent]),
    role: 'root', preserveOrder: true, layerColors: { Playbook: 'orange' },
  }
  for (const portrait of [false, true]) {
    const model = WorkModel.fromTree(pages, tree, portrait)
    expect(model.methodology).toBe(false)
    const { NODES, PROJECT_NODE, TASK_NODE, TASKS } = model
    expect(NODES[0].children.map((id) => NODES[id].key)).toEqual(['d', 'página/a'])
    expect(model.childSummary(0)).toBe('2 itens')
    const main = NODES[NODES[0].children[1]]
    expect(main).toMatchObject({ kind: 'group', sourceId: 'a', label: 'Categoria' })
    expect(main.children.map((id) => NODES[id].key)).toEqual(['a', 'ramo'])
    expect(model.pathTo(TASK_NODE[3]).map((id) => NODES[id].key)).toEqual(['raiz', 'página/a', 'ramo', 'a', 'a'])
    expect(NODES[PROJECT_NODE[3]]).toMatchObject({ name: '↗ a', reference: true, sourceId: 'a' })
    expect(TASKS.map((t) => t.sourceId)).toEqual(['d', 'a', 'b', 'a'])
    expect(TASKS[2].doc.statusTone).toBe('blue')
    expect(model.PEOPLE[TASKS[1].assignee]).toMatchObject({
      name: 'Playbook', initials: 'P', tone: 'orange', color: 'var(--notion-status-orange)',
    })
    expect(model.stats(0)).toMatchObject({ total: 3, projects: 3, issues: 1, approved: 2 })
    expect(model.stats(main.id)).toMatchObject({ total: 2, projects: 2, issues: 1, approved: 1 })
    expectContainedLayout(model)
  }
  expect(PEOPLE.some((p) => p.name === 'Playbook')).toBe(false)
})

it('aceita uma raiz plana, uma árvore profunda e tipos novos sem pressupor níveis de negócio', () => {
  const pages = Array.from({ length: 20 }, (_, i) => source(String(i), { layer: 'Tipo ' + i }))
  const leaf = card('0', ['0', '1', '1', ...pages.slice(1).map((p) => p.id)])
  const root: KnowledgeGroup = { ...group('livros', [leaf]), role: 'root' }
  const flat = WorkModel.fromTree(pages, root)
  expect(flat.pathTo(flat.TASK_NODE[0])).toHaveLength(3)
  expect(flat.NODES[0].childrenLabel).toBe('Documentos')
  expect(flat.stats(0).people).toHaveLength(pages.length)
  expect(flat.TASKS).toHaveLength(pages.length)
  expectContainedLayout(flat)
  let branch = group('base', [leaf])
  for (let i = 0; i < 12; i++) branch = group('nível-' + i, [branch])
  const deep = WorkModel.fromTree(pages, { ...root, children: [branch] })
  expect(deep.pathTo(deep.TASK_NODE[0])).toHaveLength(16)
  expect(deep.NODES[0].childrenLabel).toBe('Categoria')
  expect(deep.stats(0)).toEqual(flat.stats(0))
  expectContainedLayout(deep)
})

it('mantém os aprovados neutros e colore cada página pendente de forma independente', () => {
  const pages = [
    source('a', { statusColor: 'blue', warnings: ['Aviso'] }),
    source('b', { layer: 'Rotina', status: 'Precisa de alteração', statusColor: 'red' }),
  ]
  const methods = [method('a', ['b'])]
  const model = WorkModel.fromMethods(pages, methods)
  expect(model.PROJECTS[0].primary).toMatchObject({ status: 'Aprovado', statusTone: 'approved' })
  expect(model.TASKS.map((t) => t.doc.statusTone)).toEqual(['approved', 'red'])
  expect(model.stats(0)).toMatchObject({ issues: 1, approved: 1, total: 2 })
  const refreshed = WorkModel.fromMethods([
    { ...pages[0], status: 'Proposta', statusColor: 'green' },
    { ...pages[1], status: 'Aprovado', statusColor: 'green' },
  ], methods)
  expect(refreshed.TASKS.map((t) => t.doc.statusTone)).toEqual(['green', 'approved'])
})

it('distingue os status em cópias anteriores à importação das cores e usa tom neutro sem status', () => {
  const pages = ['Aprovado', 'Precisa de alteração', 'Rascunho', 'Proposta', 'A construir', '', 'Outro']
    .map((status, i) => source(String(i), { status }))
  const model = WorkModel.fromMethods(pages, pages.map((p) => method(p.id)))
  expect(model.PROJECTS.map((p) => p.primary.statusTone)).toEqual([
    'approved', 'pink', 'yellow', 'orange', 'gray', 'default', 'default',
  ])
})

it('não preenche o mapa quando faltam as páginas ou os vínculos retornados pela API', () => {
  const a = source('a')
  const support = source('b', { layer: 'Rotina' })
  for (const model of [
    WorkModel.fromMethods([], [method(a.id)]),
    WorkModel.fromMethods([a, support], []),
    WorkModel.fromMethods([support], [method(a.id, [support.id])]),
  ]) {
    expect(model.PROJECTS).toEqual([])
    expect(model.TASKS).toEqual([])
    expect(model.NODES).toHaveLength(1)
    expect(model.stats(0)).toMatchObject({ total: 0, progress: 0, issues: 0, people: [] })
  }
  const model = WorkModel.fromMethods([a, support], [method(a.id)])
  expect(model.TASKS.map((task) => task.sourceId)).toEqual([a.id])
  expect(model.TASKS[0].passages).toEqual([])
})

it('recalcula o mapa quando a fonte é atualizada e deixa de exibi-la quando sai da base', () => {
  const a = source('a', { status: 'Rascunho', warnings: ['Atenção'] })
  const methods = [method(a.id)]
  const before = WorkModel.fromMethods([a], methods)
  const after = WorkModel.fromMethods(
    [
      source('a', {
        version: 2,
        snippets: [{ heading: 'Critérios', text: 'Atualização' }],
      }),
    ],
    methods,
  )
  expect(after.stats(0)).toMatchObject({ total: 1, issues: 0, passages: 1, approved: 1 })
  expect(after.TASKS[0].doc.version).toBe(2)
  expect(after.TASKS[0].checklist).toEqual(['Critérios'])
  expect(before.stats(0)).toMatchObject({ total: 1, issues: 1, passages: 0, approved: 0 })
  expect(WorkModel.fromMethods([{ ...a, active: false }], methods).TASKS).toHaveLength(0)
})

it('distingue os caminhos de um mesmo apoio, mesmo quando as metodologias têm o mesmo código', () => {
  const support = source('c', { layer: 'Governança' })
  const model = WorkModel.fromMethods(
    [
      source('a', { area: ['Marketing'], fronts: ['CRM'] }),
      source('b', { area: ['Marketing'], fronts: ['CRM'] }),
      support,
    ],
    ['b', 'a'].map((id) => ({ ...method(id, [support.id]), code: 'M01' })),
  )
  const paths = model.TASK_NODE.filter((id) => model.TASKS[model.NODES[id].ref].sourceId === support.id).map(
    (id) => model.pathTo(id).map((k) => model.NODES[k].name),
  )
  expect(paths).toEqual([
    ['Marketing', 'CRM', 'M01 · b', support.title],
    ['Marketing', 'CRM', 'M01 · a', support.title],
  ])
  expect(PEOPLE.map((p) => p.name)).toEqual(['Metodologia', 'Governança', 'Rotina'])
  expect(model.stats(0).total).toBe(3)
})

it('conta metodologias e apoios compartilhados uma vez por frente e no total da área', () => {
  const pages = [
    source('a', { area: ['Marketing'], fronts: ['CRM', 'Meta Ads', 'CRM'] }),
    source('b', { area: ['Marketing'], fronts: ['CRM'] }),
    source('c', {
      layer: 'Rotina',
      area: ['Marketing'],
      fronts: ['CRM'],
      status: 'Rascunho',
      warnings: ['Revisar'],
      snippets: [{ heading: 'Início', text: 'Conferir o orçamento.' }],
    }),
    source('d', { area: ['Marketing'], fronts: ['Meta Ads'] }),
  ]
  const methods = [method('a', ['c']), method('b', ['c']), method('d')]
  const model = WorkModel.fromMethods(pages, methods)
  const root = model.NODES[0]
  expect(root).toMatchObject({ kind: 'area', name: 'Marketing' })
  expect(model.stats(0)).toMatchObject({
    projects: 3,
    total: 4,
    approved: 3,
    progress: 3 / 4,
    atRisk: 2,
    issues: 1,
    passages: 1,
  })
  const fronts = root.children.map((id) => model.NODES[id])
  expect(fronts.map((n) => n.name).sort()).toEqual(['CRM', 'Meta Ads'])
  for (const front of fronts) {
    expect(front.kind).toBe('front')
    expect(front.children.map((id) => model.NODES[id].name)).toEqual(['a', front.name === 'CRM' ? 'b' : 'd'])
    expect(model.stats(front.id)).toMatchObject({
      projects: 2,
      total: 3,
      approved: 2,
      atRisk: front.name === 'CRM' ? 2 : 1,
      issues: 1,
      passages: 1,
    })
    const filtered = WorkModel.fromMethods(pages, methods, front.name)
    expect(filtered.NODES[0].children.map((id) => filtered.NODES[id].name)).toEqual([front.name])
    expect(filtered.stats(0)).toEqual(model.stats(front.id))
  }
})

it('separa frentes de mesmo nome e não duplica uma metodologia compartilhada entre áreas', () => {
  const pages = [
    source('a', { area: ['Marketing', 'Vendas'], fronts: ['CRM'], warnings: ['Aviso'] }),
    source('b', { area: ['Marketing'], fronts: ['CRM'] }),
    source('c', { area: ['Vendas'], fronts: ['CRM'] }),
  ]
  const model = WorkModel.fromMethods(
    pages,
    pages.map((p) => method(p.id)),
  )
  expect(model.NODES[0].kind).toBe(0)
  const areas = model.NODES[0].children.map((id) => model.NODES[id])
  expect(areas.map((n) => n.name).sort()).toEqual(['Marketing', 'Vendas'])
  for (const area of areas) {
    expect(area.kind).toBe('area')
    expect(area.children).toHaveLength(1)
    const front = model.NODES[area.children[0]]
    expect(front).toMatchObject({ kind: 'front', name: 'CRM' })
    expect(front.children.map((id) => model.NODES[id].name)).toEqual([
      'a',
      area.name === 'Marketing' ? 'b' : 'c',
    ])
    expect(model.stats(area.id)).toMatchObject({ projects: 2, total: 2, atRisk: 1, issues: 1 })
  }
  expect(model.stats(0)).toMatchObject({ projects: 3, total: 3, atRisk: 1, issues: 1 })
})

function expectContainedLayout({ NODES, WORLD }: WorkModel) {
  expect(WORLD.w).toBeGreaterThan(0)
  expect(WORLD.h).toBeGreaterThan(0)
  expect(NODES[0]).toMatchObject({ x: 0, y: 0, ...WORLD })
  for (const parent of NODES) {
    const children = parent.children.map((id) => NODES[id])
    children.forEach((a, i) => {
      expect(a.parent).toBe(parent.id)
      expect(a.x).toBeGreaterThanOrEqual(parent.x)
      expect(a.y).toBeGreaterThanOrEqual(parent.y)
      expect(a.x + a.w).toBeLessThanOrEqual(parent.x + parent.w)
      expect(a.y + a.h).toBeLessThanOrEqual(parent.y + parent.h)
      if (a.kind === 3) expect(a.w / a.h).toBeCloseTo(1.8)
      for (const b of children.slice(i + 1)) {
        expect(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y).toBe(true)
      }
    })
  }
}

it('enquadra áreas e frentes de tamanhos diferentes sem sobreposição', () => {
  const pages = [[9, 1, 3], [1], [2, 5]].flatMap((groups, area) =>
    groups.flatMap((size, front) =>
      Array.from({ length: size }, (_, i) =>
        source([area, front, i].join('-'), { area: ['Área ' + area], fronts: ['Frente ' + front] }),
      ),
    ),
  )
  for (const portrait of [false, true]) {
    const model = WorkModel.fromMethods(
      pages,
      pages.map((p) => method(p.id)),
      undefined,
      portrait,
    )
    expect(model.NODES.filter((n) => n.kind === 'area')).toHaveLength(3)
    expect(model.NODES.filter((n) => n.kind === 'front')).toHaveLength(6)
    expect(model.PROJECT_NODE).toHaveLength(pages.length)
    expectContainedLayout(model)
  }
})

it('enquadra seleções vazias, unitárias e metodologias densas sem sobreposição', () => {
  for (const size of [0, 1, 2, 3, 7, 24]) {
    const pages = Array.from({ length: size }, (_, i) =>
      source(String(i), {
        layer: i === 0 ? 'Metodologia' : i % 2 ? 'Governança' : 'Rotina',
      }),
    )
    const model = WorkModel.fromMethods(pages, [
      method(
        '0',
        pages.slice(1).map((p) => p.id),
      ),
    ])
    expect(model.TASKS).toHaveLength(size)
    expectContainedLayout(model)
  }
})
