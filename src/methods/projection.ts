import type {
  FieldValue,
  KnowledgeCard,
  KnowledgeCatalog,
  KnowledgeGroup,
  KnowledgeLink,
  KnowledgeProperty,
  KnowledgeView,
} from '../knowledge.ts'
import {
  allowedLayer,
  historical,
  type MethodMap,
  type MethodOverview,
  type Source,
} from '../notion/types.ts'

export type MapView =
  | { mode: 'methods' }
  | { mode: 'notion'; viewId: string }
  | { mode: 'custom'; levels: string[]; name: string; id: string }
  | { mode: 'relations'; relation: string; reverse: boolean; suggestions: boolean }

export const defaultView: MapView = { mode: 'methods' }
export const groupNames = (values: string[], fallback: string) => {
  const names = [...new Set(values.map((value) => value.trim()).filter(Boolean))]
  return names.length ? names : [fallback]
}
const order = new Intl.Collator('pt-BR', { numeric: true, sensitivity: 'base' })
const byTitle = (a: Source, b: Source) => order.compare(a.title, b.title) || a.id.localeCompare(b.id)

// Legacy snapshots need to remain browsable while the first discovery is pending.
const builtin: KnowledgeProperty[] = [
  { id: '@area', name: 'Área', role: 'area', type: 'select' },
  { id: '@fronts', name: 'Frente', role: 'fronts', type: 'select' },
  { id: '@layer', name: 'Camada', role: 'layer', type: 'select' },
  { id: '@status', name: 'Status', role: 'status', type: 'status' },
  { id: '@owners', name: 'Responsável', role: 'owners', type: 'people' },
  { id: '@tags', name: 'Tags', role: 'tags', type: 'multi_select' },
  { id: '@verification', name: 'Verificação', role: 'verification', type: 'verification' },
]

export function mapProperties(catalog?: KnowledgeCatalog) {
  return catalog?.properties.length ? catalog.properties : builtin
}

export function resolveProperty(props: KnowledgeProperty[], key: string) {
  return (
    props.find((p) => p.id === key) ??
    (key.startsWith('@') ? props.find((p) => p.role === key.slice(1)) : undefined)
  )
}

export function fieldValues(page: Source, prop: KnowledgeProperty, combineRoles = false): FieldValue[] {
  const values = page.fields?.[prop.id]
  if (Array.isArray(values)) return values
  if (page.fields && !combineRoles && !prop.id.startsWith('@')) return []
  const raw = prop.role && page[prop.role]
  if (!raw) return []
  const names = Array.isArray(raw) ? raw : [raw]
  return groupNames(names, '')
    .filter(Boolean)
    .map((name) => prop.options?.find((o) => o.name === name) ?? { id: name, name })
}

function group(key: string, name: string, label: string): KnowledgeGroup {
  return { kind: 'group', key, name, label, children: [] }
}

