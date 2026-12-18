import { setTimeout as pause } from 'node:timers/promises'
import { describe, expect, it, vi } from 'vitest'
import { checkStatus, importNotion, NotionError } from './notion.ts'

vi.mock('node:timers/promises', () => ({ setTimeout: vi.fn(async () => {}) }))

const databaseId = 'a'.repeat(32)
const source = 'b'.repeat(32)
const doc = 'c'.repeat(32)
const other = 'd'.repeat(32)
const child = 'e'.repeat(32)
const another = 'f'.repeat(32)
const token = 'test-notion-secret'
const edited = '2026-12-12T12:00:00.000Z'
const db = { data_sources: [{ id: source }] }
const area = { type: 'select', select: { name: 'Marketing' } }
const layer = (name: string | null) => ({ type: 'select', select: name === null ? null : { name } })
const layers = {
  or: ['Metodologia', 'Governança', 'Rotina'].map((equals) => ({ property: 'Camada', select: { equals } })),
}
const expectedFilter = { and: [{ property: 'Área', select: { equals: 'Marketing' } }, layers] }
const row = (id: string, fields: Record<string, unknown> = {}) => ({
  object: 'page',
  id,
  last_edited_time: edited,
  properties: {
    Área: area,
    Documento: { type: 'title', title: [{ plain_text: 'M01 ' }, { plain_text: '— Processo' }] },
    Status: { type: 'status', status: { name: 'Aprovado' } },
    Camada: layer('Metodologia'),
    ...fields,
  },
})
const schema = {
  properties: {
    ...row(doc).properties,
    Área: { type: 'select', select: { options: [{ name: 'Marketing' }, { name: 'Vendas' }] } },
    Frente: { type: 'relation' },
    Camada: { type: 'select' },
    Tags: { type: 'multi_select' },
    Responsável: { type: 'people' },
    Verificação: { type: 'verification' },
    Outros: { type: 'files' },
  },
}
const listing = (...results: unknown[]) => ({ results, has_more: false, next_cursor: null })
const body = (markdown: string) => ({ markdown, truncated: false, unknown_block_ids: [] })
const denied = (status: number) => Response.json({ message: token }, { status })

function fixture(...responses: unknown[]) {
  const calls: { url: URL; options: RequestInit }[] = []
  const fetcher: typeof fetch = async (input, options = {}) => {
    calls.push({ url: new URL(String(input)), options })
    const response = responses.shift()
    return response instanceof Response ? response : Response.json(response)
  }
  const progress = vi.fn()
  return {
    calls,
    progress,
    run: (previous: Record<string, string> = {}) =>
      importNotion({ token, databaseId, previous, progress, fetcher }),
  }
}

