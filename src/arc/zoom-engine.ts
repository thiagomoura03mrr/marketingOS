import { motionTokens } from './motion-tokens'
import { CARD, GROUP, type MapNode, type Stats, type Status, type Task, type WorkModel } from './zoom-data'

import type { Palette } from './palette'

export type Viewport = { x: number; y: number; zoom: number }
export interface EngineHooks {
  position: (node: number, camera: Viewport | null) => void
  hover: (node: number) => void
  path: (path: number[], remember: boolean) => void
  zoomed: (zoomed: boolean) => void
  interact: () => void
  tour: (playing: boolean) => void
  read: (task: number, passage?: number) => void
  announce: (text: string) => void
}

type Pt = { x: number; y: number }
/** `to` is the node the flight lands on, so the breadcrumb and panel switch once instead of ticking through every level the camera passes. */
type Flight = {
  at: (t: number) => [number, number, number]
  t0: number
  dur: number
  bump: number
  end: [number, number, number]
  to: number
  done?: () => void
}
type Drag = {
  id: number
  sx: number
  sy: number
  rx: number
  ry: number
  moved: boolean
  caught: boolean
  samples: { x: number; y: number; t: number }[]
}
type Pinch = { d0: number; s0: number; wx: number; wy: number; c: Pt }
type ItemRect = { task: number; item: number; x: number; y: number; w: number; h: number }

const { spring, ease } = motionTokens
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v)
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}
const easeOut = (t: number) => 1 - Math.pow(1 - clamp(t, 0, 1), 3)
const rubber = (d: number, dim: number) => (1 - 1 / ((d * 0.55) / dim + 1)) * dim
const unrubber = (y: number, dim: number) =>
  y >= dim * 0.98 ? 90 * dim : ((1 / (1 - y / dim) - 1) * dim) / 0.55

/** Cubic bezier easing, solved with Newton steps and a bisection fallback. */
function bezier([x1, y1, x2, y2]: readonly number[]) {
  const cx = 3 * x1,
    bx = 3 * (x2 - x1) - cx,
    ax = 1 - cx - bx,
    cy = 3 * y1,
    by = 3 * (y2 - y1) - cy,
    ay = 1 - cy - by
  const sx = (t: number) => ((ax * t + bx) * t + cx) * t,
    dx = (t: number) => (3 * ax * t + 2 * bx) * t + cx
  return (x: number) => {
    if (x <= 0) return 0
    if (x >= 1) return 1
    let t = x
    for (let i = 0; i < 8; i++) {
      const e = sx(t) - x,
        d = dx(t)
      if (Math.abs(e) < 1e-6 || Math.abs(d) < 1e-6) break
      t -= e / d
    }
    if (t < 0 || t > 1 || Math.abs(sx(t) - x) > 1e-4) {
      let lo = 0,
        hi = 1
      t = x
      for (let i = 0; i < 30; i++) {
        if (sx(t) < x) lo = t
        else hi = t
        t = (lo + hi) / 2
      }
    }
    return ((ay * t + by) * t + cy) * t
  }
}
const flightEase = bezier(ease.inOut)

/** Smooth zoom and pan (van Wijk and Nuij): the camera rises just enough to keep both ends in sight. */
function zoomPath(p0: [number, number, number], p1: [number, number, number], rho = 1.35) {
  const [ux0, uy0, w0] = p0,
    [ux1, uy1, w1] = p1,
    dx = ux1 - ux0,
    dy = uy1 - uy0,
    d2 = dx * dx + dy * dy,
    rho2 = rho * rho,
    rho4 = rho2 * rho2
  if (d2 < (Math.min(w0, w1) * 1e-4) ** 2) {
    const S = Math.log(w1 / w0) / rho
    return {
      S: Math.abs(S),
      at: (t: number): [number, number, number] => [ux0 + t * dx, uy0 + t * dy, w0 * Math.exp(rho * t * S)],
    }
  }
  const d1 = Math.sqrt(d2)
  const b0 = (w1 * w1 - w0 * w0 + rho4 * d2) / (2 * w0 * rho2 * d1),
    b1 = (w1 * w1 - w0 * w0 - rho4 * d2) / (2 * w1 * rho2 * d1)
  const r0 = Math.log(Math.sqrt(b0 * b0 + 1) - b0),
    r1 = Math.log(Math.sqrt(b1 * b1 + 1) - b1)
  const S = (r1 - r0) / rho,
    c0 = Math.cosh(r0),
    s0 = Math.sinh(r0)
  return {
    S: Math.abs(S),
    at: (t: number): [number, number, number] => {
      const s = t * S,
        u = (w0 / (rho2 * d1)) * (c0 * Math.tanh(rho * s + r0) - s0)
      return [ux0 + u * dx, uy0 + u * dy, (w0 * c0) / Math.cosh(rho * s + r0)]
    },
  }
}

const PAN_FRICTION = 3.6

export class ZoomEngine {
  private ctx: CanvasRenderingContext2D
  private mctx: CanvasRenderingContext2D | null
  private W = 0
  private H = 0
  private dpr = 1
  private mw = 0
  private mh = 0
  private cx = 0
  private cy = 0
  private s = 0.5
  private zt = Math.log(0.5)
  private zv = 0
  private anchor: Pt | null = null
  private lastWheel = 0
  private vx = 0
  private vy = 0
  private panTarget: Pt | null = null
  private pvx = 0
  private pvy = 0
  private flight: Flight | null = null
  private drag: Drag | null = null
  private pinch: Pinch | null = null
  private pointers = new Map<number, Pt>()
  private mouse: Pt | null = null
  private raf = 0
  private last = 0
  private visible = false
  private hidden = false
  private reduce = false
  private sized = false
  private introT0 = -1
  private introDone = false
  private view = 0
  private hoverNode = -1
  private hoverItem = -1
  private cursor = -1
  private cursorItem = -1
  private hl = new Map<number, number>()
  private dim: Float32Array
  private spot = 0
  private spotPerson = -1
  private spotProject = -1
  private shown: Float32Array
  private readonly stops: number[]
  private maxScale = 1
  // Keep the selected node in view through resizes until the next free camera gesture.
  private target: number | null = 0
  private remember = false
  private cache = new Map<number, Stats>()
  private items: ItemRect[] = []
  private widths = new Map<string, number>()
  private prefixes = new Map<string, number[]>()
  private font = ''
  private hasSpacing: boolean
  private panel: HTMLElement | null = null
  private pw = 248
  private ph = 160
  private px = 0
  private py = 0
  private panelOn = false
  private readout: HTMLElement | null = null
  private readText = ''
  private zoomedFlag = false
  private touring = false
  private tourStep = 0
  private tourTimer = 0
  private dead = false

  constructor(
    private canvas: HTMLCanvasElement,
    private mini: HTMLCanvasElement | null,
    private stage: HTMLElement,
    private model: WorkModel,
    private pal: Palette,
    private hooks: EngineHooks,
  ) {
    this.ctx = canvas.getContext('2d')!
    this.mctx = mini?.getContext('2d') ?? null
    this.hasSpacing = 'letterSpacing' in this.ctx
    this.dim = new Float32Array(this.model.NODES.length).fill(1)
    this.shown = new Float32Array(this.model.NODES.length)
    for (const id of [0, ...this.model.PROJECT_NODE]) this.shown[id] = this.stat(id).progress
    const { PROJECT_NODE, TASK_NODE, PROJECTS } = model
    const linked = PROJECTS.find((project) => project.tasks.length > 1)
    const route = [
      ...model.pathTo(PROJECT_NODE[0]).slice(1),
      TASK_NODE[0],
      linked ? PROJECT_NODE[linked.id] : PROJECT_NODE[Math.floor(PROJECT_NODE.length / 2)],
      linked ? TASK_NODE[linked.tasks[1]] : undefined,
      ...model.pathTo(PROJECT_NODE.at(-1)!).slice(1),
      0,
    ]
    this.stops = [...new Set(route.filter((id): id is number => id !== undefined))]
    document.fonts?.ready.then(() => {
      if (!this.dead) {
        this.widths.clear()
        this.prefixes.clear()
        this.font = ''
        this.wake()
      }
    })
  }

  /* ---------- lifecycle ---------- */

  private stat(id: number) {
    let v = this.cache.get(id)
    if (!v) {
      v = this.model.stats(id)
      this.cache.set(id, v)
    }
    return v
  }

  destroy() {
    this.dead = true
    cancelAnimationFrame(this.raf)
    clearTimeout(this.tourTimer)
  }
  setPalette(p: Palette) {
    // A newly loaded font can keep its family name while changing every measured width.
    this.widths.clear()
    this.prefixes.clear()
    this.pal = p
    this.font = ''
    this.wake()
  }
  setReduced(r: boolean) {
    this.reduce = r
    if (r && this.flight) this.finishFlight()
    this.wake()
  }
  setVisible(v: boolean) {
    this.visible = v
    if (!v) this.stopTour()
    this.maybeIntro()
    this.wake()
  }
  setHidden(h: boolean) {
    this.hidden = h
    if (h) this.stopTour()
    this.wake()
  }
  attachPanel(el: HTMLElement | null) {
    this.panel = el
    if (el) this.measurePanel()
  }
  measurePanel() {
    if (this.panel) {
      this.pw = this.panel.offsetWidth
      this.ph = this.panel.offsetHeight
      this.wake()
    }
  }
  attachReadout(el: HTMLElement | null) {
    this.readout = el
    this.readText = ''
    this.wake()
  }

