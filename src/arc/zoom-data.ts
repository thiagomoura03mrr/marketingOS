import {
  allowedLayer,
  allowedLayers,
  historical,
  notionColors,
  type MethodOverview,
  type NotionColor,
  type Snippet,
  type Source,
} from '../notion/types'
import type { KnowledgeCard, KnowledgeGroup } from '../knowledge'
import { statusBase, statusTone, type Status } from '../notion/status'
import { methodTree } from '../methods/projection'

export type Kind = 0 | 'area' | 'front' | 'group' | 2 | 3 | 4
export type { Status } from '../notion/status'
export const KIND_LABEL = {
  0: 'Biblioteca',
  area: 'Área',
  front: 'Frente',
  group: 'Grupo',
  2: 'Metodologia',
  3: 'Documento',
  4: 'Tipo de documento',
} as const
export const formatCount = (n: number) => n.toLocaleString('pt-BR')

type DocumentType = { name: string; initials: string; color?: string; tone?: NotionColor }
export const PEOPLE: DocumentType[] = allowedLayers.map((name) => ({ name, initials: name[0] }))
// The DOM consumes CSS tokens directly. Canvas resolves the same tone after each theme change.
function documentType(name: string, tone?: NotionColor): DocumentType {
  const initials = [...name][0]
  if (tone && notionColors.includes(tone)) {
    return { name, initials, tone, color: `var(--notion-status-${tone})` }
  }
  // A missing option in a previous snapshot still needs a stable swatch across filters.
  let hue = 0
  for (const letter of name) hue = (hue * 31 + letter.codePointAt(0)!) % 360
  return { name, initials, color: `hsl(${hue} 64% 75%)` }
}
export interface Project {
  id: number
  chapter: { id: string; name: string; description: string }
  name: string
  brief: string
  primary: MapDoc
  tasks: number[]
  people: number[]
}
type Passage = Snippet & { id: string }
type MapDoc = Pick<Source, 'title' | 'status' | 'version' | 'warnings'> & {
  id: string
  sourceId: string
  chapter: string
  kind: string
  statusTone: 'approved' | NotionColor
  related: string[]
  passages: Passage[]
}
export interface Task {
  id: number
  project: number
  sourceId: string
  doc: MapDoc
  title: string
  base: Status
  assignee: number
  issues: { id: string; type: string; title: string }[]
  passages: Passage[]
  checklist: string[]
}
export interface MapNode {
  id: number
  kind: Kind
  parent: number
  children: number[]
  x: number
  y: number
  w: number
  h: number
  ref: number
  name: string
  /** Unique within its parent, independent of canvas order, size and label. */
  key: string
  label: string
  childrenLabel: string
  summary?: string
  frame?: 'section' | 'panel'
  sourceId?: string
  reference?: boolean
}

export const GAP_IN = 16,
  CARD_H = 210
export const GROUP = { sectionHeader: 62, panelHeader: 72, pad: 18, gap: 24 }
export const CARD = {
  pad: 12,
  bar: 50,
  tiles: 60,
  tileGap: 5,
  people: 182,
  avatar: 16,
  step: 19,
}
const CARD_W = 270
const unique = <T>(items: T[]) => [...new Set(items)]

type Size = { name: string; w: number; h: number }
type Grid = Size & { type: 'grid'; cols: number; cards: KnowledgeCard[] }
type MeasuredGroup = Size & {
  type: 'group'
  group: KnowledgeGroup
  frame: MapNode['frame']
  items: ((MeasuredGroup | Grid) & { x: number; y: number })[]
}

/** Lay out larger groups first, keeping each group intact when a row wraps. */
function pack(groups: (MeasuredGroup | Grid)[], portrait: boolean, preserveOrder: boolean) {
  const gap = GROUP.gap
  const surface = groups.reduce((sum, group) => sum + (group.w + gap) * (group.h + gap), 0)
  const target = !portrait && groups.length === 2 ? Infinity : Math.sqrt(surface * (portrait ? 0.6 : 1.9))
  if (!preserveOrder) groups.sort((a, b) => b.h - a.h || b.w - a.w || a.name.localeCompare(b.name, 'pt-BR'))
  let x = 0,
    y = 0,
    w = 0,
    h = 0
  const items = groups.map((group) => {
    if (x && x + group.w > target) {
      x = 0
      y = h + gap
    }
    const item = { ...group, x, y }
    w = Math.max(w, x + group.w)
    h = Math.max(h, y + group.h)
    x += group.w + gap
    return item
  })
  return { items, w, h }
}

