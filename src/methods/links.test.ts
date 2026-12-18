import { describe, expect, it } from 'vitest'
import type { KnowledgeCatalog } from '../knowledge.ts'
import { buildHierarchy, type MethodPage } from './hierarchy.ts'
import { buildLinks } from './links.ts'

const catalog: KnowledgeCatalog = {
  views: [],
  properties: [
    { id: 'dependency', type: 'relation', name: 'Depende de' },
    { id: 'review', type: 'relation', name: 'Revisa' },
    { id: 'other', type: 'select', name: 'Outra classificação' },
  ],
}
const page = (id: string, title: string, layer = 'Metodologia'): MethodPage => ({
  id: id.repeat(32),
  title,
  layer,
  markdown: '',
  fronts: ['Mídia'],
  active: true,
  status: 'Aprovado',
  warnings: [],
})
const decision = page('a', 'M01 · Orçamento')
const support = page('b', 'ROT-04 · Conferência', 'Rotina')
const before = page('c', 'G02 · Aprovação', 'Governança')
const ad = page('d', 'M02 · Anúncios')
const field = ({ id, title }: MethodPage) => ({ id, name: title })

describe('Relações entre documentos', () => {
  it('preserva direção e propriedades distintas, com prioridade sobre referências e códigos repetidos', () => {
    const source = {
      ...decision,
      fields: {
        dependency: [field(support), field(support), field(decision)],
        review: [field(support)],
        other: [field(before)],
      },
      markdown: 'ROT04. [ROT-04](https://www.notion.so/' + support.id + ')',
    }
    const target = { ...support, fields: { review: [field(decision)] } }
    const pages = [source, target, before, source]
    const links = buildLinks(pages, catalog)
    expect(links).toEqual([
      { from: source.id, to: target.id, type: 'Depende de', origin: 'relation', propertyId: 'dependency' },
      { from: source.id, to: target.id, type: 'Revisa', origin: 'relation', propertyId: 'review' },
      { from: target.id, to: source.id, type: 'Revisa', origin: 'relation', propertyId: 'review' },
    ])
    expect(buildHierarchy(pages, { links }).methods[0].related).toEqual([target])
    expect(buildHierarchy(pages, { catalog }).unlinked).toEqual([before])
  })

  it('conecta camadas novas e páginas do mesmo tipo sem criar metodologias ou apoios artificiais', () => {
    const policy = {
      ...page('f', 'Ata da diretoria', 'Decisão'),
      fields: { dependency: [field(decision)] },
      fronts: ['CRM'],
    }
    const method = { ...ad, fields: { dependency: [field(decision)] } }
    const pages = [policy, method, decision]
    const links = buildLinks(pages, catalog)
    expect(links.map(({ from, to }) => [from, to])).toEqual([
      [policy.id, decision.id],
      [method.id, decision.id],
    ])
    expect(buildHierarchy(pages, { links }).methods.map((m) => m.related)).toEqual([[], []])
  })

  it('descarta alvos inacessíveis, inativos e arquivados sem usar o nome como substituto', () => {
    const source = {
      ...support,
      fields: { review: [field(before), field(ad), { id: 'e'.repeat(32), name: decision.title }] },
      markdown: 'M02 e G02',
    }
    const pages = [decision, source, { ...before, active: false }, { ...ad, status: 'Arquivado' }]
    expect(buildLinks(pages, catalog)).toEqual([])
  })

  it('uma referência direta vence uma sugestão. O código depende de uma frente inequívoca', () => {
    const linked = {
      ...support,
      fronts: ['midia'],
      markdown: '[M02](https://app.notion.com/p/' + decision.id + ') M01 G-02 G02',
    }
    const pages = [linked, decision, ad, before]
    expect(buildLinks(pages)).toEqual([
      { from: linked.id, to: decision.id, type: 'Referência', origin: 'reference' },
      { from: linked.id, to: before.id, type: 'Sugestão por código', origin: 'code' },
    ])
    const duplicate = { ...before, id: 'f'.repeat(32) }
    expect(buildLinks([...pages, duplicate])).toMatchObject([{ to: decision.id, origin: 'reference' }])
    expect(buildLinks([...pages, { ...duplicate, fronts: ['CRM'] }])).toEqual(buildLinks(pages))
  })

  it('delimita uma frente pelo nome da área quando o servidor autoriza mais de uma', () => {
    const local = { ...decision, area: ['Marketing'] }
    const other = { ...decision, id: ad.id, area: ['Comercial'] }
    const source = { ...support, markdown: 'M01', area: ['🎯 Marketing'] }
    expect(buildLinks([source, local, other])).toMatchObject([{ origin: 'code', to: local.id }])
    expect(buildLinks([source, other])).toEqual([])
    const linked = { ...source, fields: { dependency: [field(other)] } }
    expect(buildLinks([linked, other], catalog)).toMatchObject([{ origin: 'relation', to: other.id }])
  })
})
