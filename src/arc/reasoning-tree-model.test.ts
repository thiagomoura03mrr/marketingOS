import { expect, it } from 'vitest'
import {
  WIDE_MIN,
  buildTree,
  edgePath,
  narrowLayout,
  pathThrough,
  phaseOf,
  reservedRows,
  runSearch,
  viewOf,
  wideLayout,
  type ReasoningThought,
  type TreeLayout,
  type TreeNode,
} from './reasoning-tree-model'

function source(id: string, used: boolean, ...children: ReasoningThought[]): ReasoningThought {
  return { id, label: id, text: 'Texto de ' + id, used, children }
}

const tree = buildTree('ROAS?', 'Qual é o critério de ROAS?', [
  source('M08', true, source('M08-a', false), source('M08-b', true)),
  source('POP-05', false, source('POP-05-a', false)),
  source('M04', true, source('M04-a', true), source('M04-b', true), source('M04-c', false)),
])
const run = runSearch(tree.root)

it('reproduz a seleção de todas as fontes citadas e permite inspecionar os demais resultados', () => {
  expect(run.candidateIds.size).toBe(9)
  expect(run.levels.map((level) => level.kept.map((node) => node.id))).toEqual([
    ['M08', 'M04'],
    ['M08-b', 'M04-a', 'M04-b'],
  ])
  expect(run.path.map((node) => node.id)).toEqual(['root', 'M08', 'M08-b'])
  expect(run.answer?.id).toBe('M08-b')
  for (const node of tree.all) {
    const final = viewOf(run, node, run.finalStep)
    expect(final.shown).toBe(true)
    expect(final.onPath).toBe(node.used)
    if (!node.used) expect(final.status).toBe('pruned')
    if (node.used && !node.children.length) expect(final.status).toBe('answer')
  }
})

it('exibe as fases por nível sem antecipar o resultado ou gerar pontuações', () => {
  expect(run.finalStep).toBe(7)
  expect(Array.from({ length: 8 }, (_, i) => phaseOf(run, i).phase)).toEqual([
    'question',
    'propose',
    'score',
    'prune',
    'propose',
    'score',
    'prune',
    'answer',
  ])
  const node = run.answer!
  expect(viewOf(run, node, 3).shown).toBe(false)
  expect(viewOf(run, node, 4)).toMatchObject({ shown: true, scored: false, status: 'candidate' })
  expect(viewOf(run, node, 5)).toMatchObject({ scored: true, status: 'candidate' })
  expect(viewOf(run, node, 6)).toMatchObject({ status: 'kept', onPath: false })
  expect(node).not.toHaveProperty('score')
})

it('não elege uma resposta na ausência de evidência usada', () => {
  for (const inputs of [[], [source('M01', false, source('M01-a', false))]]) {
    const { root, all } = buildTree('?', '?', inputs)
    const empty = runSearch(root)
    expect(empty.answer).toBeNull()
    expect(empty.path).toEqual([])
    expect(all.every((node) => !viewOf(empty, node, empty.finalStep).onPath)).toBe(true)
    expect(reservedRows([empty])).toBe(1)
    expect(pathThrough('narrow', [])).toBe('')
  }
})

function checkBounds(layout: TreeLayout) {
  const boxes = [...layout.boxes.values()]
  boxes.forEach((box, i) => {
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.x + box.w).toBeLessThanOrEqual(layout.width)
    expect(box.y).toBeGreaterThanOrEqual(0)
    expect(box.y + box.h).toBeLessThanOrEqual(layout.height)
    for (const other of boxes.slice(i + 1)) {
      expect(
        box.x + box.w <= other.x ||
          other.x + other.w <= box.x ||
          box.y + box.h <= other.y ||
          other.y + other.h <= box.y,
      ).toBe(true)
    }
  })
}

it('centraliza pais em intervalos distintos mesmo com profundidades diferentes', () => {
  const mixed = buildTree('?', '?', [
    source('A', true, source('B', true, source('C', true), source('D', false)), source('E', false)),
    source('F', false),
  ])
  for (const { root, all } of [tree, mixed]) {
    const search = runSearch(root)
    const layout = wideLayout(root, all, search, WIDE_MIN, reservedRows([search]))
    expect(layout.columns).toHaveLength(search.levels.length + 1)
    expect(layout.boxes.size).toBe(all.length)
    checkBounds(layout)
    const path = search.path.map((node) => layout.boxes.get(node.id)!)
    expect(pathThrough('wide', path)).toContain(edgePath('wide', path[0], path[1]))
    expect(pathThrough('wide', path)).not.toContain('NaN')
  }
})

it('mantém altura constante no celular e ordena os trechos visíveis abaixo de cada fonte', () => {
  const heights = new Set<number>()
  for (let i = 0; i <= run.finalStep; i++) {
    const visible = (node: TreeNode) => viewOf(run, node, i).shown
    const layout = narrowLayout(tree.root, tree.all, visible, (n) => run.candidateIds.has(n.id), 270)
    heights.add(layout.height)
    checkBounds(layout)
    const rows = tree.all.filter(visible).map((node) => layout.boxes.get(node.id)!)
    rows.forEach((box, row) => expect(box.y).toBe(row * 52))
    expect(
      pathThrough(
        'narrow',
        run.path.map((node) => layout.boxes.get(node.id)!),
      ),
    ).not.toContain('NaN')
  }
  expect(heights.size).toBe(1)
})

it('acomoda os resumos de alturas diferentes sem sobrepor documentos nem seus trechos', () => {
  const reading = {
    summary: 'Uma regra.',
    relevance: 'Como a regra se aplica.',
    generated: true,
    references: '[1]',
  }
  const { root, all } = buildTree('?', '?', [
    { ...source('M1', true, source('a', true)), reading },
    { ...source('M2', true, source('b', true), source('c', true), source('d', false)), reading },
    { ...source('M3', false, source('e', false)), reading },
  ])
  const run = runSearch(root)
  const heights = new Map([
    ['M1', 197],
    ['M2', 148],
    ['M3', 263],
  ])
  for (const width of [WIDE_MIN, 923]) {
    const layout = wideLayout(root, all, run, width, reservedRows([run]), heights)
    checkBounds(layout)
    expect(layout.columns[1].w).toBeGreaterThan(layout.columns[0].w)
    for (const [id, height] of heights) expect(layout.boxes.get(id)?.h).toBe(height)
  }
  const sizes = new Set<number>()
  for (let step = 0; step <= run.finalStep; step++) {
    const layout = narrowLayout(
      root,
      all,
      (n) => viewOf(run, n, step).shown,
      () => true,
      258,
      heights,
    )
    sizes.add(layout.height)
    checkBounds(layout)
  }
  expect(sizes.size).toBe(1)
})
