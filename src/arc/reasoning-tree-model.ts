// Playback and layout for the Arc ReasoningTree, driven by the sources of a saved answer.
export interface ReasoningThought {
  id: string
  label: string
  text: string
  used: boolean
  metric?: string
  reading?: { summary: string; relevance: string; references: string; generated: boolean }
  children?: ReasoningThought[]
}

export interface TreeNode extends ReasoningThought {
  parent: TreeNode | null
  children: TreeNode[]
  depth: number
  order: number
}

export function buildTree(question: string, detail: string, thoughts: ReasoningThought[]) {
  const all: TreeNode[] = []
  const ids = new Set<string>()
  function visit(item: ReasoningThought, parent: TreeNode | null): TreeNode {
    if (ids.has(item.id)) throw new Error('Identificador de fonte repetido na árvore.')
    ids.add(item.id)
    const depth = parent ? parent.depth + 1 : 0
    const node: TreeNode = { ...item, parent, depth, order: all.length, children: [] }
    all.push(node)
    if (depth < 3 && item.children?.length) {
      node.children = item.children.map((child) => visit(child, node))
      // Every cited excerpt lights up its ancestors, including sources shared by several claims.
      node.used = node.children.some((child) => child.used)
    }
    return node
  }
  const root = visit({ id: 'root', label: question, text: detail, used: false, children: thoughts }, null)
  return { root, all }
}

export type Phase = 'question' | 'propose' | 'score' | 'prune' | 'answer'

export interface SearchRun {
  levels: { candidates: TreeNode[]; kept: TreeNode[] }[]
  candidateIds: Set<string>
  finalStep: number
  answer: TreeNode | null
  path: TreeNode[]
}

export interface NodeView {
  status: 'hidden' | 'question' | 'candidate' | 'kept' | 'pruned' | 'answer'
  shown: boolean
  scored: boolean
  onPath: boolean
}

// The selection is already known. Keep uncited results inspectable in the replay.
export function runSearch(root: TreeNode): SearchRun {
  const levels: SearchRun['levels'] = []
  const candidateIds = new Set<string>()
  let candidates = root.children
  while (candidates.length) {
    levels.push({ candidates, kept: candidates.filter((node) => node.used) })
    for (const node of candidates) candidateIds.add(node.id)
    candidates = candidates.flatMap((node) => node.children)
  }
  // A single keyboard destination for End. All cited paths remain highlighted by viewOf.
  const path: TreeNode[] = []
  let current: TreeNode | undefined = root.used ? root : undefined
  while (current) {
    path.push(current)
    current = current.children.find((child) => child.used)
  }
  return { levels, candidateIds, path, answer: path.at(-1) ?? null, finalStep: levels.length * 3 + 1 }
}

export function phaseOf(run: SearchRun, step: number): { phase: Phase; depth: number } {
  if (step <= 0) return { phase: 'question', depth: 0 }
  if (step >= run.finalStep) return { phase: 'answer', depth: run.levels.length }
  const phases = ['propose', 'score', 'prune'] as const
  return { phase: phases[(step - 1) % 3], depth: Math.ceil(step / 3) }
}

export function viewOf(run: SearchRun, node: TreeNode, step: number): NodeView {
  const onPath = step >= run.finalStep && node.used
  if (!node.depth) return { status: 'question', shown: true, scored: false, onPath }
  const decision = 3 * node.depth
  if (step < decision - 2) return { status: 'hidden', shown: false, scored: false, onPath: false }
  let status: NodeView['status'] = 'candidate'
  if (step >= decision) status = node.used ? 'kept' : 'pruned'
  if (onPath && !node.children.length) status = 'answer'
  return { status, shown: true, scored: step >= decision - 1, onPath }
}

export const WIDE_MIN = 670
export type Box = { x: number; y: number; w: number; h: number }
export interface TreeLayout {
  mode: 'wide' | 'narrow'
  width: number
  height: number
  boxes: Map<string, Box>
  columns: { x: number; w: number; depth: number }[]
}

