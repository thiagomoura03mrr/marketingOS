import { expect, it } from 'vitest'
import { CARD_H, GAP_IN, PEOPLE, WorkModel } from '../arc/zoom-data'
import type { MethodOverview, Source } from '../notion/types'

function page(id: string, layer = 'Metodologia', fields: Partial<Source> = {}): Source {
  return {
    id,
    layer,
    title: id,
    status: 'Aprovado',
    active: true,
    version: 2,
    area: [],
    fronts: [],
    tags: [],
    warnings: [],
    owners: [],
    url: '',
    verification: '',
    importedAt: '',
    lastEdited: '',
    ...fields,
  }
}

function method(id: string, related: string[] = []): MethodOverview {
  return { id, code: '', name: id, summary: '', related }
}

it('mantém metodologias ativas sem classificação e apenas apoios vinculados em cada bloco', () => {
  const snippets = [{ heading: 'Objetivo', text: 'Avaliar a retenção.' }]
  const sources = [
    page('a', 'Metodologia', { title: 'M01 — Retenção', snippets }),
    page('b'),
    page('c', 'Governança', { title: 'Controle de acesso', status: 'Em validação' }),
    page('d', 'Rotina', { title: 'ROT-03 · Revisão diária' }),
    page('e', 'POP'),
    page('f', 'Governança', { status: 'Migrado / arquivar' }),
    page('g', 'Rotina', { active: false }),
    page('h', 'Metodologia', { status: 'Arquivado' }),
    page('i', 'Governança'),
  ]
  const a = {
    ...method('a', ['c', 'd', 'e', 'f', 'g', 'b', 'a', 'c', 'sem-acesso']),
    code: 'M01',
    name: 'Retenção',
    summary: 'Avaliar a retenção.',
  }
  const model = WorkModel.fromMethods(sources, [
    a,
    method('b'),
    a,
    method('c'),
    method('h'),
    method('ausente'),
  ])
  const root = model.NODES[0]
  expect(root).toMatchObject({ kind: 'area', name: 'Sem área' })
  expect(root.children).toHaveLength(1)
  expect(model.NODES[root.children[0]]).toMatchObject({
    kind: 'front',
    name: 'Sem frente',
    children: model.PROJECT_NODE,
  })
  expect(model.PROJECTS).toHaveLength(2)
  expect(model.PROJECTS[0]).toMatchObject({
    name: 'M01 · Retenção',
    chapter: { id: 'a' },
    brief: a.summary,
    tasks: [0, 1, 2],
  })
  expect(model.pathTo(model.TASK_NODE[0]).map((id) => model.NODES[id].kind)).toEqual(['area', 'front', 2, 3])
  expect(model.TASKS.map((t) => [t.sourceId, t.doc.id, t.title])).toEqual([
    ['a', 'M01', 'Retenção'],
    ['c', 'Governança', 'Controle de acesso'],
    ['d', 'ROT-03', 'Revisão diária'],
    ['b', 'Metodologia', 'b'],
  ])
  expect(model.TASKS[0].doc.related).toEqual(['c', 'd'])
  expect(model.TASKS[0].passages).toMatchObject(snippets)
  expect(model.TASKS[0].checklist).toEqual(['Objetivo'])
  expect(model.TASKS[1].doc.status).toBe('Em validação')
  expect(model.TASKS[1].passages).toEqual([])
  const avatars = model.NODES.filter((node) => node.kind === 4 && node.parent === model.PROJECT_NODE[0])
  expect(avatars.map(({ ref }) => PEOPLE[ref].name)).toEqual(['Metodologia', 'Governança', 'Rotina'])
  expect(model.tasksOf(avatars[1].id)).toEqual([1])
})

it('conta apoios compartilhados uma vez na raiz e conserva os avisos de cada metodologia', () => {
  const model = WorkModel.fromMethods(
    [
      page('a'),
      page('b'),
      page('c', 'Governança', {
        warnings: ['Conteúdo parcial.'],
        snippets: [{ heading: 'Escopo', text: 'Controle de orçamento.' }],
        status: 'Rascunho',
      }),
      page('d', 'Governança'),
    ],
    [method('a', ['c', 'd']), method('b', ['c'])],
  )
  expect(model.TASKS).toHaveLength(5)
  expect(model.stats(0)).toMatchObject({
    total: 4,
    projects: 2,
    progress: 3 / 4,
    issues: 1,
    passages: 1,
    atRisk: 2,
  })
  expect(model.TASKS[1].passages[0].id).toBe(model.TASKS[4].passages[0].id)
  expect(model.TASKS[2].issues).toEqual([])
  for (const id of model.PROJECT_NODE) {
    expect(model.stats(id)).toMatchObject({ issues: 1, passages: 1, open: 1 })
  }
})

it('organiza nove métodos em 3 × 3 e centraliza as linhas incompletas dentro da frente', () => {
  for (const size of [1, 2, 5, 7, 8, 9, 10]) {
    const ids = Array.from({ length: size }, (_, i) => String(i))
    const model = WorkModel.fromMethods(
      ids.map((id) => page(id)),
      ids.map((id) => method(id)),
    )
    const cards = model.PROJECT_NODE.map((id) => model.NODES[id])
    const front = model.NODES[cards[0].parent]
    expect(front.kind).toBe('front')
    expect(cards[0].y).toBeGreaterThan(front.y)
    expect(cards.at(-1)!.y + CARD_H).toBeLessThan(front.y + front.h)
    const rows = new Set(cards.map((card) => card.y))
    if (size === 9) expect(rows.size).toBe(3)
    for (const y of rows) {
      const row = cards.filter((card) => card.y === y)
      if (size === 9) expect(row).toHaveLength(3)
      expect(row[0].x - front.x).toBe(front.x + front.w - row.at(-1)!.x - row.at(-1)!.w)
      for (let i = 1; i < row.length; i++) expect(row[i].x - row[i - 1].x).toBe(row[0].w + GAP_IN)
    }
    expect(cards.at(-1)!.y - cards[0].y).toBe((rows.size - 1) * (CARD_H + GAP_IN))
  }
})

it('mantém o enquadramento válido de um mapa sem metodologias', () => {
  const empty = WorkModel.fromMethods([page('c', 'Rotina')], [])
  expect(empty.NODES).toHaveLength(1)
  expect(empty.NODES[0]).toMatchObject({ kind: 0, children: [] })
  expect(empty.WORLD).toEqual({ w: 1, h: 1 })
  expect(empty.stats(0)).toMatchObject({ total: 0, progress: 0, issues: 0, projects: 0 })
})