function cardGrid(cards: KnowledgeCard[]): Grid {
  const cols = Math.ceil(Math.sqrt(cards.length))
  const rows = Math.ceil(cards.length / cols)
  return {
    type: 'grid',
    name: '',
    cards,
    cols,
    w: cols * CARD_W + (cols - 1) * GAP_IN,
    h: rows * CARD_H + (rows - 1) * GAP_IN,
  }
}

/** Measure bottom-up. Runs of sibling pages share one grid, even alongside subgroups. */
function measureGroup(
  group: KnowledgeGroup,
  active: ReadonlyMap<string, Source>,
  portrait: boolean,
  ordered = false,
): MeasuredGroup {
  const blocks: (MeasuredGroup | Grid)[] = []
  const preserveOrder = group.preserveOrder ?? ordered
  let cards: KnowledgeCard[] = []
  const flush = () => {
    if (cards.length) blocks.push(cardGrid(cards))
    cards = []
  }
  for (const child of group.children) {
    if (child.kind === 'card') {
      if (active.has(child.id)) cards.push(child)
    } else {
      const nested = measureGroup(child, active, portrait, preserveOrder)
      if (!nested.items.length) continue
      flush()
      blocks.push(nested)
    }
  }
  flush()
  // A relationship group starts with its own page. Do not move it behind a taller child.
  const { items, w, h } = pack(blocks, portrait, preserveOrder || !!group.sourceId)
  const frame = group.role === 'root' || !items.length
    ? undefined
    : blocks.some((b) => b.type === 'grid') ? 'panel' : 'section'
  const pad = frame === 'panel' ? GROUP.pad : 0
  const top = frame === 'panel' ? GROUP.panelHeader : frame === 'section' ? GROUP.sectionHeader : 0
  for (const item of items) {
    item.x += pad
    item.y += top
  }
  return { type: 'group', name: group.name, group, frame, items, w: w + 2 * pad, h: h + top + pad }
}

function notionDoc(source: Source, method: KnowledgeCard, methodology: boolean): MapDoc {
  const kind = allowedLayer(source.layer) ?? (source.layer.trim() || 'Documento')
  const primary = source.id === method.id
  const prefix = methodology ? source.title.match(/^((?:GOV|G|ROT|R)[ .\-–—]?\d+)[\s.:·|\-–—]+(.+)$/i) : null
  const code = primary ? method.code : prefix?.[1]
  const title = primary ? method.name : (prefix?.[2] ?? source.title)
  return {
    id: code || kind,
    sourceId: source.id,
    title: title === code ? kind : title,
    chapter: method.id,
    kind,
    status: source.status,
    statusTone: statusTone(source),
    version: source.version,
    warnings: source.warnings,
    related: [],
    passages: (source.snippets ?? []).map(({ heading, text }, i) => ({
      id: `${source.id}:${i}`,
      heading,
      text,
    })),
  }
}

/** Keep tiles legible at zoom and their dimensions positive even in very large groups. */
function tileGrid(count: number) {
  const width = CARD_W - 2 * CARD.pad
  const height = CARD.people - CARD.tiles - CARD.pad
  const ratio = 1.8
  const cols = Math.min(count, Math.ceil(Math.sqrt((count * width) / (height * ratio))))
  const rows = Math.ceil(count / cols)
  const gap = Math.min(CARD.tileGap, width / (2 * cols), height / (2 * rows))
  const w = Math.min((width - (cols - 1) * gap) / cols, ((height - (rows - 1) * gap) / rows) * ratio)
  const h = w / ratio
  return {
    x: CARD.pad + (width - cols * w - (cols - 1) * gap) / 2,
    y: CARD.tiles,
    cols,
    gap,
    w,
    h,
  }
}

export class WorkModel {
  readonly PROJECTS: Project[] = []
  readonly TASKS: Task[] = []
  readonly NODES: MapNode[] = []
  readonly PROJECT_NODE: number[] = []
  readonly TASK_NODE: number[] = []
  readonly PEOPLE = [...PEOPLE]
  readonly WORLD: { w: number; h: number }
  readonly methodology: boolean
  private readonly typeIndex = new Map(PEOPLE.map((type, i) => [type.name, i]))
  private readonly layerColors?: KnowledgeGroup['layerColors']

