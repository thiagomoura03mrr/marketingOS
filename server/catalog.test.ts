import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import type { KnowledgeCatalog } from '../src/knowledge.ts'
import { createNotionApi } from './api.ts'
import { importNotion, type NotionPage } from './notion.ts'
import { importScope } from './scope.ts'
import { Storage } from './storage.ts'
import { projectView } from './views.ts'

vi.mock('node:timers/promises', () => ({ setTimeout: vi.fn(async () => {}) }))

const source = 'a'.repeat(32)
const databaseId = 'b'.repeat(32)
const crm = 'c'.repeat(32)
const meta = 'd'.repeat(32)
const outside = 'e'.repeat(32)
const board = 'f'.repeat(32)
const scope = importScope({ MARKETINGOS_LAYERS: 'Metodologia, Playbook' })
const schema = {
  Área: { id: 'area', type: 'select', select: { options: [{ name: 'Marketing' }, { name: 'Financeiro' }] } },
  Camada: {
    id: 'RPo%5B',
    type: 'select',
    select: { options: [{ name: 'Metodologia' }, { name: 'Playbook' }, { name: 'POP' }] },
  },
  Frente: { id: '_%40%3Fg', type: 'select' },
  Título: { id: 'title', type: 'title' },
  Status: { id: 'st', type: 'status' },
  Pilar: {
    id: 'pillar',
    type: 'multi_select',
    multi_select: { options: [{ id: 'acq', name: 'Aquisição', color: 'orange' }] },
  },
  'Depende de': { id: 'parent', type: 'relation' },
}
const row = (id: string, title: string, layer: string, area = 'Marketing') => ({
  id,
  last_edited_time: '2026-12-10',
  properties: {
    Área: { type: 'select', select: { name: area } },
    Camada: { type: 'select', select: { name: layer } },
    Frente: {
      type: 'select',
      select: { id: id === crm ? 'f1' : 'f2', name: id === crm ? 'CRM' : 'Meta Ads' },
    },
    Título: { type: 'title', title: [{ plain_text: title }] },
    Status: { type: 'status', status: { name: 'Aprovado' } },
    Pilar: { type: 'multi_select', multi_select: [{ id: 'acq', name: 'Aquisição', color: 'orange' }] },
    'Depende de': { type: 'relation', relation: id === meta ? [{ id: crm }, { id: outside }] : [] },
  },
})
const document = row(meta, 'Zeta', 'Metodologia')
const listing = (...results: unknown[]) => ({ results, has_more: false, next_cursor: null })
const database = { data_sources: [{ id: source }] }
const view = {
  name: 'Por área',
  type: 'board',
  configuration: {
    type: 'board',
    group_by: { type: 'select', property_id: '_@?g', property_name: 'Frente', sort: { type: 'manual' } },
    sub_group_by: { type: 'select', property_id: 'RPo[', property_name: 'Camada' },
  },
  filter: null,
  sorts: [{ property: 'title', direction: 'ascending' }],
}
function fixture(...responses: unknown[]) {
  const calls: { url: URL; options: RequestInit }[] = []
  const fetcher: typeof fetch = async (input, options = {}) => {
    calls.push({ url: new URL(String(input)), options })
    const next = responses.shift()
    if (!next) throw Error('Requisição imprevista')
    return next instanceof Response ? next : Response.json(next)
  }
  return { calls, fetcher }
}