describe('Leitura da Base de processos', () => {
  it('importa só Marketing, preserva propriedades e Markdown e sinaliza um aviso sem rebaixar M01', async () => {
    const markdown =
      '# Manual\n\n<callout icon="⚠️">\n\t**RASCUNHO** — Conferir antes de publicar.\n</callout>\n\n| A | B |\n|---|---|\n| 1 | 2 |'
    const page = row(doc, {
      Frente: { type: 'multi_select', multi_select: [{ name: 'Meta Ads' }, { name: 'Frente nova' }] },
      Tags: { type: 'multi_select', multi_select: [{ name: 'Campanhas' }] },
      Responsável: {
        type: 'people',
        people: [{ name: 'Autor' }, { name: null, person: { email: 'second@example.com' } }],
      },
      Verificação: {
        type: 'verification',
        verification: { state: 'verified', verified_by: { name: 'Time' }, date: { start: edited } },
      },
    })
    const f = fixture(
      db,
      schema,
      listing(
        { ...page, id: 'cccccccc-cccc-cccc-cccc-cccccccccccc', url: 'javascript:alert()' },
        row(other, { Área: { type: 'select', select: { name: 'Endomarketing' } } }),
        { ...row(child), in_trash: true },
        { ...row(another), is_archived: true },
      ),
      body(markdown),
    )
    const result = await f.run()
    expect(result).toEqual([
      {
        id: doc,
        url: `https://www.notion.so/${doc}`,
        title: 'M01 — Processo',
        status: 'Aprovado',
        area: ['Marketing'],
        fronts: ['Meta Ads', 'Frente nova'],
        layer: 'Metodologia',
        tags: ['Campanhas'],
        owners: ['Autor', 'second@example.com'],
        verification: `Verificado · Time · ${edited}`,
        lastEdited: edited,
        markdown,
        warnings: [expect.stringMatching(/rascunho.*Aprovado/i)],
      },
    ])
    expect(f.progress.mock.calls).toEqual([
      [0, 1],
      [1, 1],
    ])
    expect(f.calls.map((c) => [c.options.method, c.url.pathname])).toEqual([
      ['GET', `/v1/databases/${databaseId}`],
      ['GET', `/v1/data_sources/${source}`],
      ['POST', `/v1/data_sources/${source}/query`],
      ['GET', `/v1/pages/${doc}/markdown`],
    ])
    for (const { url, options } of f.calls) {
      expect(url.origin).toBe('https://api.notion.com')
      expect(url.href).not.toContain(token)
      expect(options.redirect).toBe('error')
      const headers = new Headers(options.headers)
      expect(headers.get('authorization')).toBe(`Bearer ${token}`)
      expect(headers.get('notion-version')).toBe('2026-12-01')
    }
    expect(f.calls[2].url.searchParams.getAll('filter_properties')).toEqual([
      'Área',
      'Documento',
      'Status',
      'Camada',
      'Frente',
      'Tags',
      'Responsável',
      'Verificação',
    ])
    expect(JSON.parse(String(f.calls[2].options.body))).toEqual({
      page_size: 100,
      result_type: 'page',
      filter: expectedFilter,
    })
    expect(f.calls[3].url.searchParams.get('markdown_version')).toBe('v2')
  })

  it('consulta somente as três camadas em todos os cursores e valida as respostas antes de ler relações e corpos', async () => {
    const relation = { type: 'relation', relation: [{ id: another }] }
    const rejected = [
      layer('POP'),
      layer(null),
      layer('   '),
      layer('Outro'),
      layer('Rotina / POP'),
      { type: 'multi_select', multi_select: [{ name: 'Metodologia' }, { name: 'Rotina' }] },
      relation,
    ].map((Camada, index) => row(String(index).repeat(32), { Camada, Área: relation, Frente: relation }))
    const f = fixture(
      db,
      schema,
      { results: [row(doc), ...rejected], has_more: true, next_cursor: '2' },
      listing(
        row(other, { Camada: layer('Governança') }),
        row(child, { Camada: layer(' ROTINA ') }),
        row(another, { Camada: layer('POP'), Frente: relation }),
      ),
      body('M'),
      body('G'),
      body('R'),
    )
    const result = await f.run({ [another]: edited })
    expect(result.map(({ id, layer, markdown }) => [id, layer, markdown])).toEqual([
      [doc, 'Metodologia', 'M'],
      [other, 'Governança', 'G'],
      [child, 'Rotina', 'R'],
    ])
    expect(f.calls.slice(2, 4).map((c) => JSON.parse(String(c.options.body)).filter)).toEqual([
      expectedFilter,
      expectedFilter,
    ])
    expect(f.calls.slice(4).map((c) => c.url.pathname)).toEqual(
      [doc, other, child].map((id) => `/v1/pages/${id}/markdown`),
    )
    expect(f.progress.mock.calls).toEqual([
      [0, 3],
      [1, 3],
      [2, 3],
      [3, 3],
    ])
  })

  it('combina o filtro de camadas com a opção Marketing para áreas de seleção múltipla', async () => {
    const f = fixture(db, { properties: { ...schema.properties, Área: { type: 'multi_select' } } }, listing())
    await expect(f.run()).resolves.toEqual([])
    expect(JSON.parse(String(f.calls[2].options.body)).filter).toEqual({
      and: [{ property: 'Área', multi_select: { contains: 'Marketing' } }, layers],
    })
  })

  it('recusa um esquema sem a coluna Camada de seleção única e páginas sem a propriedade', async () => {
    for (const fields of [
      { Camada: undefined },
      { Camada: { type: 'multi_select' } },
      { Camadas: { type: 'select' } },
    ]) {
      const f = fixture(db, { properties: { ...schema.properties, ...fields } })
      await expect(f.run()).rejects.toThrow(/propriedade Camada/)
      expect(f.calls).toHaveLength(2)
    }
    const f = fixture(db, schema, listing(row(doc), row(other, { Camada: undefined })))
    await expect(f.run()).rejects.toThrow(/propriedade Camada/)
    expect(f.calls).toHaveLength(3)
  })

  it('lê apenas cores válidas de Status e Seleção mesmo quando o Markdown não mudou', async () => {
    const rows = listing(
      row(doc, { Status: { type: 'status', status: { name: 'Aprovado', color: 'purple' } } }),
      row(other, { Status: { type: 'select', select: { name: 'Precisa de alteração', color: 'red' } } }),
      row(child, { Status: { type: 'status', status: { name: 'Rascunho', color: '#abc' } } }),
      row(another, { Status: { type: 'status', status: null } }),
    )
    const f = fixture(db, schema, rows)
    const result = await f.run({ [doc]: edited, [other]: edited, [child]: edited, [another]: edited })
    expect(result.map((p) => [p.status, p.statusColor])).toEqual([
      ['Aprovado', 'purple'],
      ['Precisa de alteração', 'red'],
      ['Rascunho', undefined],
      ['', undefined],
    ])
    expect(f.calls).toHaveLength(3)
  })

  it('consulta todas as fontes e cursores, elimina duplicatas e só repete a leitura de versões alteradas', async () => {
    const f = fixture(
      { data_sources: [{ id: source }, { id: child }] },
      schema,
      { results: [row(doc)], has_more: true, next_cursor: 'cursor/1' },
      listing(row(doc), row(other, { Status: { type: 'status', status: { name: 'Rascunho' } } })),
      schema,
      listing({ ...row(another), last_edited_time: '' }),
      body(''),
      body('Mantenha a campanha em rascunho.'),
    )
    const result = await f.run({ [doc]: edited, [other]: 'anterior', [another]: '' })
    expect(result.map((p) => [p.id, p.markdown, p.warnings])).toEqual([
      [doc, undefined, []],
      [other, '', []],
      [another, 'Mantenha a campanha em rascunho.', []],
    ])
    expect(result[1].status).toBe('Rascunho')
    expect(JSON.parse(String(f.calls[3].options.body)).start_cursor).toBe('cursor/1')
    expect(f.calls[4].url.pathname).toBe(`/v1/data_sources/${child}`)
    expect(f.progress.mock.calls).toEqual([
      [0, 3],
      [1, 3],
      [2, 3],
      [3, 3],
    ])
  })

  it('resolve a relação de Área uma vez, pagina a Frente e conserva os itens do rollup', async () => {
    const relation = (id: string) => ({ type: 'relation', relation: [{ id }] })
    const title = (v: string) => ({ properties: { Nome: { type: 'title', title: [{ plain_text: v }] } } })
    const rows = listing(
      row(doc, {
        Área: relation(child),
        Frente: { ...relation(other), id: '%3A', has_more: true },
        Tags: {
          type: 'rollup',
          rollup: {
            type: 'array',
            array: [{ type: 'formula', formula: { type: 'string', string: 'Oferta' } }],
          },
        },
      }),
      row('1'.repeat(32), { Área: relation(child), Frente: relation(other) }),
    )
    const f = fixture(
      db,
      { properties: { ...schema.properties, Área: { type: 'relation' } } },
      rows,
      title('📣 Marketing'),
      { results: [{ type: 'relation', relation: { id: other } }], has_more: true, next_cursor: 'cursor +1' },
      listing({ type: 'relation', relation: { id: another } }),
      title('CRM'),
      title('CRO'),
      body('A'),
      body('B'),
    )
    const result = await f.run()
    expect(result.map((p) => p.fronts)).toEqual([['CRM', 'CRO'], ['CRM']])
    expect(result[0].tags).toEqual(['Oferta'])
    expect(f.calls[4].url.pathname).toBe(`/v1/pages/${doc}/properties/%3A`)
    expect(f.calls[5].url.searchParams.get('start_cursor')).toBe('cursor +1')
    expect(f.calls.filter((c) => c.url.pathname.endsWith(child))).toHaveLength(1)
  })

  it('recompõe blocos truncados na posição original e identifica conteúdo sem acesso', async () => {
    const marker = (id: string) => `<unknown url="https://notion.com/${doc}#${id}" />`
    const f = fixture(
      db,
      schema,
      listing(row(doc)),
      {
        truncated: true,
        markdown: `# POP\n\t${marker(child)}\n${marker(another)}`,
        unknown_block_ids: [child, another],
      },
      body('**Olá**\nPasso 1'),
      denied(404),
    )
    const result = await f.run()
    expect(result[0].markdown).toBe(`# POP\n\t**Olá**\n\tPasso 1\n${marker(another)}`)
    expect(result[0].warnings).toEqual([expect.stringMatching(/parcial/)])
  })

  it('restaura aliases pelo bloco da página, sem consultar os destinos ou ler outra área', async () => {
    const alias = (id: string) => `<unknown url="https://app.notion.com/p/${doc}#${id}" alt="alias" />`
    const link = (page_id: string) => ({ type: 'link_to_page', link_to_page: { type: 'page_id', page_id } })
    const f = fixture(
      db,
      schema,
      listing(
        row(doc),
        row(other),
        row('1'.repeat(32), { Área: { type: 'select', select: { name: 'Vendas' } } }),
      ),
      body(`# POP\n\t${alias(child)}\n\n${alias(another)}`),
      link('dddddddd-dddd-dddd-dddd-dddddddddddd'),
      link('1'.repeat(32)),
    )
    const [page] = await f.run({ [other]: edited })
    expect(page.markdown).toBe(
      `# POP\n\t<mention url="https://app.notion.com/p/${other}">M01 — Processo</mention>\n\n<mention url="https://app.notion.com/p/${'1'.repeat(32)}">Abrir página no Notion</mention>`,
    )
    expect(page.warnings).toEqual([])
    expect(f.calls.slice(4).map((c) => c.url.pathname)).toEqual([
      `/v1/blocks/${child}`,
      `/v1/blocks/${another}`,
    ])
  })

  it('conserva o aviso se o alias falhar e ignora marcadores de outra página, host ou código', async () => {
    const marker = `<unknown url="https://app.notion.com/p/${doc}#${child}" alt="alias" />`
    const text = [
      marker.replace(doc, other),
      marker.replace('app.notion.com', 'example.com'),
      '~~~',
      marker,
      '~~~',
      marker,
    ].join('\n')
    const f = fixture(db, schema, listing(row(doc)), body(text), denied(404))
    const [page] = await f.run()
    expect(page.markdown).toBe(text)
    expect(page.warnings).toEqual([expect.stringMatching(/parcial/)])
    expect(f.calls).toHaveLength(5)
    checkStatus(page, '**Rascunho**')
    expect(page.warnings[1]).toMatch(/rascunho.*Aprovado/i)
  })

  it('obedece Retry-After em 429 e 529', async () => {
    vi.mocked(pause).mockClear()
    const f = fixture(
      ...[429, 529].map((status) => Response.json({}, { status, headers: { 'Retry-After': '5' } })),
      db,
      schema,
      listing(),
    )
    await expect(f.run()).resolves.toEqual([])
    expect(
      vi
        .mocked(pause)
        .mock.calls.slice(0, 2)
        .every(([ms]) => ms! > 4500),
    ).toBe(true)
  })

  it('pagina valores de rollup e usa o cálculo final na seleção de Marketing', async () => {
    const rollup = (type: string) => ({ type: 'rollup', id: 'col', rollup: { type } })
    const f = fixture(
      db,
      { properties: { ...schema.properties, Área: { type: 'rollup' } } },
      listing(row(doc, { Área: rollup('incomplete'), Frente: rollup('unsupported') })),
      {
        results: [{ type: 'select', select: { name: 'Vendas' } }],
        has_more: true,
        next_cursor: '2',
        property_item: rollup('incomplete'),
      },
      { ...listing(area), property_item: rollup('array') },
      body('# Política'),
    )
    const [page] = await f.run()
    expect(page.area).toEqual(['Vendas', 'Marketing'])
    expect(page.warnings).toEqual([expect.stringContaining('Frente')])
    expect(page.markdown).toBe('# Política')
  })

  it('não considera relações inacessíveis como remoção de todas as páginas', async () => {
    const f = fixture(
      db,
      { properties: { ...schema.properties, Área: { type: 'relation' } } },
      listing(row(doc, { Área: { type: 'relation', relation: [] } })),
    )
    await expect(f.run()).rejects.toThrow(/compartilhe a base/)
    expect(f.calls).toHaveLength(3)
  })

  it('não inicia a leitura sem descobrir a coluna Área', async () => {
    const f = fixture(db, { properties: { Nome: { type: 'title' } } })
    await expect(f.run()).rejects.toThrow(/propriedade Área/)
    expect(f.calls).toHaveLength(2)
  })

  it.each([401, 403, 404])('não vaza respostas com credenciais ao ocorrer erro HTTP %s', async (status) => {
    const f = fixture(denied(status))
    await expect(f.run()).rejects.toMatchObject({
      name: 'NotionError',
      status,
      message: expect.not.stringContaining(token),
    })
    expect(f.calls).toHaveLength(1)
  })

  it('rejeita cursores repetidos, respostas truncadas e dados sem Área', async () => {
    const repeat = { results: [], has_more: true, next_cursor: 'repetido' }
    for (const f of [
      fixture(db, schema, repeat, repeat),
      fixture(db, schema, {
        ...listing(row(doc)),
        request_status: { type: 'incomplete', incomplete_reason: 'query_result_limit_reached' },
      }),
      fixture(db, schema, listing({ id: doc, properties: {} })),
    ])
      await expect(f.run()).rejects.toBeInstanceOf(NotionError)
  })
})