const limitMessage = 'Muitas combinações de valores. Reduza os níveis ou filtre uma frente.'
// Guard recursive rendering against pathological input. Never silently cut a branch.
const maxDepth = 256
const depthMessage = 'Estrutura muito profunda para o mapa. Reduza os níveis ou filtre os vínculos.'
// A page can appear in several branches. Bound the product of multiselects, never quietly truncate it.
function grouped(
  pages: Source[],
  levels: KnowledgeProperty[],
  name: string,
  card: (page: Source) => KnowledgeCard,
  {
    legacy = false,
    front,
    preserveOrder = false,
    groupOrder,
  }: { legacy?: boolean; front?: string; preserveOrder?: boolean; groupOrder?: KnowledgeView['groupOrder'] },
) {
  if (levels.length > maxDepth) throw new RangeError(depthMessage)
  const root: KnowledgeGroup = { ...group('root', name, 'Biblioteca'), role: 'root', methodology: !!legacy }
  let remaining = Math.max(20000, pages.length * (levels.length + 1) * 2)
  function place(parent: KnowledgeGroup, rows: Source[], depth: number) {
    const level = levels[depth]
    if (!level) {
      parent.children = rows.map(card)
      return
    }
    const buckets = new Map<string, { node: KnowledgeGroup; rows: Source[] }>()
    for (const page of rows) {
      const values = fieldValues(page, level, legacy)
      const empty = level.role === 'fronts' ? 'Sem frente' : 'Sem ' + level.name.toLocaleLowerCase('pt-BR')
      const unique = new Map(values.map((v) => [v.id, v.name]))
      if (!unique.size) unique.set('', empty)
      for (const [id, value] of unique) {
        if (level.role === 'fronts' && front && value !== front) continue
        if (--remaining < 0) throw new RangeError(limitMessage)
        if (!buckets.has(id)) {
          const node = group(JSON.stringify([level.id, id]), value || empty, level.name)
          if (legacy) node.role = depth === 0 ? 'area' : 'front'
          buckets.set(id, { node, rows: [] })
        }
        buckets.get(id)!.rows.push(page)
      }
    }
    parent.preserveOrder = preserveOrder
    const children = [...buckets.values()]
    const direction = groupOrder?.[level.id]
    if (direction) {
      const sign = direction === 'descending' ? -1 : 1
      children.sort((a, b) => sign * order.compare(a.node.name, b.node.name))
    }
    for (const { node, rows } of children) {
      place(node, rows, depth + 1)
      if (node.children.length) parent.children.push(node)
    }
  }
  place(root, pages, 0)
  if (legacy && root.children.length === 1 && root.children[0].kind === 'group') {
    return { ...root.children[0], methodology: true }
  }
  return root
}

/** The original layout is one preset of the same recursive projection. */
export function methodTree(
  sources: Source[],
  methods: MethodOverview[],
  front?: string,
  catalog?: KnowledgeCatalog,
) {
  const active = new Map(sources.filter((p) => !historical(p)).map((p) => [p.id, p]))
  const cards = new Map<string, KnowledgeCard>()
  const pages: Source[] = []
  for (const m of new Map(methods.map((m) => [m.id, m])).values()) {
    const page = active.get(m.id)
    if (!page || allowedLayer(page.layer) !== 'Metodologia') continue
    const related = [...new Set(m.related)].filter((id) => {
      const kind = allowedLayer(active.get(id)?.layer)
      return kind === 'Governança' || kind === 'Rotina'
    })
    cards.set(m.id, { ...m, related, kind: 'card' })
    pages.push(page)
  }
  const levels = builtin
    .slice(0, 2)
    .map((base) => catalog?.properties.find((p) => p.role === base.role) ?? base)
  return grouped(pages, levels, 'Áreas', (p) => cards.get(p.id)!, { legacy: true, front })
}

export function documentCard(page: Source, method?: MethodOverview): KnowledgeCard {
  const parts = page.title.match(/^([\p{L}]{1,8}[. -]?\d+)[\s.:·|–—-]+(.+)$/u)
  return {
    kind: 'card',
    id: page.id,
    code: method?.code ?? parts?.[1] ?? '',
    name: method?.name ?? parts?.[2] ?? page.title,
    summary: method?.summary || page.snippets?.[0]?.text || '',
    related: [],
  }
}

export const linkKey = (link: KnowledgeLink) =>
  link.propertyId ? 'property/' + link.propertyId : link.origin

export function visibleLinks(links: KnowledgeLink[], view: MapView) {
  if (view.mode !== 'relations') return links
  return links.filter(
    (link) =>
      (!view.relation || linkKey(link) === view.relation) && (view.suggestions || link.origin !== 'code'),
  )
}

function matchingPages(pages: Source[], front?: string, warnings = false) {
  return pages.filter(
    (p) =>
      !historical(p) &&
      (!warnings || p.warnings.length) &&
      (!front || groupNames(p.fronts, 'Sem frente').includes(front)),
  )
}

export function linksWithin(pages: Source[], links: KnowledgeLink[], front?: string, warnings = false) {
  const ids = new Set(matchingPages(pages, front, warnings).map((p) => p.id))
  return links.filter((link) => ids.has(link.from) && ids.has(link.to))
}

