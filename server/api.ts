import { readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { parseEnv } from 'node:util'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { databaseId, type SyncState } from '../src/notion/types.ts'
import type { KnowledgeCatalog } from '../src/knowledge.ts'
import { importNotion, NotionError } from './notion.ts'
import { importScope } from './scope.ts'
import { Storage } from './storage.ts'
import { createAsk } from './ask.ts'
import { createVisualAgent } from './visual-agent.ts'
import { createMeetingsApi } from './meetings.ts'

function fileSettings(): NodeJS.ProcessEnv {
  try {
    return parseEnv(readFileSync(join(process.cwd(), '.env'), 'utf8'))
  } catch {
    return {}
  }
}

function token() {
  return process.env.NOTION_TOKEN?.trim() || fileSettings().NOTION_TOKEN?.trim() || ''
}

function appFolder() {
  return join(
    homedir(),
    ...(process.platform === 'darwin' ? ['Library', 'Application Support'] : ['.local', 'share']),
    'MarketingOS',
  )
}

export function localStorage() {
  return new Storage(appFolder(), importScope({ ...fileSettings(), ...process.env }))
}

export function meetingsApi(isolated = false) {
  if (isolated) return createMeetingsApi()
  return createMeetingsApi(
    appFolder(),
    () => process.env.ELEVENLABS_API_KEY?.trim() || fileSettings().ELEVENLABS_API_KEY?.trim() || '',
    fetch,
    () => ({ ...fileSettings(), ...process.env }),
  )
}

export function createNotionApi(db: Storage, getToken = token, fetcher = fetch) {
  // An isolated preview or a test with injected credentials must not load real secrets.
  const env = getToken === token ? () => ({ ...fileSettings(), ...process.env }) : () => ({})
  const gate = { pending: false }
  const ask = createAsk(db, env, fetcher, gate)
  const agent = createVisualAgent(db, env, fetcher, gate)
  let progress: SyncState['progress'] = null
  let error: string | null = null
  function state(): SyncState {
    return { credential: getToken() ? 'env' : 'missing', progress, error, report: db.report(), layers: [...db.scope.layers] }
  }
  async function sync() {
    if (progress) return
    error = null
    const key = getToken()
    if (!key) {
      error = 'Configure NOTION_TOKEN no .env do MarketingOS e tente novamente.'
      return
    }
    progress = { stage: 'pages', completed: 0, total: 0 }
    try {
      let catalog: KnowledgeCatalog | undefined
      const pages = await importNotion({
        token: key,
        databaseId,
        scope: db.scope,
        previousCatalog: db.previousSchema(),
        onCatalog: (value) => { catalog = value },
        previous: db.previous(),
        fetcher,
        progress: (completed, total) => {
          progress = { stage: 'pages', completed, total }
        },
      })
      if (!pages.length && db.list().some((page) => page.active)) {
        throw new NotionError(
          'A consulta não retornou registros no escopo configurado. Confira as permissões e os filtros. A última cópia local foi preservada.',
        )
      }
      await db.apply(
        pages,
        (completed, total) => {
          progress = { stage: 'images', completed, total }
        },
        fetcher,
        catalog,
      )
    } catch (err) {
      error =
        err instanceof NotionError
          ? err.message
          : 'Não foi possível concluir a importação. Verifique o armazenamento local e tente novamente.'
    } finally {
      progress = null
    }
  }
  function schedule() {
    const refresh = () => {
      if (getToken()) void sync()
    }
    refresh()
    const timer = setInterval(refresh, 15 * 60 * 1000)
    timer.unref()
    return () => clearInterval(timer)
  }
  function handle(req: IncomingMessage, res: ServerResponse, origin: string) {
    const json = (status: number, value: unknown) => {
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' })
      res.end(JSON.stringify(value))
    }
    const deny = () => json(403, { error: 'Acesso local restrito.' })
    if (
      req.headers.host !== new URL(origin).host ||
      (req.headers.origin && req.headers.origin !== origin) ||
      (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin')
    )
      return deny()
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
    try {
      const url = new URL(req.url!, origin)
      const path = url.pathname
      const image = path.match(/^\/api\/notion\/assets\/([a-f0-9]{64})$/)
      if (image && req.method === 'GET') {
        const asset = db.asset(image[1])
        if (!asset) return json(404, { error: 'Imagem indisponível.' })
        res.writeHead(200, { 'Content-Type': asset.type, 'Content-Length': asset.bytes.length })
        return res.end(asset.bytes)
      }
      // Same-origin JS only. Cross-site requests cannot set this without a successful preflight.
      if (req.headers['x-marketingos'] !== '1') return deny()
      if (path === '/api/notion/agent') {
        if (req.method !== 'POST' || req.headers.origin !== origin) return deny()
        return void agent(req, res).catch(() => {
          if (!res.headersSent && !res.destroyed) json(500, { error: 'Não foi possível iniciar a consulta.' })
        })
      }
      if (path === '/api/notion/ask') {
        if (req.method === 'GET') {
          const model = ask.model()
          return json(200, model ? { model, agent: true } : { model })
        }
        if (req.method !== 'POST' || req.headers.origin !== origin) return deny()
        const controller = new AbortController()
        res.once('close', () => controller.abort())
        return void ask.post(req, controller.signal).then(
          (value) => (value ? json(200, value) : json(400, { error: 'Pergunta inválida.' })),
          () => json(500, { error: 'Não foi possível consultar os materiais.' }),
        )
      }
      if (req.method === 'POST' && path === '/api/notion/sync' && req.headers.origin === origin) {
        void sync()
        return json(202, state())
      }
      if (req.method !== 'GET') return deny()
      if (path === '/api/notion/status') return json(200, state())
      if (path === '/api/notion/methods') return json(200, db.methods())
      if (path === '/api/notion/documents') return json(200, db.list(url.searchParams.get('q') ?? ''))
      const match = path.match(/^\/api\/notion\/documents\/([a-f0-9]{32})$/)
      if (match) {
        const v = url.searchParams.get('version')
        if (v !== null && !/^[1-9]\d{0,7}$/.test(v)) return json(400, { error: 'Versão inválida.' })
        const doc = db.document(match[1], v ? Number(v) : undefined)
        if (doc) return json(200, doc)
      }
      return json(404, { error: 'Documento ou versão indisponível.' })
    } catch {
      return json(500, { error: 'Falha ao consultar o arquivo local.' })
    }
  }
  return { sync, schedule, state, handle }
}
