import { DatabaseSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { cacheImages, identity, sha, type Asset } from './images.ts'
import { checkStatus, type NotionPage } from './notion.ts'
import { importScope, inScope, type ImportScope } from './scope.ts'
import type { KnowledgeCatalog } from '../src/knowledge.ts'
import {
  historical,
  type MethodMap,
  type NotionDocument,
  type Report,
  type Source,
} from '../src/notion/types.ts'
import { snippets } from './snippets.ts'
import { buildHierarchy } from '../src/methods/hierarchy.ts'
import { buildLinks } from '../src/methods/links.ts'
import { normalizeImageSources } from '../src/notion/imageSources.ts'

type Saved = Omit<NotionDocument, 'versions' | 'active'>
type Pending = { doc: Saved; fingerprint: string; retry: boolean; changed: boolean }
function rowInfo(row: Record<string, unknown>): Source {
  const source = { ...JSON.parse(String(row.meta)), active: Boolean(row.active) }
  if (row.fields) source.fields = JSON.parse(String(row.fields))
  return source
}
function searchable(doc: Saved) {
  return [doc.title, doc.layer, doc.status, ...doc.tags, ...doc.owners, ...doc.fronts, doc.markdown].join(
    '\n',
  )
}
function fingerprint(page: NotionPage, markdown: string) {
  // The option color can change for the whole database without a document revision.
  const { lastEdited: _, markdown: __, warnings: ___, statusColor: _color, fields: _fields, ...props } = page
  const body = normalizeImageSources(markdown, identity)
  return sha(JSON.stringify([props, body]))
}

export class Storage {
  db: DatabaseSync
  readonly scope: ImportScope
  private scopeKey: string
  constructor(folder?: string, scope = importScope()) {
    if (folder) mkdirSync(folder, { recursive: true, mode: 0o700 })
    this.db = new DatabaseSync(folder ? join(folder, 'notion.sqlite') : ':memory:')
    this.scope = scope
    this.scopeKey = JSON.stringify([scope.areas, scope.layers])
    this.db.function('current_scope', { deterministic: true }, () => this.scopeKey)
    this.db.function('in_scope', { deterministic: true }, (meta) =>
      Number(inScope(this.scope, JSON.parse(String(meta)))),
    )
    this.db.exec(`
      PRAGMA busy_timeout = 4000;
      PRAGMA journal_mode=WAL;
      CREATE TABLE IF NOT EXISTS pages(
        id TEXT PRIMARY KEY, current INTEGER NOT NULL, active INTEGER NOT NULL, retry INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS versions(
        id TEXT, version INTEGER, meta TEXT NOT NULL, body TEXT NOT NULL, images TEXT NOT NULL,
        fingerprint TEXT NOT NULL, PRIMARY KEY(id, version));
      CREATE VIRTUAL TABLE IF NOT EXISTS text_index USING fts5(id UNINDEXED, content, tokenize='unicode61 remove_diacritics 2');
      CREATE TABLE IF NOT EXISTS assets(hash TEXT PRIMARY KEY, type TEXT NOT NULL, bytes BLOB NOT NULL);
      CREATE TABLE IF NOT EXISTS sync(id INTEGER PRIMARY KEY, report TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS notion_catalog(id INTEGER PRIMARY KEY, scope TEXT NOT NULL, data TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS notion_fields(id TEXT PRIMARY KEY, scope TEXT NOT NULL, data TEXT NOT NULL);
      CREATE VIEW IF NOT EXISTS latest AS SELECT v.*, p.active, p.retry FROM pages p
        INNER JOIN versions v ON p.id=v.id AND p.current=v.version;
      CREATE TEMP VIEW visible_latest AS SELECT p.*, f.data AS fields FROM latest p
        LEFT JOIN notion_fields f ON f.id=p.id AND f.scope=current_scope()
        WHERE in_scope(p.meta);
      CREATE TEMP VIEW visible_versions AS SELECT v.*, p.active, p.version AS current,
          CASE WHEN v.version=p.version THEN p.fields END AS fields
        FROM versions v JOIN visible_latest p USING(id)
        WHERE in_scope(v.meta);
    `)
    // Retain the original versions on disk. Invalidate an old batch report if
    // its counts include pages that no longer belong to the import.
    this.db.exec(`
      BEGIN IMMEDIATE;
      UPDATE pages SET active=0 WHERE active=1 AND id NOT IN (SELECT id FROM visible_latest);
      DELETE FROM sync WHERE changes() > 0;
      COMMIT;
    `)
  }
  report(): Report | null {
    const raw = this.db.prepare('SELECT report FROM sync WHERE id=1').get()
    return raw ? JSON.parse(String(raw.report)) : null
  }
  list(query = ''): Source[] {
    const terms = query
      .slice(0, 300)
      .match(/[\p{L}\p{N}]+/gu)
      ?.slice(0, 24)
    if (query.trim() && !terms) return []
    const rows = terms
      ? this.db
          .prepare(
            `
      SELECT meta,active,fields FROM visible_latest JOIN text_index USING(id)
      WHERE text_index MATCH ? ORDER BY rank
    `,
          )
          .all(terms.map((t) => '"' + t + '"*').join(' AND '))
      : this.db.prepare('SELECT meta,active,fields FROM visible_latest').all()
    return rows.map(rowInfo)
  }
  catalog(): KnowledgeCatalog | undefined {
    const row = this.db.prepare('SELECT data FROM notion_catalog WHERE id=1 AND scope=current_scope()').get()
    return row && JSON.parse(String(row.data))
  }
  // A scope change invalidates view membership but must not forget property
  // bindings when a Notion column such as Área was renamed on a previous sync.
  previousSchema(): KnowledgeCatalog | undefined {
    const row = this.db.prepare('SELECT data FROM notion_catalog WHERE id=1').get()
    if (!row) return
    const { properties } = JSON.parse(String(row.data)) as KnowledgeCatalog
    return { properties: properties.map(({ options: _, ...property }) => property), views: [] }
  }
  private mapSnapshot() {
    // A second local process may publish a sync between the two reads.
    this.db.exec('SAVEPOINT map_snapshot')
    try {
      const catalog = this.catalog()
      const rows = this.db.prepare('SELECT meta, active, body, fields FROM visible_latest WHERE active=1').all()
      return { catalog, rows }
    } finally {
      this.db.exec('RELEASE map_snapshot')
    }
  }
  methods(): MethodMap {
    const { catalog, rows } = this.mapSnapshot()
    const pages = rows
      .map((row) => ({ ...rowInfo(row), markdown: String(row.body) }))
      .filter((page) => !historical(page))
    const active = new Set(pages.map((page) => page.id))
    for (const view of catalog?.views ?? []) {
      if (view.pageIds) view.pageIds = view.pageIds.filter((id) => active.has(id))
    }
    const links = buildLinks(pages, catalog)
    const excerpts: MethodMap['excerpts'] = {}
    const sources = pages.map(({ markdown, ...source }) => {
      excerpts[source.id] = snippets(markdown)
      return source
    })
    const methods = buildHierarchy(pages, { catalog, links }).methods.map(({ page, code, name, summary, related }) => {
      return { id: page.id, code, name, summary, related: related.map((item) => item.id) }
    })
    return { methods, excerpts, catalog, links, sources }
  }
  previous() {
    return Object.fromEntries(
      this.db
        .prepare(
          "SELECT id, json_extract(meta, '$.lastEdited') AS edited FROM visible_latest WHERE retry=0 AND active=1",
        )
        .all()
        .map((r) => [String(r.id), String(r.edited)]),
    )
  }
  document(id: string, version?: number): NotionDocument | undefined {
    const row = this.db
      .prepare('SELECT * FROM visible_versions WHERE id=? AND version=coalesce(?,current)')
      .get(id, version ?? null)
    if (!row) return
    const versions = this.db
      .prepare(
        "SELECT version, json_extract(meta, '$.importedAt') AS importedAt FROM visible_versions WHERE id=? ORDER BY version DESC",
      )
      .all(id) as NotionDocument['versions']
    return { ...rowInfo(row), markdown: String(row.body), images: JSON.parse(String(row.images)), versions }
  }
  asset(hash: string) {
    return this.db
      .prepare(
        `SELECT type, bytes FROM assets WHERE hash=? AND EXISTS (
      SELECT 1 FROM visible_versions v, json_each(v.images) j WHERE j.value=?
    )`,
      )
      .get(hash, '/api/notion/assets/' + hash) as { type: string; bytes: Uint8Array } | undefined
  }

  async apply(
    pages: NotionPage[],
    progress: (done: number, total: number) => void,
    fetcher = fetch,
    catalog?: KnowledgeCatalog,
  ) {
    pages = pages.filter((page) => inScope(this.scope, page))
    const before = new Map(
      this.db
        .prepare(
          'SELECT id,version,fingerprint,active,in_scope(meta) AS visible FROM latest',
        )
        .all()
        .map((row) => [String(row.id), row]),
    )
    const pending: Pending[] = []
    const put = this.db.prepare('INSERT OR IGNORE INTO assets VALUES(?,?,?)')
    const save = (a: Asset) => put.run(a.hash, a.type, a.bytes)
    const summary: Report = { at: new Date().toISOString(), added: 0, updated: 0, unchanged: 0, removed: 0 }
    const bodies = pages.filter((p) => p.markdown !== undefined).length
    let done = 0
    progress(done, bodies)
    for (const page of pages) {
      const old = before.get(page.id)
      const prior = old ? this.document(page.id) : undefined
      const markdown = page.markdown ?? prior?.markdown
      if (markdown === undefined) throw Error('Corpo ausente')
      const digest = fingerprint(page, markdown)
      const changed = !prior || old?.fingerprint !== digest
      const metadata = { ...page, warnings: [...page.warnings] }
      if (page.markdown === undefined) checkStatus(metadata, markdown)
      const warnings = [
        ...new Set([
          ...metadata.warnings,
          ...(page.markdown === undefined
            ? (prior?.warnings.filter((w) => w.includes('cópia local')) ?? [])
            : []),
        ]),
      ]
      let images = prior?.images ?? {}
      let retry = warnings.some((w) => w.startsWith('Conteúdo parcial') || w.includes('ler a relação'))
      if (page.markdown !== undefined) {
        const cached = await cacheImages(markdown, images, save, fetcher)
        images = cached.images
        retry ||= cached.retry
        if (cached.missing)
          warnings.push(
            cached.missing === 1
              ? 'Uma imagem ficou indisponível na cópia local. Consulte o original no Notion.'
              : cached.missing + ' imagens indisponíveis na cópia local. Consulte o original no Notion.',
          )
        progress(++done, bodies)
      }
      // Retrying incomplete blocks fills in the same Notion revision.
      const repair =
        prior &&
        page.lastEdited &&
        prior.lastEdited === page.lastEdited &&
        prior.warnings.some((w) => w.startsWith('Conteúdo parcial')) &&
        !warnings.some((w) => w.startsWith('Conteúdo parcial'))
      const doc: Saved = {
        ...page,
        markdown,
        images,
        warnings,
        version: Number(old?.version ?? 0) + Number(changed && !repair),
        importedAt: changed ? summary.at : prior!.importedAt,
      }
      pending.push({ doc, fingerprint: digest, retry, changed })
      if (!old || !old.visible) summary.added++
      else if (changed || !old.active) summary.updated++
      else summary.unchanged++
      before.delete(page.id)
    }
    summary.removed = [...before.values()].filter((row) => row.active && row.visible).length
    // Keep the previous searchable snapshot visible until the complete batch is ready.
    this.db.exec('BEGIN IMMEDIATE')
    try {
      const saveVersion = this.db.prepare(`INSERT INTO versions VALUES(?,?,?,?,?,?)
        ON CONFLICT(id,version) DO UPDATE SET meta=excluded.meta,body=excluded.body,images=excluded.images,fingerprint=excluded.fingerprint`)
      const current = this.db.prepare('INSERT OR REPLACE INTO pages VALUES(?,?,1,?)')
      const unindex = this.db.prepare('DELETE FROM text_index WHERE id=?')
      const index = this.db.prepare('INSERT INTO text_index VALUES(?,?)')
      // View definitions, colors and group membership belong to this snapshot,
      // not to the historical text revision. Never mix policies between snapshots.
      this.db.exec('DELETE FROM notion_fields; DELETE FROM notion_catalog')
      if (catalog) this.db.prepare('INSERT INTO notion_catalog VALUES(1,?,?)')
        .run(this.scopeKey, JSON.stringify(catalog))
      const saveFields = this.db.prepare('INSERT INTO notion_fields VALUES(?,?,?)')
      this.db.exec('UPDATE pages SET active=0 WHERE active=1')
      for (const { doc, fingerprint, retry, changed } of pending) {
        const { markdown, images, fields, ...meta } = doc
        if (fields) saveFields.run(doc.id, this.scopeKey, JSON.stringify(fields))
        saveVersion.run(
          doc.id,
          doc.version,
          JSON.stringify(meta),
          markdown,
          JSON.stringify(images),
          fingerprint,
        )
        current.run(doc.id, doc.version, Number(retry))
        if (changed) {
          unindex.run(doc.id)
          index.run(doc.id, searchable(doc))
        }
      }
      summary.at = new Date().toISOString()
      this.db.prepare('INSERT OR REPLACE INTO sync VALUES(1,?)').run(JSON.stringify(summary))
      this.db.exec('COMMIT')
      return summary
    } catch (e) {
      this.db.exec('ROLLBACK')
      throw e
    }
  }
}