  resize(w: number, h: number, dpr: number) {
    if (w < 2 || h < 2 || (w === this.W && h === this.H && dpr === this.dpr)) return
    const first = !this.sized
    const oldFit = this.sized ? this.fitS : 0
    this.W = w
    this.H = h
    this.dpr = dpr
    this.canvas.width = Math.round(w * dpr)
    this.canvas.height = Math.round(h * dpr)
    if (this.mini) {
      this.mw = this.mini.clientWidth
      this.mh = this.mini.clientHeight
      this.mini.width = Math.round(this.mw * dpr)
      this.mini.height = Math.round(this.mh * dpr)
    }
    this.font = ''
    this.sized = true
    this.maxScale = this.model.TASK_NODE.reduce(
      (max, id) => Math.max(max, this.fitFor(this.model.NODES[id]) * 1.7),
      this.fitS,
    )
    if (first || this.target !== null) {
      const id = this.target ?? 0
      const scale = Math.max(this.fitS, this.fitFor(this.model.NODES[id]))
      const [x, y] = this.centerFor(id, scale)
      if (this.flight) this.finishFlight()
      this.cx = x
      this.cy = y
      this.s = scale
      this.zt = Math.log(scale)
    } else if (oldFit) {
      this.s = clamp(this.s * (this.fitS / oldFit), this.fitS, this.maxS)
      this.zt = Math.log(this.s)
    }
    this.maybeIntro()
    this.wake()
  }

  private maybeIntro() {
    if (this.introDone || !this.visible || !this.sized) return
    this.introDone = true
    if (this.reduce || this.target !== 0) return
    this.introT0 = performance.now()
    this.s = this.fitS * 0.72
    this.zt = Math.log(this.s)
    const [x, y] = this.centerFor(0, this.s)
    this.cx = x
    this.cy = y
    this.flyTo(0, undefined, 1500)
  }

  private wake() {
    if (this.raf || this.dead || !this.visible || this.hidden || !this.sized) return
    this.raf = requestAnimationFrame(this.frame)
  }

  private frame = (now: number) => {
    this.raf = 0
    const gap = now - this.last
    const dt = gap > 0 && gap < 100 ? gap / 1000 : 1 / 60
    this.last = now
    const busy = this.step(dt, now)
    this.draw(now)
    this.savePosition()
    if (busy) this.wake()
  }

  savePosition() {
    if (this.sized && !this.flight && !this.touring) {
      this.hooks.position(
        this.view,
        this.target === null && this.s > this.fitS * 1.001
          ? { x: this.cx, y: this.cy, zoom: this.s / this.fitS }
          : null,
      )
    }
  }

  /* ---------- camera geometry ---------- */

  private get insets() {
    const small = this.W <= 630
    return { top: this.W <= 450 ? 100 : 64, bottom: small ? 120 : 68, side: small ? 12 : 24 }
  }
  private get fitS() {
    const { top, bottom, side } = this.insets
    return Math.max(
      0.00001,
      Math.min(
        (this.W - side * 2) / this.model.WORLD.w,
        ((this.H - top - bottom) / this.model.WORLD.h) * 0.94,
      ),
    )
  }
  private get maxS() {
    return this.maxScale
  }
  private fitFor(n: MapNode) {
    if (n.id === 0) return this.fitS
    const { top, bottom, side } = this.insets
    return Math.min((this.W - side * 2) / n.w, (this.H - top - bottom) / n.h) * (n.kind === 3 ? 0.96 : 0.97)
  }
  private centerFor(id: number, s: number): [number, number] {
    const n = this.model.NODES[id],
      { top, bottom } = this.insets
    const x = n.x + n.w / 2,
      y = n.y + n.h / 2 - (top - bottom) / 2 / s
    const [lx, hx] = this.range(s, 0),
      [ly, hy] = this.range(s, 1)
    return [clamp(x, lx, hx), clamp(y, ly, hy)]
  }
  /** Allowed camera centers at scale s: the world may reach the safe edges, never further. */
  private range(s: number, axis: 0 | 1): [number, number] {
    const { top, bottom, side } = this.insets
    // A selected group can fill the width of a phone even at 1×. Allow it to
    // center vertically while free panning still settles back to the overview.
    const freedom = this.target ? 1 : smooth(1, 1.15, s / this.fitS)
    if (axis === 0) {
      const visible = (this.W / 2 - side) / s
      const half = lerp(
        visible,
        Math.min(visible, this.model.WORLD.w * lerp(0.23, 0.12, smooth(1.35, 2.6, s / this.fitS))),
        freedom,
      )
      return half * 2 >= this.model.WORLD.w
        ? [this.model.WORLD.w / 2, this.model.WORLD.w / 2]
        : [half, this.model.WORLD.w - half]
    }
    const halfH = (this.H - top - bottom) / 2 / s
    const margin = lerp(halfH, Math.min(halfH, this.model.WORLD.h * 0.21), freedom)
    const lo = margin - (top - bottom) / 2 / s,
      hi = this.model.WORLD.h - margin - (top - bottom) / 2 / s
    if (lo > hi) {
      const c = this.model.WORLD.h / 2 - (top - bottom) / 2 / s
      return [c, c]
    }
    return [lo, hi]
  }
  private band(raw: number, [lo, hi]: [number, number], dim: number) {
    const s = this.s
    return raw < lo
      ? lo - rubber((lo - raw) * s, dim) / s
      : raw > hi
        ? hi + rubber((raw - hi) * s, dim) / s
        : raw
  }
  private unband(v: number, [lo, hi]: [number, number], dim: number) {
    const s = this.s
    return v < lo ? lo - unrubber((lo - v) * s, dim) / s : v > hi ? hi + unrubber((v - hi) * s, dim) / s : v
  }
  private toWorld(p: Pt): Pt {
    return { x: this.cx + (p.x - this.W / 2) / this.s, y: this.cy + (p.y - this.H / 2) / this.s }
  }
  private screenRect(n: MapNode) {
    const s = this.s,
      ox = this.W / 2 - this.cx * s,
      oy = this.H / 2 - this.cy * s
    return { x: n.x * s + ox, y: n.y * s + oy, w: n.w * s, h: n.h * s }
  }

  /* ---------- motion ---------- */

  flyTo(id: number, done?: () => void, duration?: number) {
    if (!this.model.NODES[id]) return
    this.target = id
    this.remember = !this.touring
    if (!this.sized) return
    const n = this.model.NODES[id]
    const s1 = clamp(id === 0 ? this.fitS : this.fitFor(n), this.fitS, this.maxS)
    const [x1, y1] = this.centerFor(id, s1)
    this.vx = this.vy = 0
    this.zv = 0
    this.anchor = null
    this.panTarget = null
    this.setHover(-1, -1)
    if (this.cursor >= 0 && this.model.NODES[this.cursor].parent !== id) this.cursor = -1
    this.cursorItem = -1
    const end: [number, number, number] = [x1, y1, this.W / s1]
    const to = n.kind === 4 ? n.parent : id
    if (duration === undefined && this.introT0 > 0) this.introT0 = -1
    const w0 = this.W / this.s
    if (
      this.reduce ||
      (Math.abs(x1 - this.cx) * s1 < 0.5 &&
        Math.abs(y1 - this.cy) * s1 < 0.5 &&
        Math.abs(Math.log(this.s / s1)) < 0.002)
    ) {
      this.flight = { at: () => end, t0: 0, dur: 0, bump: 0, end, to, done }
      this.finishFlight()
      return
    }
    const path = zoomPath([this.cx, this.cy, w0], end)
    const dur = duration ?? clamp(420 + 400 * path.S, 560, 1500)
    const bump =
      end[2] < w0 * 0.95 && duration === undefined ? 0.05 + 0.035 * Math.min(2, Math.log(w0 / end[2])) : 0
    this.flight = { at: path.at, t0: performance.now(), dur, bump, end, to, done }
    this.wake()
  }

  private finishFlight() {
    const f = this.flight
    if (!f) return
    this.flight = null
    ;[this.cx, this.cy] = f.end
    this.s = this.W / f.end[2]
    this.zt = Math.log(this.s)
    this.zv = 0
    this.wake()
    f.done?.()
  }

  private halt() {
    this.target = null
    this.flight = null
    this.panTarget = null
    this.anchor = null
    this.vx = this.vy = 0
    this.zv = 0
    this.zt = Math.log(this.s)
  }

  zoomBy(f: number) {
    this.stopTour()
    this.hooks.interact()
    this.target = null
    if (this.introT0 > 0 && this.flight?.to === 0) {
      this.finishFlight()
      this.introT0 = -1
    }
    if (this.flight) this.halt()
    const { top, bottom } = this.insets
    this.anchor = { x: this.W / 2, y: (top + this.H - bottom) / 2 }
    const lo = Math.log(this.fitS),
      hi = Math.log(this.maxS)
    const next = this.zt + Math.log(f)
    this.zt = next > hi + 0.01 ? hi + 0.14 : next < lo - 0.01 ? lo - 0.14 : clamp(next, lo, hi)
    this.lastWheel = performance.now()
    if (this.reduce) {
      this.zt = clamp(this.zt, lo, hi)
      this.applyZoom(this.zt)
    }
    this.wake()
  }
  get focus() {
    return this.target ?? this.view
  }
  get canExit() {
    return this.touring || this.zoomedFlag || this.cursor >= 0 || this.cursorItem >= 0 || this.focus > 0
  }
  // App navigation (view changes, history, model changes) must not generate a second history entry.
  sync(id: number, immediate = false) {
    this.stopTour()
    if (immediate) {
      // A return from the reader can receive Home or Escape before the first
      // animation frame. Start with the same node as the restored breadcrumb.
      if (!this.sized) this.view = id
      this.introDone = true
      this.introT0 = -1
    }
    this.flyTo(id)
    this.remember = false
    if (immediate) this.finishFlight()
  }
  restore(id: number, camera: Viewport) {
    if (!this.sized) return
    this.stopTour()
    this.halt()
    this.introDone = true
    this.introT0 = -1
    this.setHover(-1, -1)
    this.cursor = this.cursorItem = -1
    this.view = id
    this.s = clamp(camera.zoom * this.fitS, this.fitS, this.maxS)
    this.zt = Math.log(this.s)
    this.cx = clamp(camera.x, ...this.range(this.s, 0))
    this.cy = clamp(camera.y, ...this.range(this.s, 1))
    this.wake()
  }
  fitAll() {
    this.stopTour()
    this.hooks.interact()
    this.flyTo(0)
  }
  flyOut() {
    this.stopTour()
    this.hooks.interact()
    if (this.cursor >= 0 || this.cursorItem >= 0) {
      this.cursor = -1
      this.cursorItem = -1
      this.setHover(-1, -1)
      this.wake()
      return
    }
    this.flyTo(this.focus > 0 ? this.model.NODES[this.focus].parent : 0)
  }
  goTo(id: number) {
    this.stopTour()
    this.hooks.interact()
    this.flyTo(id)
  }

