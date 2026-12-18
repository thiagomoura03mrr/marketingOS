import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'
import { openKnowledge } from './sources.mjs'

function fixture(t, pages) {
  const folder = mkdtempSync(join(tmpdir(), 'marketingos-sources-'))
  t.after(() => rmSync(folder, { recursive: true }))
  const path = join(folder, 'test.sqlite')
  const db = new DatabaseSync(path)
  db.exec('CREATE TABLE latest(id, version, body, meta, active, retry)')
  const insert = db.prepare('INSERT INTO latest VALUES(?, 2, ?, ?, ?, ?)')
  for (const [index, [title, body, meta = {}, active = 1, retry = 0]] of pages.entries()) {
    const info = { title, layer: 'Metodologia', status: 'Aprovado', warnings: [], ...meta }
    insert.run(index.toString(16).padStart(32, '0'), body, JSON.stringify(info), active, retry)
  }
  db.close()
  const knowledge = openKnowledge(path)
  t.after(() => knowledge.close())
  return knowledge.search
}

const frequency = `<table header-row="true" header-column="true">
  <colgroup><col width="164.5" /><col /><col /></colgroup>
  <tr><td></td><td>7D</td><td>30D</td></tr>
  <tr><td>Prospecção</td><td>2-3x</td><td>2-7x</td></tr>
  <tr><td>Remarketing</td><td>2-4x</td><td>15x Max</td></tr>
</table>`

test('preserva cabeçalhos, rótulos, unidades e pendências nos trechos aprovados', (t) => {
  const search = fixture(t, [
    ['M07 Frequência', 'Texto de apresentação.\n\n' + frequency],
    ['M04 Metas', `<table fit-page-width="true" header-row="true">
      <tr color="gray_bg"><td>Métrica</td><td>Conta 04</td><td>Conta 05</td></tr>
      <tr><td>CPA alvo</td><td>R\\$ 12,34</td><td>❓</td></tr></table>`],
  ])
  const [first, second, third] = search(['M07', 'M04'])
  assert.deepEqual(first.table, {
    columns: ['7D', '30D'],
    rows: [
      { id: 'E1.R1', label: 'Prospecção', cells: ['2-3x', '2-7x'] },
      { id: 'E1.R2', label: 'Remarketing', cells: ['2-4x', '15x Max'] },
    ],
  })
  assert.equal(second.version, 2)
  assert.equal(second.quote, 'Métrica Conta 04 Conta 05 CPA alvo R$ 12,34 ❓')
  assert.deepEqual(second.table, {
    columns: ['Conta 04', 'Conta 05'],
    rows: [{ id: 'E2.R1', label: 'CPA alvo', cells: ['R$ 12,34', '❓'] }],
  })
  assert.ok(second.warnings.some((w) => w.includes('pendência')))
  assert.equal(third.table, undefined)
})

test('recusa tabelas com texto oculto, células mescladas, linhas truncadas ou associação ambígua', (t) => {
  const search = fixture(t, [
    ['M01 Texto', frequency.replace('2-7x', '<b>2-7x</b>')],
    ['M02 Mescla', frequency.replace('<td>', '<td rowspan="2">')],
    ['M03 Parcial', frequency.replace('<td>2-7x</td>', '')],
    ['M04 Dupla', frequency + '\n\n' + frequency],
    ['M05 Privada', frequency.replace('2-7x', 'privado@example.com')],
    ['M06 Parece tabela', '7D 30D Prospecção 2-3x 2-7x\n\n' + frequency],
  ])
  for (const q of ['M01', 'M02', 'M03', 'M04']) {
    const [item] = search([q])
    assert.equal(item.table, undefined)
  }
  assert.deepEqual(search(['M05']), [])
  const partial = search(['M06']).find((e) => !e.quote.includes('Remarketing'))
  assert.equal(partial.table, undefined)
})

test('mantém escopo e filtros mesmo se uma das duas páginas M01 estiver vazia', (t) => {
  const search = fixture(t, [
    ['M01 Contas', 'Campanha ativa.'],
    ['M01 CRM', ''],
    ['M02 Antiga', 'Campanha anterior.', {}, 0],
    ['M03 Incompleta', 'Campanha parcial.', {}, 1, 1],
    ['M04 Excluída', 'Campanha legada.', { layer: 'POP' }],
    ['M05 Rascunho', 'Campanha rascunho.', { status: 'Rascunho' }],
  ])
  assert.deepEqual(search(['M01', 'm-01', 'M 01']), [])
  assert.equal(search(['M01'], '0'.repeat(32))[0].title, 'M01 Contas')
  assert.deepEqual(search(['campanha'], '1'.padStart(32, '0')), [])
  assert.deepEqual(search(['campanha']).map((e) => e.title), ['M01 Contas'])
})

test('intercala até três consultas com seis trechos distintos e três documentos', (t) => {
  const search = fixture(t, ['M01', 'M02', 'M03', 'M04'].map((code) => [
    code, [1, 2, 3, 4].map((n) => 'Exemplo ' + code + ' número ' + n).join('\n\n'),
  ]))
  const results = search(['M01', 'M02', 'M03', 'M04'])
  assert.deepEqual(results.map((e) => e.title), ['M01', 'M02', 'M03', 'M01', 'M02', 'M03'])
  assert.deepEqual(results.map((e) => e.id), ['E1', 'E2', 'E3', 'E4', 'E5', 'E6'])
  assert.equal(search(['M01', 'M-01', 'M01']).length, 4)
})

test('resolve janelas escritas em dias nas colunas abreviadas da fonte', t => {
  const search = fixture(t, [['M07 Frequência', frequency]])
  for (const prompt of ['Compare a frequência em 7 e 30 dias.', 'Prospecting frequência 7 30 dias']) {
    const [item] = search([prompt])
    assert.deepEqual(item.table.columns, ['7D', '30D'])
  }
})

test('no guia, recupera janela e definição da mesma seção sem anexar outras definições', t => {
  const search = fixture(t, [['M93 Exemplo', [
    '## Condições', 'Analisar os últimos 14 dias.', 'Meta relevante: 20% do total.',
    'Cadastro novo: menos de 7 dias.', 'Critério principal: atingir a meta relevante.',
    '## Outra seção', 'Período de 30 dias.',
  ].join('\n\n')]])
  const hits = search(['critério principal'], undefined, true)
  assert.deepEqual(hits.map(s => s.quote), [
    'Critério principal: atingir a meta relevante.', 'Analisar os últimos 14 dias.', 'Meta relevante: 20% do total.',
  ])
})
