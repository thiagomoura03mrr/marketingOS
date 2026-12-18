import { createServer } from 'node:http'
import { runAgent } from './agent.mjs'

function valid(input) {
  const id = value => typeof value === 'string' && /^[\w-]{1,80}$/.test(value)
  const m = input?.messages?.[0]
  return id(input?.threadId) && id(input?.runId) && input.protocolVersion === '1.0' &&
    input.forwardedProps?.useAI === true && !input.tools?.length &&
    Array.isArray(input.messages) && input.messages.length === 1 && id(m?.id) &&
    m.role === 'user' && typeof m.content === 'string' && m.content.trim() && m.content.length <= 1600
}

// Bind only to loopback. No Notion sync, file server or access to the regular app.
export async function listen(knowledge, provider, page = '', port = 0) {
  let pending = false
  const server = createServer(async (req, res) => {
    const { origin, host, 'sec-fetch-site': site } = req.headers
    const reject = code => res.writeHead(code).end()
    if (host !== '127.0.0.1:' + server.address().port || (site && !['none', 'same-origin'].includes(site)))
      return reject(403)
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
    res.setHeader('X-Frame-Options', 'DENY')
    if (req.method === 'GET' && req.url === '/' && page)
      return res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(page)
    if (req.method !== 'POST' || req.url !== '/agent') return reject(404)
    if (origin !== 'http://' + host || req.headers['x-marketingos'] !== '1' ||
        req.headers['content-type'] !== 'application/json') return reject(403)
    let input
    try {
      const chunks = []
      let size = 0
      for await (const chunk of req.iterator({ destroyOnReturn: false })) {
        size += chunk.length
        if (size > 12288) { req.resume(); return reject(413) }
        chunks.push(chunk)
      }
      input = JSON.parse(Buffer.concat(chunks).toString())
    } catch { return reject(400) }
    if (!valid(input)) return reject(400)
    if (pending) return reject(409)
    pending = true
    const controller = new AbortController()
    res.once('close', () => controller.abort())
    try {
      res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8' })
      await runAgent(input, knowledge, provider, event => {
        if (!res.destroyed) res.write('data: ' + JSON.stringify(event) + '\n\n')
      }, controller.signal)
    } finally {
      pending = false
      res.end()
    }
  })
  await new Promise((resolve, reject) => server.once('error', reject).listen(port, '127.0.0.1', resolve))
  return { server, origin: 'http://127.0.0.1:' + server.address().port }
}