  private applyZoom(ls: number) {
    const s0 = this.s,
      s1 = Math.exp(ls)
    if (this.anchor) {
      const ax = this.anchor.x - this.W / 2,
        ay = this.anchor.y - this.H / 2
      this.cx += ax / s0 - ax / s1
      this.cy += ay / s0 - ay / s1
    }
    this.s = s1
  }

  private step(dt: number, now: number): boolean {
    let busy = false
    const f = this.flight
    if (f) {
      const t = clamp((now - f.t0) / f.dur, 0, 1)
      if (t >= 1) this.finishFlight()
      else {
        const [x, y, w] = f.at(flightEase(t))
        this.cx = x
        this.cy = y
        this.s = this.W / (w * Math.exp(f.bump * Math.sin(Math.PI * t)))
        busy = true
      }
    } else if (!this.drag && !this.pinch) {
      const n = Math.max(1, Math.ceil(dt / (1 / 120))),
        h = dt / n
      const lo = Math.log(this.fitS),
        hi = Math.log(this.maxS)
      if (now - this.lastWheel > 170) this.zt = clamp(this.zt, lo, hi)
      const target =
        this.zt > hi
          ? hi + rubber(this.zt - hi, 0.35)
          : this.zt < lo
            ? lo - rubber(lo - this.zt, 0.35)
            : this.zt
      for (let i = 0; i < n; i++) {
        const ls = Math.log(this.s)
        if (Math.abs(target - ls) > 1e-4 || Math.abs(this.zv) > 1e-3) {
          if (this.reduce) {
            this.applyZoom(target)
            this.zv = 0
          } else {
            this.zv += (spring.responsive.stiffness * (target - ls) - spring.responsive.damping * this.zv) * h
            this.applyZoom(ls + this.zv * h)
          }
          busy = true
        } else if (this.zv !== 0 || ls !== target) {
          this.applyZoom(target)
          this.zv = 0
        }

        if (this.panTarget) {
          const k = spring.gentle.stiffness,
            c = spring.gentle.damping
          this.pvx += (k * (this.panTarget.x - this.cx) - c * this.pvx) * h
          this.pvy += (k * (this.panTarget.y - this.cy) - c * this.pvy) * h
          this.cx += this.pvx * h
          this.cy += this.pvy * h
          if (
            Math.hypot(this.panTarget.x - this.cx, this.panTarget.y - this.cy) * this.s < 0.3 &&
            Math.hypot(this.pvx, this.pvy) * this.s < 2
          ) {
            this.cx = this.panTarget.x
            this.cy = this.panTarget.y
            this.panTarget = null
            this.pvx = this.pvy = 0
          }
          busy = true
          continue
        }
        busy = this.axis(0, h) || busy
        busy = this.axis(1, h) || busy
      }
    }

    const view = this.flight?.to ?? this.target ?? this.viewNode()
    if (view !== this.view) {
      this.view = view
      this.hooks.path(this.model.pathTo(view), this.target !== null && this.remember)
      this.cursorItem = -1
      if (this.cursor >= 0 && this.model.NODES[this.cursor].parent !== view) {
        this.cursor = -1
        this.setHover(-1, -1)
      }
    }
    const zoomed = this.view !== 0 || this.s > this.fitS * 1.06
    if (zoomed !== this.zoomedFlag) {
      this.zoomedFlag = zoomed
      this.hooks.zoomed(zoomed)
    }
    if (
      this.mouse &&
      !this.drag &&
      !this.pinch &&
      !this.flight &&
      busy &&
      this.cursor < 0 &&
      this.cursorItem < 0
    )
      this.pointerHover(this.mouse, false)

    return this.fades(dt, now) || busy
  }

  /** One axis of free motion: momentum with friction inside bounds, a gentle spring outside them. */
  private axis(axis: 0 | 1, h: number) {
    const [lo, hi] = this.range(this.s, axis)
    let c = axis ? this.cy : this.cx,
      v = axis ? this.vy : this.vx
    const over = c < lo ? c - lo : c > hi ? c - hi : 0
    if (over !== 0) {
      if (this.reduce) {
        c = clamp(c, lo, hi)
        v = 0
      } else {
        v += (spring.gentle.stiffness * over * this.s - spring.gentle.damping * v) * h
        c -= (v * h) / this.s
        if (Math.abs(over * this.s) < 0.25 && Math.abs(v) < 4) {
          c = clamp(c, lo, hi)
          v = 0
        }
      }
    } else if (v !== 0) {
      v *= Math.exp(-PAN_FRICTION * h)
      c -= (v * h) / this.s
      if (Math.abs(v) < 3) v = 0
    }
    if (axis) {
      this.cy = c
      this.vy = v
    } else {
      this.cx = c
      this.vx = v
    }
    return over !== 0 || v !== 0
  }

  /** The deepest region, card or task that fills the view; it drives the breadcrumb and the numbers. */
  private viewNode() {
    const { top, bottom, side } = this.insets
    const w = this.W - side * 2,
      h = this.H - top - bottom
    // At the overview, even one large card must not become the selected method.
    if (this.s <= this.fitS * 1.06) return 0
    const c = this.toWorld({ x: this.W / 2, y: (top + this.H - bottom) / 2 })
    let node = 0
    for (;;) {
      const next = this.model.NODES[node].children.find((k) => {
        const n = this.model.NODES[k]
        return (
          n.kind !== 4 &&
          c.x >= n.x &&
          c.x <= n.x + n.w &&
          c.y >= n.y &&
          c.y <= n.y + n.h &&
          (n.w * this.s >= w * 0.55 || n.h * this.s >= h * 0.55)
        )
      })
      if (next === undefined) return node
      node = next
    }
  }

  private fades(dt: number, now: number) {
    let busy = false
    const k = 1 - Math.exp(-dt * (this.reduce ? 1e3 : 11))
    for (const [id, v] of this.hl) {
      const target = id === this.hoverNode ? 1 : 0,
        next = v + (target - v) * k
      if (Math.abs(target - next) < 0.004) {
        if (target) this.hl.set(id, 1)
        else this.hl.delete(id)
      } else {
        this.hl.set(id, next)
        busy = true
      }
    }
    if (this.hoverNode >= 0 && !this.hl.has(this.hoverNode)) {
      this.hl.set(this.hoverNode, this.reduce ? 1 : 0)
      busy = true
    }
    const path = this.model.pathTo(this.view)
    const nextOnPath = new Map(path.slice(1).map((child, i) => [path[i], child]))
    for (let i = 1; i < this.model.NODES.length; i++) {
      const n = this.model.NODES[i]
      if (n.kind === 4) continue
      const next = nextOnPath.get(n.parent)
      const target = next === undefined || next === i ? 1 : 0.5
      const v = this.dim[i]
      if (!this.reduce && Math.abs(v - target) > 0.003) {
        this.dim[i] = v + (target - v) * k * 0.7
        busy = true
      } else this.dim[i] = target
    }
    const spotOn = this.hoverNode >= 0 && this.model.NODES[this.hoverNode].kind === 4
    if (spotOn) {
      this.spotPerson = this.model.NODES[this.hoverNode].ref
      this.spotProject = this.model.NODES[this.hoverNode].parent
    }
    const st = spotOn ? 1 : 0
    if (Math.abs(this.spot - st) > 0.003) {
      this.spot += (st - this.spot) * k
      busy = true
    } else this.spot = st
    for (const id of [0, ...this.model.PROJECT_NODE]) {
      const target = this.stat(id).progress,
        v = this.shown[id]
      if (Math.abs(target - v) > 0.0005) {
        this.shown[id] = this.reduce ? target : v + (target - v) * (1 - Math.exp(-dt * 6))
        busy = true
      } else this.shown[id] = target
    }
    if (this.introT0 > 0 && now - this.introT0 < 2200) busy = true
    return busy || now - this.lastAnim < 700
  }
  private lastAnim = -1e9

  /* ---------- input ---------- */

  private local(e: { clientX: number; clientY: number }): Pt {
    const r = this.canvas.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }

  pointerDown(e: PointerEvent) {
    this.stopTour()
    this.hooks.interact()
    const p = this.local(e)
    this.pointers.set(e.pointerId, p)
    if (this.pointers.size === 2) {
      this.startPinch()
      return
    }
    if (this.pointers.size > 2) return
    const caught = Math.hypot(this.vx, this.vy) > 90 || !!this.panTarget
    const target = this.target
    if (this.flight?.to === 0 && !this.zoomedFlag) {
      this.introT0 = -1
      this.finishFlight()
    }
    this.halt()
    this.target = target
    this.drag = {
      id: e.pointerId,
      sx: p.x,
      sy: p.y,
      rx: this.unband(this.cx, this.range(this.s, 0), this.W),
      ry: this.unband(this.cy, this.range(this.s, 1), this.H),
      moved: false,
      caught,
      samples: [{ x: p.x, y: p.y, t: performance.now() }],
    }
    this.wake()
  }

