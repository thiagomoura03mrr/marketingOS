import { describe, expect, it } from 'vitest'
import { buildHierarchy, type MethodPage } from './hierarchy.ts'

function doc(id: string, title: string, layer = 'Metodologia', markdown = ''): MethodPage {
  return {
    id: id.repeat(32),
    title,
    layer,
    markdown,
    fronts: ['Meta Ads'],
    active: true,
    status: 'Aprovado',
    warnings: [],
  }
}
const one = doc('1', 'M01 · Objetivos')
const two = doc('2', 'M02 Atribuição')
const governance = doc('a', 'G02 Conferência', 'Governança')
const routine = doc('b', 'R01 Agenda', 'Rotina')

describe('Hierarquia de metodologias', () => {
  it('restringe os blocos a metodologias em ordem natural, sem promover documentos avulsos', () => {
    const ten = { ...doc('3', 'M10 Revisões'), status: 'Rascunho' }
    const noCode = doc('4', 'Visão geral', ' metodologia ')
    const result = buildHierarchy([routine, ten, two, one, noCode, governance, one])
    expect(result.methods.map((b) => [b.code, b.name])).toEqual([
      ['M01', 'Objetivos'],
      ['M02', 'Atribuição'],
      ['M10', 'Revisões'],
      ['', 'Visão geral'],
    ])
    expect(result.methods.every((b) => b.page.layer === 'Metodologia')).toBe(true)
    expect(result.unlinked).toEqual([governance, routine])
    expect(noCode.layer).toBe(' metodologia ')
    expect(buildHierarchy([governance])).toEqual({ methods: [], unlinked: [governance], archived: [] })
  })
  it('mantém só as três camadas, inclusive no histórico, sem vínculos com páginas inativas', () => {
    const old = { ...two, status: 'Migrado / arquivar' }
    const disabled = { ...governance, active: false }
    const excluded = doc('c', 'POP-02', 'POP', 'M01')
    const material = { ...routine, markdown: 'M02' }
    const result = buildHierarchy([
      one,
      old,
      disabled,
      material,
      excluded,
      { ...excluded, id: 'e'.repeat(32), active: false },
      doc('d', 'Outro', 'Outros', 'M01'),
    ])
    expect(result.archived).toEqual([disabled, old])
    expect(result.methods).toHaveLength(1)
    expect(result.methods[0].related).toEqual([])
    expect(result.unlinked).toEqual([material])
  })
  it('usa referências nos dois sentidos e apresenta o mesmo apoio uma única vez em cada metodologia', () => {
    const g = { ...governance, markdown: '**M01**, M01, M02.' }
    const result = buildHierarchy([{ ...one, markdown: 'G-02 e R01' }, two, g, routine, routine])
    expect(result.methods[0].related).toEqual([g, routine])
    expect(result.methods[1].related).toEqual([g])
    expect(result.methods[0].related[0]).toBe(result.methods[1].related[0])
    expect(result.unlinked).toEqual([])
  })
  it('não infere relações por semelhança de nomes, mesmo assunto ou caminhos indiretos', () => {
    const g = { ...governance, markdown: 'M01. Consultar R01.' }
    const r = { ...routine, title: 'R01 Objetivos', markdown: 'Veja G02. Atribuição.' }
    const result = buildHierarchy([{ ...one, markdown: 'M02' }, two, g, r])
    expect(result.methods.map((b) => b.related)).toEqual([[g], []])
    expect(result.unlinked).toEqual([r])
  })
  it('delimita códigos por frente e não escolhe um destino ambíguo', () => {
    const crm = { ...doc('3', 'M01 Contas'), fronts: ['CRM'] }
    const g = { ...governance, markdown: 'M01, M02', fronts: ['crm'] }
    const r = { ...routine, markdown: 'M01', fronts: ['CRM', 'Meta Ads'] }
    const result = buildHierarchy([one, two, crm, g, r])
    expect(result.methods.find((b) => b.page.id === crm.id)?.related).toEqual([g])
    expect(result.methods.filter((b) => b.page !== crm).flatMap((b) => b.related)).toEqual([])
    expect(result.unlinked).toEqual([r])
    expect(buildHierarchy([one, { ...r, fronts: [] }]).unlinked).toHaveLength(1)
  })
  it('prioriza o ID de menções e links, sem usar o rótulo, a âncora ou a URL de terceiros', () => {
    const id = two.id.replace(/(.{8})(.{4})(.{4})(.{4})(.{12})/, '$1-$2-$3-$4-$5')
    const g = {
      ...governance,
      markdown: '<mention url="https://app.notion.com/p/' + id + '#' + one.id + '">M01</mention>',
    }
    const r = {
      ...routine,
      markdown: '[M01](https://www.notion.so/titulo-' + two.id + ') https://exemplo.org/' + one.id,
    }
    const result = buildHierarchy([one, two, r, g])
    expect(result.methods.map((b) => b.related)).toEqual([[], [g, r]])
    expect(buildHierarchy([{ ...one, markdown: governance.id }, governance]).methods[0].related).toEqual([
      governance,
    ])
  })
  it('não liga exemplos de código, identificadores maiores ou códigos parciais', () => {
    const g = {
      ...governance,
      markdown: ['`M01`', '~~~txt', 'M02', '~~~', 'M011 AM01 M02X', 'https://exemplo.com/M01'].join('\n'),
    }
    const hundred = doc('4', 'M101 Alocação')
    const eleven = doc('5', 'M11 Regras')
    const r = { ...routine, markdown: 'M101' }
    const result = buildHierarchy([one, two, eleven, hundred, g, r])
    expect(result.methods.map((b) => b.related)).toEqual([[], [], [], [r]])
    expect(result.unlinked).toEqual([g])
  })
  it('mostra o objetivo documentado em texto simples e mantém ausências vazias', () => {
    const markdown =
      'Introdução.\n## Objetivo e escopo\n\n<p>Definir **regras** de <b>ação</b> &amp; [decisão](https://exemplo.com).</p>\n## Outro\nOutro.'
    const other = '<callout icon="📘"><b>Objetivo:</b> Conferir os `dados`.</callout>'
    const result = buildHierarchy([{ ...one, markdown }, { ...two, markdown: other }, doc('3', 'M03 Nova')])
    expect(result.methods.map((b) => b.summary)).toEqual([
      'Definir regras de ação & decisão.',
      'Conferir os dados.',
      '',
    ])
  })
})