export function reservedRows(runs: SearchRun[]) {
  return Math.max(
    1,
    ...runs.map((run) =>
      run.levels.reduce(
        (total, level) => total + level.candidates.filter((n) => !n.children.length).length,
        0,
      ),
    ),
  )
}

// Reading cards grow with their text, including when the font or viewport changes.
// The first frame reserves an estimate until the browser measures each card.
function nodeHeight(node: TreeNode, heights: ReadonlyMap<string, number>, fallback: number) {
  return node.reading ? (heights.get(node.id) ?? 150) : fallback
}

export function wideLayout(
  root: TreeNode,
  all: TreeNode[],
  run: SearchRun,
  width: number,
  rows: number,
  heights: ReadonlyMap<string, number> = new Map(),
): TreeLayout {
  const count = run.levels.length + 1
  const gap = Math.min(44, Math.round(width * 0.045))
  const available = width - (count - 1) * gap
  const weights =
    count === 3 && all.some((n) => n.reading) ? [0.22, 0.45, 0.33] : Array(count).fill(1 / count)
  let x = 0
  const columns = weights.map((weight: number, depth: number) => {
    const w = depth === count - 1 ? width - x : Math.floor(available * weight)
    const column = { depth, w, x }
    x += w + gap
    return column
  })
  const boxes = new Map<string, Box>()
  const top = 42,
    space = 12
  const branches = new Map<string, number>()
  function measure(node: TreeNode): number {
    const children = node.children.reduce((sum, child) => sum + measure(child) + space, -space)
    const height = Math.max(nodeHeight(node, heights, 54), children)
    branches.set(node.id, height)
    return height
  }
  const height = Math.max(measure(root), rows * (54 + space) - space)
  function place(node: TreeNode, center: number) {
    const { x, w } = columns[node.depth]
    const h = nodeHeight(node, heights, 54)
    boxes.set(node.id, { x, y: center - h / 2, w, h })
    const total = node.children.reduce((sum, child) => sum + branches.get(child.id)! + space, -space)
    let y = center - total / 2
    for (const child of node.children) {
      const size = branches.get(child.id)!
      place(child, y + size / 2)
      y += size + space
    }
  }
  place(root, top + height / 2)
  return { mode: 'wide', width, height: top + height, columns, boxes }
}

export function narrowLayout(
  root: TreeNode,
  all: TreeNode[],
  shown: (node: TreeNode) => boolean,
  candidate: (node: TreeNode) => boolean,
  width: number,
  heights: ReadonlyMap<string, number> = new Map(),
): TreeLayout {
  const boxes = new Map<string, Box>()
  // Respect document order as excerpts appear. Reserve all rows from the first frame.
  const nodes = all.filter((node) => node === root || candidate(node))
  let y = 0
  for (const node of [...nodes.filter(shown), ...nodes.filter((n) => !shown(n))]) {
    const x = node.depth * Math.min(16, Math.floor(width / 10))
    const h = nodeHeight(node, heights, 46)
    boxes.set(node.id, { x, y, w: width - x, h })
    y += h + 6
  }
  return { mode: 'narrow', width, height: y - 6, columns: [], boxes }
}

export function edgePath(mode: TreeLayout['mode'], parent: Box, child: Box) {
  const y = child.y + child.h / 2
  if (mode === 'wide') {
    const start = parent.x + parent.w
    const mid = (start + child.x) / 2
    const from = parent.y + parent.h / 2
    return `M${start} ${from} C${mid} ${from} ${mid} ${y} ${child.x} ${y}`
  }
  const x = (parent.x + child.x) / 2
  const radius = Math.min(6, child.x - x)
  return `M${x} ${parent.y + parent.h} V${y - radius} Q${x} ${y} ${x + radius} ${y} H${child.x}`
}

export function pathThrough(mode: TreeLayout['mode'], boxes: Box[]) {
  return boxes
    .slice(1)
    .map((child, i) => edgePath(mode, boxes[i], child))
    .join(' ')
}