  pointerMove(e: PointerEvent) {
    const p = this.local(e)
    if (e.pointerType === 'mouse') this.mouse = p
    if (this.pointers.has(e.pointerId)) this.pointers.set(e.pointerId, p)
    if (this.pinch) {
      this.movePinch()
      return
    }
    const d = this.drag
    if (d && d.id === e.pointerId) {
      if (!d.moved && Math.hypot(p.x - d.sx, p.y - d.sy) < 5) return
      if (!d.moved) {
        d.moved = true
        this.target = null
        this.setHover(-1, -1)
        this.stage.dataset.dragging = 'true'
      }
      this.cx = this.band(d.rx - (p.x - d.sx) / this.s, this.range(this.s, 0), this.W)
      this.cy = this.band(d.ry - (p.y - d.sy) / this.s, this.range(this.s, 1), this.H)
      const now = performance.now()
      d.samples.push({ x: p.x, y: p.y, t: now })
      while (d.samples.length > 2 && now - d.samples[0].t > 90) d.samples.shift()
      this.wake()
      return
    }
    if (!d && e.pointerType === 'mouse' && !this.flight) this.pointerHover(p)
  }

  pointerUp(e: PointerEvent, cancelled = false) {
    const p = this.local(e)
    this.pointers.delete(e.pointerId)
    if (this.pinch) {
      if (this.pointers.size < 2) this.endPinch()
      return
    }
    const d = this.drag
    if (!d || d.id !== e.pointerId) return
    this.drag = null
    delete this.stage.dataset.dragging
    if (!d.moved) {
      if (!d.caught && !cancelled) this.click(p)
    } else if (!this.reduce) {
      const a = d.samples[0],
        b = d.samples[d.samples.length - 1],
        now = performance.now()
      if (b.t > a.t && now - b.t < 70) {
        const k = 1000 / (b.t - a.t)
        this.vx = clamp((b.x - a.x) * k, -5000, 5000)
        this.vy = clamp((b.y - a.y) * k, -5000, 5000)
      }
    }
    if (e.pointerType === 'mouse' && !this.flight) this.pointerHover(p)
    this.wake()
  }

  pointerLeave() {
    this.mouse = null
    if (!this.drag && this.cursor < 0) this.setHover(-1, -1)
  }

  private startPinch() {
    this.target = null
    const [a, b] = [...this.pointers.values()]
    this.halt()
    this.drag = null
    const c = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
      w = this.toWorld(c)
    this.pinch = { d0: Math.max(10, Math.hypot(a.x - b.x, a.y - b.y)), s0: this.s, wx: w.x, wy: w.y, c }
    this.setHover(-1, -1)
  }
  private movePinch() {
    const pz = this.pinch
    if (!pz || this.pointers.size < 2) return
    const [a, b] = [...this.pointers.values()]
    const lo = Math.log(this.fitS),
      hi = Math.log(this.maxS)
    const raw = Math.log(pz.s0) + Math.log(Math.max(10, Math.hypot(a.x - b.x, a.y - b.y)) / pz.d0)
    const ls = raw > hi ? hi + rubber(raw - hi, 0.35) : raw < lo ? lo - rubber(lo - raw, 0.35) : raw
    this.s = Math.exp(ls)
    pz.c = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
    this.cx = pz.wx - (pz.c.x - this.W / 2) / this.s
    this.cy = pz.wy - (pz.c.y - this.H / 2) / this.s
    this.wake()
  }
  private endPinch() {
    const pz = this.pinch
    this.pinch = null
    if (!pz) return
    this.zt = clamp(Math.log(this.s), Math.log(this.fitS), Math.log(this.maxS))
    this.anchor = pz.c
    this.lastWheel = 0
    const rest = [...this.pointers.entries()][0]
    if (rest) {
      const [id, p] = rest
      this.drag = {
        id,
        sx: p.x,
        sy: p.y,
        rx: this.unband(this.cx, this.range(this.s, 0), this.W),
        ry: this.unband(this.cy, this.range(this.s, 1), this.H),
        moved: true,
        caught: true,
        samples: [{ x: p.x, y: p.y, t: performance.now() }],
      }
    }
    this.wake()
  }

  wheel(e: WheelEvent) {
    e.preventDefault()
    this.stopTour()
    this.hooks.interact()
    this.target = null
    if (this.introT0 > 0 && this.flight?.to === 0) {
      this.finishFlight()
      this.introT0 = -1
    }
    if (this.flight || this.panTarget) this.halt()
    const p = this.local(e)
    this.mouse = p
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? this.H : 1
    const dx = e.deltaX * unit,
      dy = e.deltaY * unit
    if (!e.ctrlKey && Math.abs(dx) > Math.abs(dy)) {
      const [lo, hi] = this.range(this.s, 0),
        out = this.cx < lo || this.cx > hi
      this.vx = 0
      this.cx += (dx / this.s) * (out ? 0.3 : 1)
      this.wake()
      return
    }
    const lo = Math.log(this.fitS),
      hi = Math.log(this.maxS)
    this.anchor = p
    this.lastWheel = performance.now()
    this.zt = clamp(this.zt - dy * (e.ctrlKey ? 0.012 : 0.0022), lo - 0.7, hi + 0.7)
    if (this.reduce) {
      this.zt = clamp(this.zt, lo, hi)
      this.applyZoom(this.zt)
    }
    this.wake()
  }

  miniPointer(e: PointerEvent) {
    if (!this.mini || !this.sized) return
    this.stopTour()
    this.hooks.interact()
    const r = this.mini.getBoundingClientRect()
    const { m, ox, oy } = this.miniFrame()
    const x = (e.clientX - r.left - ox) / m,
      y = (e.clientY - r.top - oy) / m
    this.target = null
    this.flight = null
    this.vx = this.vy = 0
    this.anchor = null
    this.zt = Math.log(this.s)
    this.zv = 0
    const { top, bottom } = this.insets
    const tx = clamp(x, ...this.range(this.s, 0)),
      ty = clamp(y - (top - bottom) / 2 / this.s, ...this.range(this.s, 1))
    if (this.reduce) {
      this.cx = tx
      this.cy = ty
    } else this.panTarget = { x: tx, y: ty }
    this.wake()
  }

  /* ---------- picking ---------- */

  /** What a click would fly into: the deepest thing you can read, or the next level inside the current view. */
  private pick(p: Pt): { node: number; item: number } {
    for (const r of this.items)
      if (p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h)
        return { node: this.model.TASK_NODE[r.task], item: r.item }
    const w = this.toWorld(p),
      s = this.s
    const inside = (n: MapNode) => w.x >= n.x && w.x <= n.x + n.w && w.y >= n.y && w.y <= n.y + n.h
    // Each overview tile leads one level deeper, even over a visible document preview.
    const { NODES } = this.model
    const path = this.model.pathTo(this.view)
    let node = NODES[0]
    for (let i = 1; node.kind !== 2; i++) {
      const child = node.children.find((id) => inside(NODES[id]))
      if (child === undefined) return { node: node.id || -1, item: -1 }
      if (path[i] !== child) return { node: child, item: -1 }
      node = NODES[child]
    }
    for (const k of node.children) {
      const n = this.model.NODES[k]
      if (n.kind === 4) {
        const r = n.w / 2
        if (n.w * s >= 18 && Math.hypot(w.x - (n.x + r), w.y - (n.y + r)) <= r) return { node: k, item: -1 }
      } else if (inside(n)) return { node: k, item: -1 }
    }
    return { node: node.id, item: -1 }
  }

  private pointerHover(p: Pt, moved = true) {
    const { node, item } = this.pick(p)
    // With reduced motion the camera can reach the target before the next
    // frame updates this.view. Don't leave a hover card over the new focus.
    const shown = item < 0 && this.model.pathTo(this.focus).includes(node) ? -1 : node
    if (moved) {
      this.cursor = -1
      this.cursorItem = -1
    }
    this.setHover(shown, item)
    this.stage.dataset.clickable = String(
      item >= 0 ||
        (node >= 0 && (node !== this.view || this.model.NODES[node].kind === 3)) ||
        (node < 0 && this.view > 0),
    )
  }

  private setHover(node: number, item: number) {
    if (node === this.hoverNode && item === this.hoverItem) return
    const wasOn = this.hoverNode >= 0
    this.hoverNode = node
    this.hoverItem = item
    const panelNode = item >= 0 ? -1 : node
    if (panelNode >= 0 && !wasOn) this.panelOn = false
    this.hooks.hover(panelNode)
    this.wake()
  }

  private click(p: Pt) {
    const { node, item } = this.pick(p)
    if (item >= 0) {
      this.hooks.read(this.model.NODES[node].ref, item)
      return
    }
    if (node < 0) {
      if (this.view > 0) this.flyTo(this.model.NODES[this.view].parent)
      return
    }
    this.activate(node)
  }

  private activate(node: number) {
    const n = this.model.NODES[node]
    if (n.kind === 4) {
      const project = this.model.PROJECTS[this.model.NODES[n.parent].ref]
      const mine = project.tasks.filter((t) => this.model.TASKS[t].assignee === n.ref)
      const order: Status[] = ['review', 'todo', 'done']
      mine.sort((a, b) => order.indexOf(this.model.status(a)) - order.indexOf(this.model.status(b)))
      this.flyTo(mine.length ? this.model.TASK_NODE[mine[0]] : n.parent)
      return
    }
    if (node !== this.view) this.flyTo(node)
    else if (n.kind === 3) this.hooks.read(n.ref)
  }

  /* ---------- keyboard ---------- */

