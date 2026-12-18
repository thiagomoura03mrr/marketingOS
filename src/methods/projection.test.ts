import { describe, expect, it } from 'vitest'
import { WorkModel } from '../arc/zoom-data'
import type { KnowledgeCard, KnowledgeGroup, KnowledgeLink, KnowledgeProperty } from '../knowledge'
import type { MethodMap, Source } from '../notion/types'
import { mapTarget } from './path'
import { defaultView, project, visibleLinks, type MapView } from './projection'

const page = (id: string, props: Partial<Source> = {}): Source => ({
  id,
  title: id,
  active: true,
  version: 1,
  status: 'Aprovado',
  warnings: [],
  area: ['Marketing'],
  fronts: ['CRM'],
  layer: 'Metodologia',
  tags: [],
  owners: [],
  verification: '',
  lastEdited: '',
  importedAt: '',
  url: '',
  ...props,
})
const method = (id: string, related: string[] = []) => ({ id, code: '', name: id, summary: '', related })
const custom = (...levels: string[]): MapView => ({ mode: 'custom', id: 'local', name: 'Análise', levels })
const notion: MapView = { mode: 'notion', viewId: 'notion' }
const graph = { mode: 'relations', relation: '', reverse: false, suggestions: false } as const
const empty: MethodMap = { methods: [], excerpts: {} }
const front: KnowledgeProperty = { id: 'f', name: 'Frentes', role: 'fronts', type: 'multi_select' }
const status: KnowledgeProperty = { id: 's', name: 'Status', role: 'status', type: 'status' }
const dependency: KnowledgeProperty = { id: 'dep', name: 'Depende de', type: 'relation' }
const relation = (from: string, to: string): KnowledgeLink => ({
  from,
  to,
  origin: 'relation',
  type: dependency.name,
  propertyId: dependency.id,
})
const groups = (tree: KnowledgeGroup) => tree.children.filter((n) => n.kind === 'group')
function cards(tree: KnowledgeGroup): KnowledgeCard[] {
  return tree.children.flatMap((n) => (n.kind === 'card' ? [n] : cards(n)))
}
const ids = (tree: KnowledgeGroup) => cards(tree).map((card) => card.id)

