import { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'
import { mkdtemp, open, rm } from 'node:fs/promises'
import { mkdirSync, openAsBlob, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { audioFormats, defaultTerms, maxAudioBytes, validateTerms, type Meeting, type Settings } from '../src/meetings/types.ts'
import { ScribeError, transcribeScribe } from './scribe.ts'
import { generateMeetingSummary, SummaryError } from './meeting-summary.ts'

class RequestError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

function requireValid(condition: unknown, message = 'Dados da reunião inválidos.'): asserts condition {
  if (!condition) throw new RequestError(400, message)
}

async function readJson(req: IncomingMessage) {
  requireValid(/^application\/json(?:;|$)/i.test(req.headers['content-type'] ?? ''))
  const chunks: Buffer[] = []
  let size = 0
  for await (const part of req.iterator({ destroyOnReturn: false })) {
    size += part.length
    requireValid(size <= 256 * 1024)
    chunks.push(part)
  }
  let obj
  try { obj = JSON.parse(Buffer.concat(chunks).toString()) } catch { /* reject below */ }
  requireValid(obj && typeof obj === 'object' && !Array.isArray(obj))
  return obj as Record<string, unknown>
}

const normalize = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/

// Reject obvious mislabeled uploads locally before sending any bytes to a paid service.
function matchesContainer(bytes: Buffer, ext: string) {
  const starts = (magic: string, offset = 0) =>
    bytes.toString('latin1', offset, offset + magic.length) === magic
  switch (ext) {
    case 'mp3':
    case 'aac':
      return starts('ID3') || (bytes[0] === 255 && (bytes[1] & 224) === 224)
    case 'wav':
      return (starts('RIFF') || starts('RF64') || starts('RIFX')) && starts('WAVE', 8)
    case 'flac': return starts('fLaC') || starts('ID3')
    case 'm4a':
    case 'mp4': return starts('ftyp', 4)
    case 'webm': return bytes.subarray(0, 4).toString('hex') === '1a45dfa3'
    case 'ogg':
    case 'opus': return starts('OggS')
    default: return false
  }
}

// The file is private, streamed from disk by fetch and removed even if the client disconnects.
async function fromUpload(req: IncomingMessage, apiKey: string, terms: string[], signal: AbortSignal, fetcher: typeof fetch) {
  const ext = req.headers['x-audio-format']
  requireValid(typeof ext === 'string' && Object.hasOwn(audioFormats, ext), 'Formato de áudio não aceito.')
  const length = Number(req.headers['content-length'])
  if (length > maxAudioBytes) throw new RequestError(413, 'O arquivo deve ter até 200 MB.')
  const folder = await mkdtemp(join(tmpdir(), 'marketingos-audio-'))
  const path = join(folder, 'upload')
  try {
    const file = await open(path, 'wx', 0o600)
    try {
      let size = 0
      for await (const part of req.iterator({ destroyOnReturn: false })) {
        signal.throwIfAborted()
        size += part.length
        if (size > maxAudioBytes) throw new RequestError(413, 'O arquivo deve ter até 200 MB.')
        await file.writeFile(part)
      }
      requireValid(size > 0, 'O arquivo de áudio está vazio.')
    } finally {
      await file.close()
    }
    const audio = await openAsBlob(path, { type: audioFormats[ext as keyof typeof audioFormats] })
    const header = Buffer.from(await audio.slice(0, 12).arrayBuffer())
    requireValid(matchesContainer(header, ext), 'O conteúdo não corresponde ao formato indicado. Confira o arquivo.')
    return await transcribeScribe({ apiKey, audio, filename: 'audio.' + ext, signal, terms }, fetcher)
  } finally {
    await rm(folder, { recursive: true, force: true })
  }
}

export function createMeetingsApi(
  folder?: string,
  envKey: () => string = () => '',
  fetcher: typeof fetch = fetch,
  summaryEnv: () => NodeJS.ProcessEnv = () => ({}),
) {
  if (folder) mkdirSync(folder, { recursive: true, mode: 0o700 })
  const db = new DatabaseSync(folder ? join(folder, 'meetings.sqlite') : ':memory:')
  db.exec(`
    PRAGMA busy_timeout=4000;
    PRAGMA secure_delete=ON;
    PRAGMA foreign_keys=ON;
    CREATE TABLE IF NOT EXISTS meetings (
      id TEXT PRIMARY KEY, title TEXT NOT NULL, createdAt TEXT NOT NULL, text TEXT NOT NULL,
      segments TEXT NOT NULL, speakerNames TEXT NOT NULL DEFAULT '{}'
    );
    CREATE TABLE IF NOT EXISTS meeting_summaries (
      id TEXT PRIMARY KEY REFERENCES meetings(id) ON DELETE CASCADE, data TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS glossary (id INTEGER PRIMARY KEY, terms TEXT NOT NULL);
  `)
  db.function('fold', { deterministic: true }, s => normalize(String(s)))
  const keyPath = folder && join(folder, 'elevenlabs.key')
  let pending = false
  const summarizing = new Set<string>()

  function credential() {
    const override = envKey().trim()
    if (override) return { key: override, source: 'env' as const }
    if (keyPath) {
      try {
        const key = readFileSync(keyPath, 'utf8').trim()
        if (key) return { key, source: 'local' as const }
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
      }
    }
    return { key: '', source: 'missing' as const }
  }
  function settings(): Settings {
    const row = db.prepare('SELECT terms FROM glossary WHERE id=1').get()
    return { credential: credential().source, terms: row ? JSON.parse(String(row.terms)) : defaultTerms }
  }
  function read(id: string): Meeting | null {
    const row = db.prepare(`SELECT m.*, s.data AS summary FROM meetings m
      LEFT JOIN meeting_summaries s ON s.id=m.id WHERE m.id=?`).get(id)
    return row ? {
      id, title: String(row.title), createdAt: String(row.createdAt), text: String(row.text),
      segments: JSON.parse(String(row.segments)), speakerNames: JSON.parse(String(row.speakerNames)),
      ...(row.summary ? { summary: JSON.parse(String(row.summary)) } : {}),
    } : null
  }

  async function handle(req: IncomingMessage, res: ServerResponse, origin: string) {
    function reply(status: number, body: unknown) {
      if (res.destroyed || res.writableEnded) return
      res.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store',
        'Cross-Origin-Resource-Policy': 'same-origin', 'X-Content-Type-Options': 'nosniff',
      }).end(JSON.stringify(body))
    }
    const method = req.method
    const { headers } = req
    if (headers.host !== new URL(origin).host || headers['x-marketingos'] !== '1' ||
        ((method !== 'GET' || headers.origin) && headers.origin !== origin) ||
        (headers['sec-fetch-site'] && headers['sec-fetch-site'] !== 'same-origin'))
      return reply(403, { error: 'Acesso local restrito.' })
    try {
      const url = new URL(req.url!, origin)
      const path = url.pathname.slice('/api/meetings'.length)
      if (path === '/settings' && method === 'GET') return reply(200, settings())
      if (path === '/key' && (method === 'PUT' || method === 'DELETE')) {
        if (!keyPath || envKey().trim()) throw new RequestError(409, 'A chave não pode ser alterada aqui neste modo.')
        if (method === 'DELETE') rmSync(keyPath, { force: true })
        else {
          const { key } = await readJson(req)
          requireValid(typeof key === 'string' && /^[\x21-\x7e]{16,512}$/.test(key), 'Confira a chave da ElevenLabs.')
          const temp = keyPath + '.' + randomUUID()
          try {
            writeFileSync(temp, key, { flag: 'wx', mode: 0o600 })
            renameSync(temp, keyPath)
          } finally { rmSync(temp, { force: true }) }
        }
        return reply(200, settings())
      }
      if (path === '/terms' && method === 'PUT') {
        const { terms } = await readJson(req)
        let valid
        try { valid = validateTerms(terms) }
        catch (error) { throw new RequestError(400, (error as Error).message) }
        db.prepare('INSERT OR REPLACE INTO glossary VALUES (1,?)').run(JSON.stringify(valid))
        return reply(200, settings())
      }
      if (path === '' && method === 'GET') {
        const query = normalize((url.searchParams.get('q') ?? '').trim().slice(0, 160))
        return reply(200, db.prepare(`SELECT id,title,createdAt FROM meetings
          WHERE ?='' OR instr(fold(title),?) OR instr(fold(text),?)
          ORDER BY createdAt DESC`).all(query, query, query))
      }
      if (path === '/transcribe' && method === 'POST') {
        const id = headers['x-meeting-id']
        requireValid(typeof id === 'string' && uuid.test(id))
        let title = ''
        try { title = decodeURIComponent(String(headers['x-meeting-title'] ?? '')).trim() } catch { /* reject below */ }
        requireValid(title && title.length <= 160 && !/\p{Cc}/u.test(title), 'Informe um título de até 160 caracteres.')
        // A browser retry after a lost response must not trigger a second paid call.
        const existing = read(id)
        if (existing) return reply(200, existing)
        if (pending) throw new RequestError(409, 'Já há uma transcrição em andamento neste Mac.')
        const { key } = credential()
        if (!key) throw new RequestError(503, 'Configure a chave da ElevenLabs antes de transcrever.')
        const controller = new AbortController()
        const timeout = AbortSignal.timeout(30 * 60 * 1000)
        const signal = AbortSignal.any([controller.signal, timeout])
        res.once('close', () => controller.abort())
        pending = true
        try {
          const createdAt = new Date().toISOString()
          const { text, segments } = await fromUpload(req, key, settings().terms, signal, fetcher)
          signal.throwIfAborted()
          db.prepare('INSERT INTO meetings(id,title,createdAt,text,segments) VALUES(?,?,?,?,?)')
            .run(id, title, createdAt, text, JSON.stringify(segments))
          return reply(201, { id, title, createdAt, text, segments })
        } catch (error) {
          if (timeout.aborted) throw new RequestError(504, 'Tempo esgotado. A ElevenLabs pode ter processado o áudio.')
          throw error
        } finally { pending = false }
      }
      const summaryId = path.endsWith('/summary') ? path.slice(1, -'/summary'.length) : ''
      if (uuid.test(summaryId) && (method === 'POST' || method === 'PATCH')) {
        const patch = method === 'PATCH' ? await readJson(req) : null
        const meeting = read(summaryId)
        if (!meeting) throw new RequestError(404, 'Reunião não encontrada.')
        if (summarizing.has(summaryId)) throw new RequestError(409, 'O resumo desta reunião está sendo gerado.')
        if (patch) {
          const { actionId, done } = patch
          requireValid(typeof actionId === 'string' && typeof done === 'boolean')
          const task = meeting.summary?.actionItems.find(item => item.id === actionId)
          if (!task) throw new RequestError(404, 'Tarefa não encontrada. Reabra a reunião para atualizar o resumo.')
          task.done = done
          db.prepare('UPDATE meeting_summaries SET data=? WHERE id=?').run(JSON.stringify(meeting.summary), summaryId)
          return reply(200, meeting.summary)
        }
        const controller = new AbortController()
        res.once('close', () => controller.abort())
        summarizing.add(summaryId)
        try {
          const summary = await generateMeetingSummary(meeting, summaryEnv(), controller.signal, fetcher)
          controller.signal.throwIfAborted()
          const current = db.prepare('SELECT createdAt FROM meetings WHERE id=?').get(summaryId)
          if (current?.createdAt !== meeting.createdAt) throw new RequestError(404, 'A reunião foi excluída.')
          for (const task of summary.actionItems) {
            task.done = !!meeting.summary?.actionItems.some(previous => previous.done &&
              previous.segment === task.segment && previous.text === task.text &&
              previous.ownerId === task.ownerId && previous.due === task.due)
          }
          db.prepare('INSERT OR REPLACE INTO meeting_summaries(id,data) VALUES(?,?)')
            .run(summaryId, JSON.stringify(summary))
          return reply(200, summary)
        } finally { summarizing.delete(summaryId) }
      }
      const id = path.slice(1)
      if (uuid.test(id)) {
        const meeting = read(id)
        if (meeting && method === 'GET') return reply(200, meeting)
        if (meeting && method === 'DELETE') {
          db.prepare('DELETE FROM meetings WHERE id=?').run(id)
          return reply(200, { deleted: true })
        }
        if (meeting && method === 'PATCH') {
          const { speaker, name } = await readJson(req)
          requireValid(typeof speaker === 'string' && /^speaker_\d+$/.test(speaker) &&
            meeting.segments.some(segment => segment.speaker === speaker) &&
            typeof name === 'string' && name.length <= 80 && !/\p{Cc}/u.test(name))
          const names = meeting.speakerNames ?? {}
          if (name.trim()) names[speaker] = name.trim()
          else delete names[speaker]
          db.prepare('UPDATE meetings SET speakerNames=? WHERE id=?').run(JSON.stringify(names), id)
          return reply(200, names)
        }
      }
      reply(404, { error: 'Reunião ou recurso indisponível.' })
    } catch (error) {
      if (error instanceof ScribeError || error instanceof RequestError || error instanceof SummaryError)
        return reply(error.status, { error: error.message })
      reply(500, { error: 'Falha no servidor local de reuniões. Confira o armazenamento e tente novamente.' })
    } finally {
      if (!req.complete) req.resume()
    }
  }
  return { handle, close: () => db.close() }
}
