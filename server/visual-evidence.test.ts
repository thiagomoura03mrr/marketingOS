import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { NotionPage } from './notion.ts'
import { Storage } from './storage.ts'
import { isAmbiguousCode, requestedDocuments, searchVisual } from './visual-evidence.ts'

const page = (key: string, title: string, markdown: string, extra: Partial<NotionPage> = {}): NotionPage => ({
  id: key.repeat(32),
  title,
  markdown,
  url: 'https://example.org/private',
  status: 'Aprovado',
  warnings: [],
  lastEdited: '2026-12-12T12:00:00Z',
  area: ['Marketing'],
  fronts: [],
  layer: 'Metodologia',
  tags: [],
  owners: [],
  verification: '',
  ...extra,
})

const frequency = `<table header-row="true" header-column="true">
  <colgroup><col width="164.5" /><col /><col /><col /></colgroup>
  <tr><td></td><td>7D</td><td>14D</td><td>30D</td></tr>
  <tr><td>Prospecção</td><td>2-3x</td><td>2-5x</td><td>2-7x</td></tr>
  <tr><td>Remarketing</td><td>2-4x</td><td>4-10x</td><td>15x Max</td></tr>
</table>`

const goals = `<table fit-page-width="true" header-row="true">
  <tr color="gray_bg"><td>Métrica</td><td>Conta 04</td><td>Conta 05</td></tr>
  <tr><td>CPA alvo</td><td>R\\$ 12,34</td><td>❓</td></tr>
  <tr><td>Vendas</td><td>0</td><td>10</td></tr>
</table>`

