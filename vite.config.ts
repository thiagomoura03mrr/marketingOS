import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { createNotionApi, localStorage, meetingsApi } from './server/api.ts'
const local = { host: '127.0.0.1', port: 5274, strictPort: true, cors: false as const }
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    {
      name: 'notion-local',
      configureServer(server) {
        if (process.env.VITEST || server.config.mode === 'test') return
        const notion = createNotionApi(localStorage())
        const meetings = meetingsApi()
        server.httpServer?.once('close', meetings.close)
        server.middlewares.use((req, res, next) => {
          const origin = 'http://' + local.host + ':' + (server.config.server.port ?? local.port)
          if (/^\/api\/meetings(?:[/?]|$)/.test(req.url ?? '')) return void meetings.handle(req, res, origin)
          if (!req.url?.startsWith('/api/notion/')) return next()
          notion.handle(req, res, origin)
        })
        server.httpServer?.once('listening', () => server.httpServer?.once('close', notion.schedule()))
      },
    },
  ],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (/node_modules\/(motion|framer-motion|motion-dom|motion-utils)\//.test(id)) return 'motion'
        },
      },
    },
  },
  optimizeDeps: { include: ['@tiptap/extensions', '@tiptap/react', '@tiptap/starter-kit'] },
  server: {
    ...local,
    fs: { deny: ['**/.env*', '**/*.{crt,pem,sqlite,sqlite-*}', '**/elevenlabs.key*', '**/.git/**', '**/data/**'] },
  },
  preview: local,
  envDir: false,
})
