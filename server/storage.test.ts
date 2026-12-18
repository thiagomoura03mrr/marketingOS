import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Storage } from './storage.ts'
import { createNotionApi } from './api.ts'
import { trustedImage } from './images.ts'
import type { NotionPage } from './notion.ts'
import { historical } from '../src/notion/types.ts'

const id = 'a'.repeat(32)
const page: NotionPage = {
  id,
  title: 'Contas',
  url: 'https://app.notion.com/p/' + id,
  area: ['Marketing'],
  fronts: ['Meta Ads'],
  status: 'Aprovado',
  layer: 'Metodologia',
  tags: [],
  owners: [],
  verification: '',
  lastEdited: '2026-12-10T11:00:00Z',
  markdown: '## Regras\n\nStatus: Rascunho\n\n* Máximo de cinco anúncios.',
  warnings: ['O texto indica “rascunho”. Prevalece a propriedade Status do Notion, “Aprovado”.'],
}
const silent = () => {}
describe('Cópia local das páginas do Notion', () => {
  let db: Storage
  beforeEach(() => {
    db = new Storage()
  })
  afterEach(() => {
    db.db.close()
  })
  it('preserva a versão do POP legado e bloqueia o acesso aos dados e à imagem pelo identificador', async () => {
    const url = 'https://file.notion.so/legado.png'
    const markdown = '## Legado\n\nUma diretriz antiga.\n\n![Foto](' + url + ')'
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response(Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10, 0])))
    await db.apply([{ ...page, markdown, warnings: [] }], silent, fetcher)
    const hash = db.document(id)!.images[url].split('/').pop()!
    expect(db.asset(hash)?.type).toBe('image/png')
    expect(db.list('diretriz')).toHaveLength(1)
    expect(db.previous()).toEqual({ [id]: page.lastEdited })

    // Simulate a pre-filter installation, with the current page and its search index still active.
    db.db.prepare("UPDATE versions SET meta=json_set(meta, '$.layer', 'POP') WHERE id=?").run(id)
    expect(db.list()).toEqual([])
    expect(db.list('diretriz')).toEqual([])
    expect(db.previous()).toEqual({})
    expect(db.document(id)).toBeUndefined()
    expect(db.document(id, 1)).toBeUndefined()
    expect(db.asset(hash)).toBeUndefined()

    await db.apply([{ ...page, layer: 'Governança', markdown: '## Política atual', warnings: [] }], silent)
    expect(db.document(id)).toMatchObject({ layer: 'Governança', version: 2, versions: [{ version: 2 }] })
    expect(db.document(id, 1)).toBeUndefined()
    expect(db.document(id, 2)?.markdown).toBe('## Política atual')
    expect(db.asset(hash)).toBeUndefined()
    expect(db.list('diretriz')).toEqual([])
    expect(db.list('política')).toHaveLength(1)
    expect(db.previous()).toEqual({ [id]: page.lastEdited })
    expect(
      db.db
        .prepare(
          "SELECT version, json_extract(meta, '$.layer') layer, body FROM versions WHERE id=? ORDER BY version",
        )
        .all(id),
    ).toEqual([
      { version: 1, layer: 'POP', body: markdown },
      { version: 2, layer: 'Governança', body: '## Política atual' },
    ])
  })
  it('filtra o lote antes de salvar ou baixar anexos de camadas fora do escopo', async () => {
    const rejected = ['POP', '', 'Manual', 'POP / Rotina'].map((layer, index) => ({
      ...page,
      id: String(index).repeat(32),
      layer,
      markdown: 'Conteúdo reservado ![Foto](https://file.notion.so/fora.png)',
    }))
    const fetcher = vi.fn<typeof fetch>()
    const report = await db.apply([...rejected, { ...page, layer: 'Rotina' }], silent, fetcher)
    expect(report).toMatchObject({ added: 1, updated: 0, unchanged: 0, removed: 0 })
    expect(db.list()).toMatchObject([{ id, layer: 'Rotina' }])
    expect(db.list('reservado')).toEqual([])
    expect(db.previous()).toEqual({ [id]: page.lastEdited })
    for (const table of ['pages', 'versions', 'text_index']) {
      expect(db.db.prepare(`SELECT id FROM ${table}`).all()).toEqual([{ id }])
    }
    expect(fetcher).not.toHaveBeenCalled()
  })
  it('pesquisa no corpo com acentos e prefixos, e separa a revisão anterior', async () => {
    await db.apply([page], silent)
    expect(db.list('maximo anuncios')).toHaveLength(1)
    expect(db.list('máx anún')).toHaveLength(1)
    expect(db.list('+"*')).toEqual([])
    expect(db.previous()).toEqual({ [id]: page.lastEdited })
    expect(await db.apply([{ ...page, markdown: undefined, warnings: [] }], silent)).toMatchObject({
      unchanged: 1,
      added: 0,
      updated: 0,
    })
    expect(db.document(id)).toMatchObject({ version: 1, markdown: page.markdown, warnings: page.warnings })
    await db.apply(
      [{ ...page, markdown: '## Novo corpo', lastEdited: '2026-12-11T11:00:00Z', warnings: [] }],
      silent,
    )
    expect(db.list('anuncios')).toEqual([])
    expect(db.list('novo')).toHaveLength(1)
    expect(db.document(id)?.versions).toHaveLength(2)
    expect(db.document(id, 1)?.markdown).toBe(page.markdown)
    expect(db.document(id)?.markdown).toBe('## Novo corpo')
  })
  it('atualiza a cor na versão atual e cria uma nova versão quando o status muda', async () => {
    await db.apply([page], silent)
    const cached = { ...page, markdown: undefined, warnings: [] }
    for (const statusColor of ['green', 'blue'] as const) {
      const report = await db.apply([{ ...cached, statusColor }], silent)
      expect(report).toMatchObject({ unchanged: 1, updated: 0 })
      expect(db.list()).toMatchObject([{ statusColor, version: 1 }])
      expect(db.document(id)).toMatchObject({ statusColor, markdown: page.markdown, versions: [{ version: 1 }] })
    }
    await db.apply([{ ...cached, status: 'Rascunho', statusColor: 'blue' }], silent)
    expect(db.document(id)).toMatchObject({ version: 2, status: 'Rascunho' })
    expect(db.document(id, 1)).toMatchObject({ status: 'Aprovado', statusColor: 'blue' })
  })
  it('um aviso de bloco ausente é corrigido na mesma versão, e não gera duplicata no próximo lote', async () => {
    await db.apply([{ ...page, markdown: '<unknown />', warnings: ['Conteúdo parcial.'] }], silent)
    expect(db.previous()).toEqual({})
    await db.apply([page], silent)
    expect(db.list('cinco')).toHaveLength(1)
    expect(await db.apply([{ ...page, markdown: undefined, warnings: [] }], silent)).toMatchObject({
      unchanged: 1,
      updated: 0,
    })
    expect(db.document(id)?.versions).toHaveLength(1)
    expect(db.document(id)?.markdown).toBe(page.markdown)
  })
  it('mantém conteúdo arquivado e remoções no histórico, restaurando somente quando reaparecem', async () => {
    const old = { ...page, id: 'b'.repeat(32), status: 'Migrado / arquivar' }
    await db.apply([old, page], silent)
    expect(db.list().filter(historical)).toHaveLength(1)
    expect(await db.apply([old], silent)).toMatchObject({ removed: 1 })
    expect(db.list().filter(historical)).toHaveLength(2)
    expect(db.document(id)?.active).toBe(false)
    await db.apply([old, page], silent)
    expect(db.document(id)?.active).toBe(true)
    expect(db.document(id)?.versions).toHaveLength(1)
  })
  it('preserva o lote se faltar corpo e evita sobrescrever um documento existente', async () => {
    await db.apply([page], silent)
    const report = db.report()
    await expect(
      db.apply(
        [
          { ...page, markdown: 'alterado' },
          { ...page, id: 'c'.repeat(32), markdown: undefined },
        ],
        silent,
      ),
    ).rejects.toThrow()
    expect(db.report()).toEqual(report)
    expect(db.document(id)?.markdown).toBe(page.markdown)
  })
  it('baixa imagem assinada sem a chave e mantém a mesma versão quando só a assinatura muda', async () => {
    const url =
      'https://s3.us-west-2.amazonaws.com/secure.notion-static.com/id/foto.png?x=1&X-Amz-Signature=abc'
    const markdown = '<image source="' + url.replace('&', '&amp;') + '">Foto</image>'
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response(Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10, 0])))
    await db.apply([{ ...page, markdown, warnings: [] }], silent, fetcher)
    const path = db.document(id)!.images[url]
    expect(path).toMatch(/^\/api\/notion\/assets\/[a-f0-9]{64}$/)
    expect(db.asset(path.split('/').pop()!)?.type).toBe('image/png')
    expect(fetcher.mock.calls[0][1]?.headers).toBeUndefined()
    await db.apply([{ ...page, markdown: markdown.replace('abc', 'def'), warnings: [] }], silent, fetcher)
    expect(fetcher).toHaveBeenCalledTimes(1)
    expect(db.document(id)?.images[url.replace('abc', 'def')]).toEqual(path)
    expect(db.document(id)?.versions).toHaveLength(1)
  })
  it('não acessa hosts privados, redirecionamentos externos, SVG nem origens com senha', async () => {
    for (const url of [
      'https://localhost/',
      'https://127.0.0.1/',
      'https://file.notion.so:8080/',
      'https://file.notion.so.example.com/test',
      'http://file.notion.so/',
      'https://pw@file.notion.so/test',
    ])
      expect(trustedImage(new URL(url))).toBe(false)
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.redirect('http://127.0.0.1/'))
      .mockResolvedValueOnce(new Response('<svg onload=alert(1)>'))
    await db.apply(
      [
        {
          ...page,
          markdown:
            '![x](https://file.notion.so/1)\n![y](https://file.notion.so/2)\n![z](https://localhost/)',
          warnings: [],
        },
      ],
      silent,
      fetcher,
    )
    expect(fetcher).toHaveBeenCalledTimes(2)
    expect(db.document(id)?.images).toEqual({})
    expect(db.document(id)?.warnings[0]).toContain('3 imagens')
  })
  it('uma consulta simultânea é ignorada e chaves e erros da rede não aparecem na resposta', async () => {
    await db.apply([page], silent)
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response('sensitive', { status: 401 }))
    const api = createNotionApi(db, () => 'private-token', fetcher)
    await Promise.all([api.sync(), api.sync()])
    expect(fetcher).toHaveBeenCalledTimes(1)
    expect(api.state().error).toContain('recusou o token')
    expect(JSON.stringify(api.state())).not.toMatch(/sensitive|private-token/)
    expect(db.list()).toHaveLength(1)
    expect(api.state().progress).toBe(null)
  })
})
