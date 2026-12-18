import type { Evidence, EvidenceTable } from '../src/notion/answers.ts'
import { codeKey, codes as codePattern, titleCode } from '../src/methods/links.ts'
import { linkVisualEvidence, retrieve, type LinkedEvidence } from './evidence.ts'
import type { Storage } from './storage.ts'

type DocumentRef = { id: string; title: string }
export const codeOf = (title: string) => codeKey(titleCode(title))
const codesIn = (text: string) => new Set((text.match(codePattern) ?? []).map(codeKey))
const fold = (text: string) => text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
const presentation =
  /\b(?:mostre|mostrar|monte|montar|crie|criar|gere|gerar|faca|compare|comparar|visualize|visualizacao|grafico|graficos|tabela|tabelas|quadro|guia|checklist|fluxograma|roteiro|comparativo|comparativa|comparacao|documento|material|metodologia|sobre|para|como|uma|com|das|dos|que|por)\b/g
const topic = (text: string) => fold(text).replace(codePattern, '').replace(presentation, ' ').trim()

function candidates(db: Storage, code: string, query: string, documentId?: string) {
  const pages = db.db
    .prepare(
      `
    SELECT id, json_extract(meta, '$.title') title FROM visible_latest
    WHERE active=1 AND retry=0 AND lower(trim(json_extract(meta, '$.status'))) IN ('aprovado', 'aprovada')
  `,
    )
    .all() as DocumentRef[]
  const matches = pages.filter((page) => codeOf(page.title) === code)
  if (!matches.length) return []

  // Resolve the title before intersecting with "Só este documento". An open page
  // cannot override a qualifier naming another document with the same code.
  const words = (s: string) => (topic(s).match(/[a-z]{3,}/g) ?? []).map((w) => w.replace(/s$/, ''))
  const terms = new Set(words(query))
  const scores = matches.map(({ title }) => new Set(words(title).filter((word) => terms.has(word))).size)
  const best = Math.max(...scores)
  return matches.filter((page, index) => scores[index] === best && (!documentId || page.id === documentId))
}

export function requestedDocuments(db: Storage, question: string, documentId?: string) {
  const codes = codesIn(question)
  if (codes.size > 3) return 'limit'
  const ids: string[] = []
  for (const code of codes) {
    const matches = candidates(db, code, question, documentId)
    if (!matches.length) return 'missing'
    if (matches.length !== 1) return 'ambiguous'
    ids.push(matches[0].id)
  }
  return ids
}

export function isAmbiguousCode(db: Storage, question: string, documentId?: string): boolean {
  return requestedDocuments(db, question, documentId) === 'ambiguous'
}