  moveCursor(dx: number, dy: number) {
    this.stopTour()
    this.hooks.interact()
    const view = this.model.NODES[this.view]
    if (view.kind === 3) {
      const t = this.model.TASKS[view.ref],
        n = t.checklist.length
      if (!n) {
        this.hooks.announce('Documento sem trechos. Pressione Enter para abrir.')
        return
      }
      this.cursorItem = this.cursorItem < 0 ? 0 : clamp(this.cursorItem + (dy || dx), 0, n - 1)
      this.cursor = -1
      this.setHover(this.view, this.cursorItem)
      this.hooks.announce(`${t.checklist[this.cursorItem]}. Enter para abrir a seção.`)
      return
    }
    const kids = view.children
    if (!kids.length) return
    let next = kids[0]
    if (this.cursor >= 0 && kids.includes(this.cursor)) {
      const a = this.model.NODES[this.cursor],
        ax = a.x + a.w / 2,
        ay = a.y + a.h / 2
      let best = Infinity
      next = this.cursor
      for (const k of kids) {
        if (k === this.cursor) continue
        const b = this.model.NODES[k],
          ddx = b.x + b.w / 2 - ax,
          ddy = b.y + b.h / 2 - ay
        const along = ddx * dx + ddy * dy,
          across = Math.abs(ddx * dy) + Math.abs(ddy * dx)
        if (along <= 1) continue
        const score = along + across * 2.5
        if (score < best) {
          best = score
          next = k
        }
      }
    }
    this.cursor = next
    this.setHover(next, -1)
    this.hooks.announce(this.describeNode(next) + ' Enter para aproximar.')
  }

  activateCursor() {
    this.stopTour()
    this.hooks.interact()
    if (this.model.NODES[this.view].kind === 3) {
      const item = this.cursorItem
      // The drawer keeps this engine alive. Consume the selection just as we
      // do for a node, so Escape goes up one level when reading ends.
      this.cursorItem = -1
      this.setHover(-1, -1)
      this.hooks.read(this.model.NODES[this.view].ref, item >= 0 ? item : undefined)
      return
    }
    if (this.cursor >= 0) {
      const c = this.cursor
      this.cursor = -1
      this.activate(c)
      return
    }
    this.moveCursor(1, 0)
  }

  describeNode(id: number) {
    const n = this.model.NODES[id],
      st = this.stat(id)
    const issues = `${st.issues} ${st.issues === 1 ? 'aviso' : 'avisos'}`
    if (n.kind === 3) {
      const t = this.model.TASKS[n.ref]
      return `${t.doc.id}, ${t.title}, ${t.doc.status || 'Sem status'}, ${st.passages} ${st.passages === 1 ? 'trecho' : 'trechos'} e ${issues}.`
    }
    if (n.frame || n.kind === 0) {
      const contents = this.model.methodology
        ? `${st.projects} ${st.projects === 1 ? 'metodologia' : 'metodologias'}`
        : this.model.childSummary(id)
      return `${n.label} ${n.name}, ${contents}, ${st.approved} de ${st.total} documentos aprovados, ${issues}.`
    }
    const status = n.kind === 2 ? (this.model.PROJECTS[n.ref].primary.status || 'Sem status') + ', ' : ''
    return `${n.name}, ${status}${st.approved} de ${st.total} documentos aprovados, ${issues}.`
  }

  /* ---------- tour ---------- */

  toggleTour() {
    if (this.touring) this.stopTour()
    else this.startTour()
  }
  private startTour() {
    this.touring = true
    this.tourStep = 0
    this.hooks.tour(true)
    this.hooks.interact()
    this.cursor = -1
    this.cursorItem = -1
    this.nextStop()
  }
  private nextStop() {
    if (!this.touring) return
    if (this.tourStep >= this.stops.length) {
      this.stopTour()
      return
    }
    const id = this.stops[this.tourStep++]
    this.flyTo(id, () => {
      if (this.touring)
        this.tourTimer = window.setTimeout(
          () => this.nextStop(),
          this.tourStep >= this.stops.length ? 0 : this.reduce ? 2400 : 1500,
        )
    })
  }
  stopTour() {
    if (!this.touring) return
    this.touring = false
    clearTimeout(this.tourTimer)
    this.hooks.tour(false)
  }

  /* ---------- text ---------- */

  private setFont(size: number, weight: number, display = false) {
    const f = `${weight} ${size.toFixed(2)}px ${display ? this.pal.display : this.pal.body}`
    if (f === this.font) return
    this.font = f
    this.ctx.font = f
    if (this.hasSpacing)
      (this.ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing =
        `${((display ? -0.035 : -0.015) * size).toFixed(3)}px`
  }
  private width(text: string, size: number, weight: number, display = false) {
    const key = `${weight}${display ? 'd' : 'b'}${text}`
    let w = this.widths.get(key)
    if (w === undefined) {
      this.setFont(100, weight, display)
      w = this.ctx.measureText(text).width
      this.widths.set(key, w)
    }
    return (w * size) / 100
  }
  private fit(text: string, size: number, weight: number, maxW: number, display = false) {
    if (maxW <= 0) return ''
    if (this.width(text, size, weight, display) <= maxW) return text
    const key = `${weight}${display ? 'd' : 'b'}${text}`
    let pre = this.prefixes.get(key)
    if (!pre) {
      this.setFont(100, weight, display)
      pre = [...text].map((_, i) => this.ctx.measureText(text.slice(0, i + 1)).width)
      this.prefixes.set(key, pre)
    }
    const room = ((maxW - this.width('…', size, weight, display)) * 100) / size
    let lo = 0,
      hi = pre.length
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1
      if (pre[mid - 1] <= room) lo = mid
      else hi = mid - 1
    }
    return lo ? text.slice(0, lo).trimEnd() + '…' : ''
  }
  private wrap(text: string, size: number, weight: number, maxW: number, maxLines: number, display = false) {
    const words = text.split(' '),
      lines: string[] = []
    let line = ''
    for (let i = 0; i < words.length; i++) {
      const test = line ? `${line} ${words[i]}` : words[i]
      if (!line || this.width(test, size, weight, display) <= maxW) {
        line = test
        continue
      }
      if (lines.length === maxLines - 1) {
        lines.push(this.fit(`${line} ${words.slice(i).join(' ')}`, size, weight, maxW, display))
        return lines
      }
      lines.push(line)
      line = words[i]
    }
    if (line) lines.push(this.fit(line, size, weight, maxW, display))
    return lines
  }
  /** Draws one line; y is the top of a line box 1.3 times the size tall. */
  private text(
    str: string,
    x: number,
    y: number,
    size: number,
    weight: number,
    color: string,
    align: CanvasTextAlign = 'left',
    display = false,
  ) {
    if (!str) return
    this.setFont(size, weight, display)
    const c = this.ctx
    c.fillStyle = color
    c.textAlign = align
    c.fillText(str, x, y + size * 0.65 + size * 0.36)
  }

  /* ---------- drawing ---------- */

  private rr(x: number, y: number, w: number, h: number, r: number) {
    const c = this.ctx
    r = Math.max(0, Math.min(r, w / 2, h / 2))
    c.beginPath()
    if (c.roundRect) c.roundRect(x, y, w, h, r)
    else {
      c.moveTo(x + r, y)
      c.arcTo(x + w, y, x + w, y + h, r)
      c.arcTo(x + w, y + h, x, y + h, r)
      c.arcTo(x, y + h, x, y, r)
      c.arcTo(x, y, x + w, y, r)
      c.closePath()
    }
  }
  private circle(x: number, y: number, r: number) {
    const c = this.ctx
    c.beginPath()
    c.arc(x, y, Math.max(0, r), 0, Math.PI * 2)
  }

  private glyph(task: Task, x: number, y: number, d: number, alpha: number) {
    const c = this.ctx,
      r = d / 2,
      lw = Math.max(1, d * 0.12),
      ink = this.pal.statuses[task.doc.statusTone].ink
    c.globalAlpha = alpha
    if (task.base === 'done') {
      this.circle(x, y, r)
      c.fillStyle = ink
      c.fill()
      c.strokeStyle = this.pal.surface
      c.lineWidth = lw * 1.15
      c.lineCap = 'round'
      c.lineJoin = 'round'
      c.beginPath()
      c.moveTo(x - r * 0.4, y + r * 0.02)
      c.lineTo(x - r * 0.1, y + r * 0.32)
      c.lineTo(x + r * 0.42, y - r * 0.28)
      c.stroke()
      return
    }
    this.circle(x, y, r - lw / 2)
    c.strokeStyle = ink
    c.lineWidth = lw
    c.stroke()
    if (task.base === 'todo') return
    c.beginPath()
    c.moveTo(x, y)
    c.arc(x, y, r * 0.5, -Math.PI / 2, Math.PI)
    c.closePath()
    c.fillStyle = ink
    c.fill()
  }

  private avatar(person: number, x: number, y: number, d: number, alpha: number, ring = 0) {
    const c = this.ctx,
      r = d / 2,
      p = this.pal
    c.globalAlpha = alpha
    if (ring > 0) {
      this.circle(x + r, y + r, r + ring)
      c.fillStyle = p.surface
      c.fill()
    }
    this.circle(x + r, y + r, r)
    const type = this.model.PEOPLE[person]
    c.fillStyle = type.tone ? p.statuses[type.tone].ink : (type.color ?? p.kinds.get(type.name) ?? p.accent)
    c.fill()
    if (d >= 16) this.text(type.initials, x + r, y + r - d * 0.4 * 0.65, d * 0.4, 600, p.surface, 'center')
  }

  private intro(delay: number, now: number) {
    if (this.introT0 < 0) return 1
    return easeOut((now - this.introT0 - delay) / 520)
  }

  private draw(now: number) {
    const { ctx: c, W, H, dpr, s } = this
    if (!this.sized) return
    c.setTransform(dpr, 0, 0, dpr, 0, 0)
    c.clearRect(0, 0, W, H)
    this.items = []
    const ox = W / 2 - this.cx * s,
      oy = H / 2 - this.cy * s
    this.grid(ox, oy)
    c.textBaseline = 'alphabetic'
    this.drawBranch(0, this.intro(0, now), ox, oy, now)
    c.globalAlpha = 1
    this.drawMini()
    this.placePanel()
    if (this.readout) {
      const z = s / this.fitS,
        t = `${z < 9.95 ? z.toFixed(1) : Math.round(z)}×`
      if (t !== this.readText) {
        this.readText = t
        this.readout.textContent = t
      }
    }
  }

