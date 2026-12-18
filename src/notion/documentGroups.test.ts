import { expect, it } from 'vitest'
import { documentGroups } from './documentGroups'
import type { Source } from './types'

const doc = (id: string, fronts: string[], layer = 'Metodologia', title = id): Source => ({
  id, fronts, layer, title, active: true, status: 'Aprovado', area: ['Marketing'], warnings: [],
  url: '', owners: [], tags: [], version: 1, verification: '', importedAt: '', lastEdited: '',
})

it('separa códigos iguais por frente, ordena as camadas e preserva a ordem numérica dos códigos', () => {
  const groups = documentGroups([
    doc('a', ['CRM'], 'Metodologia', 'M01'),
    doc('b', ['Meta Ads'], 'Rotina'),
    doc('c', ['Meta Ads'], 'Metodologia', 'M10'),
    doc('d', ['Meta Ads'], 'Governança'),
    doc('e', ['Meta Ads'], 'Metodologia', 'M01'),
    doc('f', ['Meta Ads'], 'Metodologia', 'M2'),
    doc('g', ['Meta Ads'], 'POP'),
  ])
  expect(groups.map((group) => [group.name, group.count])).toEqual([['Meta Ads', 5], ['CRM', 1]])
  expect(groups[0].sections.map((section) => section.layer)).toEqual(['Metodologia', 'Governança', 'Rotina'])
  expect(groups[0].sections[0].documents.map((d) => d.title)).toEqual(['M01', 'M2', 'M10'])
  expect(groups[1].sections).toHaveLength(1)
})

it('conta cada página uma vez, une combinações equivalentes e deixa o grupo sem frente por último', () => {
  const shared = doc('a', [' Meta Ads ', 'CRM', 'CRM'])
  const groups = documentGroups([
    doc('b', []), shared, doc('c', ['']), doc('d', ['CRM', 'Meta Ads'], 'Rotina'), shared,
  ])
  expect(groups.map((g) => [g.name, g.count])).toEqual([['CRM + Meta Ads', 2], ['Sem frente', 2]])
  expect(documentGroups([])).toEqual([])
})