function linkedTree(
  pages: Source[],
  links: KnowledgeLink[],
  view: Extract<MapView, { mode: 'relations' }>,
  card: (page: Source) => KnowledgeCard,
) {
  const root: KnowledgeGroup = { ...group('root', 'Relações', 'Biblioteca'), role: 'root' }
  const byId = new Map(pages.map((p) => [p.id, p]))
  const children = new Map<string, Set<string>>()
  const incoming = new Set<string>()
  let suggestions = 0
  let confirmed = 0
  for (const link of visibleLinks(links, view)) {
    const [a, b] = view.reverse ? [link.to, link.from] : [link.from, link.to]
    if (!byId.has(a) || !byId.has(b) || a === b) continue
    if (link.origin === 'code') suggestions++
    else confirmed++
    if (!children.has(a)) children.set(a, new Set())
    children.get(a)!.add(b)
    incoming.add(b)
  }
  if (suggestions) root.name = confirmed ? 'Relações · inclui sugestões' : 'Relações · sugestões por código'
  // Expand each page only once, even across roots. Remaining occurrences point back
  // to its document. Closed cycles without a natural root start at the first title.
  const expanded = new Set<string>()
  function visit(page: Source, depth: number): KnowledgeGroup | KnowledgeCard {
    if (expanded.has(page.id)) return { ...card(page), reference: true }
    if (depth > maxDepth) throw new RangeError(depthMessage)
    expanded.add(page.id)
    const next = children.get(page.id)
    if (!next?.size) return card(page)
    const node = group('page/' + page.id, page.title, page.layer)
    node.sourceId = page.id
    node.children.push(card(page))
    for (const target of [...next].map((id) => byId.get(id)!).sort(byTitle))
      node.children.push(visit(target, depth + 1))
    return node
  }
  const alone = group('isolated', 'Sem vínculos', 'Documentos')
  for (const page of pages) {
    if (!incoming.has(page.id) && !children.has(page.id)) alone.children.push(card(page))
    else if (!incoming.has(page.id)) root.children.push(visit(page, 0))
  }
  for (const page of pages) {
    if (children.has(page.id) && !expanded.has(page.id)) root.children.push(visit(page, 0))
  }
  if (alone.children.length) root.children.push(alone)
  return root
}

export function project(
  pages: Source[],
  data: MethodMap,
  view: MapView,
  front?: string,
  warnings = false,
): KnowledgeGroup {
  const active = matchingPages(pages, front, warnings)
  const methods = new Map(data.methods.map((m) => [m.id, m]))
  const card = (p: Source) => documentCard(p, methods.get(p.id))
  const matching = new Map(active.map((p) => [p.id, p]))
  if (view.mode === 'methods') {
    return methodTree(
      pages,
      data.methods.filter((m) => matching.has(m.id)),
      front,
      data.catalog,
    )
  }
  const ordered = [...matching.values()].sort(byTitle)
  if (view.mode === 'relations') {
    if (
      view.relation &&
      view.relation !== 'reference' &&
      !data.catalog?.properties.some((p) => p.type === 'relation' && view.relation === 'property/' + p.id)
    )
      throw new Error('A relação não está mais disponível. Selecione outra estrutura.')
    return linkedTree(ordered, data.links ?? [], view, card)
  }
  const selected = view.mode === 'custom' ? view : data.catalog?.views.find((v) => v.id === view.viewId)
  if (!selected) throw new Error('Esta visão não está disponível no Notion. Escolha outra estrutura.')
  if ('warning' in selected && selected.warning) throw new Error(selected.warning)
  const properties = mapProperties(data.catalog)
  const levels = selected.levels.map((key) => {
    const property = resolveProperty(properties, key)
    if (!property)
      throw new Error('Uma propriedade desta visão não está disponível. Edite os níveis do mapa.')
    return property
  })
  const ids = 'pageIds' in selected ? selected.pageIds : undefined
  const items = ids ? [...new Set(ids)].flatMap((id) => matching.get(id) ?? []) : ordered
  const groupOrder = 'groupOrder' in selected ? selected.groupOrder : undefined
  return grouped(items, levels, selected.name, card, {
    front,
    preserveOrder: view.mode === 'notion',
    groupOrder,
  })
}
