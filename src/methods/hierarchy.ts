import type { KnowledgeCatalog, KnowledgeLink } from '../knowledge.ts'
import { buildLinks, pageKey, titleCode, withoutExamples } from './links.ts'
import { allowedLayer, historical, type Source } from '../notion/types.ts'

export type MethodPage = Pick<
  Source,
  'id' | 'title' | 'status' | 'fields' | 'fronts' | 'layer' | 'warnings' | 'active'
> & {
  area?: string[]
  markdown: string
}

export type MethodBlock = {
  page: MethodPage
  code: string
  name: string
  summary: string
  related: MethodPage[]
}

const order = new Intl.Collator('pt-BR', { numeric: true, sensitivity: 'base' })
const byTitle = (a: MethodPage, b: MethodPage) => order.compare(a.title, b.title) || a.id.localeCompare(b.id)
const fold = (text: string) => text.trim().normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

function titleParts(page: MethodPage) {
  const title = page.title.trim()
  const code = titleCode(title)
  const name = code ? title.slice(code.length).replace(/^[\s.:·|\-–—]+/, '') : title
  return { code, name: name || title }
}

function plain(text: string) {
  return text
    .replace(/!?\[([^\]\n]*)\]\([^\n)]*\)/g, '$1')
    .replace(/<\/?[\w-]+\b[^<>]*>/g, ' ')
    .replace(/\{(?:color|toggle)="[^}]*"\}/g, '')
    .replace(/^(?:\s*[-+*>]|\d+[.)])\s+(?:\[[ xX]\]\s+)?/, '')
    .replace(/\*\*|__|~~|`/g, '')
    .replace(/(?<!\w)[*_](.+?)[*_](?!\w)/g, '$1')
    .replace(/\\([!-/:-@[-`{-~])/g, '$1')
    .replace(
      /&(?:lt|gt|quot|apos|amp);/g,
      (s) => ({ '&lt;': '<', '&gt;': '>', '&quot;': '"', '&apos;': "'", '&amp;': '&' })[s]!,
    )
    .replace(/\s+([.,;!?])/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
}

function summary(markdown: string) {
  const lines = markdown
    .replace(/<h[1-6]\b[^>]*>([\s\S]*?)<\/h[1-6]>/gi, '\n## $1\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .split('\n')
  let objective = false
  let first = ''
  let result = ''
  for (const line of lines) {
    const heading = line.trim().match(/^#{1,6}\s+(.+)/)
    if (heading) {
      objective = /^objetivos?\b/.test(fold(plain(heading[1])))
      continue
    }
    const text = plain(line)
    if (!text || !/\p{L}/u.test(text) || /^(status:|a documentar\b|a definir\b|\|)/i.test(text)) continue
    const labeled = text.match(/^objetivos?(?: e escopo)?\s*:\s*(.*)/i)
    if (labeled && !labeled[1]) {
      objective = true
      continue
    }
    if (labeled || objective) {
      result = labeled?.[1] ?? text
      break
    }
    first ||= text
  }
  const excerpt = result || first
  return excerpt.length > 160 ? excerpt.slice(0, 157).replace(/\s+\S*$/, '') + '…' : excerpt
}

export function buildHierarchy(
  pages: MethodPage[],
  options: { catalog?: KnowledgeCatalog; links?: KnowledgeLink[] } = {},
) {
  const active = new Map<string, MethodPage>()
  const archived: MethodPage[] = []
  const unique = new Map<string, MethodPage>()
  for (const page of pages) {
    const layer = allowedLayer(page.layer)
    if (layer) unique.set(pageKey(page.id), layer === page.layer ? page : { ...page, layer })
  }
  for (const [id, page] of unique) {
    if (historical(page)) archived.push(page)
    else active.set(id, page)
  }
  const methods = new Map<MethodPage, MethodBlock>()
  for (const page of active.values()) {
    if (page.layer !== 'Metodologia') continue
    const { code, name } = titleParts(page)
    methods.set(page, { page, code, name, summary: summary(withoutExamples(page.markdown)), related: [] })
  }
  // The legacy map nests supports in either direction. Other connections stay on the graph.
  const linked = new Set<MethodPage>()
  const links = options.links ?? buildLinks([...active.values()], options.catalog)
  for (const { from, to } of links) {
    const a = active.get(pageKey(from))
    const b = active.get(pageKey(to))
    if (!a || !b || methods.has(a) === methods.has(b)) continue
    const method = methods.get(a) ?? methods.get(b)!
    const support = method.page === a ? b : a
    if (!method.related.includes(support)) method.related.push(support)
    linked.add(support)
  }
  const sorted = [...methods.values()].sort((a, b) => byTitle(a.page, b.page))
  for (const item of sorted) item.related.sort(byTitle)
  const unlinked = [...active.values()].filter((p) => !methods.has(p) && !linked.has(p)).sort(byTitle)
  return { methods: sorted, unlinked, archived: archived.sort(byTitle) }
}