  private drawBranch(id: number, alpha: number, ox: number, oy: number, now: number) {
    const n = this.model.NODES[id]
    if (n.kind === 2) {
      const k = this.intro(Math.min(12, n.ref) * 45, now)
      if (k > 0) this.drawCard(n, alpha * k, ox, oy + (1 - k) * 18, now)
      return
    }
    const { x, y, w, h } = this.screenRect(n)
    if (x > this.W || y > this.H || x + w < 0 || y + h < 0) return
    const opacity = alpha * this.dim[id]
    if (n.frame) this.drawGroup(n, opacity, x, y, w, h)
    for (const child of n.children) this.drawBranch(child, opacity, ox, oy, now)
  }

  private drawGroup(n: MapNode, alpha: number, x: number, y: number, w: number, h: number) {
    const { ctx: c, s, pal } = this
    const section = n.frame === 'section'
    const header = (section ? GROUP.sectionHeader : GROUP.panelHeader) * s
    const hover = this.hl.get(n.id) ?? 0
    if (!section || hover > 0) {
      this.rr(x, y, w, h, clamp(12 * s, 6, 20))
      if (!section) {
        c.globalAlpha = alpha
        c.fillStyle = pal.muted
        c.fill()
        c.lineWidth = 1
        c.strokeStyle = pal.border
        c.stroke()
      }
      if (hover > 0) {
        c.globalAlpha = alpha * hover
        c.lineWidth = 1.5
        c.strokeStyle = pal.accent
        c.stroke()
      }
    }
    if (header < 10 || y + header < 0) return
    const pad = section ? 4 * s : Math.max(6, GROUP.pad * s)
    const inner = w - 2 * pad
    const size = Math.min(header * 0.63, section ? clamp(36 * s, 22, 36) : clamp(26 * s, 18, 30))
    const metaSize = clamp(14 * s, 10.5, 15)
    const stats = this.stat(n.id)
    const countText = this.model.childSummary(n.id)
    const documents = stats.total + (stats.total === 1 ? ' documento' : ' documentos')
    const details = countText === documents ? documents : countText + ' · ' + documents
    const stacked = !section && header >= size * 1.3 + metaSize * 1.3 + 10
    const meta = stacked && this.width(details, metaSize, 450) <= inner ? details : countText
    const metaWidth = this.width(meta, metaSize, 450)
    const gap = inner < 150 ? 6 : 12
    const inline = !stacked && this.width(n.name, size, 400, true) + metaWidth + gap <= inner
    const title = this.fit(n.name, size, 400, inner, true)
    const top = y + (header - size * 1.3 - (stacked ? metaSize * 1.3 + 2 : 0)) / 2
    // The breadcrumb takes over when a section heading scrolls behind the toolbar.
    c.globalAlpha = section ? alpha * smooth(30, this.insets.top, y) : alpha
    this.text(title, x + pad, top, size, 400, pal.fg, 'left', true)
    if (stacked) {
      this.text(
        this.fit(meta, metaSize, 450, inner),
        x + pad,
        top + size * 1.3 + 2,
        metaSize,
        450,
        pal.secondary,
      )
    } else if (inline) {
      const left = x + pad + this.width(title, size, 400, true) + gap
      this.text(meta, left, top + (size - metaSize) * 0.87, metaSize, 450, pal.secondary)
    }
  }

  /** A world-anchored dot grid that refines as you zoom, so depth reads even between regions. */
  private grid(ox: number, oy: number) {
    const c = this.ctx
    c.fillStyle = this.pal.strong
    for (const unit of [8, 32, 128, 512]) {
      const sp = unit * this.s
      if (sp < 14 || sp > 420) continue
      const a = smooth(14, 30, sp) * (1 - smooth(140, 420, sp)) * 0.55
      if (a < 0.01) continue
      c.globalAlpha = a
      c.beginPath()
      const x0 = ((ox % sp) + sp) % sp,
        y0 = ((oy % sp) + sp) % sp
      for (let x = x0; x < this.W; x += sp)
        for (let y = y0; y < this.H; y += sp) c.rect(x - 0.75, y - 0.75, 1.5, 1.5)
      c.fill()
    }
  }

  /** At overview scale the unit of reading is a methodology, not the stack of pages inside it. */
  private drawOverview(n: MapNode, alpha: number, x: number, y: number, w: number, h: number) {
    const { ctx: c, pal } = this
    const project = this.model.PROJECTS[n.ref]
    const doc = project.primary
    const tone = pal.statuses[doc.statusTone]
    const a = alpha * smooth(30, 65, w)
    if (a < 0.01) return
    const pad = clamp(w * 0.067, 6, 23)
    const inner = w - 2 * pad
    const left = x + pad
    const top = y + pad * 0.85
    const label = clamp(w * 0.052, 10, 13)
    const compact = w < 138
    const overline = (n.reference ? '↗ ' : '') + doc.id
    const version = 'v' + doc.version
    const status = doc.status || 'Sem status'
    const glyph = clamp(label - 1, 8, 12)
    const task = this.model.TASKS[project.tasks[0]]
    c.globalAlpha = a
    this.text(this.fit(overline, label, 500, inner - 23), left, top, label, 500, pal.secondary)
    if (compact) {
      this.glyph(task, left + inner - glyph / 2, top + label * 0.65, glyph, a)
    } else {
      this.text(version, left + inner, top, label, 400, pal.secondary, 'right')
    }

    const titleTop = top + label * 1.35 + clamp(w * 0.026, 3, 10)
    const display = w >= 155
    const size = display ? clamp(w * 0.091, 17, 24) : clamp(w * 0.1, 10.5, 14)
    const weight = display ? 400 : 500
    const footer = y + h - pad * 0.86 - (compact ? 0 : label * 1.3)
    const leading = size * 1.16
    const limit = Math.min(3, Math.floor((footer - titleTop - 2) / leading))
    if (limit > 0) {
      const lines = this.wrap(doc.title, size, weight, inner, limit, display)
      lines.forEach((line, i) =>
        this.text(
          this.fit(line, size, weight, inner, display),
          left,
          titleTop + i * leading,
          size,
          weight,
          pal.fg,
          'left',
          display,
        ),
      )

      const copyTop = titleTop + lines.length * leading + clamp(w * 0.032, 6, 12)
      const copy = clamp(w * 0.057, 12, 15)
      const rows = Math.min(4, Math.floor((footer - copyTop - 7) / (copy * 1.35)))
      if (!compact && rows >= 2) {
        const excerpt = project.brief.replace(/\s+/g, ' ').trim().slice(0, 320)
        this.wrap(excerpt, copy, 400, inner, rows).forEach((line, i) =>
          this.text(
            this.fit(line, copy, 400, inner),
            left,
            copyTop + i * copy * 1.35,
            copy,
            400,
            pal.secondary,
          ),
        )
      }
    }
    if (compact) return
    const layers = project.people
    const showTypes = layers.length > 1 || !!this.model.PEOPLE[layers[0]]?.tone
    const icons = showTypes ? Math.min(layers.length, 3) : 0
    const reserved = icons ? icons * (glyph + 3) + 10 : 0
    this.glyph(task, left + glyph / 2, footer + label * 0.65, glyph, a)
    this.text(
      this.fit(status, label, 400, inner - glyph - 6 - reserved),
      left + glyph + 6,
      footer,
      label,
      400,
      tone.ink,
    )
    for (let i = 0; i < icons; i++)
      this.avatar(layers[i], left + inner - (icons - i) * (glyph + 3), footer, glyph + 2, a)
    if (!icons && task.issues.length) {
      this.circle(left + inner - 4, footer + label * 0.65, 3)
      c.fillStyle = pal.warning
      c.fill()
    }
  }

