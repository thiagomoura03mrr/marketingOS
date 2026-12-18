import type { KnowledgeCatalog, KnowledgeLink } from '../knowledge.ts'
import { historical } from '../notion/types.ts'
import type { MethodPage } from './hierarchy.ts'

const fold = (text: string) => text.trim().normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
const areaKey = (text: string) => fold(text).replace(/^[\p{Extended_Pictographic}\u200D\s]+/u, '')
const pageId = /\b[\da-f]{8}-?[\da-f]{4}-?[\da-f]{4}-?[\da-f]{4}-?[\da-f]{12}\b/gi
export const pageKey = (id: string) => id.toLowerCase().replaceAll('-', '')
export const codeKey = (code: string) => code.toUpperCase().replace(/[\s.\-–—]/g, '')
export const codes = /(?<![\p{L}\p{N}_])(?:M|GOV|G|ROT|R)[ \t.\-–—]?\d+(?![\p{L}\p{N}_])/giu
export const titleCode = (title: string) => {
  const match = title.trim().matchAll(codes).next().value
  return match?.index === 0 ? match[0] : ''
}

export function withoutExamples(markdown: string) {
  return markdown
    .replace(/\r\n?/g, '\n')
    .replace(/^[ \t]*(`{3,}|~{3,})[^\n]*\n[\s\S]*?(?:^[ \t]*\1[ \t]*$|(?![\s\S]))/gm, '\n')
}

// Only the actual destination counts. Labels may be stale, and URL fragments are block IDs.
function references(body: string, visit: (id: string) => void) {
  const url = (raw: string) => {
    if (URL.canParse(raw)) {
      const target = new URL(raw)
      if (/^https?:$/.test(target.protocol) && /(^|\.)notion\.(com|so|site)$/.test(target.hostname)) {
        const id = target.pathname.match(pageId)?.at(-1)
        if (id) visit(id)
      }
    }
    return ' '
  }
  const text = withoutExamples(body)
    .replace(/`[^`\n]*`/g, ' ')
    .replace(/<!--[^]*?-->|<(code|pre|s)\b[^>]*>[^]*?<\/\1>|~~[^\n]*?~~/gi, ' ')
    .replace(
      /<mention(?:-page)?\b[^<>]*?\burl=["']([^"']+)["'][^<>]*(?:\/>|>[^<]*<\/mention(?:-page)?>)/gi,
      (_, href: string) => url(href),
    )
    .replace(/(!?)\[[^\]\n]*\]\(<?([^\s)>]+)>?[^\n)]*\)/gi, (_, image: string, href: string) =>
      image ? ' ' : url(href),
    )
    .replace(/https?:\/\/[^\s<>"')]+/gi, url)
    .replace(/<[^<>\n]*>/g, ' ')
  for (const id of text.match(pageId) ?? []) visit(id)
  return text
}

/** Input is the authorized snapshot, including any configured document layers.
 * A relation to an inaccessible page must not create a node or fall back to a label. */
export function buildLinks(pages: MethodPage[], catalog?: KnowledgeCatalog): KnowledgeLink[] {
  const active = new Map(pages.map((page) => [pageKey(page.id), page]))
  const index = new Map<string, MethodPage[]>()
  for (const [key, page] of active) {
    if (historical(page)) {
      active.delete(key)
      continue
    }
    const code = codeKey(titleCode(page.title))
    if (!code) continue
    const candidates = index.get(code) ?? []
    candidates.push(page)
    index.set(code, candidates)
  }
  const relations = catalog?.properties.filter((property) => property.type === 'relation') ?? []
  const links: KnowledgeLink[] = []
  for (const page of active.values()) {
    const from = page.id
    const seen = new Set<string>()
    // Priority is per directed pair. Preserve distinct typed properties and the inverse direction.
    for (const property of relations) {
      const targets = new Set<string>()
      const values = page.fields?.[property.id]
      if (!Array.isArray(values)) continue
      for (const value of values) {
        const to = active.get(pageKey(value.id))?.id
        if (!to || to === from || targets.has(to)) continue
        targets.add(to)
        seen.add(to)
        links.push({ from, to, type: property.name, origin: 'relation', propertyId: property.id })
      }
    }
    function add(other: MethodPage | undefined, origin: 'reference' | 'code') {
      const to = other?.id
      if (!to || to === from || seen.has(to)) return
      seen.add(to)
      links.push({ from, to, type: origin === 'reference' ? 'Referência' : 'Sugestão por código', origin })
    }
    const text = references(page.markdown, (id) => add(active.get(pageKey(id)), 'reference'))
    const fronts = new Set(page.fronts.map(fold).filter(Boolean))
    const areas = new Set(page.area?.map(areaKey).filter(Boolean))
    // A code is only a suggestion. Never choose between two pages in the same scope.
    for (const code of new Set((text.match(codes) ?? []).map(codeKey))) {
      const candidates = index.get(code)?.filter((p) =>
        p.fronts.some((f) => fronts.has(fold(f))) &&
        (!areas.size || !p.area?.length || p.area.some((a) => areas.has(areaKey(a)))),
      )
      if (candidates?.length === 1) add(candidates[0], 'code')
    }
  }
  return links
}
