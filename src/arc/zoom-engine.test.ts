import { afterEach, expect, it, vi } from 'vitest'
import type { KnowledgeGroup } from '../knowledge'
import type { Source } from '../notion/types'
import { documentCard } from '../methods/projection'
import { readPalette } from './palette'
import { WorkModel } from './zoom-data'
import { ZoomEngine } from './zoom-engine'

const page: Source = {
  id: 'p', title: 'Teste de audiência', layer: 'Experimento', status: 'Em validação',
  statusColor: 'blue', active: true, version: 1, area: [], fronts: [], owners: [],
  tags: [], url: '', warnings: [], verification: '', importedAt: '', lastEdited: '',
  snippets: [{ heading: 'Critérios', text: 'Observe as conversões.' }],
}

// Node has no canvas. Record the labels and mini-map rectangles drawn by each animation frame.
function canvas() {
  const noop = () => {}
  const fills = new Set<string>()
  const ctx = {
    set fillStyle(color: string) { fills.add(color) },
    fillText: vi.fn(), fillRect: vi.fn(), measureText: (s: string) => ({ width: s.length * 50 }),
    setTransform: noop, clearRect: noop, beginPath: noop, rect: noop, roundRect: noop,
    arc: noop, fill: noop, stroke: noop, save: noop, clip: noop, restore: noop,
    moveTo: noop, lineTo: noop, closePath: noop,
  }
  const el = {
    getContext: () => ctx, getBoundingClientRect: () => ({ left: 0, top: 0 }),
    clientWidth: 144, clientHeight: 100,
  } as unknown as HTMLCanvasElement
  return { ctx, el, fills }
}

afterEach(() => { vi.unstubAllGlobals() })

it.each([0, 1, 5])('desenha o minimapa e navega nível a nível com %i grupos entre a raiz e o cartão', (depth) => {
  let children: KnowledgeGroup['children'] = [documentCard(page)]
  for (let i = 0; i < depth; i++) {
    children = [{ kind: 'group', key: 'g' + i, name: 'Bloco ' + i, label: 'Tema', children }]
  }
  const tree: KnowledgeGroup = {
    kind: 'group', role: 'root', name: 'Visão', key: 'raiz', label: 'Biblioteca', children,
    layerColors: { Experimento: 'orange' },
  }
  const model = WorkModel.fromTree([page], tree)
  let frame: FrameRequestCallback
  vi.stubGlobal('requestAnimationFrame', (next: FrameRequestCallback) => {
    frame = next
    return 1
  })
  vi.stubGlobal('cancelAnimationFrame', vi.fn())
  vi.stubGlobal('document', {})
  vi.stubGlobal('getComputedStyle', () => ({ getPropertyValue: (key: string) => key, fontFamily: 'Inter' }))
  const main = canvas()
  const mini = canvas()
  const stage = { dataset: {} } as HTMLElement
  const hooks = {
    position: vi.fn(), hover: vi.fn(), path: vi.fn(), zoomed: vi.fn(),
    interact: vi.fn(), tour: vi.fn(), read: vi.fn(), announce: vi.fn(),
  }
  const engine = new ZoomEngine(main.el, mini.el, stage, model, readPalette(stage, stage), hooks)
  const tick = () => frame(performance.now())
  engine.setReduced(true)
  engine.resize(1280, 960, 1)
  engine.setVisible(true)
  tick()

  expect(mini.ctx.fillRect).toHaveBeenCalledTimes(1)
  expect(mini.fills).toContain('--notion-status-blue')
  expect(main.fills).toContain('--notion-status-orange')
  expect(main.fills).not.toContain('var(--notion-status-orange)')
  const alternate = readPalette(stage, stage)
  alternate.statuses.orange.ink = '#abcdef'
  engine.setPalette(alternate)
  tick()
  expect(main.fills).toContain('#abcdef')
  const text = () => main.ctx.fillText.mock.calls.map(([str]) => str)
  expect(text()).toContain(page.title)
  if (depth) {
    expect(text()).toContain('Bloco 0')
    expect(engine.describeNode(model.NODES[0].children[0])).toContain('Tema Bloco')
  }
  const path = model.pathTo(model.TASK_NODE[0])
  for (let i = 1; i < path.length; i++) {
    const e = { clientX: 640, clientY: 478, pointerId: 1, pointerType: 'mouse' } as PointerEvent
    engine.pointerDown(e)
    engine.pointerUp(e)
    tick()
    expect(engine.focus).toBe(path[i])
    expect(hooks.path).toHaveBeenLastCalledWith(path.slice(0, i + 1), true)
  }
  expect(text()).toContain('Critérios')
  engine.moveCursor(0, 1)
  engine.activateCursor()
  expect(hooks.read).toHaveBeenCalledWith(0, 0)
  for (const ancestor of path.slice(0, -1).reverse()) {
    engine.flyOut()
    tick()
    expect(engine.focus).toBe(ancestor)
  }
  engine.destroy()
})