  static fromMethods(sources: Source[], methods: MethodOverview[], front?: string, portrait = false) {
    return WorkModel.fromTree(sources, methodTree(sources, methods, front), portrait)
  }

  static fromTree(sources: Source[], tree: KnowledgeGroup, portrait = false) {
    return new WorkModel(sources, tree, portrait)
  }

  private constructor(sources: Source[], tree: KnowledgeGroup, portrait: boolean) {
    this.methodology = !!tree.methodology
    this.layerColors = tree.layerColors
    const active = new Map(
      sources.filter((source) => !historical(source)).map((source) => [source.id, source]),
    )
    const layout = measureGroup(tree, active, portrait)
    this.WORLD = { w: layout.w || 1, h: layout.h || 1 }
    this.placeGroup(layout, -1, 0, 0, active)
  }

  /** Place the measured tree in world coordinates without introducing extra navigation levels. */
  private placeGroup(
    layout: MeasuredGroup,
    parent: number,
    x: number,
    y: number,
    active: ReadonlyMap<string, Source>,
  ) {
    const { group, frame, items } = layout
    const kind = group.role === 'root' ? 0 : group.role ?? 'group'
    const id = this.addNode({
      kind,
      parent,
      frame,
      x,
      y,
      w: layout.w || 1,
      h: layout.h || 1,
      ref: 0,
      name: group.name,
      key: group.key,
      label: group.label || KIND_LABEL[kind],
      sourceId: group.sourceId,
      childrenLabel: '',
    })
    for (const item of items) {
      const left = x + item.x
      const top = y + item.y
      if (item.type === 'group') {
        this.placeGroup(item, id, left, top, active)
        continue
      }
      const { cards, cols } = item
      cards.forEach((card, i) => {
        const row = Math.floor(i / cols)
        const count = Math.min(cols, cards.length - row * cols)
        const offset = ((cols - count) / 2 + (i % cols)) * (CARD_W + GAP_IN)
        this.addChapter(id, card, left + offset, top + row * (CARD_H + GAP_IN), active)
      })
    }
    const node = this.NODES[id]
    const children = node.children.map((child) => this.NODES[child])
    const first = children[0]
    const describe = (label: string, singular: string, plural = singular + 's') => {
      node.childrenLabel = label
      node.summary = children.length + ' ' + (children.length === 1 ? singular : plural)
    }
    if (!first || children.some((child) => child.kind !== first.kind)) describe('Itens', 'item', 'itens')
    else if (first.kind === 2 && this.methodology) describe('Metodologias', 'metodologia')
    else if (first.kind === 2) describe('Documentos', 'documento')
    else if (first.kind === 'area') describe('Áreas', 'área')
    else if (first.kind === 'front') describe('Frentes', 'frente')
    else {
      const label = children.every((child) => child.label === first.label) ? first.label : 'Grupos'
      describe(label, 'grupo')
    }
  }

  childSummary(id: number) {
    const node = this.NODES[id]
    if (node.summary) return node.summary
    const count = node.kind === 3 ? this.TASKS[node.ref].passages.length : this.tasksOf(id).length
    const noun = node.kind === 3 ? 'trecho' : 'documento'
    return count + ' ' + noun + (count === 1 ? '' : 's')
  }

  private addNode(node: Omit<MapNode, 'id' | 'children'>) {
    const id = this.NODES.length
    this.NODES.push({ ...node, id, children: [] })
    if (node.parent >= 0) this.NODES[node.parent].children.push(id)
    return id
  }

