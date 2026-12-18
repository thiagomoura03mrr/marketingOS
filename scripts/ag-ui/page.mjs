import { build } from 'esbuild'
import { join } from 'node:path'

// Bundle the same component for the live lab and the private, network-free report.
export async function page(records = []) {
  const { outputFiles } = await build({
    entryPoints: [join(import.meta.dirname, 'App.tsx')], bundle: true, write: false,
    outdir: 'out', jsx: 'automatic', minify: true, format: 'iife', loader: { '.woff2': 'dataurl' },
    define: { 'process.env.NODE_ENV': '"production"' },
  })
  const file = suffix => outputFiles.find(f => f.path.endsWith(suffix)).text
  const network = records.length ? "'none'" : "'self'"
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; font-src data:; connect-src ${network}; base-uri 'none'; form-action 'none'">
<title>MarketingOS · Agente de leitura</title><style>${file('.css')}</style></head>
<body><div id="root"></div><script id="records" type="application/json">${JSON.stringify(records).replaceAll('<', '\\u003c')}</script>
<script>${file('.js').replaceAll('</script', '<\\/script')}</script></body></html>`
}
