// Keep the complete preview in memory after startup so it stays usable if macOS
// offloads individual files in Documents. Only the compiled pages are served.
import { execFile } from 'node:child_process'
import { setDefaultResultOrder } from 'node:dns'
import { readFile, readdir } from 'node:fs/promises'
import { createServer } from 'node:http'
import { extname } from 'node:path'
import { createNotionApi, localStorage, meetingsApi } from './server/api.ts'
import { Storage } from './server/storage.ts'

const host = '127.0.0.1'
const flag = process.argv.indexOf('--port')
const port = flag === -1 ? 5274 : Number(process.argv[flag + 1])
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('Porta local inválida')
const url = 'http://' + host + ':' + port

const mime: Record<string, string> = {
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
  '.woff2': 'font/woff2',
}
const root = new URL('./dist/', import.meta.url)
const files = new Map<string, { body: Buffer; type: string }>()
const assets = await readdir(new URL('assets/', root), { withFileTypes: true })
const paths = [
  'index.html',
  'murano.svg',
  ...assets
    .filter((f) => f.isFile() && /^[\w.-]+\.(css|js|woff2|jpg)$/.test(f.name))
    .map((f) => 'assets/' + f.name),
]
await Promise.all(
  paths.map(async (file) => {
    const body = await readFile(new URL(file, root))
    if (!body.length) throw new Error('Arquivo indisponível na prévia. Verifique ' + file)
    files.set('/' + file, { body, type: mime[extname(file)] })
  }),
)

process.umask(0o077)
// On dual-stack Macs some networks advertise IPv6 without a working route.
setDefaultResultOrder('ipv4first')
const isolated = process.argv.includes('--isolated')
const meetings = meetingsApi(isolated)
const notion = isolated ? createNotionApi(new Storage(), () => '') : createNotionApi(localStorage())
const server = createServer((req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('X-Frame-Options', 'DENY')
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
  res.setHeader('Cache-Control', 'no-store')
  if (/^\/api\/meetings(?:[/?]|$)/.test(req.url ?? '')) {
    void meetings.handle(req, res, url)
    return
  }
  if (req.url?.startsWith('/api/notion/')) {
    notion.handle(req, res, url)
    return
  }
  if (req.headers.host !== host + ':' + port || (req.method !== 'GET' && req.method !== 'HEAD')) {
    res.writeHead(403).end()
    return
  }
  const path = req.url?.split('?')[0]
  const file = path && files.get(path === '/' ? '/index.html' : path)
  if (!file) {
    res.writeHead(404).end()
    return
  }
  res.writeHead(200, { 'Content-Type': file.type, 'Content-Length': file.body.length })
  res.end(req.method === 'HEAD' ? undefined : file.body)
})
server.on('error', (error: NodeJS.ErrnoException) => {
  console.error(error.code === 'EADDRINUSE' ? 'A porta local ' + port + ' já está em uso.' : error.message)
  process.exitCode = 1
})
server.listen(port, host, () => {
  server.on('close', meetings.close)
  server.on('close', notion.schedule())
  console.log('MarketingOS · ' + url)
  if (process.argv.includes('--open')) {
    execFile('open', [url], (error) => {
      if (error) console.log('Abra o endereço acima no navegador.')
    })
  }
})