  private drawCard(n: MapNode, alpha: number, ox: number, oy: number, now: number) {
    const { ctx: c, s, pal, W, H } = this
    const x = n.x * s + ox,
      y = n.y * s + oy,
      w = n.w * s,
      h = n.h * s
    if (x > W || y > H || x + w < 0 || y + h < 0 || w < 2) return
    const opacity = alpha * this.dim[n.id],
      hv = this.hl.get(n.id) ?? 0,
      project = this.model.PROJECTS[n.ref],
      tone = pal.statuses[project.primary.statusTone]
    c.globalAlpha = opacity
    this.rr(x, y, w, h, clamp(8 * s, 5, 14))
    c.fillStyle = tone.card
    c.fill()
    c.globalAlpha = opacity * lerp(0.4, 1, hv)
    c.lineWidth = 1
    c.strokeStyle = tone.edge
    c.stroke()

    // Fade between layouts at a useful reading size rather than magnifying the overview.
    const level = this.model.NODES[this.view]
    const focused = level.id === n.id || level.parent === n.id
    const expanded = focused
      ? 1
      : smooth(246, 302, w) * (project.tasks.length > 1 ? 1 : smooth(1.07, 1.26, s / this.fitS))
    if (expanded < 1) this.drawOverview(n, opacity * (1 - expanded), x, y, w, h)
    if (expanded <= 0) return
    const a = opacity * expanded
    const pad = Math.max(6, CARD.pad * s),
      inner = w - pad * 2
    // At phone widths the title uses the tile area, then makes room for
    // the documents as the camera moves in.
    const compact = 1 - smooth(142, 163, w)
    const bar = lerp(Math.max(34, CARD.bar * s), h * 0.79, compact)
    const ta = smooth(36, 68, w)
    const mNat = 9.5 * s,
      ma = ta * smooth(9.65, 10.6, mNat),
      mSize = clamp(mNat, 11, 13)
    const pct = Math.round(this.shown[n.id] * 100)
    const size = clamp(17 * s, 14, 32)
    const titleTop = clamp(7 * s, 4, 28)
    const leading = size * 1.2
    let metaTop = 31 * s
    if (ta > 0.01) {
      c.globalAlpha = a * ta
      const available =
        inner - (ma > 0.01 && project.tasks.length > 1 ? this.width(`${pct}%`, mSize, 500) + 10 : 0)
      const maxLines = clamp(Math.floor((bar - titleTop - 1) / leading), 1, compact > 0 ? 4 : 2)
      const weight = 400
      const title = this.wrap(project.name, size, weight, available, maxLines, true)
      title.forEach((line, i) =>
        this.text(
          this.fit(line, size, weight, available, true),
          x + pad,
          y + titleTop + leading * i,
          size,
          weight,
          pal.fg,
          'left',
          true,
        ),
      )
      metaTop = Math.max(metaTop, titleTop + title.length * leading + 3)
    }
    if (ma > 0.01 && project.tasks.length > 1) {
      const stats = this.stat(n.id)
      const approved = `Documentos aprovados · ${stats.approved} de ${stats.total}`
      const note = stats.issues ? ` · ${stats.issues} ${stats.issues === 1 ? 'aviso' : 'avisos'}` : ''
      c.globalAlpha = a * ma
      this.text(
        `${pct}%`,
        x + w - pad,
        y + titleTop + (size - mSize) * 1.01,
        mSize,
        500,
        pal.secondary,
        'right',
      )
      c.globalAlpha = a * ma * smooth(0, 5, bar - metaTop - mSize * 1.3)
      this.text(this.fit(approved + note, mSize, 400, inner), x + pad, y + metaTop, mSize, 400, pal.secondary)
    }
    const by = y + bar,
      bh = clamp(3 * s, 1.5, 6)
    c.globalAlpha = project.tasks.length > 1 ? a * (1 - smooth(3.5, 5, s)) : 0
    this.rr(x + pad, by, inner, bh, bh / 2)
    c.fillStyle = pal.subtle
    c.fill()
    if (this.shown[n.id] > 0) {
      this.rr(x + pad, by, inner * this.shown[n.id], bh, bh / 2)
      c.fillStyle = tone.ink
      c.fill()
    }

    const cardIndex = Math.min(12, n.ref)
    const tiles = smooth(163, 177, w)
    let tileIndex = 0
    for (const k of n.children) {
      const child = this.model.NODES[k]
      if (child.kind !== 3) continue
      const ik = this.intro(180 + cardIndex * 45 + tileIndex++ * 16, now)
      if (ik > 0 && tiles > 0) this.drawTile(child, a * tiles * ik, ox, oy, ik)
    }
    // Align statuses across cards even when a title wraps onto two lines.
    const footer = this.model.methodology ? smooth(150, 178, w) : smooth(104, 128, w)
    const room = inner - project.people.length * CARD.step * s - 8
    const label = footer > 0.01 ? this.fit(project.primary.status || 'Sem status', mSize, 500, room) : ''
    if (label) {
      c.globalAlpha = a * footer
      const top = y + (CARD.people + CARD.avatar / 2) * s - mSize * 0.65
      this.text(label, x + w - pad, top, mSize, 500, tone.ink, 'right')
    }
    const reserved = label ? this.width(label, mSize, 500) + 10 : 0
    this.drawPeople(n, project.people, a, x, y, w - reserved)
  }

  private drawPeople(n: MapNode, people: number[], a: number, x: number, y: number, w: number) {
    const { s, pal } = this
    if (CARD.avatar * s < 3 || y + CARD.people * s > this.H || y + (CARD.people + CARD.avatar) * s < 0) return
    const persons = n.children.map((id) => this.model.NODES[id]).filter((node) => node.kind === 4)
    const d = persons[0].w * s
    if (d < 3) return
    const top = y + (persons[0].y - n.y) * s,
      ring = clamp(d * 0.09, 0.6, 2.5)
    for (let j = people.length - 1; j >= 0; j--) {
      const px = x + (persons[j].x - n.x) * s,
        hv = this.hl.get(persons[j].id) ?? 0
      this.avatar(people[j], px, top, d, a, ring)
      if (hv > 0) {
        const c = this.ctx
        c.globalAlpha = a * hv
        this.circle(px + d / 2, top + d / 2, d / 2 + ring * 0.5)
        c.lineWidth = Math.max(1, ring)
        c.strokeStyle = pal.fg
        c.stroke()
      }
    }
    const nat = 9 * s,
      // Keep the overview clean even on a tall display. The type names
      // fade in with the first zoom instead of resting at low contrast.
      na = smooth(9.1, 10.4, nat) * smooth(1.01, 1.13, s / this.fitS)
    if (na < 0.01) return
    const size = clamp(nat, 11, 13),
      tx = x + (persons.at(-1)!.x - n.x + 6) * s + d

    this.ctx.globalAlpha = a * na
    this.text(
      this.fit(
        people.map((i) => this.model.PEOPLE[i].name).join(' · '),
        size,
        400,
        x + w - CARD.pad * s - tx,
      ),
      tx,
      top + (d - size * 1.3) / 2,
      size,
      400,
      pal.secondary,
    )
  }

  private drawTile(n: MapNode, alpha: number, ox: number, oy: number, ik: number) {
    const { ctx: c, s, pal, W, H } = this
    const task = n.ref,
      t = this.model.TASKS[task],
      tone = pal.statuses[t.doc.statusTone]
    let x = n.x * s + ox,
      y = n.y * s + oy,
      w = n.w * s,
      h = n.h * s
    if (x > W || y > H || x + w < 0 || y + h < 0 || w < 1) return
    if (ik < 1) {
      const sc = 0.55 + 0.45 * ik
      x += (w * (1 - sc)) / 2
      y += (h * (1 - sc)) / 2
      w *= sc
      h *= sc
    }
    const spot =
      this.spot > 0 && n.parent === this.spotProject && t.assignee !== this.spotPerson
        ? 1 - 0.7 * this.spot
        : 1
    const a = alpha * this.dim[n.id] * spot,
      hv = this.hl.get(n.id) ?? 0
    // Use mutually exclusive text layouts. A free zoom gesture can stop at
    // any intermediate size, including between the method and document fits.
    const med = Number(w >= 102 && s >= this.fitS * 1.18)
    const summary = !med && w >= 46
    const r = clamp(4 * s, 1.5, 20)
    this.rr(x, y, w, h, r)
    c.globalAlpha = a
    c.fillStyle = tone.tile
    c.fill()
    c.globalAlpha = a * (t.base === 'done' ? hv : lerp(0.24, 1, hv))
    c.lineWidth = 1
    c.strokeStyle = tone.edge
    c.stroke()
    if (t.issues.length && w > 18 && w < 300) {
      c.globalAlpha = a * smooth(1.03, 1.15, s / this.fitS)
      this.circle(x + w - 6, y + 6, 2.3)
      c.fillStyle = pal.warning
      c.fill()
    }
    if (summary) {
      const project = this.model.PROJECTS[t.project]
      const first = project.tasks[0] === task
      const preview = w >= 104 && first ? project.brief.trim() : ''
      const label = preview || (w >= 135 && !first ? t.doc.kind + ' · ' + t.title : t.doc.kind)
      const weight = preview ? 400 : 500
      const pad = clamp(w * 0.06, 6, 14)
      const size = clamp(w * 0.066, 11, 14)
      const leading = size * 1.32
      const inner = w - 2 * pad
      const max = clamp(Math.floor((h - 2 * pad) / leading), 1, 5)
      if (!preview && this.width(t.doc.kind, size, weight) > inner) {
        const diameter = Math.min(19, h - 6)
        this.avatar(t.assignee, x + (w - diameter) / 2, y + (h - diameter) / 2, diameter, a)
        return
      }
      const lines = this.wrap(label, size, weight, inner, max)
      const top = y + (h - lines.length * leading) / 2
      c.globalAlpha = a
      lines.forEach((line, index) =>
        this.text(
          this.fit(line, size, weight, inner),
          x + pad,
          top + leading * index,
          size,
          weight,
          pal.secondary,
        ),
      )
    }
    if (med < 0.01) return

    // One document can fill most of its parent. Keep the method's preview
    // visible at that scale and reveal the section targets on the next zoom.
    const det = Number(
      w >=
        Math.max(
          n.w * this.fitFor(this.model.NODES[n.parent]) * 1.1,
          clamp(n.w * this.fitFor(n) * 0.95, 252, 420),
        ),
    )
    const P = lerp(clamp(w * 0.06, 6, 22), clamp(w * 0.045, 14, 32), det)
    const size = lerp(clamp(5 * s, 11, 14), clamp(w * 0.042, 18, 36), det),
      lh = size * 1.28
    const g = clamp(size * 0.92, 10, 14)
    const indent = (g + 6) * (1 - det)
    const titleTop = y + P + 26 * det
    const footD = clamp(size * 1.35, 14, 20),
      footTop = y + h - P - footD
    const maxLines = det ? (w < 330 ? 1 : 2) : clamp(Math.floor((footTop - 3 - titleTop) / lh), 1, 2)
    const detailOn = det > 0.01
    if (detailOn) {
      c.save()
      this.rr(x, y, w, h, r)
      c.clip()
    }

    if (det < 0.99) this.glyph(t, x + P + g / 2, titleTop + lh / 2, g, a * med * (1 - det))
    c.globalAlpha = a * med
    const single = this.model.PROJECTS[t.project].tasks.length === 1
    const label =
      w < 119
        ? t.doc.id
        : detailOn
          ? t.title
          : single
            ? t.doc.kind + ' · v' + t.doc.version
            : t.doc.id + ' · ' + t.title
    const width = w - P * 2 - indent
    const weight = detailOn ? 400 : 500
    const lines = this.wrap(label, size, weight, width, maxLines, detailOn)
    lines.forEach((line, i) => {
      c.globalAlpha = a * med
      this.text(
        this.fit(line, size, weight, width, detailOn),
        x + P + indent,
        titleTop + i * lh,
        size,
        weight,
        pal.fg,
        'left',
        detailOn,
      )
    })

    if (!det && w >= 154) {
      const project = this.model.PROJECTS[t.project]
      const first = project.tasks[0] === task
      const excerpt = (first ? project.brief : t.passages[0]?.text)?.replace(/\s+/g, ' ').trim()
      const top = titleTop + lines.length * lh + 9
      const font = clamp(w * 0.043, 12, 18)
      const gap = font * 1.42
      const max = Math.min(5, Math.floor((footTop - top - 8) / gap))
      if (excerpt && max > 0) {
        const inner = w - P * 2
        this.wrap(excerpt.slice(0, 320), font, 400, inner, max).forEach((line, i) =>
          this.text(this.fit(line, font, 400, inner), x + P, top + i * gap, font, 400, pal.accent),
        )
      }
    }
    const foot = med * (1 - det) * smooth(52, 70, h)
    if (foot > 0.01) {
      this.avatar(t.assignee, x + P, footTop, footD, a * foot)
      const fs = clamp(size * 0.88, 11, 12.5)
      c.globalAlpha = a * foot
      if (w >= 186) {
        const label = this.fit(t.doc.status || 'Sem status', fs, 400, w - P * 2 - footD - 90)
        this.text(label, x + P + footD + 7, footTop + (footD - fs * 1.3) / 2, fs, 400, tone.ink)
      }
      this.text(
        `${t.checklist.length} ${t.checklist.length === 1 ? 'trecho' : 'trechos'}`,
        x + w - P,
        footTop + (footD - fs * 1.3) / 2,
        fs,
        400,
        pal.secondary,
        'right',
      )
    }
    if (detailOn) this.drawDetail(task, x, y, w, h, P, titleTop + lines.length * lh, a * det)
    if (detailOn) c.restore()
  }

