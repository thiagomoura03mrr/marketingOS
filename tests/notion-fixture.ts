import { expect, type Page } from '@playwright/test'
import type { NotionDocument, SyncState } from '../src/notion/types'

const stamp = '2026-12-10T12:00:00Z'
export const source: NotionDocument = {
  id: '1'.repeat(32),
  title: 'Guia de teste',
  url: 'https://app.notion.com/p/' + '1'.repeat(32),
  area: ['Marketing'],
  fronts: ['Origem'],
  status: 'Aprovado',
  layer: 'Metodologia',
  tags: [],
  owners: ['Equipe'],
  verification: '',
  lastEdited: stamp,
  warnings: ['Aviso de revisão'],
  version: 1,
  active: true,
  importedAt: stamp,
  markdown:
    '## Objetivo\n\n<b>Texto importante</b>\n\n<toggle>\nDetalhes\n\nTeste de leitura\n</toggle>\n\n[Referência](https://app.notion.com/p/' +
    '2'.repeat(32) +
    ')',
  versions: [{ version: 1, importedAt: stamp }],
  images: {},
}
export const second = {
  ...source,
  id: '2'.repeat(32),
  url: 'https://app.notion.com/p/' + '2'.repeat(32),
  title: 'Rotina de teste',
  status: 'Rascunho',
  layer: 'Rotina',
  warnings: [],
  markdown: '- [ ] Conferir **etapas**',
}
export const archive = { ...source, id: '3'.repeat(32), title: 'Antigo', status: 'Migrado / arquivar', warnings: [] }
const state: SyncState = {
  credential: 'env',
  progress: null,
  error: null,
  report: { at: stamp, added: 0, updated: 0, removed: 0, unchanged: 3 },
}

export const unlinked: NotionDocument = {
  ...source,
  id: '4'.repeat(32),
  url: 'https://app.notion.com/p/' + '4'.repeat(32),
  title: 'Governança sem vínculo',
  layer: 'Governança',
  warnings: [],
  markdown: '## Critérios\n\nDocumento independente.',
}

// Keep all content in intercepted API responses, including empty and disconnected workspaces.
export async function fixture(
  page: Page,
  mode: 'default' | 'expanded' | 'fronts' | 'empty' | 'missing' = 'default',
) {
  const docs = mode === 'empty' || mode === 'missing' ? [] : [source, second, archive]
  if (mode === 'fronts') {
    const fronts = ['Origem', 'CRM']
    docs[0] = { ...source, fronts }
    docs[1] = { ...second, fronts }
  }
  if (mode === 'expanded' || mode === 'fronts') {
    docs.push(unlinked)
    for (let i = 2; i <= 9; i++) {
      const id = String(i + 10).padStart(32, '0')
      docs.push({
        ...source,
        id,
        url: 'https://app.notion.com/p/' + id,
        title: 'Guia ' + i,
        warnings: [],
        markdown: '## Objetivo\n\nPágina ' + i,
      })
    }
  }
  const status: SyncState = mode === 'missing'
    ? { ...state, credential: 'missing', report: null }
    : { ...state, report: { ...state.report!, unchanged: docs.length } }
  const methods = docs.filter((d) => d.layer === 'Metodologia' && d !== archive)
    .map((doc, i) => ({
      id: doc.id,
      code: 'M0' + (i + 1),
      name: doc.title,
      summary: i ? 'Página ' + (i + 1) : 'Texto importante',
      related: i < 2 ? [second.id] : [],
    }))
  await page.route('**/api/notion/**', async (route) => {
    const req = route.request()
    const url = new URL(req.url())
    expect(req.headers()['x-marketingos']).toBe('1')
    const name = url.pathname.split('/').at(-1)
    if (name === 'sync') expect(req.method()).toBe('POST')
    if (name === 'ask') return route.fulfill({ json: { model: null } })
    if (name === 'status' || name === 'sync') return route.fulfill({ json: status })
    if (name === 'methods')
      return route.fulfill({
        json: {
          methods,
          excerpts: Object.fromEntries(methods.map((m) => [m.id, [{ heading: 'Objetivo', text: m.summary }]])),
        },
      })
    if (name === 'documents') {
      const query = url.searchParams.get('q') || ''
      return route.fulfill({ json: docs.filter((d) => d.markdown.includes(query) || d.title.includes(query)) })
    }
    const doc = docs.find((d) => d.id === name)
    return doc ? route.fulfill({ json: doc }) : route.fulfill({ status: 404, json: {} })
  })
}