describe('Estruturas do mapa', () => {
  it('ordena grupos sem alterar a sequência de documentos dentro de cada grupo', () => {
    const pages = [page('a'), page('b'), page('c', { fronts: ['Meta Ads'] })]
    const view = {
      id: 'notion',
      name: 'Por frente',
      levels: ['f'],
      pageIds: ['b', 'a', 'c'],
      groupOrder: { f: 'descending' as const },
    }
    const tree = project(pages, { ...empty, catalog: { properties: [front], views: [view] } }, notion)
    expect(groups(tree).map((n) => n.name)).toEqual(['Meta Ads', 'CRM'])
    expect(ids(tree)).toEqual(['c', 'b', 'a'])
  })
  it('mantém o preset sem catálogo, com o documento principal, seus apoios e a seleção por aviso', () => {
    const pages = [
      page('m1', { layer: ' metodologia ', warnings: ['Conferir'] }),
      page('m2'),
      page('r', { layer: 'Rotina' }),
      page('g', { layer: 'GOVERNANÇA' }),
      page('p', { layer: 'Playbook' }),
      page('antigo', { status: 'Migrado / arquivar' }),
    ]
    const data = {
      ...empty,
      methods: [
        method('m1', ['g', 'g', 'r', 'm2', 'p', 'ausente']),
        method('m2'),
        method('p'),
        method('antigo'),
      ],
    }
    const tree = project(pages, data, defaultView, 'CRM', true)
    expect(tree).toMatchObject({ methodology: true, role: 'area', name: 'Marketing' })
    expect(groups(tree)).toMatchObject([{ role: 'front', name: 'CRM' }])
    expect(cards(tree)).toMatchObject([{ id: 'm1', related: ['g', 'r'] }])
    const model = WorkModel.fromTree(pages, tree)
    expect(model.stats(0)).toMatchObject({ projects: 1, total: 3, issues: 1 })
    expect(mapTarget(model, [tree.key, groups(tree)[0].key, 'm1', 'g'])).toBe(model.TASK_NODE[1])
  })

  it('permite mapa plano e vários níveis em qualquer ordem na cópia anterior ao catálogo', () => {
    const pages = [
      page('M10'),
      page('M2'),
      page('guia', { layer: 'Playbook' }),
      page('arquivo', { status: 'Arquivado' }),
      page('inativa', { active: false }),
    ]
    const flat = project(pages, empty, custom())
    expect(groups(flat)).toHaveLength(0)
    expect(ids(flat)).toEqual(['guia', 'M2', 'M10'])
    const tree = project(pages, empty, custom('@status', '@area', '@fronts', '@layer'))
    const model = WorkModel.fromTree(pages, tree)
    const path = model.pathTo(model.PROJECT_NODE.find((id) => model.NODES[id].key === 'guia')!)
    expect(path.map((id) => model.NODES[id].name)).toEqual([
      'Análise',
      'Aprovado',
      'Marketing',
      'CRM',
      'Playbook',
      'guia',
    ])
    expect(model.stats(0)).toMatchObject({ projects: 3, total: 3 })
  })

  it('resolve o mesmo caminho após renomear propriedade, opção e página, inclusive em ramos homônimos', () => {
    const modelFor = (label: string, option: string, title: string) => {
      const pages = [
        page('p', {
          title,
          fields: {
            f: [
              { id: '1', name: 'Mesmo nome' },
              { id: '2', name: 'Mesmo nome' },
              { id: '2', name: 'Mesmo nome' },
            ],
            s: [{ id: 'ok', name: option }],
          },
        }),
      ]
      const catalog = { properties: [front, { ...status, name: label }], views: [] }
      return WorkModel.fromTree(pages, project(pages, { ...empty, catalog }, custom('f', 's')))
    }
    const before = modelFor('Status', 'Ok', 'A')
    const after = modelFor('Revisão', 'Conferido', 'B')
    expect(after.TASK_NODE).toHaveLength(2)
    expect(after.stats(0)).toMatchObject({ projects: 1, total: 1 })
    const keys = before
      .pathTo(before.TASK_NODE[1])
      .slice(1)
      .map((id) => before.NODES[id].key)
    const target = mapTarget(after, keys)
    expect(target).toBe(after.TASK_NODE[1])
    expect(after.NODES[target].name).toBe('B')
    const parent = mapTarget(after, [...keys.slice(0, 2), 'removido'])
    expect(after.NODES[parent]).toMatchObject({ label: 'Revisão', name: 'Conferido' })
  })

  it('respeita a seleção, ordem e filtros locais na visão sincronizada do Notion', () => {
    const pages = [
      page('a'),
      page('b'),
      page('z', { fronts: ['Vendas'], warnings: ['Rever'] }),
      page('c', { warnings: ['Rever'] }),
      page('d', { active: false }),
      page('fora'),
    ]
    const view = {
      id: 'notion',
      name: 'Fila',
      levels: ['f'],
      pageIds: ['z', 'c', 'b', 'b', 'a', 'd', 'ausente'],
    }
    const data = { ...empty, catalog: { properties: [front], views: [view] } }
    const tree = project(pages, data, notion)
    expect(ids(tree)).toEqual(['z', 'c', 'b', 'a'])
    // A smaller group explicitly ordered first must not be moved by the layout engine.
    expect(WorkModel.fromTree(pages, tree).PROJECTS.map((p) => p.chapter.id)).toEqual(['z', 'c', 'b', 'a'])
    expect(ids(project(pages, data, notion, 'CRM', true))).toEqual(['c'])
    const noMatches = { ...data.catalog, views: [{ ...view, pageIds: [] }] }
    expect(ids(project(pages, { ...data, catalog: noMatches }, notion))).toEqual([])
  })

  it.each([defaultView, custom('f'), notion])(
    'filtra ocorrências da frente, inclusive as sem valor, em $mode',
    (view) => {
      const pages = [
        page('m', {
          fronts: ['CRM', 'Meta Ads'],
          fields: {
            f: [
              { id: '1', name: 'CRM' },
              { id: '2', name: 'Meta Ads' },
            ],
          },
        }),
        page('s', { fronts: [], fields: { f: [] } }),
      ]
      const catalog = { properties: [front], views: [{ id: 'notion', name: 'Canais', levels: ['f'] }] }
      const data = { ...empty, catalog, methods: [method('m'), method('s')] }
      const selected = project(pages, data, view, 'CRM')
      expect(groups(selected).map((group) => group.name)).toEqual(['CRM'])
      expect(ids(selected)).toEqual(['m'])
      expect(ids(project(pages, data, view, 'Sem frente'))).toEqual(['s'])
    },
  )

  it('não preenche uma propriedade ausente ou vazia com outra de mesmo papel', () => {
    const catalog = {
      views: [],
      properties: [
        { ...status, id: 'A:s', dataSourceId: 'A' },
        { ...status, id: 'B:s', dataSourceId: 'B' },
      ],
    }
    const pages = [
      page('a', { fields: { 'A:s': [{ id: 'ok', name: 'Aprovado' }] } }),
      page('b', { status: 'Pendente', fields: { 'B:s': [{ id: 'x', name: 'Pendente' }] } }),
      page('c', { status: 'Pendente', fields: { 'A:s': [], 'B:s': [{ id: 'x', name: 'Pendente' }] } }),
    ]
    const tree = project(pages, { ...empty, catalog }, custom('A:s'))
    expect(groups(tree).map((g) => [g.name, ids(g)])).toEqual([
      ['Aprovado', ['a']],
      ['Sem status', ['b', 'c']],
    ])
  })

  it('sinaliza níveis e visões removidos ou incompatíveis sem abrir todos os documentos', () => {
    const pages = [page('m')]
    expect(() => project(pages, empty, custom('removida'))).toThrow(/propriedade/i)
    expect(() => project(pages, empty, notion)).toThrow(/visão/i)
    const view = { id: 'notion', name: 'Inválida', levels: [], warning: 'Filtro incompatível' }
    const catalog = { properties: [front], views: [view] }
    expect(() => project(pages, { ...empty, catalog }, notion)).toThrow(view.warning)
  })

  it('avisa quando a combinação de múltiplos valores excede o limite e aceita uma frente menor', () => {
    const many = Array.from({ length: 150 }, (_, i) => ({ id: String(i), name: String(i) }))
    const pages = [page('a', { fields: { x: many, y: many } }), page('b', { fronts: ['Meta Ads'] })]
    const catalog = {
      properties: ['x', 'y'].map((id) => ({ id, name: id, type: 'multi_select' })),
      views: [],
    }
    const data = { ...empty, catalog }
    const view = custom('x', 'y')
    expect(() => project(pages, data, view)).toThrow(RangeError)
    expect(ids(project(pages, data, view, 'Meta Ads'))).toEqual(['b'])
  })
})

