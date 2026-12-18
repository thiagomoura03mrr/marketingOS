import { execFile } from "node:child_process"
import { readFileSync } from 'node:fs'
import { parseEnv } from 'node:util'
import { setDefaultResultOrder } from 'node:dns'
import { createProvider } from './agent.mjs'
import { listen } from './http.mjs'
import { page } from './page.mjs'
import { openKnowledge } from './sources.mjs'

if (process.argv[2] !== '--live') {
  console.log('Para habilitar o teste pago em localhost, execute node scripts/ag-ui/lab.mjs --live')
} else {
  setDefaultResultOrder('ipv4first')
  const config = parseEnv(readFileSync(new URL('../../.env', import.meta.url), 'utf8'))
  const provider = createProvider({ ...config, ...process.env })
  const html = await page()
  const db = openKnowledge()
  const { server, origin } = await listen(db, provider, html, 5294)
  console.log('MarketingOS · Agente de leitura · ' + origin)
  if (process.argv.includes('--open')) execFile('open', [origin], () => {})
  console.log('Apenas enviar uma pergunta aciona o OpenRouter. Limite estimado de até US$ 0,10 por processo.')
  server.on('close', () => db.close())
  process.once('SIGINT', () => server.close())
  process.once('SIGTERM', () => server.close())
}