  private addChapter(
    group: number,
    card: KnowledgeCard,
    x: number,
    y: number,
    active: ReadonlyMap<string, Source>,
  ) {
    const primary = notionDoc(active.get(card.id)!, card, this.methodology)
    const docs = [primary]
    for (const id of unique(card.related)) {
      const source = active.get(id)
      if (!source || id === card.id) continue
      primary.related.push(id)
      docs.push(notionDoc(source, card, this.methodology))
    }
    const title = card.code && card.code !== card.name ? `${card.code} · ${card.name}` : card.name
    const name = card.reference ? '↗ ' + title : title
    const chapter = { id: card.id, name, description: card.summary }
    const project: Project = {
      id: this.PROJECTS.length,
      chapter,
      name: chapter.name,
      brief: chapter.description,
      primary,
      tasks: [],
      people: [],
    }
    this.PROJECTS.push(project)
    const parent = this.addNode({
      kind: 2,
      parent: group,
      ref: project.id,
      name: project.name,
      key: card.id,
      sourceId: card.id,
      reference: card.reference,
      label: primary.kind,
      childrenLabel: 'Documentos',
      x,
      y,
      w: CARD_W,
      h: CARD_H,
    })
    this.PROJECT_NODE.push(parent)

    const grid = tileGrid(docs.length)
    docs.forEach((doc, i) => {
      const issues = doc.warnings.map((warning, index) => ({
        id: `${doc.sourceId}:warning:${index}`,
        type: warning.startsWith('O texto indica') ? 'Divergência' : 'Aviso',
        title: warning,
      }))
      const { passages } = doc
      const id = this.TASKS.length
      let assignee = this.typeIndex.get(doc.kind)
      if (assignee === undefined) {
        assignee = this.PEOPLE.push(documentType(doc.kind, this.layerColors?.[doc.kind])) - 1
        this.typeIndex.set(doc.kind, assignee)
      }
      this.TASKS.push({
        id,
        project: project.id,
        sourceId: doc.sourceId,
        doc,
        title: doc.title,
        issues,
        passages,
        base: statusBase(doc.status),
        assignee,
        checklist: passages.map((p) => p.heading || 'Início do documento'),
      })
      project.tasks.push(id)
      this.TASK_NODE.push(
        this.addNode({
          kind: 3,
          parent,
          ref: id,
          name: doc.title,
          key: doc.sourceId,
          label: KIND_LABEL[3],
          sourceId: doc.sourceId,
          childrenLabel: 'Trechos',
          x: x + grid.x + (i % grid.cols) * (grid.w + grid.gap),
          y: y + grid.y + Math.floor(i / grid.cols) * (grid.h + grid.gap),
          w: grid.w,
          h: grid.h,
        }),
      )
    })
    project.people = unique(project.tasks.map((t) => this.TASKS[t].assignee))
    const step = Math.min(CARD.step, (CARD_W - CARD.pad * 2) / project.people.length)
    const diameter = Math.min(CARD.avatar, step * CARD.avatar / CARD.step)
    project.people.forEach((type, i) => {
      const name = this.PEOPLE[type].name
      this.addNode({
        kind: 4,
        parent,
        ref: type,
        name,
        key: 'type:' + name,
        label: KIND_LABEL[4],
        childrenLabel: 'Documentos',
        x: x + CARD.pad + i * step,
        y: y + CARD.people + (CARD.avatar - diameter) / 2,
        w: diameter,
        h: diameter,
      })
    })
  }

  pathTo(node: number) {
    const path: number[] = []
    for (let id = node; id >= 0; id = this.NODES[id].parent) path.push(id)
    return path.reverse()
  }

  status(task: number) {
    return this.TASKS[task].base
  }

  tasksOf(node: number): number[] {
    const n = this.NODES[node]
    switch (n.kind) {
      case 0:
      case 'area':
      case 'front':
      case 'group':
        return n.children.flatMap((child) => this.tasksOf(child))
      case 2:
        return this.PROJECTS[n.ref].tasks
      case 3:
        return [n.ref]
      case 4:
        return this.tasksOf(n.parent).filter((t) => this.TASKS[t].assignee === n.ref)
    }
  }

  stats(node: number) {
    const placements = this.tasksOf(node).map((id) => this.TASKS[id])
    // A shared source counts once per scope, but its warnings affect each linked method.
    const tasks = [...new Map(placements.map((t) => [t.sourceId, t])).values()]
    const total = tasks.length
    const approved = tasks.filter((t) => t.doc.status === 'Aprovado').length
    const issues = unique(tasks.flatMap((t) => t.issues.map((i) => i.id))).length
    const passages = tasks.reduce((sum, t) => sum + t.passages.length, 0)
    const methodId = (t: Task) => this.PROJECTS[t.project].chapter.id
    const projects = unique(placements.map(methodId))
    const people = unique(tasks.map((t) => t.assignee))
    const atRisk = unique(placements.filter((t) => t.issues.length).map(methodId)).length
    return {
      progress: total ? approved / total : 0,
      approved,
      open: total - approved,
      issues,
      passages,
      total,
      people,
      projects: projects.length,
      atRisk,
    }
  }
}
export type Stats = ReturnType<WorkModel['stats']>