describe('Evidências verificadas para visualizações', () => {
  let db: Storage
  const save = (...pages: NotionPage[]) => db.apply(pages, () => {})
  beforeEach(() => {
    db = new Storage()
  })
  afterEach(() => db.db.close())

  it('recalcula os destinos depois de intercalar os trechos e respeita os códigos de apoio', async () => {
    const root = page('a', 'M01 Orçamento', 'Primeiro trecho.\n\nSegundo trecho.')
    const support = page('b', 'GOV-03 Alçadas', 'Revisar antes de alterar.', {
      layer: 'Governança',
      fields: { review: [{ id: root.id, name: root.title }] },
    })
    await db.apply([root, support], () => {}, undefined, {
      views: [],
      properties: [{ id: 'review', name: 'Revisa', type: 'relation' }],
    })
    expect(requestedDocuments(db, 'Compare GOV03 e M01')).toEqual([support.id, root.id])
    const result = searchVisual(db, ['gov 03', 'M01'])
    expect(result).toMatchObject([
      { id: 'E1', docId: support.id, links: [{ to: 'E2', type: 'Revisa', origin: 'relation' }] },
      { id: 'E2', docId: root.id },
      { id: 'E3', docId: root.id },
    ])
    expect(searchVisual(db, ['M01', 'GOV03'])[1].links).toMatchObject([{ to: 'E1' }])
    expect(searchVisual(db, ['GOV-03', 'M01'], root.id).every((e) => e.docId === root.id && !e.links)).toBe(true)
  })

  it('mantém colunas, rótulos, zero, moeda e pendências mesmo com seis parágrafos antes da tabela', async () => {
    await save(
      page('a', 'M07 Frequência', 'Exemplo.\n\n' + frequency),
      page(
        'b',
        'M04 Metas',
        [1, 2, 3, 4, 5, 6]
          .map((n) => 'Exemplo ' + n)
          .concat(goals)
          .join('\n\n'),
      ),
    )
    const queries = ['M07', 'Mostre a M04 em um gráfico']
    const results = searchVisual(db, queries)
    expect(results).toEqual(searchVisual(db, queries))
    expect(results[0].table).toEqual({
      columns: ['7D', '14D', '30D'],
      rows: [
        { id: 'E1.R1', label: 'Prospecção', cells: ['2-3x', '2-5x', '2-7x'] },
        { id: 'E1.R2', label: 'Remarketing', cells: ['2-4x', '4-10x', '15x Max'] },
      ],
    })
    expect(results[1].quote).toBe('Métrica Conta 04 Conta 05 CPA alvo R$ 12,34 ❓ Vendas 0 10')
    expect(results[1].table).toEqual({
      columns: ['Conta 04', 'Conta 05'],
      rows: [
        { id: 'E2.R1', label: 'CPA alvo', cells: ['R$ 12,34', '❓'] },
        { id: 'E2.R2', label: 'Vendas', cells: ['0', '10'] },
      ],
    })
    expect(results[1].warnings.join()).toContain('pendência')
    expect(results[2].table).toBeUndefined()
  })

  it('descarta grade ambígua, marcação, células mescladas ou ausentes e dados privados', async () => {
    await save(
      page('a', 'M01 Texto', frequency.replace('2-7x', '<b>2-7x</b>')),
      page('b', 'M02 Mescla', frequency.replace('<td>', '<td rowspan="2">')),
      page('c', 'M03 Parcial', frequency.replace('<td>2-7x</td>', '')),
      page('d', 'M04 Dupla', frequency + '\n\n' + frequency),
      page('e', 'M05 Privada', frequency.replace('2-7x', 'privado@example.com')),
      page('f', 'M06 Trecho', '7D 14D 30D Prospecção 2-3x 2-5x 2-7x\n\n' + frequency),
    )
    for (const q of ['M01', 'M02', 'M03', 'M04']) {
      const [item] = searchVisual(db, [q])
      expect(item.table).toBeUndefined()
    }
    expect(searchVisual(db, ['M05'])).toEqual([])
    const partial = searchVisual(db, ['M06']).find((e) => !e.quote.includes('Remarketing'))!
    expect(partial.table).toBeUndefined()
  })

  it('pede qualificação de M01 mesmo com uma página vazia, sem procurar no outro título', async () => {
    const accounts = page('a', 'M01 Contas de anúncio e funções', 'Campanha em revisão.')
    const crm = page('b', 'M01 Públicos de CRM', '')
    await save(accounts, crm)
    for (const q of ['M01', 'm-01', 'M 01', 'Mostre M01 em um gráfico', 'Faça um guia da M01.']) {
      expect(isAmbiguousCode(db, q)).toBe(true)
      expect(searchVisual(db, [q])).toEqual([])
    }
    expect(isAmbiguousCode(db, 'M01', accounts.id)).toBe(false)
    expect(isAmbiguousCode(db, 'Mostre a M01 das contas de anúncio')).toBe(false)
    expect(isAmbiguousCode(db, 'M01 CRM')).toBe(false)
    expect(searchVisual(db, ['M01'], accounts.id)[0].docId).toBe(accounts.id)
    expect(searchVisual(db, ['M01 contas'])[0].docId).toBe(accounts.id)
    expect(searchVisual(db, ['M01 CRM'])).toEqual([])
    expect(searchVisual(db, ['M01'], crm.id)).toEqual([])
    expect(searchVisual(db, ['M01 CRM'], accounts.id)).toEqual([])
    expect(requestedDocuments(db, 'M01 CRM', accounts.id)).toBe('missing')
    expect(requestedDocuments(db, 'M01 contas')).toEqual([accounts.id])
    expect(requestedDocuments(db, 'M01 CRM')).toEqual([crm.id])
    expect(requestedDocuments(db, 'M01', accounts.id)).toEqual([accounts.id])
    expect(requestedDocuments(db, 'M01 contas e M99')).toBe('missing')
    expect(requestedDocuments(db, 'M01 M02 M03 M04')).toBe('limit')
  })

  it('aplica os filtros também nas buscas complementares e mantém o documento escolhido', async () => {
    const original = page('a', 'M07 Frequência', 'Versão antiga.')
    await save(original, page('b', 'M02 Antiga', frequency))
    await save(
      { ...original, markdown: frequency },
      page('c', 'M03 Parcial', frequency, { warnings: ['Conteúdo parcial.'] }),
      page('d', 'M04 Rascunho', frequency, { status: 'Rascunho' }),
      page('e', 'M05 Legado', frequency),
      page('f', 'M06 Indisponível', frequency + '\n<unknown />'),
    )
    db.db.prepare("UPDATE versions SET meta=json_set(meta, '$.layer', 'POP') WHERE id=?").run('e'.repeat(32))
    for (const code of ['M02', 'M03', 'M04', 'M05', 'M06']) {
      expect(searchVisual(db, [code], undefined, true)).toEqual([])
    }
    expect(searchVisual(db, ['M07'], 'b'.repeat(32))).toEqual([])
    expect(searchVisual(db, ['M07'], 'inválido')).toEqual([])
    expect(searchVisual(db, ['M07'], original.id)).toMatchObject([{ docId: original.id, version: 2 }])
  })

  it('intercala até três buscas sem repetir passagens ou ultrapassar seis trechos', async () => {
    await save(
      ...[1, 2, 3, 4].map((n) =>
        page(String(n), 'M0' + n, [1, 2, 3, 4].map((i) => 'Exemplo ' + i).join('\n\n')),
      ),
    )
    const results = searchVisual(db, ['M01', 'M02', 'M03', 'M04'])
    expect(results.map((e) => e.title)).toEqual(['M01', 'M02', 'M03', 'M01', 'M02', 'M03'])
    expect(results.map((e) => e.id)).toEqual(['E1', 'E2', 'E3', 'E4', 'E5', 'E6'])
    expect(searchVisual(db, ['M01', 'M-01', 'M01'])).toHaveLength(4)
  })

  it('resolve dias numéricos ou abreviados nos dois sentidos', async () => {
    await save(
      page('a', 'M07 Frequência', frequency),
      page('b', 'M08 Criativo vencedor', 'Analisar os últimos 14 dias.\n\nOutra condição.'),
    )
    for (const prompt of [
      'Compare a frequência em 7, 14 e 30 dias.',
      'Frequência 7/14/30 dias',
      '7D 14D 30D',
    ]) {
      expect(searchVisual(db, [prompt])[0].table?.columns).toEqual(['7D', '14D', '30D'])
    }
    expect(searchVisual(db, ['M08 14D']).map((e) => e.quote)).toEqual(['Analisar os últimos 14 dias.'])
  })

  it('recupera a janela e a definição do guia sem confundir outras seções ou critérios', async () => {
    const m04 = page(
      'a',
      'M04 Metas',
      [
        '## Dicionário',
        'Investimento relevante: entre 10% e 20%.',
        'Cadastro novo: menos de 7 dias.',
        'Criativo vencedor: investimento relevante com ROAS acima de 5.',
      ].join('\n\n'),
    )
    const m08 = page(
      'b',
      'M08 Criativo vencedor',
      [
        '## Condições',
        'Analisar os últimos 14 dias.',
        'Investir 10% da verba e definir o ROAS.',
        '## Pendências',
        'Definir o ROAS para considerar um criativo vencedor.',
        '## Outra seção',
        'Período de 30 dias.',
      ].join('\n\n'),
    )
    await save(m04, m08)
    const queries = ['M04 ROAS criativo vencedor', 'M08 ROAS criativo vencedor']
    const quotes = searchVisual(db, queries, undefined, true).map((e) => e.quote)
    expect(quotes).toContain('Analisar os últimos 14 dias.')
    expect(quotes).toContain('Investimento relevante: entre 10% e 20%.')
    expect(quotes).toContain('Criativo vencedor: investimento relevante com ROAS acima de 5.')
    expect(quotes).toContain('Investir 10% da verba e definir o ROAS.')
    expect(quotes.join()).not.toMatch(/Cadastro|30 dias/)
    expect(searchVisual(db, queries, m08.id, true).every((item) => item.docId === m08.id)).toBe(true)
  })

  it('prioriza a definição sobre a introdução quando os códigos competem pelas seis posições', async () => {
    await save(
      page(
        'a',
        'M04 Metas',
        [
          '## Objetivo',
          'Introdução.',
          '## Dicionário',
          'A: primeiro.',
          'B: segundo.',
          'C: terceiro.',
          'Criativo vencedor: ROAS acima de 5.',
        ].join('\n\n'),
      ),
      page(
        'b',
        'M08 O que é um criativo vencedor',
        [
          '## Objetivo',
          'Resumo.',
          '## Critérios',
          'Janela de 14 dias.',
          'ROAS a definir.',
          'Outra regra.',
        ].join('\n\n'),
      ),
    )
    const quotes = searchVisual(db, ['M04', 'M08'], undefined, true).map((item) => item.quote)
    expect(quotes).toHaveLength(6)
    expect(quotes).toContain('Criativo vencedor: ROAS acima de 5.')
    expect(quotes).toContain('Janela de 14 dias.')
    expect(quotes).toContain('ROAS a definir.')
  })
})