  /** Passage targets always open the reader at the underlying source. */
  private drawDetail(
    task: number,
    x: number,
    y: number,
    w: number,
    h: number,
    P: number,
    below: number,
    a: number,
  ) {
    const { ctx: c, pal } = this
    const t = this.model.TASKS[task],
      inner = w - P * 2,
      left = x + P
    const bottom = y + h - P * 0.7
    const fits = (b: number) => Number(b <= bottom)
    this.glyph(t, left + 7, y + P + 8, 14, a)
    c.globalAlpha = a
    const status = t.doc.status || 'Sem status'
    const reference = `${t.doc.id} · v${t.doc.version}`
    const statusWidth = inner - this.width(reference, 13, 400) - 32
    this.text(this.fit(status, 13, 500, statusWidth), left + 22, y + P, 13, 500, pal.fg)
    this.text(reference, x + w - P, y + P, 13, 400, pal.secondary, 'right')

    let yy = below + 10
    const n = t.checklist.length
    let rowH = clamp((bottom - yy - 45) / Math.max(1, n), 23, 32)
    const spare = bottom - yy - n * rowH - 42
    if (spare > 42 && this.model.PROJECTS[t.project].tasks.length > 1) {
      const d = 30
      this.avatar(t.assignee, left, yy, d, a)
      c.globalAlpha = a
      this.text(
        this.fit(t.doc.kind + ' · ' + this.model.PROJECTS[t.project].name, 14, 500, inner - d - 10),
        left + d + 10,
        yy + 6,
        14,
        500,
        pal.secondary,
      )
      yy += 44
    }
    const issue = t.issues[0]
    if (issue && (bottom - yy - rowH * n > 92 || !n)) {
      const message = issue.type + ' · ' + issue.title
      c.globalAlpha = a * fits(yy + 32)
      this.text(this.fit(message, 14, 500, inner), left, yy, 14, 500, pal.warning)
      yy += 28
    }
    const previewRoom = (bottom - yy - 54) / Math.max(1, n)
    const preview = previewRoom >= 49
    if (preview) rowH = Math.min(82, previewRoom)
    // Keep the keyboard selection in view when a narrow tile only fits a
    // subset of the section rows.
    const capacity = Math.max(1, Math.floor((bottom - yy - 36 + 5) / rowH))
    const firstRow =
      this.view === this.model.TASK_NODE[task] ? Math.max(0, this.cursorItem + 1 - capacity) : 0
    c.globalAlpha = a * fits(yy + 32)
    c.fillStyle = pal.border
    c.fillRect(left, yy, inner, 1)
    this.text(n ? `Trechos · ${n}` : 'Sem trechos disponíveis', left, yy + 10, 13, 500, pal.fg)
    if (n) this.text('Abrir seção', x + w - P, yy + 10, 12, 400, pal.secondary, 'right')
    yy += 36
    t.checklist.forEach((label, i) => {
      if (i < firstRow) return
      const ia = a * fits(yy + rowH - 5)
      if (ia < 0.01) return
      const row = { task, item: i, x: left - 8, y: yy, w: inner + 16, h: rowH }
      const hot =
        (this.hoverItem === i && this.hoverNode === this.model.TASK_NODE[task]) ||
        (this.cursorItem === i && this.view === this.model.TASK_NODE[task])
      c.globalAlpha = ia
      if (hot) {
        this.rr(row.x, row.y, row.w, row.h, 7)
        c.fillStyle = pal.strong
        c.fill()
      }
      const top = yy + (preview ? 5 : rowH / 2 - 9)
      this.text(String(i + 1).padStart(2, '0'), left, top, 13, 400, pal.secondary)
      this.text(this.fit(label, 14, 400, inner - 55), left + 28, top, 14, 400, pal.fg)
      this.text('↗', left + inner, top, 13, 400, pal.secondary, 'right')
      if (preview) {
        const passage = t.passages[i]
        const plain = passage.text.replace(/\s+/g, ' ')
        const copy = plain.length > 480 ? plain.slice(0, 479) + '…' : plain
        const lines = this.wrap(copy, 13, 400, inner - 55, rowH > 65 ? 2 : 1)
        lines.forEach((line, j) => this.text(line, left + 28, top + 21 + j * 18, 13, 400, pal.secondary))
      }
      if (ia > 0.5 && a > 0.6) this.items.push(row)
      yy += rowH
    })
  }

  private miniFrame() {
    const m = Math.min((this.mw - 12) / this.model.WORLD.w, (this.mh - 12) / this.model.WORLD.h)
    return { m, ox: (this.mw - this.model.WORLD.w * m) / 2, oy: (this.mh - this.model.WORLD.h * m) / 2 }
  }

  private drawMini() {
    const c = this.mctx
    if (!c || !this.mw) return
    const { m, ox, oy } = this.miniFrame(),
      p = this.pal
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0)
    c.clearRect(0, 0, this.mw, this.mh)
    c.globalAlpha = 1
    const visit = (id: number) => {
      const n = this.model.NODES[id]
      if (n.kind === 2) {
        c.globalAlpha = 0.4 + 0.6 * this.dim[n.parent]
        c.fillStyle = p.statuses[this.model.PROJECTS[n.ref].primary.statusTone].edge
        c.fillRect(ox + n.x * m, oy + n.y * m, n.w * m, n.h * m * 0.7)
        return
      }
      if (n.frame === 'panel' || (n.frame && !this.model.methodology)) {
        c.globalAlpha = 0.4 + 0.6 * this.dim[id]
        c.beginPath()
        c.roundRect?.(ox + n.x * m, oy + n.y * m, n.w * m, n.h * m, 3)
        c.fillStyle = p.muted
        c.fill()
        c.lineWidth = 1
        c.strokeStyle = p.border
        c.stroke()
      }
      for (const child of n.children) visit(child)
    }
    visit(0)
    c.globalAlpha = 1
    const vw = (this.W / this.s) * m,
      vh = (this.H / this.s) * m
    let vx = ox + this.cx * m - vw / 2,
      vy = oy + this.cy * m - vh / 2,
      w = vw,
      h = vh
    const min = 6
    if (w < min) {
      vx -= (min - w) / 2
      w = min
    }
    if (h < min) {
      vy -= (min - h) / 2
      h = min
    }
    const x0 = clamp(vx, 1, this.mw - 1),
      y0 = clamp(vy, 1, this.mh - 1),
      x1 = clamp(vx + w, 1, this.mw - 1),
      y1 = clamp(vy + h, 1, this.mh - 1)
    c.beginPath()
    c.roundRect?.(x0, y0, Math.max(2, x1 - x0), Math.max(2, y1 - y0), 2.5)
    c.globalAlpha = 0.14
    c.fillStyle = p.accent
    c.fill()
    c.globalAlpha = 1
    c.lineWidth = 1.5
    c.strokeStyle = p.accent
    c.stroke()
  }

  /** The value card glides after the pointer, or sits beside the keyboard cursor. */
  private placePanel() {
    const el = this.panel
    if (!el || this.hoverNode < 0 || this.hoverItem >= 0) return
    const { W, H, pw, ph } = this
    let tx: number, ty: number
    if (this.cursor >= 0 || !this.mouse) {
      const r = this.screenRect(this.model.NODES[this.hoverNode])
      tx = r.x + r.w + 12 + pw <= W - 8 ? r.x + r.w + 12 : r.x - 12 - pw
      ty = r.y
    } else {
      const m = this.mouse
      tx = m.x + 18 + pw <= W - 8 ? m.x + 18 : m.x - 18 - pw
      ty = m.y + 18 + ph <= H - 8 ? m.y + 18 : m.y - 18 - ph
    }
    tx = clamp(tx, 8, Math.max(8, W - pw - 8))
    ty = clamp(ty, 60, Math.max(60, H - ph - 8))
    if (!this.panelOn || this.reduce) {
      this.px = tx
      this.py = ty
      this.panelOn = true
    } else {
      this.px += (tx - this.px) * 0.24
      this.py += (ty - this.py) * 0.24
      if (Math.abs(tx - this.px) + Math.abs(ty - this.py) > 0.3) this.lastAnim = performance.now()
    }
    el.style.transform = `translate3d(${this.px.toFixed(1)}px, ${this.py.toFixed(1)}px, 0)`
  }
}
