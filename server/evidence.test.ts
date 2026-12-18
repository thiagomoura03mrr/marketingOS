import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { KnowledgeCatalog } from '../src/knowledge.ts'
import { retrieve } from './evidence.ts'
import type { NotionPage } from './notion.ts'
import { Storage } from './storage.ts'

const page = (id: string, title: string, markdown: string, extra: Partial<NotionPage> = {}): NotionPage => ({
  id: id.repeat(32),
  title,
  markdown,
  url: 'https://example.org/private?token=secreto',
  status: 'Aprovado',
  warnings: [],
  lastEdited: '2026-12-12T12:00:00Z',
  area: ['Marketing'],
  fronts: [],
  layer: 'Metodologia',
  tags: ['metadado'],
  owners: ['proprietario@example.org'],
  verification: 'verificador',
  ...extra,
})
const question = 'Qual ROAS define um criativo vencedor?'
const catalog: KnowledgeCatalog = {
  views: [],
  properties: [{ id: 'dep', name: 'Depende de', type: 'relation' }],
}
const rule = page(
  'a',
  'M04 Metas',
  '## Dicionário\n- <b>Criativo vencedor:</b> investimento relevante com ROAS acima de 5.',
  {
    warnings: ['O texto indica “rascunho”. Prevalece a propriedade Status do Notion, “Aprovado”.'],
  },
)
const pending = page(
  'b',
  'M08 O que é um criativo vencedor',
  [
    '### Critérios para o criativo ser considerado vencedor',
    '- Investir pelo menos 10% da verba da campanha',
    '- Ter ROAS acima de X‼️ - Definir ROAS',
    '',
    '## Pendências',
    '- [ ] Definir o ROAS para considerar um criativo vencedor.',
    '',
    '## Exceções',
    'A documentar, se houver.',
  ].join('\n'),
)

