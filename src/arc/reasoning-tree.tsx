// Adaptado de Arc UI · Reasoning Tree (código fornecido pelo usuário).
// Reproduz uma consulta já concluída. A animação nunca escolhe uma fonte ou chama o modelo.
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import type { CSSProperties, KeyboardEvent, ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { CircleCheck, FileText, Pause, Play, RotateCcw, SkipForward } from 'lucide-react'
import { Button } from './button'
import SegmentedControl from './segmented-control'
import { Tooltip } from './tooltip'
import { motionTokens } from './motion-tokens'
import useReducedMotion from './use-reduced-motion'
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
} from './reasoning-tree-model'
import type {
  Box,
  NodeView,
  Phase,
  ReasoningThought,
  SearchRun,
  TreeLayout,
  TreeNode,
} from './reasoning-tree-model'
import styles from './reasoning-tree.module.css'

export type { ReasoningThought } from './reasoning-tree-model'

export interface ReasoningTreeProps {
  question: string
  questionDetail?: string
  thoughts: ReasoningThought[]
  autoPlay?: boolean
  loop?: boolean
  speed?: number
  controls?: boolean
  title?: string
  accent?: string
  model?: { name: string } | null
  onSelect: (id: string) => void
  selectedId: string
  synthesis?: ReactNode
}

const HOLD: Record<Phase, number> = { question: 400, propose: 470, score: 600, prune: 440, answer: 4200 }
const SPRING_RATE = 15
const subscribeNothing = () => () => {}
const captions = ['Pergunta', 'Materiais', 'Trechos', 'Resposta']

function describe(node: TreeNode, view: NodeView) {
  if (!node.depth) return 'Pergunta'
  if (!view.scored) return 'Encontrado'
  if (view.status === 'pruned') return 'Sem citação'
  if (view.status === 'answer' || view.status === 'kept') return 'Citado'
  return 'Encontrado'
}
interface Status {
  key: string
  text: string
  icon: 'done' | 'paused' | null
  active: boolean
}
function statusOf(run: SearchRun, step: number, running: boolean): Status {
  const { phase, depth } = phaseOf(run, step)
  const level = run.levels[depth - 1]
  if (phase === 'answer') return { key: 'end', text: 'Consulta concluída', icon: 'done', active: false }
  const subject = depth === 1 ? 'materiais' : 'trechos'
  const text =
    phase === 'question'
      ? 'Pergunta'
      : phase === 'propose'
        ? 'Busca de ' + subject
        : phase === 'score'
          ? 'Conferência de ' + subject
          : level.kept.length + ' de ' + level.candidates.length + ' ' + subject + ' citados'
  return { key: String(step) + running, text, icon: running ? null : 'paused', active: running }
}
function announcement(run: SearchRun, step: number) {
  return statusOf(run, step, false).text
}

