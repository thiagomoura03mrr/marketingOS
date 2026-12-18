import type { KnowledgeFields, KnowledgeProperty, KnowledgeView } from '../src/knowledge.ts'

type Row = Record<string, unknown>
type Document = { id: string; fields?: KnowledgeFields }
type Predicate = (page: Document) => boolean
type Lookup = (ref: Row) => KnowledgeProperty | undefined

function record(value: unknown): Row {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Row) : {}
}
export function decoded(value: string) {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}
const compare = new Intl.Collator('pt-BR', { numeric: true, sensitivity: 'base' })
const compact = (value: string) => value.replaceAll('-', '').toLowerCase()

/** A partial filter is unsafe: an omitted condition can broaden a saved view.
 * Compile the entire predicate before applying it, including branches with no rows. */
function compileFilter(input: unknown, lookup: Lookup, depth = 0): Predicate | undefined {
  if (depth > 12) return
  const filter = record(input)
  for (const key of ['and', 'or'] as const) {
    if (!(key in filter)) continue
    const children = filter[key]
    if (!Array.isArray(children) || !children.length || Object.keys(filter).length !== 1) return
    const tests: Predicate[] = []
    for (const child of children) {
      const predicate = compileFilter(child, lookup, depth + 1)
      if (!predicate) return
      tests.push(predicate)
    }
    return key === 'and'
      ? (page) => tests.every((test) => test(page))
      : (page) => tests.some((test) => test(page))
  }
  const property = lookup(filter)
  if (!property) return
  const { id, type } = property
  const condition = record(filter[type])
  const entries = Object.entries(condition)
  if (entries.length !== 1) return
  const [op, value] = entries[0]
  const values = (page: Document) => page.fields?.[id] ?? []
  if (op === 'is_empty' || op === 'is_not_empty') {
    if (value !== true) return
    return (page) => (values(page).length === 0) === (op === 'is_empty')
  }
  if (type === 'number' && typeof value === 'number') {
    const ops: Record<string, (n: number) => boolean> = {
      equals: (n) => n === value,
      does_not_equal: (n) => n !== value,
      greater_than: (n) => n > value,
      greater_than_or_equal_to: (n) => n >= value,
      less_than: (n) => n < value,
      less_than_or_equal_to: (n) => n <= value,
    }
    if (Object.hasOwn(ops, op)) return (page) => values(page).some((v) => ops[op](Number(v.name)))
    return
  }
  if (type === 'checkbox' && typeof value === 'boolean' && ['equals', 'does_not_equal'].includes(op)) {
    return (page) => values(page).some((v) => (v.name === 'Sim') === (op === 'equals' ? value : !value))
  }
  if (typeof value !== 'string') return
  if (type === 'rich_text' || type === 'title') {
    const text = value.toLocaleLowerCase('pt-BR')
    const ops: Record<string, (s: string) => boolean> = {
      equals: (s) => s === text,
      does_not_equal: (s) => s !== text,
      contains: (s) => s.includes(text),
      does_not_contain: (s) => !s.includes(text),
      starts_with: (s) => s.startsWith(text),
      ends_with: (s) => s.endsWith(text),
    }
    if (Object.hasOwn(ops, op))
      return (page) => ops[op]((values(page)[0]?.name ?? '').toLocaleLowerCase('pt-BR'))
    return
  }
  const byId = type === 'people' || type === 'relation'
  if (!byId && !['select', 'status', 'multi_select'].includes(type)) return
  if (!['equals', 'does_not_equal', 'contains', 'does_not_contain'].includes(op)) return
  const positive = op === 'equals' || op === 'contains'
  return (page) =>
    values(page).some((v) =>
      byId ? compact(v.id) === compact(value) : v.name === value || v.id === value,
    ) === positive
}

/** Materialize view membership from already permitted pages. No additional
 * database queries or relation fetches are allowed to widen the import. */
export function projectView(
  id: string,
  view: Row,
  schema: { prefix: string; properties: KnowledgeProperty[]; pages: Document[] },
): KnowledgeView {
  const lookup: Lookup = (ref) => {
    const key = ref.property_id ?? ref.property
    const name = ref.property_name ?? ref.property
    if (typeof key === 'string') {
      const byId = schema.properties.find(
        (p) =>
          decoded(p.id.startsWith(schema.prefix) ? p.id.slice(schema.prefix.length) : p.id) === decoded(key),
      )
      // A deleted ID must not bind to a replacement column with the old name.
      if (byId || ref.property_id != null) return byId
    }
    return schema.properties.find((p) => p.name === name)
  }
  const name = typeof view.name === 'string' && view.name.trim() ? view.name : 'Visão do Notion'
  const config = record(view.configuration)
  const levels: string[] = []
  const groupOrder: NonNullable<KnowledgeView['groupOrder']> = Object.create(null)
  const warnings = new Set<string>()
  for (const group of [config.group_by, config.sub_group_by]) {
    if (!group) continue
    const property = lookup(record(group))
    if (!property) warnings.add('Um agrupamento desta visão não está disponível.')
    else if (!levels.includes(property.id)) {
      levels.push(property.id)
      const sort = record(group).sort
      const direction = typeof sort === 'string' ? sort : record(sort).type
      if (direction === 'ascending' || direction === 'descending') groupOrder[property.id] = direction
    }
  }
  const filter = view.filter ?? config.filter
  const predicate = filter == null ? () => true : compileFilter(filter, lookup)
  if (!predicate)
    return {
      id,
      name,
      levels,
      pageIds: [],
      warning: 'Esta visão usa um filtro incompatível. Nenhum documento foi incluído.',
    }
  const pages = schema.pages.filter(predicate)
  const sorts = view.sorts ?? config.sorts
  if (Array.isArray(sorts)) {
    const rules: Array<(a: Document, b: Document) => number> = []
    for (const entry of sorts) {
      const sort = record(entry)
      const property = lookup(sort)
      if (!property || (sort.direction !== 'ascending' && sort.direction !== 'descending')) {
        warnings.add('A ordenação original desta visão não está disponível.')
        break
      }
      const direction = sort.direction === 'ascending' ? 1 : -1
      rules.push((a, b) => {
        const left = a.fields?.[property.id]?.[0]
        const right = b.fields?.[property.id]?.[0]
        if (!left || !right) return Number(!!right) - Number(!!left)
        if (property.type === 'number') return direction * (Number(left.name) - Number(right.name))
        if (property.options) {
          const x = property.options.findIndex((o) => o.id === left.id)
          const y = property.options.findIndex((o) => o.id === right.id)
          if (x >= 0 && y >= 0 && x !== y) return direction * (x - y)
        }
        return direction * compare.compare(left.name, right.name)
      })
    }
    pages.sort((a, b) => {
      for (const rule of rules) {
        const order = rule(a, b)
        if (order) return order
      }
      return 0
    })
  }
  return {
    id,
    name,
    levels,
    ...(Object.keys(groupOrder).length && { groupOrder }),
    pageIds: pages.map((p) => p.id),
    warning: [...warnings].join(' ') || undefined,
  }
}