// Parse only the plain Notion subset with an explicit header and no merged or hidden cells.
// A grid is usable only when its entire normalized contents match a retrieved quotation.
function grids(body: string) {
  const tables = new Map<string, EvidenceTable | null>()
  const text = body.replace(/^[ \t]*(`{3,}|~{3,})[^\n]*\n[\s\S]*?(?:^[ \t]*\1[ \t]*$|(?![\s\S]))/gm, '')
  for (const [table] of text.matchAll(/<table\b[^<>]*>[\s\S]*?<\/table>/gi)) {
    const matched = table
      .replace(/\s+/g, ' ')
      .match(
        /^<table((?: (?:header-row|header-column|fit-page-width)="(?:true|false)")*)> ?(.*?) ?<\/table>$/,
      )
    if (!matched?.[1].includes('header-row="true"')) continue
    const rows: string[][] = []
    const content = matched[2].replace(/^<colgroup> ?(?:<col(?: width="[\d.]+")? ?\/> ?)+<\/colgroup> ?/, '')
    const rest = content.replace(/<tr(?: color="[a-z_]+")?>(.*?)<\/tr> ?/g, (row, cells: string) => {
      const values: string[] = []
      const extra = cells.replace(/<td>([^<>]*)<\/td>/g, (_, raw: string) => {
        const value = raw.trim().replaceAll('\\$', '$')
        if (/[^\p{L}\p{M}\d .,:()\-–—+/%$❓!?]/u.test(value) || /(?:\d[ ().-]*){8}/.test(value)) return '!'
        values.push(value)
        return ''
      })
      if (extra.trim()) return row
      rows.push(values)
      return ''
    })
    if (rest.trim() || rows.length < 2 || rows.length > 13) continue
    const [header, ...data] = rows
    const columns = header.slice(1)
    if (!columns.length || columns.length > 6 || columns.includes('')) continue
    if (new Set(columns).size !== columns.length) continue
    if (data.some((row) => row.length !== header.length || row.includes(''))) continue
    if (new Set(data.map(([label]) => label)).size !== data.length) continue
    const quote = rows.flat().join(' ').trim()
    tables.set(
      quote,
      tables.has(quote)
        ? null
        : {
            columns,
            rows: data.map(([label, ...cells]) => ({ id: '', label, cells })),
          },
    )
  }
  return tables
}

// Round-robin across the agent's searches. An excerpt keeps its own document and version.
function combine(groups: Evidence[][]) {
  const documents = new Set<string>()
  const evidence: Evidence[] = []
  while (groups.some((group) => group.length)) {
    for (const group of groups) {
      while (group.length) {
        const item = group.shift()!
        if (documents.size >= 3 && !documents.has(item.docId)) continue
        if (evidence.some((e) => e.docId === item.docId && e.quote === item.quote)) continue
        documents.add(item.docId)
        evidence.push(item)
        if (evidence.length === 6) return evidence
        break
      }
    }
  }
  return evidence
}

export function isGuideContext(passage: Evidence, hit: Evidence) {
  if (
    passage.table ||
    passage.docId !== hit.docId ||
    passage.version !== hit.version ||
    passage.heading !== hit.heading ||
    passage.quote === hit.quote
  )
    return false
  const term = passage.quote.match(/^([^:]{3,64}):/)?.[1]
  return term
    ? fold(hit.quote).includes(fold(term))
    : /\b\d+\s*(?:d|dias?|horas?|semanas?|meses)\b/i.test(passage.quote)
}

function contextFor(db: Storage, prose: Evidence[]) {
  const context: Evidence[] = []
  for (const docId of new Set(prose.map((hit) => hit.docId))) {
    const related = prose.filter((hit) => hit.docId === docId)
    const code = codeOf(related[0].title)
    if (!code) continue
    for (const passage of retrieve(db, code, docId)) {
      if (related.some((hit) => hit.quote === passage.quote)) continue
      if (related.some((hit) => isGuideContext(passage, hit))) context.push(passage)
    }
  }
  return context
}

// A definition in one document can name the subject of a second document.
// Keep it ahead of generic introductions when both compete for the six slots.
function orderGuide(groups: Evidence[][]) {
  const titles = new Map(groups.flat().map((hit) => [hit.docId, fold(hit.title)]))
  function priority(hit: Evidence) {
    const term = hit.quote.match(/^([^:]{3,64}):/)?.[1]
    if (term && [...titles].some(([id, title]) => id !== hit.docId && title.includes(fold(term)))) return 1
    if (/^objetivos?\b/i.test(hit.heading)) return -1
    return 0
  }
  for (const group of groups) group.sort((a, b) => priority(b) - priority(a))
}

function variants(query: string) {
  const days = /\b(?:\d{1,3}[\s,/]+(?:e\s+)?){0,5}\d{1,3}\s*(?:dias?|d)\b/gi
  const format = (suffix: string) =>
    query.replace(days, (list) =>
      list
        .match(/\d+/g)!
        .map((n) => n + suffix)
        .join(' '),
    )
  return new Set([query, format('D'), format(' dias')])
}

export function searchVisual(
  db: Storage,
  queries: string[],
  documentId?: string,
  includeContext = false,
): LinkedEvidence[] {
  if (!Array.isArray(queries)) return []
  if (documentId !== undefined && (typeof documentId !== 'string' || !/^[a-f0-9]{32}$/.test(documentId)))
    return []
  const terms = queries.slice(0, 3).filter((q) => typeof q === 'string' && q.trim() && q.length <= 1600)
  const bodies = db.db.prepare('SELECT body FROM visible_latest WHERE id=? AND version=?')
  const tables = new Map<string, ReturnType<typeof grids>>()
  function tablesFor(item: Evidence) {
    const key = item.docId + ':' + item.version
    if (!tables.has(key)) tables.set(key, grids(String(bodies.get(item.docId, item.version)?.body ?? '')))
    return tables.get(key)!
  }

  const groups: Evidence[][] = []
  for (const query of new Set(terms)) {
    const codes = codesIn(query)
    const subject = topic(query)
    for (const code of codes.size ? codes : [undefined]) {
      if (groups.length === 3) break
      let scope = documentId
      if (code) {
        const matches = candidates(db, code, query, documentId)
        if (matches.length !== 1) continue
        scope = matches[0].id
      }
      const key = code ?? ''
      const items = [...variants((key + ' ' + subject).trim())].flatMap((q) => retrieve(db, q, scope))
      // The normal ranker favours prose and can omit a table from the first six hits.
      // For an unqualified code, look up each simple table by its own first row label.
      if (key && (!items.length || !/[a-z]{3}|\d/.test(subject))) {
        if (!items.length) items.push(...retrieve(db, key, scope))
        if (items.length && !includeContext) {
          for (const [quote, table] of [...tablesFor(items[0])].slice(0, 3)) {
            if (!table || items.some((item) => item.quote === quote)) continue
            const lookup = retrieve(db, key + ' ' + table.rows[0].label, scope)
            items.push(...lookup.filter((item) => item.quote === quote))
          }
        }
      }
      for (const item of items) {
        const table = tablesFor(item).get(item.quote)
        if (table) item.table = table
      }
      groups.push(items.sort((a, b) => b.hits - a.hits || Number(!!b.table) - Number(!!a.table)))
    }
  }
  if (includeContext) orderGuide(groups)
  let hits = combine(groups)
  if (includeContext) {
    const prose = hits.filter((hit) => !hit.table)
    const detailed = combine([prose, contextFor(db, prose)])
    hits = detailed.concat(hits.filter((hit) => hit.table)).slice(0, 6)
  }
  const numbered = hits.map((hit, index) => {
    const id = 'E' + (index + 1)
    if (!hit.table) return { ...hit, id }
    const rows = hit.table.rows.map((row, i) => ({ ...row, id: id + '.R' + (i + 1) }))
    return { ...hit, id, table: { columns: hit.table.columns, rows } }
  })
  return linkVisualEvidence(db, numbered)
}