function StatusLine({ status, reduced }: { status: Status; reduced: boolean }) {
  return (
    <span className={styles.status}>
      <AnimatePresence initial={false} mode="popLayout">
        <motion.span
          key={status.key}
          className={styles.statusItem}
          initial={reduced ? { opacity: 0 } : { opacity: 0, y: 2 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{
            opacity: 0,
            transition: {
              duration: reduced ? 0 : motionTokens.duration.instant,
              ease: [...motionTokens.ease.standard],
            },
          }}
          transition={{
            duration: reduced ? 0 : motionTokens.duration.fast,
            ease: [...motionTokens.ease.standard],
          }}
        >
          {status.icon === 'done' && (
            <CircleCheck className={styles.statusDone} size={14} strokeWidth={1.75} aria-hidden="true" />
          )}
          {status.icon === 'paused' && (
            <Pause className={styles.statusIcon} size={12} strokeWidth={1.75} aria-hidden="true" />
          )}
          <span className={styles.statusText} data-active={status.active && !reduced ? true : undefined}>
            {status.text}
          </span>
        </motion.span>
      </AnimatePresence>
    </span>
  )
}

type Pos = { x: number; y: number; vx: number; vy: number }

function DocumentCard({ node, view }: { node: TreeNode; view: NodeView }) {
  const reading = node.reading!
  return (
    <>
      <span className={styles.documentTitle}>
        <FileText size={14} aria-hidden="true" />
        <span>{node.label}</span>
        {view.onPath && <CircleCheck size={14} className={styles.check} aria-hidden="true" />}
      </span>
      <span className={styles.documentPart}>
        <span className={styles.partLabel}>Extraído {reading.references}</span>
        <span>{reading.summary}</span>
      </span>
      <span className={styles.documentPart}>
        <span className={styles.partLabel}>
          {reading.generated ? 'Interpretação da IA' : 'Leitura local'}
        </span>
        <span>{reading.relevance}</span>
      </span>
      {view.status === 'pruned' && <span className={styles.notCited}>Sem citação na resposta</span>}
    </>
  )
}

export function ReasoningTree({
  question,
  questionDetail,
  thoughts,
  autoPlay = true,
  loop = false,
  speed = 1,
  controls = true,
  model = null,
  title = 'Fontes',
  accent,
  onSelect,
  selectedId,
  synthesis,
}: ReasoningTreeProps) {
  const hydrated = useSyncExternalStore(
    subscribeNothing,
    () => true,
    () => false,
  )
  const prefersReduced = useReducedMotion()
  const reduced = hydrated && prefersReduced
  const detail = questionDetail ?? question
  const tree = useMemo(() => buildTree(question, detail, thoughts), [question, detail, thoughts])
  const run = useMemo(() => runSearch(tree.root), [tree])
  const rows = useMemo(() => reservedRows([run]), [run])
  const lastDepth = run.levels.length
  const [progress, setProgress] = useState({ step: 0, touched: false })
  const touched = progress.touched
  const step = Math.min(run.finalStep, reduced && !touched ? run.finalStep : progress.step)
  const [playing, setPlaying] = useState(false)
  const [rate, setRate] = useState(1)
  const pace = Math.max(0, speed) * rate
  const atEnd = step >= run.finalStep
  const running = playing && pace > 0 && !(reduced && !touched) && (!atEnd || loop)
  const final = atEnd
  const views = useMemo(
    () => new Map(tree.all.map((node) => [node.id, viewOf(run, node, step)])),
    [tree, run, step],
  )
  const viewFor = (node: TreeNode) =>
    views.get(node.id) ?? { status: 'hidden' as const, shown: false, scored: false, onPath: false }

  /* Playback ------------------------------------------------------------------------------------------------- */

  useEffect(() => {
    if (!playing || pace === 0 || (reduced && !touched)) return
    if (step >= run.finalStep) {
      if (!loop) return
      const id = window.setTimeout(() => setProgress({ step: 0, touched: true }), HOLD.answer / pace)
      return () => window.clearTimeout(id)
    }
    const id = window.setTimeout(
      () => setProgress({ step: step + 1, touched: true }),
      HOLD[phaseOf(run, step).phase] / pace,
    )
    return () => window.clearTimeout(id)
  }, [playing, pace, reduced, touched, step, run, loop])

  const rootRef = useRef<HTMLDivElement>(null)
  const auto = useRef({ autoPlay, reduced, started: false })
  useEffect(() => {
    auto.current.autoPlay = autoPlay
    auto.current.reduced = reduced
  }, [autoPlay, reduced])
  useEffect(() => {
    const node = rootRef.current
    if (!node || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(
      ([entry]) => {
        const state = auto.current
        if (!entry?.isIntersecting || state.started) return
        state.started = true
        observer.disconnect()
        if (state.autoPlay && !state.reduced) setPlaying(true)
      },
      { threshold: 0.08 },
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  const togglePlay = () => {
    if (running) {
      setPlaying(false)
      return
    }
    if (atEnd || !touched) setProgress({ step: atEnd ? 0 : step, touched: true })
    setPlaying(true)
  }
  const stepOnce = () => {
    if (atEnd) return
    setPlaying(false)
    setProgress({ step: step + 1, touched: true })
  }
  const restart = () => {
    setProgress({ step: 0, touched: true })
    setPlaying(!reduced && pace > 0)
  }
  const live = running ? '' : announcement(run, step)
  /* Layout and the position spring ------------------------------------------------------------------------------ */

  const stageRef = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  useLayoutEffect(() => {
    const node = stageRef.current
    if (!node) return
    const measure = () => setWidth(Math.floor(node.clientWidth))
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  const mode: TreeLayout['mode'] = width >= WIDE_MIN ? 'wide' : 'narrow'
  const slotEls = useRef(new Map<string, HTMLDivElement>())
  const [heights, setHeights] = useState<Map<string, number>>(() => new Map())
  useLayoutEffect(() => {
    if (!width) return
    const cards = tree.all.filter((node) => node.reading)
    if (!cards.length) return
    const measure = () => {
      const next = new Map<string, number>()
      for (const { id } of cards) {
        const h = slotEls.current.get(id)?.offsetHeight
        if (h) next.set(id, h)
      }
      setHeights((prev) =>
        prev.size === next.size && [...next].every(([id, h]) => prev.get(id) === h) ? prev : next,
      )
    }
    measure()
    const observer = new ResizeObserver(measure)
    for (const { id } of cards) {
      const slot = slotEls.current.get(id)
      if (slot) observer.observe(slot)
    }
    return () => observer.disconnect()
  }, [width, tree])
  const layout = useMemo<TreeLayout | null>(() => {
    if (!width) return null
    if (mode === 'wide') return wideLayout(tree.root, tree.all, run, width, rows, heights)
    return narrowLayout(
      tree.root,
      tree.all,
      (node) => node.depth === 0 || (views.get(node.id)?.shown ?? false),
      (node) => run.candidateIds.has(node.id),
      width,
      heights,
    )
  }, [width, mode, tree, run, rows, views, heights])

  const edgeEls = useRef(new Map<string, SVGPathElement>())
  const pathEl = useRef<SVGPathElement>(null)
  const sheenEl = useRef<SVGPathElement>(null)
  const sim = useRef({
    pos: new Map<string, Pos>(),
    shown: new Set<string>(),
    mode: '',
    width: 0,
    height: 0,
    frame: 0,
    last: 0,
  })
  const latest = useRef<{ layout: TreeLayout | null; paint: () => void }>({ layout: null, paint: () => {} })
  const tick = useRef<(now: number) => void>(() => {})

  /** Writes positions and edges straight to the DOM, so a glide never re-renders React. */
  const paint = useCallback(() => {
    if (!layout) return
    const { pos } = sim.current
    const boxOf = (id: string): Box | undefined => {
      const target = layout.boxes.get(id)
      const at = pos.get(id)
      return target && at ? { x: at.x, y: at.y, w: target.w, h: target.h } : target
    }
    for (const node of tree.all) {
      const box = boxOf(node.id)
      const slot = slotEls.current.get(node.id)
      if (slot && box) slot.style.transform = `translate3d(${box.x}px, ${box.y}px, 0)`
      if (!node.parent) continue
      const parent = boxOf(node.parent.id)
      const edge = edgeEls.current.get(node.id)
      if (edge && box && parent) edge.setAttribute('d', edgePath(layout.mode, parent, box))
    }
    const d = pathThrough(
      layout.mode,
      run.path.map((node) => boxOf(node.id)).filter((box): box is Box => Boolean(box)),
    )
    pathEl.current?.setAttribute('d', d)
    sheenEl.current?.setAttribute('d', d)
  }, [layout, tree, run])

  useLayoutEffect(() => {
    latest.current = { layout, paint }
    tick.current = (now: number) => {
      const state = sim.current
      const target = latest.current.layout
      const dt = Math.min(0.05, Math.max(0, (now - state.last) / 1000))
      state.last = now
      let moving = false
      if (target)
        for (const [id, p] of state.pos) {
          const goal = target.boxes.get(id)
          if (!goal || !state.shown.has(id)) continue
          /** Critically damped: glides into place and never overshoots. */
          for (let left = dt; left > 0; left -= 1 / 240) {
            const h = Math.min(left, 1 / 240)
            p.vx += (-SPRING_RATE * SPRING_RATE * (p.x - goal.x) - 2 * SPRING_RATE * p.vx) * h
            p.vy += (-SPRING_RATE * SPRING_RATE * (p.y - goal.y) - 2 * SPRING_RATE * p.vy) * h
            p.x += p.vx * h
            p.y += p.vy * h
          }
          if (
            Math.abs(p.x - goal.x) < 0.05 &&
            Math.abs(p.y - goal.y) < 0.05 &&
            Math.abs(p.vx) < 0.5 &&
            Math.abs(p.vy) < 0.5
          ) {
            p.x = goal.x
            p.y = goal.y
            p.vx = 0
            p.vy = 0
          } else moving = true
        }
      latest.current.paint()
      state.frame = moving ? requestAnimationFrame((t) => tick.current(t)) : 0
    }
  })

  useLayoutEffect(() => {
    if (!layout) return
    const state = sim.current
    const snapAll =
      reduced || state.mode !== layout.mode || state.width !== layout.width || state.height !== layout.height
    let moving = false
    for (const node of tree.all) {
      const goal = layout.boxes.get(node.id)
      if (!goal) continue
      const shown = node.depth === 0 || (views.get(node.id)?.shown ?? false)
      const p = state.pos.get(node.id)
      if (!p) {
        state.pos.set(node.id, { x: goal.x, y: goal.y, vx: 0, vy: 0 })
        continue
      }
      /** A thought that just appeared starts in place; one that is fading out stays where it was. */
      if (snapAll || (shown && !state.shown.has(node.id))) {
        p.x = goal.x
        p.y = goal.y
        p.vx = 0
        p.vy = 0
        continue
      }
      if (!shown) continue
      if (Math.abs(p.x - goal.x) > 0.01 || Math.abs(p.y - goal.y) > 0.01) moving = true
    }
    state.mode = layout.mode
    state.width = layout.width
    state.height = layout.height
    state.shown = new Set(
      tree.all.filter((node) => node.depth === 0 || views.get(node.id)?.shown).map((node) => node.id),
    )
    paint()
    if (moving && !state.frame) {
      state.last = performance.now()
      state.frame = requestAnimationFrame((t) => tick.current(t))
    }
  }, [layout, views, tree, reduced, paint])

  useEffect(() => {
    const state = sim.current
    return () => {
      cancelAnimationFrame(state.frame)
      state.frame = 0
    }
  }, [])

  /* Focus, hover and keyboard ----------------------------------------------------------------------------------- */

  const [focusId, setFocusId] = useState('root')
  const [hoverId, setHoverId] = useState<string | null>(null)
  const [focusedId, setFocusedId] = useState<string | null>(null)
  const tabId =
    viewFor(tree.all.find((node) => node.id === focusId) ?? tree.root).shown || focusId === 'root'
      ? focusId
      : 'root'
  const activeId = hoverId ?? focusedId

  const onTreeKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!layout) return
    const current = tree.all.find((node) => node.id === tabId) ?? tree.root
    const shown = tree.all.filter((node) => node.depth === 0 || viewFor(node).shown)
    const y = (node: TreeNode) => layout.boxes.get(node.id)?.y ?? 0
    const line = (layout.mode === 'wide' ? shown.filter((node) => node.depth === current.depth) : shown).sort(
      (a, b) => y(a) - y(b) || a.order - b.order,
    )
    const at = line.indexOf(current)
    let next: TreeNode | undefined
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      onSelect(current.id)
      return
    }
    if (event.key === 'ArrowDown') next = line[at + 1]
    else if (event.key === 'ArrowUp') next = line[at - 1]
    else if (event.key === 'ArrowRight') {
      const kids = current.children.filter((kid) => viewFor(kid).shown)
      next =
        kids.find((kid) => viewFor(kid).onPath) ??
        kids.find((kid) => viewFor(kid).status !== 'pruned') ??
        kids[0]
    } else if (event.key === 'ArrowLeft') next = current.parent ?? undefined
    else if (event.key === 'Home') next = tree.root
    else if (event.key === 'End')
      next = (final && run.answer) || [...shown].sort((a, b) => b.depth - a.depth || y(a) - y(b))[0]
    if (!next || (next === current && event.key !== 'Home')) return
    event.preventDefault()
    setFocusId(next.id)
    slotEls.current.get(next.id)?.focus({ preventScroll: false })
  }

  /* Render ------------------------------------------------------------------------------------------------------ */

  const status = statusOf(run, step, running)
  const { phase, depth: phaseDepth } = phaseOf(run, step)
  const pathIndex = new Map(run.path.map((node, i) => [node.id, i]))
  const rootStyle = {
    '--rt-accent': accent ?? 'var(--source-accent)',
    '--rt-path-steps': Math.max(1, run.path.length - 1),
  } as CSSProperties
  const siblingIndex = (node: TreeNode) => {
    if (!node.parent) return 0
    return node.parent.children.filter((kid) => run.candidateIds.has(kid.id)).indexOf(node)
  }
  const ariaFor = (node: TreeNode, view: NodeView) => {
    if (node.depth === 0) return `Pergunta · ${node.text}`
    if (node.reading) {
      const { summary, relevance, references, generated } = node.reading
      return `${node.label}. ${describe(node, view)}. Extraído ${references}. ${summary} ${generated ? 'Interpretação da IA' : 'Leitura local'}. ${relevance}`
    }
    return `${node.label}. ${node.text}. ${node.metric ?? ''} ${describe(node, view)}.`
  }

  return (
    <div
      ref={rootRef}
      className={styles.root}
      data-reduced={reduced || undefined}
      style={rootStyle}
      data-mode={layout?.mode}
      data-ready={layout ? true : undefined}
      data-final={final ? true : undefined}
    >
      <div className={styles.card}>
        <div className={styles.header}>
          <div className={styles.title}>
            {model ? (
              <>
                <span className={styles.modelName}>{model.name}</span>
                <span className={styles.method}>{title}</span>
              </>
            ) : (
              <span className={styles.modelName}>{title}</span>
            )}
          </div>
          <StatusLine status={status} reduced={reduced} />
        </div>

        <div ref={stageRef} className={styles.stage} style={layout ? { height: layout.height } : undefined}>
          {layout && (
            <>
              {layout.mode === 'wide' &&
                layout.columns.map((column) => {
                  const level = run.levels[column.depth - 1]
                  const decided = column.depth > 0 && step >= 3 * column.depth
                  const count = !level ? '' : level.kept.length + ' de ' + level.candidates.length
                  return (
                    <div
                      key={column.depth}
                      className={styles.column}
                      style={{ left: column.x, width: column.w }}
                      data-active={
                        (phase === 'question' ? 0 : phaseDepth) === column.depth && !final ? true : undefined
                      }
                      aria-hidden="true"
                    >
                      <span className={styles.columnName}>{captions[column.depth]}</span>
                      {column.depth > 0 && (
                        <span className={styles.columnCount} data-on={decided ? true : undefined}>
                          {count}
                        </span>
                      )}
                    </div>
                  )
                })}

              <svg className={styles.edges} width={layout.width} height={layout.height} aria-hidden="true">
                {tree.all.map((node) => {
                  if (!node.parent) return null
                  const view = viewFor(node)
                  const parentBox = layout.boxes.get(node.parent.id),
                    box = layout.boxes.get(node.id)
                  if (!parentBox || !box) return null
                  return (
                    <path
                      key={node.id}
                      ref={(el) => {
                        if (el) edgeEls.current.set(node.id, el)
                        else edgeEls.current.delete(node.id)
                      }}
                      className={styles.edge}
                      d={edgePath(layout.mode, parentBox, box)}
                      pathLength={1}
                      data-on={view.shown && view.status !== 'pruned' ? true : undefined}
                      data-path={view.onPath || undefined}
                      style={{ '--i': siblingIndex(node) } as CSSProperties}
                    />
                  )
                })}
                <path
                  ref={pathEl}
                  className={styles.pathLine}
                  pathLength={1}
                  d={pathThrough(
                    layout.mode,
                    run.path
                      .map((node) => layout.boxes.get(node.id))
                      .filter((box): box is Box => Boolean(box)),
                  )}
                />
                <path
                  ref={sheenEl}
                  className={styles.sheen}
                  pathLength={1}
                  d={pathThrough(
                    layout.mode,
                    run.path
                      .map((node) => layout.boxes.get(node.id))
                      .filter((box): box is Box => Boolean(box)),
                  )}
                />
              </svg>

              <div
                className={styles.tree}
                role="tree"
                aria-label={`Origem da resposta para ${tree.root.text}`}
                onKeyDown={onTreeKeyDown}
              >
                {tree.all.map((node) => {
                  const view = viewFor(node)
                  const box = layout.boxes.get(node.id)
                  if (!box) return null
                  const shownSiblings = node.parent
                    ? node.parent.children.filter((kid) => viewFor(kid).shown)
                    : [node]
                  const active = activeId === node.id && view.shown
                  const side = box.y < 96 ? 'bottom' : 'top'
                  const align =
                    layout.mode === 'narrow' || node.depth === 0
                      ? 'start'
                      : node.depth === lastDepth
                        ? 'end'
                        : 'center'
                  return (
                    <div
                      key={node.id}
                      ref={(el) => {
                        if (el) slotEls.current.set(node.id, el)
                        else slotEls.current.delete(node.id)
                      }}
                      role="treeitem"
                      aria-level={node.depth + 1}
                      aria-setsize={shownSiblings.length}
                      aria-posinset={Math.max(1, shownSiblings.indexOf(node) + 1)}
                      aria-selected={view.shown && selectedId === node.id}
                      onClick={() => onSelect(node.id)}
                      aria-label={ariaFor(node, view)}
                      aria-hidden={view.shown ? undefined : true}
                      tabIndex={view.shown && tabId === node.id ? 0 : -1}
                      className={styles.slot}
                      data-reading={node.reading ? true : undefined}
                      data-depth={node.depth}
                      data-last={node.depth > 0 && node.depth === lastDepth ? true : undefined}
                      data-shown={view.shown}
                      data-status={view.status}
                      data-scored={view.scored ? true : undefined}
                      data-path={view.onPath ? true : undefined}
                      data-active={active ? true : undefined}
                      style={
                        {
                          width: box.w,
                          height: node.reading ? 'auto' : box.h,
                          transform: `translate3d(${box.x}px, ${box.y}px, 0)`,
                          '--i': siblingIndex(node),
                          '--p': pathIndex.get(node.id) ?? 0,
                        } as CSSProperties
                      }
                      onPointerEnter={(event) => {
                        if (event.pointerType === 'mouse') setHoverId(node.id)
                      }}
                      onPointerLeave={() => setHoverId((current) => (current === node.id ? null : current))}
                      onFocus={() => {
                        setFocusId(node.id)
                        setFocusedId(node.id)
                      }}
                      onBlur={() => setFocusedId((current) => (current === node.id ? null : current))}
                    >
                      <div className={styles.node}>
                        {node.reading ? (
                          <DocumentCard node={node} view={view} />
                        ) : node.depth === 0 ? (
                          <span className={styles.question}>{node.label}</span>
                        ) : (
                          <>
                            <span className={styles.labelRow}>
                              <span className={styles.label}>{node.label}</span>
                              {view.onPath && (
                                <CircleCheck
                                  className={styles.check}
                                  size={14}
                                  strokeWidth={1.75}
                                  aria-hidden="true"
                                />
                              )}
                            </span>
                            <span className={styles.score} aria-hidden="true">
                              <span>{node.metric}</span>
                              <span>{describe(node, view)}</span>
                            </span>
                          </>
                        )}
                      </div>
                      {active && !node.reading && selectedId !== node.id && (
                        <span className={styles.tag} data-side={side} data-align={align} aria-hidden="true">
                          <span className={styles.tagText}>{node.text}</span>
                          <span className={styles.tagMeta}>{describe(node, view)}</span>
                        </span>
                      )}
                    </div>
                  )
                })}
              </div>
            </>
          )}
        </div>

        {synthesis && (
          <div className={styles.synthesis} aria-hidden={!final} inert={!final}>
            {synthesis}
          </div>
        )}
        {controls && (
          <div className={styles.footer} data-frame-keep="">
            <div className={styles.transport} role="group" aria-label="Reprodução da consulta">
              <Tooltip content={running ? 'Pausar' : atEnd ? 'Rever' : 'Reproduzir'}>
                <Button
                  className={styles.iconButton}
                  aria-label={running ? 'Pausar' : atEnd ? 'Rever' : 'Reproduzir'}
                  onClick={togglePlay}
                >
                  <span className={styles.playIcon} data-playing={running ? true : undefined}>
                    <Play size={16} strokeWidth={1.75} aria-hidden="true" />
                    <Pause size={16} strokeWidth={1.75} aria-hidden="true" />
                  </span>
                </Button>
              </Tooltip>
              <Tooltip content="Próxima etapa">
                <Button
                  className={styles.iconButton}
                  aria-label="Próxima etapa"
                  aria-disabled={atEnd || undefined}
                  onClick={stepOnce}
                >
                  <SkipForward size={16} strokeWidth={1.75} aria-hidden="true" />
                </Button>
              </Tooltip>
              <Tooltip content="Reiniciar">
                <Button className={styles.iconButton} aria-label="Reiniciar" onClick={restart}>
                  <RotateCcw size={16} strokeWidth={1.75} aria-hidden="true" />
                </Button>
              </Tooltip>
            </div>
            <SegmentedControl
              label="Velocidade de reprodução"
              options={[0.5, 1, 2].map((value) => ({
                value: String(value),
                label: String(value).replace('.', ',') + '×',
              }))}
              value={String(rate)}
              onValueChange={(value) => setRate(Number(value))}
            />
          </div>
        )}
        <span className={styles.srOnly} role="status" aria-live="polite">
          {live}
        </span>
      </div>
    </div>
  )
}
export default ReasoningTree
