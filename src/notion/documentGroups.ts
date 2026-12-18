import { allowedLayers, type Source } from './types'

type Group = {
  id: string
  name: string
  count: number
  sections: { layer: string; documents: Source[] }[]
}

const collator = new Intl.Collator('pt-BR', { numeric: true, sensitivity: 'base' })
const byName = (a: string, b: string) => collator.compare(a, b) || a.localeCompare(b, 'pt-BR')

export function frontsOf(source: Source) {
  return [...new Set(source.fronts.map((name) => name.trim()).filter(Boolean))].sort(byName)
}

// A multi-front document belongs to the combination, not to multiple rows.
// Its own Notion page ID is the identity, even if two fronts both have M01.
export function documentGroups(pages: Source[], layers: readonly string[] = allowedLayers): Group[] {
  const seen = new Set<string>()
  const groups = new Map<string, Group>()
  for (const page of pages) {
    const layer = page.layer
    if (!layers.includes(layer) || seen.has(page.id)) continue
    seen.add(page.id)
    const fronts = frontsOf(page)
    const id = JSON.stringify(fronts)
    let group = groups.get(id)
    if (!group) {
      group = {
        id,
        name: fronts.join(' + ') || 'Sem frente',
        count: 0,
        sections: layers.map((layer) => ({ layer, documents: [] })),
      }
      groups.set(id, group)
    }
    group.sections[layers.indexOf(layer)].documents.push(page)
    group.count++
  }

  for (const group of groups.values()) {
    group.sections = group.sections.filter((section) => section.documents.length)
    for (const { documents } of group.sections)
      documents.sort((a, b) => byName(a.title, b.title) || a.id.localeCompare(b.id))
  }
  return [...groups.values()].sort(
    (a, b) => Number(a.id === '[]') - Number(b.id === '[]') || b.count - a.count || byName(a.name, b.name),
  )
}