describe('Trechos consultados na cópia do Notion', () => {
  let db: Storage
  const save = (...pages: NotionPage[]) => db.apply(pages, () => {})
  beforeEach(() => {
    db = new Storage()
  })
  afterEach(() => {
    db.db.close()
  })

  it('busca nos dois sentidos, preservando o sentido declarado e o escopo de um documento', async () => {
    const target = page('a', 'M01 Orçamento', 'Revisar a verba disponível.', { fronts: ['Ads'] })
    const support = page('b', 'ROT-05 Rotina', 'Registrar as alterações.', {
      layer: 'Rotina',
      fields: { dep: [{ id: target.id, name: 'Rótulo privado' }] },
    })
    const inferred = page('c', 'G01 Regras', 'Consultar M01.', { fronts: ['Ads'] })
    const indirect = page('d', 'M02 Diário', 'Ler todos os relatórios.', {
      fields: { dep: [{ id: support.id, name: support.title }] },
    })
    await db.apply([target, support, inferred, indirect], () => {}, undefined, catalog)
    const q = 'Quais documentos dependem da decisão de orçamento?'
    const incoming = retrieve(db, q)
    expect(incoming).toMatchObject([
      { id: 'E1', docId: target.id, quote: target.markdown },
      { id: 'E2', docId: support.id, quote: support.markdown, links: [{ to: 'E1', type: 'Depende de' }] },
    ])
    expect(incoming[0].links).toBeUndefined()
    expect(incoming[1].links?.[0].origin).toBe('relation')
    expect(JSON.stringify(incoming)).not.toContain('Rótulo privado')
    expect(retrieve(db, 'Quais materiais dependem da M01?').map((e) => e.docId)).toEqual([target.id, support.id])
    for (const q of ['De que depende ROT-05?', 'ROT-05 depende de quê?']) {
      const outgoing = retrieve(db, q)
      expect(outgoing.map((e) => e.docId)).toEqual([support.id, target.id])
      expect(outgoing[0].links).toMatchObject([{ to: 'E2' }])
    }
    expect(retrieve(db, 'O que depende de ROT-05?').map((e) => e.docId)).toEqual([support.id, indirect.id])
    expect(retrieve(db, 'ROT-05 depende da M01?')).toMatchObject([
      { docId: support.id, links: [{ type: 'Depende de', to: 'E2' }] },
      { docId: target.id },
    ])
    expect(retrieve(db, 'Quais as relações entre M01 e M02?')).toEqual([])
    expect(retrieve(db, 'ROT-05 depende da M99?')).toEqual([])
    expect(retrieve(db, q, target.id).every((e) => e.docId === target.id && !e.links)).toBe(true)
    expect(retrieve(db, 'M01', target.id)).toMatchObject([{ docId: target.id }])
  })

  it('não atravessa páginas inelegíveis nem expõe dados de proprietários, URLs ou IDs', async () => {
    const dep = [{ id: rule.id, name: 'nome fora da consulta' }]
    const changed = { ...catalog, properties: [...catalog.properties, { id: 'secret', name: 'token=privado', type: 'relation' }] }
    const support = { ...pending, fields: { dep } }
    const copy = (key: string, extra: Partial<NotionPage>) => ({ ...support, id: key.repeat(32), ...extra })
    await db.apply([rule, support], () => {}, undefined, changed)
    await db.apply([
      rule,
      copy('c', { status: 'Rascunho' }),
      copy('d', { area: ['Vendas'] }),
      copy('e', { markdown: 'Importação.\n<unknown />' }),
      copy('f', { warnings: ['Conteúdo incompleto.'] }),
      copy('1', { warnings: ['Conteúdo parcial.'] }),
      copy('2', { fields: { secret: dep } }),
      copy('3', { markdown: 'Contato pessoal@exemplo.org' }),
      copy('4', { markdown: 'Veja ' + rule.id }),
    ], () => {}, undefined, changed)
    expect(retrieve(db, 'Quais materiais dependem de M04?')).toEqual([])
  })

  it('distingue referências documentadas de códigos inferidos e não escolhe entre títulos ambíguos', async () => {
    const first = { ...rule, fronts: ['Mídia'] }
    const second = { ...pending, fronts: ['Mídia'], markdown: 'Confira M04 para mais detalhes.' }
    const q = 'Quais materiais estão relacionados com M04?'
    await save(first, second)
    expect(retrieve(db, q)).toEqual([])
    const linked = { ...second, markdown: 'Veja [os critérios](https://www.notion.so/' + rule.id + ').' }
    await save(first, linked)
    expect(retrieve(db, q)[1].links).toEqual([{ to: 'E1', type: 'Referência', origin: 'reference' }])
    expect(retrieve(db, 'Quem depende da M04?')).toEqual([])
    await save(first, linked, page('c', 'M04 CRM', 'Condições gerais.'))
    expect(retrieve(db, q)).toEqual([])
    expect(retrieve(db, q + ' Metas')).toHaveLength(2)
  })

  it('entende o nome da relação configurada e só traz camadas autorizadas pelo servidor', async () => {
    const policy = page('c', 'Política de verba', 'Revisar periodicamente.', {
      layer: 'Decisão',
      fields: { newer: [{ id: rule.id, name: rule.title }] },
    })
    const schema: KnowledgeCatalog = {
      properties: [{ id: 'newer', type: 'relation', name: 'Substitui' }],
      views: [],
    }
    const q = 'Qual documento substitui M04?'
    await db.apply([rule, policy], () => {}, undefined, schema)
    expect(retrieve(db, q)).toEqual([])
    const other = new Storage(undefined, { areas: ['Marketing'], layers: ['Metodologia', 'Decisão'] })
    try {
      await other.apply([rule, policy], () => {}, undefined, schema)
      expect(retrieve(other, q)).toMatchObject([
        { id: 'E1', docId: rule.id },
        { id: 'E2', docId: policy.id, links: [{ to: 'E1', type: 'Substitui' }] },
      ])
    } finally {
      other.db.close()
    }
  })

  it('omite evidências de POPs legados na base e na consulta direta por id', async () => {
    await save(rule)
    expect(retrieve(db, question, rule.id)).toHaveLength(1)
    db.db.prepare("UPDATE versions SET meta=json_set(meta, '$.layer', 'POP') WHERE id=?").run(rule.id)
    expect(retrieve(db, question)).toEqual([])
    expect(retrieve(db, question, rule.id)).toEqual([])

    await save({ ...rule, layer: 'Governança', markdown: '## Atual\nCriativo vencedor com ROAS acima de 6.' })
    const current = retrieve(db, question, rule.id)
    expect(current).toMatchObject([
      { docId: rule.id, version: 2, quote: 'Criativo vencedor com ROAS acima de 6.' },
    ])
    expect(retrieve(db, question)).toEqual(current)
  })

  it('mantém o alerta editorial e a pendência mesmo com uma regra numérica em outra página', async () => {
    await save(pending, rule)
    const result = retrieve(db, question)
    expect(result).toHaveLength(3)
    expect(result).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          title: 'M04 Metas',
          heading: 'Dicionário',
          version: 1,
          quote: 'Criativo vencedor: investimento relevante com ROAS acima de 5.',
          hits: 3,
          total: 3,
          warnings: rule.warnings,
        }),
        expect.objectContaining({
          heading: 'Pendências',
          quote: 'Definir o ROAS para considerar um criativo vencedor.',
          warnings: [expect.stringMatching(/pendência/)],
        }),
        expect.objectContaining({
          quote: expect.stringContaining('ROAS acima de X'),
          warnings: [expect.any(String)],
        }),
      ]),
    )
    expect(retrieve(db, question, rule.id)).toHaveLength(1)
    expect(retrieve(db, question, '0'.repeat(32))).toEqual([])
  })

  it('liga uma quantidade proposta à regra expressa mesmo sem uma correspondência numérica', async () => {
    const method = page(
      'c',
      'M02 Subir anúncio · Prospecting',
      [
        '## Regras',
        '- Todo criativo novo entra pela <b>CBO - PROSPECTING</b> (Conta 04).',
        '- Máximo de 5<b> anúncios</b> por conjunto.',
        '',
        '## Pendências',
        '- [ ] Registrar decisões pendentes, se houver.',
      ].join('\n'),
    )
    await save(method, rule, pending)
    const result = retrieve(db, 'Posso subir 7 anúncios novos no mesmo conjunto de Prospecting da Conta 04?')
    expect(result).toEqual([
      expect.objectContaining({
        id: 'E1',
        docId: method.id,
        hits: 7,
        total: 8,
        heading: 'Regras',
        quote: expect.stringContaining('Máximo de 5 anúncios por conjunto.'),
        warnings: [],
      }),
    ])
    expect(retrieve(db, 'M02 M-02')).toHaveLength(1)
  })

  it('exclui versões antigas, documentos inativos, rascunhos, migrações e importações incompletas', async () => {
    await save(rule, pending)
    await save(
      { ...rule, markdown: '## Regra\nCriativo vencedor com ROAS acima de 6.' },
      page('c', 'Rascunho', rule.markdown!, { status: 'Rascunho' }),
      page('d', 'Histórico', rule.markdown!, { status: 'Migrado / arquivar' }),
      page('e', 'Parcial', rule.markdown!, { warnings: ['Conteúdo parcial.'] }),
      page('f', 'Bloco indisponível', rule.markdown! + '\n\n<unknown />'),
    )
    expect(retrieve(db, question)).toEqual([
      expect.objectContaining({
        docId: rule.id,
        version: 2,
        quote: 'Criativo vencedor com ROAS acima de 6.',
      }),
    ])
    expect(retrieve(db, question, pending.id)).toEqual([])
  })

  it('não expõe metadados, marcação, credenciais, e-mails, destinos de links ou menções de pessoas', async () => {
    await save(
      page(
        'a',
        'Guia',
        [
          '## Públicos',
          '[**Segmentação**](https://example.org/?token=secreto) de público.',
          'Segmentação <mention url="user://812">Usuário</mention>.',
          'Segmentação pessoa@example.org',
          'Segmentação https://example.org/?token=secreto',
          'Segmentação <script>exemplo</script>',
          'Segmentação sk-or-v1-secret',
          '<h2>Segmentação <mention url="user://123">Titular</mention></h2>',
          'Segmentação de outro usuário.',
        ].join('\n\n'),
        { warnings: ['Contato pessoa@example.org'] },
      ),
    )
    const result = retrieve(db, 'segmentacao')
    expect(result).toHaveLength(1)
    expect(result[0].quote).toEqual('Segmentação de público.')
    expect(JSON.stringify(result)).not.toMatch(
      /usuário|titular|@|secret|token|https|metadado|verificador|[<>]/i,
    )
    for (const q of ['metadado', 'proprietario', 'verificador', 'qual a previsão do tempo?', '7', '  ']) {
      expect(retrieve(db, q)).toEqual([])
    }
  })

  it('preserva cabeçalhos, unidades e células da tabela na ordem de leitura', async () => {
    await save(
      page(
        'a',
        'Metas',
        [
          '## CPA',
          '<table header-row="true">',
          '<tr><td>Conta</td><td>Valor</td></tr>',
          '<tr><td><b>04</b></td><td>R\\$ 52,72</td></tr>',
          '</table>',
        ].join('\n'),
      ),
    )
    expect(retrieve(db, 'Qual o CPA da conta 04?')[0]).toMatchObject({
      heading: 'CPA',
      quote: 'Conta Valor 04 R$ 52,72',
      hits: 3,
      total: 3,
    })
  })

  it('prioriza a regra por extenso quando uma tabela e uma frase cobrem os mesmos termos', async () => {
    const rule = 'Ofertas e promoções rodam somente na Conta 05.'
    await save(
      page(
        'a',
        'Contas',
        [
          '## Regras',
          '<table header-row="true">',
          '<tr><td>Conta</td><td>Pode rodar</td></tr>',
          '<tr><td>05</td><td>Ofertas e promoções</td></tr>',
          '</table>',
          '- ' + rule,
        ].join('\n'),
      ),
    )
    const rows = retrieve(db, 'Em qual conta podem rodar ofertas e promoções?')
    expect(rows.map((r) => r.quote)).toEqual([rule, 'Conta Pode rodar 05 Ofertas e promoções'])
  })

  it('extrai o verbete pedido quando as definições aparecem na mesma linha com quebras HTML', async () => {
    await save(
      page(
        'a',
        'Nomenclatura',
        '## Públicos\n<b>Frio: </b>público frio<br /><b>RMKT:</b> público de remarketing<br><b>Broad:</b> amplo',
      ),
    )
    const rows = retrieve(db, 'Quando usar RMKT na nomenclatura?')
    expect(rows.map((r) => r.quote)).toEqual(['RMKT: público de remarketing'])
  })

  it('limita os resultados e mantém a mesma ordem nos empates', async () => {
    const pages = [...'abcdef'].map((id) => page(id, 'Guia', '## Critérios\nCPA máximo.\n\nCPA mínimo.'))
    await save(...pages)
    const first = retrieve(db, 'CPA')
    expect(first.map((r) => r.id)).toEqual(['E1', 'E2', 'E3', 'E4', 'E5', 'E6'])
    expect(new Set(first.map((r) => r.docId)).size).toBe(3)
    await save(...pages.reverse())
    expect(retrieve(db, 'CPA')).toEqual(first)
  })
})
