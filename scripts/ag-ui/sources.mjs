import { homedir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { retrieve } from '../../server/evidence.ts'
import { allowedLayer } from '../../src/notion/types.ts'

const database = join(
  homedir(),
  process.platform === 'darwin' ? 'Library/Application Support' : '.local/share',
  'MarketingOS/notion.sqlite',
)

// Only the plain, rectangular subset of Notion tables with an explicit header.
// Every character in the grid must already occur in the approved, visible quote.
function gridFor(body, quote) {
  const text = body.replace(/^[ \t]*(`{3,}|~{3,})[^\n]*\n[\s\S]*?(?:^[ \t]*\1[ \t]*$|(?![\s\S]))/gm, '')
  let grid
  for (const [table] of text.matchAll(/<table\b[^<>]*>[\s\S]*?<\/table>/gi)) {
    const matched = table.replace(/\s+/g, ' ').match(
      /^<table((?: (?:header-row|header-column|fit-page-width)="(?:true|false)")*)> ?(.*?) ?<\/table>$/,
    )
    if (!matched?.[1].includes('header-row="true"')) continue
    const rows = []
    const content = matched[2].replace(
      /^<colgroup> ?(?:<col(?: width="[\d.]+")? ?\/> ?)+<\/colgroup> ?/,
      '',
    )
    const rest = content.replace(/<tr(?: color="[a-z_]+")?>(.*?)<\/tr> ?/g, (row, cells) => {
      const values = []
      const extra = cells.replace(/<td>([^<>]*)<\/td>/g, (_, raw) => {
        const value = raw.trim().replaceAll('\\$', '$')
        if (/[^\p{L}\p{M}\d .,:()\-–—+/%$❓!?]/u.test(value) || /(?:\d[ ().-]*){8}/.test(value)) return '!'
        values.push(value)
        return ''
      })
      if (extra.trim()) return row
      rows.push(values)
      return ''
    })
    if (rest.trim() || rows.length < 2 || rows.length > 13 || rows.flat().join(' ').trim() !== quote) continue
    const [header, ...data] = rows
    const columns = header.slice(1)
    if (!columns.length || columns.length > 6 || columns.includes('')) continue
    if (new Set(columns).size !== columns.length) continue
    if (data.some((row) => row.length !== header.length || row.includes(''))) continue
    if (new Set(data.map(([label]) => label)).size !== data.length) continue
    if (grid) return // Two grids with the same flat quote cannot be distinguished.
    grid = { columns, rows: data.map(([label, ...cells]) => ({ label, cells })) }
  }
  return grid
}

function combine(groups) {
  const documents = new Set()
  const evidence = []
  while (groups.some((group) => group.length)) {
    for (const group of groups) {
      while (group.length) {
        const item = group.shift()
        if (documents.size >= 3 && !documents.has(item.docId)) continue
        if (evidence.some((e) => e.docId === item.docId && e.quote === item.quote)) continue
        documents.add(item.docId)
        item.id = 'E' + (evidence.length + 1)
        item.table?.rows.forEach((row, index) => { row.id = item.id + '.R' + (index + 1) })
        evidence.push(item)
        if (evidence.length === 6) return evidence
        break
      }
    }
  }
  return evidence
}

export function openKnowledge(filename = database) {
  // The application Storage constructor runs migrations. Keep this connection read-only.
  const db = new DatabaseSync(filename, { readOnly: true })
  db.function('allowed_layer', { deterministic: true }, (value) => Number(!!allowedLayer(value)))
  db.exec(`
    CREATE TEMP VIEW visible_latest AS SELECT * FROM latest
      WHERE allowed_layer(json_extract(meta, '$.layer'));
    PRAGMA query_only=ON;
  `)
  const titles = db.prepare(`
    SELECT id, json_extract(meta, '$.title') title FROM visible_latest
    WHERE active=1 AND retry=0 AND lower(trim(json_extract(meta, '$.status'))) IN ('aprovado', 'aprovada')
  `)
  const bodies = db.prepare('SELECT body FROM visible_latest WHERE id=? AND version=?')

  function search(queries, documentId, includeContext = false) {
    if (!Array.isArray(queries)) return []
    if (documentId !== undefined && (typeof documentId !== 'string' || !/^[a-f0-9]{32}$/.test(documentId))) return []
    const terms = queries.slice(0, 3).filter((q) => typeof q === 'string' && q.trim() && q.length <= 1600)
    db.exec('BEGIN')
    try {
      const documents = new Map()
      const groups = [...new Set(terms)].map((query) => {
        const code = query.trim().match(/^m[ -]?(\d+)[?.!]?$/i)?.[1]
        let scope = documentId
        if (code && !scope) {
          const candidates = titles.all().filter(({ title }) => title.trim().match(/^m[ -]?(\d+)\b/i)?.[1] === code)
          if (candidates.length !== 1) return []
          scope = candidates[0].id
        }
        // Notion often abbreviates the columns of a time window as 7D, 14D, etc.
        const compact = query.replace(/\b(?:\d{1,3}(?:\s*,\s*|\s+e\s+|\s+))*\d{1,3}\s+dias?\b/gi,
          values => values.match(/\d+/g).map(n => n + 'D').join(' '))
        const items = retrieve({ db }, query, scope)
        if (compact !== query) items.unshift(...retrieve({ db }, compact, scope))
        for (const item of items) {
          if (!documents.has(item.docId)) documents.set(item.docId, bodies.get(item.docId, item.version).body)
          const table = gridFor(documents.get(item.docId), item.quote)
          if (table) item.table = table
        }
        // A visual question can need a whole table even when a prose match ranks equally.
        return items.sort((a, b) => b.hits - a.hits || Number(!!b.table) - Number(!!a.table))
      })
      const hits = combine(groups)
      if (!includeContext) return hits
      // Keep time windows and referenced glossary definitions from the same section.
      // Each additional passage must pass the existing retrieval policy independently.
      const prose = hits.filter(hit => !hit.table)
      const context = []
      for (const docId of new Set(prose.map(hit => hit.docId))) {
        const docHits = prose.filter(hit => hit.docId === docId)
        const code = docHits[0].title.match(/^M\d+\b/i)?.[0]
        if (!code) continue
        for (const passage of retrieve({ db }, code, docId)) {
          const same = docHits.filter(hit => hit.heading === passage.heading)
          if (!same.length || same.some(hit => hit.quote === passage.quote)) continue
          const term = passage.quote.match(/^([^:]{3,64}):/)?.[1].toLowerCase()
          const linked = term && same.some(hit => hit.quote.toLowerCase().includes(term))
          const window = !term && /\b\d+ (?:dias?|horas?|semanas?|meses)\b/i.test(passage.quote)
          if (linked || window) context.push(passage)
        }
      }
      const detailed = combine([prose, context])
      return combine([detailed.concat(hits.filter(hit => hit.table))])
    } finally {
      db.exec('ROLLBACK')
    }
  }
  return { search, close: () => db.close() }
}