describe('Catálogo e visões do Notion', () => {
  it('mantém a ordenação por nível e sinaliza um ID removido mesmo se outra coluna tiver o mesmo nome', () => {
    const schema = { prefix: '', pages: [], properties: [{ id: 'a', name: 'Canal', type: 'select' }] }
    const configuration = {
      group_by: { property_id: 'a', property_name: 'Canal', sort: { type: 'descending' } },
    }
    expect(projectView(board, { configuration }, schema).groupOrder).toEqual({ a: 'descending' })
    configuration.group_by.property_id = 'apagado'
    expect(projectView(board, { configuration }, schema).warning).toContain('agrupamento')
    const filter = { property_id: 'apagado', property_name: 'Canal', select: { equals: 'Marketing' } }
    expect(projectView(board, { filter }, schema).warning).toContain('incompatível')
  })
  it('não reutiliza visões, relações, versões ou resultados de outra política ao reabrir a base', async () => {
    const folder = mkdtempSync(join(tmpdir(), 'marketingos-catalog-'))
    let db = new Storage(folder, importScope({ MARKETINGOS_AREAS: 'Marketing, Financeiro' }))
    try {
      const privatePage: NotionPage = {
        id: outside,
        title: 'Restrito',
        area: ['Financeiro'],
        fronts: [],
        url: '',
        layer: 'Metodologia',
        status: 'Aprovado',
        owners: [],
        tags: [],
        verification: '',
        lastEdited: '',
        markdown: 'Reservado',
        warnings: [],
      }
      const catalog: KnowledgeCatalog = {
        properties: [{ id: 'area', name: 'Setor', dataSourceId: source, role: 'area', type: 'select' }],
        views: [{ id: board, name: 'Departamento', levels: ['area'], pageIds: [meta, outside] }],
      }
      await db.apply([privatePage, { ...privatePage, id: meta }], () => {})
      await db.apply(
        [
          privatePage,
          {
            ...privatePage,
            area: ['Marketing'],
            title: 'Público',
            markdown: 'Atual',
            id: meta,
            fields: { parent: [{ id: outside, name: 'Restrito' }] },
          },
        ],
        () => {},
        fetch,
        catalog,
      )
      expect(db.document(meta)?.versions).toHaveLength(2)
      expect(db.catalog()?.views[0].pageIds).toContain(outside)
      db.db.close()
      db = new Storage(folder)
      expect(db.catalog()).toBeUndefined()
      expect(db.previousSchema()?.properties[0].role).toBe('area')
      expect(db.list('Reservado')).toEqual([])
      expect(db.document(meta)?.fields).toBeUndefined()
      expect(db.document(meta, 1)).toBeUndefined()
      expect(db.document(outside)).toBeUndefined()
      expect(db.document(meta)?.versions.map((item) => item.version)).toEqual([2])
      expect(db.list('Atual').map((doc) => doc.id)).toEqual([meta])
      expect(JSON.stringify(db.methods())).not.toMatch(/Restrito|Reservado|eeeeeeee/)
    } finally {
      db.db.close()
      rmSync(folder, { recursive: true, force: true })
    }
  })

  it('projeta uma visão real por IDs, preserva cores e inclui apenas relações e páginas autorizadas', async () => {
    const db = new Storage(undefined, scope)
    try {
      const f = fixture(
        database,
        { properties: schema },
        listing(
          document,
          row(outside, 'Restrito', 'Metodologia', 'Financeiro'),
          row(crm, 'Alfa', 'Playbook'),
        ),
        { markdown: '## Origem\n\nTexto da metodologia.' },
        { markdown: '## Destino\n\nTexto de apoio.' },
        listing({ id: board }),
        view,
      )
      const api = createNotionApi(db, () => 'token-de-teste', f.fetcher)
      await api.sync()
      expect(api.state()).toMatchObject({ error: null, layers: ['Metodologia', 'Playbook'] })
      expect(f.calls.map(({ url }) => url.pathname)).toEqual([
        expect.stringMatching(/^\/v1\/databases\//),
        '/v1/data_sources/' + source,
        '/v1/data_sources/' + source + '/query',
        '/v1/pages/' + meta + '/markdown',
        '/v1/pages/' + crm + '/markdown',
        '/v1/views',
        '/v1/views/' + board,
      ])
      expect(f.calls[5].url.searchParams.has('database_id')).toBe(true)
      expect(JSON.parse(String(f.calls[2].options.body)).filter.and[1].or[1]).toMatchObject({
        property: 'Camada',
        select: { equals: 'Playbook' },
      })
      const map = db.methods()
      expect(map.sources).toHaveLength(2)
      expect(map.catalog?.views).toEqual([
        { id: board, name: 'Por área', levels: ['_%40%3Fg', 'RPo%5B'], pageIds: [crm, meta] },
      ])
      const value = { id: 'acq', name: 'Aquisição', color: 'orange' }
      expect(map.catalog?.properties.find((p) => p.id === 'pillar')?.options).toEqual([value])
      expect(db.document(meta)?.fields?.pillar).toEqual([value])
      expect(db.list('Zeta')[0].fields?.parent).toEqual([{ id: crm, name: 'Alfa' }])
      expect(map.links).toEqual([
        { from: meta, to: crm, type: 'Depende de', origin: 'relation', propertyId: 'parent' },
      ])
      expect(map.excerpts[crm][0].text).toContain('Texto de apoio.')
      expect(JSON.stringify(map)).not.toMatch(/Financeiro|Restrito|POP|eeeeeeee/)
      expect(map.sources?.[0]).not.toHaveProperty('markdown')
    } finally {
      db.db.close()
    }
  })

  it('preserva papéis de propriedades renomeadas por fonte sem depender de labels antigas e tolera views indisponíveis', async () => {
    const previousCatalog: KnowledgeCatalog = {
      properties: [
        { id: 'area', name: 'Área', type: 'select', role: 'area', dataSourceId: source },
        { id: 'RPo%5B', name: 'Camada', type: 'select', role: 'layer', dataSourceId: source },
        { id: '_%40%3Fg', name: 'Frente', type: 'select', role: 'fronts', dataSourceId: source },
      ],
      views: [],
    }
    const { Área, Camada, Frente, ...rest } = schema
    const props = document.properties
    const f = fixture(
      database,
      {
        properties: {
          ...rest,
          Setor: Área,
          Tipo: Camada,
          Canal: { ...Frente, id: '_@?g' },
          Frente: { id: 'new', type: 'select' },
        },
      },
      listing({
        ...document,
        properties: {
          ...props,
          Setor: props.Área,
          Tipo: props.Camada,
          Canal: props.Frente,
          Frente: { type: 'select', select: { name: 'Outra' } },
        },
      }),
      new Response('Não autorizado', { status: 403 }),
    )
    const onCatalog = vi.fn<(c: KnowledgeCatalog) => void>()
    const [page] = await importNotion({
      token: 'teste',
      databaseId,
      scope,
      previous: { [meta]: '2026-12-10' },
      onCatalog,
      previousCatalog,
      fetcher: f.fetcher,
    })
    expect(page.fronts).toEqual(['Meta Ads'])
    expect(page.markdown).toBeUndefined()
    expect(page.fields?.new).toEqual([{ id: 'Outra', name: 'Outra' }])
    const result = onCatalog.mock.calls[0][0]
    expect(result.properties.find((p) => p.role === 'fronts')).toMatchObject({
      id: '_%40%3Fg',
      name: 'Canal',
    })
    expect(result.views).toEqual([])
    expect(result.warning).toContain('visões')
    expect(JSON.parse(String(f.calls[2].options.body)).filter.and[0].property).toBe('Setor')
  })

  it('aplica filtros compostos e não amplia resultados de uma visão com filtro desconhecido', () => {
    const data = {
      prefix: '',
      properties: [
        { id: 'x', name: 'Pilar', type: 'multi_select' },
        { id: 'y', name: 'Score', type: 'number' },
      ],
      pages: [1, 4, 3, 2].map((n) => ({
        id: String(n),
        fields: { x: [{ id: 'acq', name: 'Aquisição' }], y: [{ id: String(n), name: String(n) }] },
      })),
    }
    const and = [
      { property: 'Pilar', multi_select: { contains: 'Aquisição' } },
      { property: 'y', number: { greater_than: 2 } },
    ]
    const sorts = [{ property: 'Score', direction: 'descending' }]
    expect(projectView(board, { filter: { and }, sorts }, data).pageIds).toEqual(['4', '3'])
    expect(projectView(board, { filter: { or: [...and, { property: 'removida' }] } }, data)).toMatchObject({
      pageIds: [],
      warning: expect.stringContaining('incompatível'),
    })
  })

  it('preserva o catálogo e os campos no erro do lote, sem criar versões ao mudar somente o agrupamento', async () => {
    const db = new Storage()
    try {
      const catalog = { properties: [], views: [{ id: board, name: 'Grupo', levels: [] }] }
      const page: NotionPage = {
        id: meta,
        title: 'Doc',
        area: ['Marketing'],
        fronts: [],
        url: '',
        layer: 'Metodologia',
        status: 'Aprovado',
        owners: [],
        tags: [],
        verification: '',
        lastEdited: '',
        markdown: 'Texto',
        warnings: [],
      }
      await db.apply([page], () => {})
      const fields = { col: [{ id: 'x', name: 'Grupo' }] }
      await db.apply([{ ...page, fields }], () => {}, fetch, catalog)
      await expect(db.apply([{ ...page, id: crm, markdown: undefined }], () => {})).rejects.toThrow()
      expect(db.catalog()).toEqual(catalog)
      expect(db.document(meta)).toMatchObject({ fields, version: 1 })
      db.db.prepare("UPDATE versions SET meta=json_set(meta, '$.area[0]', 'Financeiro')").run()
      expect(db.list('Texto')).toEqual([])
      expect(db.document(meta, 1)).toBeUndefined()
      expect(db.methods().sources).toEqual([])
    } finally {
      db.db.close()
    }
  })
})