describe('Visualização por relações', () => {
  const catalog = { properties: [dependency], views: [] }

  it('mantém uma cadeia extensa em uma única árvore, sem criar raízes ou referências artificiais', () => {
    const pages = Array.from({ length: 55 }, (_, i) => page(String(i)))
    const links = pages.slice(1).map((p, i) => relation(pages[i].id, p.id))
    const tree = project(pages, { ...empty, catalog, links }, graph)
    expect(tree.children).toHaveLength(1)
    expect(cards(tree).some((card) => card.reference)).toBe(false)
    expect(WorkModel.fromTree(pages, tree).stats(0).total).toBe(pages.length)
  })

  it('expande grupos mistos uma vez, preservando atalhos, ciclos fechados e páginas isoladas', () => {
    const pages = ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((id) => page(id))
    const links = [
      relation('a', 'c'),
      relation('a', 'c'),
      relation('b', 'c'),
      relation('c', 'd'),
      relation('e', 'f'),
      relation('f', 'e'),
      relation('g', 'g'),
      relation('g', 'ausente'),
    ]
    const tree = project(pages, { ...empty, catalog, links }, graph)
    const [a, b, cycle, alone] = groups(tree)
    expect(a.children).toMatchObject([
      { kind: 'card', id: 'a' },
      { kind: 'group', sourceId: 'c' },
    ])
    expect(ids(a)).toEqual(['a', 'c', 'd'])
    expect(cards(b)).toMatchObject([{ id: 'b' }, { id: 'c', reference: true }])
    expect(cards(cycle)).toMatchObject([{ id: 'e' }, { id: 'f' }, { id: 'e', reference: true }])
    expect(ids(alone)).toEqual(['g'])
    const model = WorkModel.fromTree(pages, tree)
    expect(model.PROJECTS).toHaveLength(9)
    expect(model.stats(0)).toMatchObject({ projects: 7, total: 7 })
  })

  it('separa sugestão por código, referência e relação e inverte a direção escolhida', () => {
    const pages = ['a', 'b', 'c', 'd'].map((id) => page(id))
    const links: KnowledgeLink[] = [
      relation('a', 'b'),
      { from: 'a', to: 'c', origin: 'reference', type: 'Referência' },
      { from: 'a', to: 'd', origin: 'code', type: 'Sugestão por código' },
    ]
    const branch = (view: MapView) => groups(project(pages, { ...empty, catalog, links }, view))[0]
    expect(ids(branch(graph))).toEqual(['a', 'b', 'c'])
    expect(ids(branch({ ...graph, suggestions: true }))).toEqual(['a', 'b', 'c', 'd'])
    expect(ids(branch({ ...graph, relation: 'reference' }))).toEqual(['a', 'c'])
    expect(ids(branch({ ...graph, relation: 'property/dep', reverse: true }))).toEqual(['b', 'a'])
    expect(visibleLinks(links, graph)).toEqual(links.slice(0, 2))
    expect(visibleLinks(links, { ...graph, relation: 'reference', suggestions: true })).toEqual([links[1]])
    expect(visibleLinks(links, defaultView)).toEqual(links)
  })

  it('identifica quando todos os vínculos visíveis são sugestões por código', () => {
    const pages = [page('a'), page('b'), page('c', { fronts: ['Outro canal'] })]
    const links: KnowledgeLink[] = [
      { from: 'a', to: 'b', origin: 'code', type: 'Sugestão por código' },
      relation('b', 'c'),
    ]
    const data = { ...empty, catalog, links }
    const selected = { ...graph, suggestions: true }
    expect(project(pages, data, selected).name).toMatch(/inclui sugestões/i)
    const tree = project(pages, data, selected, 'CRM')
    expect(tree.name).toMatch(/sugestões por código/i)
    expect(ids(tree)).toEqual(['a', 'b'])
    const confirmed = project(pages, data, graph, 'CRM')
    expect(groups(confirmed)).toMatchObject([{ name: 'Sem vínculos' }])
    expect(ids(confirmed)).toEqual(['a', 'b'])
  })

  it('distingue relação removida de relação existente sem nenhum vínculo', () => {
    const pages = [page('m')]
    const data = { ...empty, catalog }
    const view = { ...graph, relation: 'property/dep' }
    expect(ids(project(pages, data, view))).toEqual(['m'])
    const removed = { ...empty, catalog: { properties: [], views: [] } }
    expect(() => project(pages, removed, view)).toThrow(/relação/i)
  })
})
