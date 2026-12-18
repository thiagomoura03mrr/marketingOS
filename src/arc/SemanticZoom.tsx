'use client'

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type RefObject,
} from 'react'
import { ButtonGroup } from './button-group'
import { AskButton, IconButton } from '../ui'
import { Navigation } from '../WorkspaceMenu'
import { useApp, type Location } from '../store'
import { AnimatePresence, motion, useIsPresent, useReducedMotion } from 'motion/react'
import { PanelRight, X, BookOpen, ChevronRight, Maximize2, Minus, Pause, Play, Plus } from 'lucide-react'
import { motionTokens } from './motion-tokens'
import { type WorkModel, type Task, formatCount } from './zoom-data'
import { mapTarget } from '../methods/path'
import type { KnowledgeLink } from '../knowledge'
import type { Source } from '../notion/types'
import { readPalette } from './palette'
import { ZoomEngine } from './zoom-engine'
import styles from './semantic-zoom.module.css'

type NavigationState = Pick<
  ReturnType<typeof useApp>,
  | 'location'
  | 'workspace'
  | 'go'
  | 'change'
  | 'mapMemory'
  | 'changes'
  | 'canBack'
  | 'canForward'
  | 'overlayOpen'
>

export type MapController = NavigationState & { details: boolean; setDetails: (open: boolean) => void }
const { spring, duration, ease } = motionTokens
const DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]
const enter = [...ease.enter] as [number, number, number, number]

/** A tiny external store so hover changes re-render only the floating card. */
function createStore(initial: number) {
  let value = initial
  const subs = new Set<() => void>()
  return {
    get: () => value,
    set: (next: number) => {
      if (next !== value) {
        value = next
        subs.forEach((fn) => fn())
      }
    },
    subscribe: (fn: () => void) => {
      subs.add(fn)
      return () => {
        subs.delete(fn)
      }
    },
  }
}
type Store = ReturnType<typeof createStore>

/** Digits roll on wheels keyed by place value. */
function Roll({ text }: { text: string }) {
  const chars = [...text]
  return (
    <span className={styles.roll}>
      <span className={styles.srOnly}>{text}</span>
      <span className={styles.rollVisual} aria-hidden="true">
        {chars.map((ch, i) => {
          const place = chars.length - 1 - i
          if (ch < '0' || ch > '9')
            return (
              <span key={`s${place}${ch}`} className={styles.sym}>
                {ch}
              </span>
            )
          return (
            <span key={`d${place}`} className={styles.wheel}>
              <span className={styles.strip} style={{ '--d': ch, '--i': i } as CSSProperties}>
                {DIGITS.map((d) => (
                  <span key={d}>{d}</span>
                ))}
              </span>
            </span>
          )
        })}
      </span>
    </span>
  )
}

function Face({ model, person, size }: { model: WorkModel; person: number; size: number }) {
  const p = model.PEOPLE[person]
  return (
    <span
      className={styles.face}
      data-kind={p.name}
      style={{ width: size, height: size, backgroundColor: p.color }}
    >
      <span className={styles.initials} style={{ fontSize: size * 0.41 }}>
        {p.initials}
      </span>
    </span>
  )
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className={styles.cardRow}>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  )
}

function StatusLabel({ doc }: { doc: Task['doc'] }) {
  return (
    <>
      <span className={styles.status} style={{ backgroundColor: `var(--notion-status-${doc.statusTone})` }} />
      {doc.status || 'Sem status'}
    </>
  )
}

/** The floating value card. It keeps the last node while fading so its copy never blanks mid-exit. */
function HoverCard({
  store,
  model,
  panelRef,
  measure,
}: {
  store: Store
  model: WorkModel
  panelRef: RefObject<HTMLDivElement | null>
  measure: () => void
}) {
  const node = useSyncExternalStore(store.subscribe, store.get, () => -1)
  const [last, setLast] = useState(-1)
  if (node >= 0 && node !== last) setLast(node)
  const id = node >= 0 ? node : last
  useLayoutEffect(() => {
    measure()
  }, [id, model, measure])
  const { NODES, TASKS, PROJECTS } = model
  const n = NODES[id]
  let body: ReactNode = null
  if (n) {
    const st = model.stats(id)
    const task = n.kind === 3 ? TASKS[n.ref] : null
    const project = n.kind === 2 ? PROJECTS[n.ref] : null
    body = (
      <>
        <div className={styles.cardName}>
          {task && task.doc.id + ' · '}
          {n.name}
        </div>
        <div className={styles.cardMeta}>
          {n.frame && (
            <>
              {n.label} · {model.childSummary(n.id)}
            </>
          )}
          {project && (
            <>
              <StatusLabel doc={project.primary} /> · {quantity(st.total, 'documento')}
            </>
          )}
          {task && (
            <>
              <StatusLabel doc={task.doc} /> · v{task.doc.version}
            </>
          )}
          {n.kind === 4 && quantity(st.total, 'documento')}
        </div>
        <dl className={styles.cardRows}>
          {task ? (
            <Row label="Tipo">
              <span className={styles.who}>
                <Face model={model} person={task.assignee} size={18} />
                {task.doc.kind}
              </span>
            </Row>
          ) : (
            <Row label="Aprovados">
              {st.approved} de {st.total} · {Math.round(st.progress * 100)}%
            </Row>
          )}
          <Row label="Trechos">{st.passages}</Row>
          <Row label="Avisos">{st.issues}</Row>
        </dl>
        <p className={styles.cardHint}>
          {n.kind === 4 ? 'Clique para ver um documento desse tipo' : 'Clique para aproximar'}
        </p>
      </>
    )
  }
  return (
    <div ref={panelRef} className={styles.card} data-open={node >= 0} aria-hidden="true">
      {body}
    </div>
  )
}

// A segment can still be fading out while its parent is already current.
function CurrentCrumb({ title, name }: { title: string; name: string }) {
  const present = useIsPresent()
  return (
    <span
      className={styles.crumbHere}
      aria-current={present ? 'location' : undefined}
      aria-hidden={!present}
      title={title}
    >
      {name}
    </span>
  )
}

function targetFor(model: WorkModel, loc: Location) {
  return mapTarget(model, loc.mapPath)
}

function scopeFor(model: WorkModel, path: number[]): Pick<Location, 'mapPath'> {
  const steps = path.filter((id) => model.NODES[id].kind !== 0)
  return { mapPath: path.length === 1 ? undefined : steps.map((id) => model.NODES[id].key) }
}

function quantity(value: number, singular: string, plural = singular + 's') {
  return value + ' ' + (value === 1 ? singular : plural)
}

function readTask(app: NavigationState, task: Task, passage?: Task['passages'][number]) {
  app.go({
    ...app.location,
    document: task.sourceId,
    notion: { ...app.location.notion, version: undefined, quote: undefined, section: passage },
  })
}

export function SemanticZoom({
  model,
  filters,
  unlinked,
  links,
  pages,
  editing,
  controller,
  detailContent,
  menu,
  actions,
}: {
  controller?: MapController
  detailContent?: ReactNode
  menu?: ReactNode
  actions?: ReactNode
  model: WorkModel
  filters: ReactNode | ((fit: () => void, fly: (id: number) => void) => ReactNode)
  unlinked?: { id: string; title: string }[]
  links?: KnowledgeLink[]
  pages: Source[]
  editing: boolean
}) {
  const workspace = useApp()
  const app: NavigationState = controller ?? workspace
  const { workspace: loc, changes, canBack, canForward } = app
  const overlayOpen = app.overlayOpen || editing
  const [localDetails, setLocalDetails] = useState(false)
  const showDetails = controller?.details ?? localDetails
  const setDetails = controller?.setDetails ?? setLocalDetails
  const reduce = !!useReducedMotion() || changes.reduce
  const { NODES, PROJECTS, TASKS, PEOPLE } = model
  const scope = targetFor(model, loc)
  const path = model.pathTo(scope)
  const latest = useRef(app)
  useLayoutEffect(() => {
    latest.current = { ...app, overlayOpen }
  })
  const uid = useId()
  const titleId = `${uid}-title`,
    hintId = `${uid}-hint`
  const detailRef = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    if (detailRef.current) detailRef.current.scrollTop = 0
  }, [scope])
  const rootRef = useRef<HTMLElement>(null)
  const titleRef = useRef<HTMLHeadingElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const miniRef = useRef<HTMLCanvasElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const readoutRef = useRef<HTMLSpanElement>(null)
  const crumbListRef = useRef<HTMLOListElement>(null)
  const engineRef = useRef<ZoomEngine | null>(null)
  const hoverStore = useMemo(() => createStore(-1), [model])
  const mounted = useRef<WorkModel | null>(null)
  const synced = useRef<Location | null>(null)
  const layout = useMemo(() => JSON.stringify(model.NODES.map((n) => [n.key, n.x, n.y, n.w, n.h])), [model])
  const [zoomed, setZoomed] = useState(false)
  const [touched, setTouched] = useState(false)
  const [touring, setTouring] = useState(false)
  const [live, setLive] = useState('')
  const [crumbW, setCrumbW] = useState(0)

  useLayoutEffect(() => {
    const stage = stageRef.current,
      canvas = canvasRef.current,
      root = rootRef.current,
      title = titleRef.current
    if (!stage || !canvas || !root || !title) return
    const engine = new ZoomEngine(canvas, miniRef.current, stage, model, readPalette(root, title), {
      hover: hoverStore.set,
      position: (node, camera) => {
        const { workspace: location, mapMemory } = latest.current
        if (targetFor(model, location) !== node) return
        if (camera) mapMemory.current.set(location, { layout, camera })
        else mapMemory.current.delete(location)
      },
      path: (nextPath, remember) => {
        const { workspace: location, go, change, overlayOpen } = latest.current
        if (overlayOpen || targetFor(model, location) === nextPath.at(-1)) return
        const next = scopeFor(model, nextPath)
        if (remember) go({ ...location, ...next })
        else change(next)
      },
      zoomed: setZoomed,
      interact: () => setTouched(true),
      tour: setTouring,
      read: (index, item) => {
        if (latest.current.overlayOpen) return
        const t = model.TASKS[index]
        readTask(latest.current, t, item === undefined ? undefined : t.passages[item])
      },
      announce: setLive,
    })
    engineRef.current = engine
    const prev = mounted.current
    const location = latest.current.workspace
    const target = targetFor(model, location)
    if (target || (prev && prev !== model)) engine.sync(target, true)
    mounted.current = model
    synced.current = location
    setZoomed(!!target)
    setTouring(false)
    setTouched(false)
    engine.attachPanel(panelRef.current)
    engine.attachReadout(readoutRef.current)
    const read = () => engine.setPalette(readPalette(root, title))
    // The canvas can paint before either webfont is ready. Invalidate its measurement cache once loaded.
    const fonts = document.fonts
    fonts?.addEventListener('loadingdone', read)
    const themeWatch = new MutationObserver(read)
    themeWatch.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme', 'data-accent', 'class', 'style'],
    })
    const scheme = matchMedia('(prefers-color-scheme: dark)')
    scheme.addEventListener('change', read)
    const resize = () =>
      engine.resize(stage.clientWidth, stage.clientHeight, Math.min(2, window.devicePixelRatio || 1))
    resize()
    const saved = latest.current.mapMemory.current.get(location)
    if (saved?.layout === layout) engine.restore(target, saved.camera)
    const sizeWatch = new ResizeObserver(resize)
    window.addEventListener('resize', resize)
    sizeWatch.observe(stage)
    const viewWatch = new IntersectionObserver(([entry]) => engine.setVisible(entry.isIntersecting), {
      threshold: 0.15,
    })
    viewWatch.observe(stage)
    const onVisibility = () => engine.setHidden(document.hidden)
    onVisibility()
    document.addEventListener('visibilitychange', onVisibility)
    const onWheel = (e: WheelEvent) => {
      if (e.target instanceof Element && e.target.closest('[data-overlay]')) return
      if (!latest.current.overlayOpen && !document.querySelector('[role="menu"]')) engine.wheel(e)
    }
    stage.addEventListener('wheel', onWheel, { passive: false })
    return () => {
      engine.destroy()
      engineRef.current = null
      fonts?.removeEventListener('loadingdone', read)
      themeWatch.disconnect()
      scheme.removeEventListener('change', read)
      sizeWatch.disconnect()
      viewWatch.disconnect()
      window.removeEventListener('resize', resize)
      document.removeEventListener('visibilitychange', onVisibility)
      stage.removeEventListener('wheel', onWheel)
    }
  }, [hoverStore, model, layout])

  useLayoutEffect(() => {
    engineRef.current?.setReduced(reduce)
  }, [reduce, model])
  useLayoutEffect(() => {
    const engine = engineRef.current
    if (!engine || overlayOpen) {
      engine?.stopTour()
      engine?.pointerLeave()
      return
    }
    const next = scopeFor(model, path)
    if (
      next.mapPath?.length !== loc.mapPath?.length ||
      next.mapPath?.some((key, i) => key !== loc.mapPath?.[i])
    ) {
      latest.current.change(next)
    } else if (
      engine.focus !== scope ||
      (synced.current !== loc && synced.current && targetFor(model, synced.current) === scope)
    ) {
      const saved = latest.current.mapMemory.current.get(loc)
      if (saved?.layout === layout) engine.restore(scope, saved.camera)
      else engine.sync(scope)
    } else if (synced.current !== loc) {
      // A free pan can change the breadcrumb on the last frame. Store the
      // camera against the newly committed history entry even if motion stops.
      engine.savePosition()
    }
    synced.current = loc
  }, [loc, model, scope, overlayOpen, layout])

  /* The breadcrumb frame follows its content width on a spring instead of snapping. */
  useEffect(() => {
    const list = crumbListRef.current
    if (!list) return
    const watch = new ResizeObserver(() => setCrumbW(Math.ceil(list.getBoundingClientRect().width)))
    watch.observe(list)
    return () => watch.disconnect()
  }, [])

  /* Announce where the camera settles, not every level it passes on the way. */
  useEffect(() => {
    const t = window.setTimeout(() => {
      const e = engineRef.current
      if (e) setLive(`Visualizando ${e.describeNode(scope)}`)
    }, 450)
    return () => window.clearTimeout(t)
  }, [scope, model])

  const measure = useCallback(() => engineRef.current?.measurePanel(), [])

  const onPointer = (e: ReactPointerEvent<HTMLDivElement>) => {
    const engine = engineRef.current
    if (!engine || !e.currentTarget.contains(e.target as Node)) return
    const overlay = (e.target as Element).closest('button, [data-overlay]')
    if (e.type === 'pointerdown') {
      if (overlay || (e.pointerType === 'mouse' && e.button !== 0)) return
      e.currentTarget.focus({ preventScroll: true })
      e.currentTarget.setPointerCapture(e.pointerId)
      engine.pointerDown(e.nativeEvent)
    } else if (e.type === 'pointermove') {
      if (overlay && !e.currentTarget.hasPointerCapture(e.pointerId)) {
        engine.pointerLeave()
        return
      }
      engine.pointerMove(e.nativeEvent)
    } else if (e.type === 'pointerup') engine.pointerUp(e.nativeEvent)
    else engine.pointerUp(e.nativeEvent, true)
  }

  const onMini = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (e.type === 'pointerdown') {
      e.currentTarget.setPointerCapture(e.pointerId)
      engineRef.current?.miniPointer(e.nativeEvent)
    } else if (e.currentTarget.hasPointerCapture(e.pointerId)) engineRef.current?.miniPointer(e.nativeEvent)
  }

  const onKey = (e: KeyboardEvent<HTMLDivElement> | globalThis.KeyboardEvent) => {
    const engine = engineRef.current
    if (
      !engine ||
      overlayOpen ||
      !(e.target === document.body || stageRef.current?.contains(e.target as Node)) ||
      (e.target instanceof Element && !!e.target.closest('input,textarea,select,[contenteditable=true]')) ||
      e.defaultPrevented ||
      e.metaKey ||
      e.ctrlKey ||
      e.altKey
    )
      return
    if (e.target !== document.body && e.target !== e.currentTarget && (e.key === 'Enter' || e.key === ' '))
      return
    if (e.key === 'Escape' && !engine.canExit) {
      if (showDetails) {
        setDetails(false)
        e.preventDefault()
        e.stopPropagation()
      }
      return
    }
    const arrows: Record<string, [number, number]> = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    }
    let handled = true
    if (arrows[e.key]) engine.moveCursor(...arrows[e.key])
    else if (e.key === 'Enter' || e.key === ' ') engine.activateCursor()
    else if (e.key === 'Escape' || e.key === 'Backspace') engine.flyOut()
    else if (e.key === '+' || e.key === '=') engine.zoomBy(1.5)
    else if (e.key === '-' || e.key === '_') engine.zoomBy(1 / 1.5)
    else if (e.key === '0' || e.key === 'Home') engine.fitAll()
    else handled = false
    if (handled) {
      if (e.target === document.body) stageRef.current?.focus({ preventScroll: true })
      e.preventDefault()
      e.stopPropagation()
    }
  }
  useEffect(() => {
    // On first load the page body has focus. Respect buttons and native fields
    // everywhere else, including dialogs and Radix menus rendered in a portal.
    const initialKeys = (e: globalThis.KeyboardEvent) => {
      if (e.target === document.body && !document.querySelector('[role="menu"]')) onKey(e)
    }
    window.addEventListener('keydown', initialKeys, true)
    return () => window.removeEventListener('keydown', initialKeys, true)
  })

  const fly = (id: number) => {
    stageRef.current?.focus({ preventScroll: true })
    engineRef.current?.goTo(id)
  }
  const stats = model.stats(scope)
  const scopeNode = NODES[scope]
  const pct = Math.round(stats.progress * 100)
  const shownPeople = stats.people.slice(0, 6)
  const t = (d: number) => (reduce ? { duration: 0 } : { duration: d, ease: enter })
  const riseIn = reduce ? false : { opacity: 0, y: 4 }
  const task = scopeNode.kind === 3 ? TASKS[scopeNode.ref] : undefined
  const children = scopeNode.children.map((id) => NODES[id]).filter((n) => n.kind !== 4)
  const currentDoc =
    task ??
    (scopeNode.kind === 2
      ? TASKS[PROJECTS[scopeNode.ref].tasks[0]]
      : scopeNode.sourceId
        ? TASKS.find((t) => t.sourceId === scopeNode.sourceId)
        : undefined)
  const activeId = currentDoc?.sourceId
  const titles = useMemo(() => new Map(pages.map((p) => [p.id, p.title])), [pages])
  const neighbors = useMemo(() => {
    if (!activeId) return []
    return (links ?? []).flatMap((link) => {
      if (link.from !== activeId && link.to !== activeId) return []
      const outgoing = link.from === activeId
      const id = outgoing ? link.to : link.from
      const title = titles.get(id)
      if (!title) return []
      return [{ link, outgoing, id, title }]
    })
  }, [activeId, links, titles])
  const overview = scope ? model.stats(0) : stats
  const totals =
    (model.methodology ? quantity(overview.projects, 'metodologia') + ' e ' : '') +
    quantity(overview.total, 'documento') +
    ' no mapa'
  const summary = `Mapa da Murano com ${totals}. Visualizando ${path.map((id) => NODES[id].name).join(' › ')}.`
  const label = (id: number) => (NODES[id].kind === 3 ? TASKS[NODES[id].ref].doc.id : NODES[id].name)
  return (
    <section
      ref={rootRef}
      className={styles.root}
      data-map="semantic"
      data-embedded={!!controller}
      data-level={scopeNode.kind}
      data-immersive="true"
      data-details={showDetails}
      aria-labelledby={titleId}
    >
      <header className={styles.srOnly}>
        <h1 id={titleId} ref={titleRef} className={styles.title}>
          {NODES[0].name} · Murano
        </h1>
        <p className={styles.lede}>{totals}. Aproxime para ver os detalhes.</p>
      </header>

      <div className={styles.body}>
        <div
          ref={stageRef}
          className={styles.stage}
          data-zoomed={zoomed}
          tabIndex={0}
          role="application"
          aria-roledescription="mapa com zoom"
          aria-label={summary}
          aria-describedby={hintId}
          onPointerDown={onPointer}
          onPointerMove={onPointer}
          onPointerUp={onPointer}
          onPointerCancel={onPointer}
          onPointerLeave={() => engineRef.current?.pointerLeave()}
          onKeyDown={onKey}
        >
          <canvas ref={canvasRef} className={styles.canvas} aria-hidden="true" />

          {controller ? (
            <ButtonGroup label="Histórico do mapa" className={styles.mapMenu} data-overlay="">
              {menu}
            </ButtonGroup>
          ) : (
            <Navigation className={styles.mapMenu} />
          )}
          <motion.nav
            data-history={canBack || canForward}
            className={styles.crumbs}
            aria-label="Localização no mapa"
            data-testid="map-path"
            data-overlay=""
            initial={false}
            animate={crumbW ? { width: crumbW + 2 } : undefined}
            transition={reduce ? { duration: 0 } : spring.morph}
          >
            <ol ref={crumbListRef} className={styles.crumbList}>
              <li className={styles.mark} aria-hidden="true">
                <img src="/murano.svg" width={20} height={20} alt="" />
              </li>
              <AnimatePresence initial={false} mode="popLayout">
                {path.map((id, i) => (
                  <motion.li
                    key={id}
                    className={styles.crumb}
                    layout={reduce ? false : 'position'}
                    initial={reduce ? false : { opacity: 0, x: 8 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={
                      reduce
                        ? { opacity: 0, transition: { duration: 0 } }
                        : { opacity: 0, transition: { duration: duration.instant } }
                    }
                    transition={
                      reduce
                        ? { duration: 0 }
                        : { ...spring.smooth, opacity: { duration: duration.standard } }
                    }
                  >
                    {i > 0 && (
                      <ChevronRight className={styles.sep} size={14} strokeWidth={1.75} aria-hidden="true" />
                    )}
                    {i < path.length - 1 ? (
                      <button
                        type="button"
                        className={styles.crumbBtn}
                        title={NODES[id].name}
                        onClick={() => fly(id)}
                      >
                        {label(id)}
                      </button>
                    ) : (
                      <CurrentCrumb title={NODES[id].name} name={label(id)} />
                    )}
                  </motion.li>
                ))}
              </AnimatePresence>
            </ol>
          </motion.nav>

          <div className={styles.actions} data-overlay="">
            {controller ? actions : <AskButton />}
            <button
              type="button"
              className={styles.tour}
              aria-label={touring ? 'Parar tour' : 'Iniciar tour'}
              aria-pressed={touring}
              onClick={() => engineRef.current?.toggleTour()}
            >
              <span className={styles.tourIcon} aria-hidden="true">
                {touring ? <Pause size={16} strokeWidth={1.75} /> : <Play size={16} strokeWidth={1.75} />}
              </span>
              <span className={styles.tourLabels}>
                <span data-on={!touring}>Iniciar tour</span>
                <span data-on={touring}>Parar tour</span>
              </span>
            </button>

            <IconButton
              label={showDetails ? 'Ocultar detalhes' : 'Mostrar detalhes'}
              active={showDetails}
              icon={PanelRight}
              onClick={() => setDetails(!showDetails)}
            />
          </div>

          <div data-overlay="" className={styles.mapDock}>
            {typeof filters === 'function' ? filters(() => engineRef.current?.fitAll(), fly) : filters}
            {currentDoc && !showDetails && (
              <button
                type="button"
                className={styles.readBtn}
                aria-label={'Abrir ' + currentDoc.doc.id}
                title={'Abrir ' + currentDoc.doc.id}
                onClick={() => readTask(app, currentDoc)}
              >
                <BookOpen size={15} />
                <span>Abrir {currentDoc.doc.id}</span>
              </button>
            )}
          </div>
          <HoverCard store={hoverStore} model={model} panelRef={panelRef} measure={measure} />

          <div
            className={styles.mini}
            data-visible={zoomed && !changes.hideMini}
            data-overlay=""
            aria-hidden="true"
          >
            <canvas
              ref={miniRef}
              aria-label="Minimapa"
              className={styles.miniCanvas}
              onPointerDown={onMini}
              onPointerMove={onMini}
            />
          </div>
          <p className={styles.hint} data-hidden={touched || zoomed} aria-hidden="true">
            <span className={styles.hintFine}>Role para ampliar · Arraste para mover</span>
            <span className={styles.hintCoarse}>Use a pinça para ampliar ou toque para aproximar.</span>
          </p>

          <ButtonGroup label="Zoom do mapa" className={styles.zoom} data-overlay="">
            <button
              type="button"
              aria-label="Diminuir zoom"
              title="Diminuir zoom (−)"
              onClick={() => engineRef.current?.zoomBy(1 / 1.6)}
            >
              <Minus size={16} strokeWidth={1.75} aria-hidden="true" />
            </button>
            <span data-testid="map-zoom" ref={readoutRef} className={styles.readout} aria-hidden="true">
              1.0×
            </span>
            <button
              type="button"
              aria-label="Aumentar zoom"
              title="Aumentar zoom (+)"
              onClick={() => engineRef.current?.zoomBy(1.6)}
            >
              <Plus size={16} strokeWidth={1.75} aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="Enquadrar tudo"
              title="Enquadrar tudo (0)"
              disabled={!zoomed && path.length === 1}
              onClick={() => engineRef.current?.fitAll()}
            >
              <Maximize2 size={15} strokeWidth={1.75} aria-hidden="true" />
            </button>
          </ButtonGroup>
        </div>
        <p id={hintId} className={styles.srOnly}>
          Use as setas para selecionar um item. Enter aproxima ou abre o trecho, Escape volta um nível, mais e
          menos ajustam o zoom e 0 mostra o mapa completo.
        </p>

        {showDetails && (
          <aside
            className={styles.panel}
            data-testid="map-detail"
            aria-label="Detalhes da seleção"
            ref={detailRef}
          >
            <div className={styles.scope}>
              <button
                type="button"
                className={styles.closeDetail}
                aria-label="Fechar painel de detalhes"
                onClick={() => setDetails(false)}
              >
                <X size={16} />
              </button>
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.div
                  key={scope}
                  className={styles.scopeInner}
                  initial={riseIn}
                  animate={{ opacity: 1, y: 0 }}
                  exit={
                    reduce
                      ? { opacity: 0, transition: { duration: 0 } }
                      : { opacity: 0, transition: { duration: duration.instant } }
                  }
                  transition={t(duration.standard)}
                >
                  <span className={styles.scopeKind}>
                    {scopeNode.label}
                    {task && ' · ' + task.doc.id}
                  </span>
                  <span className={styles.scopeName} title={scopeNode.name}>
                    {scopeNode.name}
                  </span>
                </motion.div>
              </AnimatePresence>
            </div>
            {!task && currentDoc && (
              <div className={styles.docSection}>
                <div className={styles.who}>
                  <StatusLabel doc={currentDoc.doc} />
                </div>
                <p className="muted">{PROJECTS[currentDoc.project].brief}</p>
                <button
                  type="button"
                  className={styles.readBtn}
                  aria-label={'Abrir ' + currentDoc.doc.id}
                  title={'Abrir ' + currentDoc.doc.id}
                  onClick={() => readTask(app, currentDoc)}
                >
                  <BookOpen size={15} />
                  <span>Abrir {currentDoc.doc.id}</span>
                </button>
              </div>
            )}
            {task ? (
              <div className={styles.docSection}>
                <div className={styles.who}>
                  <StatusLabel doc={task.doc} /> · {task.doc.kind}
                </div>
                <button type="button" className={styles.readBtn} onClick={() => readTask(app, task)}>
                  <BookOpen size={15} />
                  Abrir {task.doc.id}
                </button>
              </div>
            ) : !currentDoc || stats.total > 1 ? (
              <div className={styles.kpiMain}>
                <span className={styles.kpiLabel}>
                  {!scope ? 'Aprovados no mapa' : 'Documentos aprovados'}
                </span>
                <span className={styles.kpiValue}>
                  <Roll text={`${pct}%`} />
                  <span className={styles.fraction}>
                    {stats.approved} de {stats.total}
                  </span>
                </span>
                <span className={styles.track} aria-hidden="true">
                  <span className={styles.fill} style={{ width: `${pct}%` }} />
                </span>
              </div>
            ) : null}
            {detailContent}
            <dl className={styles.kpis}>
              {task ? (
                <div>
                  <dt>Versão</dt>
                  <dd>v{task.doc.version}</dd>
                </div>
              ) : (
                <div>
                  <dt>Docs</dt>
                  <dd>
                    <Roll text={formatCount(stats.total)} />
                  </dd>
                </div>
              )}
              <div>
                <dt>Trechos</dt>
                <dd>
                  <Roll text={formatCount(stats.passages)} />
                </dd>
              </div>
              <div>
                <dt>Avisos</dt>
                <dd data-alert={stats.issues > 0}>
                  <Roll text={formatCount(stats.issues)} />
                </dd>
              </div>
            </dl>
            {!task && (
              <div className={styles.people}>
                <div className={styles.peopleHead}>
                  <span>Tipos de documento</span>
                  <span className={styles.peopleCount}>
                    <Roll text={formatCount(stats.people.length)} />
                  </span>
                </div>
                <ul
                  className={styles.stack}
                  aria-label={`${stats.people.length} tipos de documento · ${stats.people.map((p) => PEOPLE[p].name).join(', ')}`}
                >
                  <AnimatePresence initial={false} mode="popLayout">
                    {shownPeople.map((p) => (
                      <motion.li
                        key={p}
                        layout={reduce ? false : 'position'}
                        title={PEOPLE[p].name}
                        initial={reduce ? false : { opacity: 0, scale: 0.9 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={
                          reduce
                            ? { opacity: 0, transition: { duration: 0 } }
                            : { opacity: 0, scale: 0.9, transition: { duration: duration.fast } }
                        }
                        transition={reduce ? { duration: 0 } : spring.snappy}
                      >
                        <Face model={model} person={p} size={28} />
                      </motion.li>
                    ))}
                    {stats.people.length > shownPeople.length && (
                      <motion.li
                        key="more"
                        layout={reduce ? false : 'position'}
                        className={styles.more}
                        initial={reduce ? false : { opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={reduce ? { duration: 0 } : spring.snappy}
                      >
                        +{stats.people.length - shownPeople.length}
                      </motion.li>
                    )}
                  </AnimatePresence>
                </ul>
                <p className={styles.peopleNote}>{stats.people.map((p) => PEOPLE[p].name).join(' · ')}</p>
              </div>
            )}
            <div className={styles.panelNavigation}>
              <div className={styles.navGroup}>
                <div className={styles.navHead}>{scopeNode.childrenLabel}</div>
                {children.map((n) => {
                  const doc = n.kind === 3 ? TASKS[n.ref].doc : undefined
                  const name = doc ? doc.id + ' · ' + n.name : n.name
                  return (
                    <button
                      key={n.id}
                      type="button"
                      title={name}
                      className={styles.navLink}
                      aria-label={'Explorar ' + name}
                      onClick={() => fly(n.id)}
                    >
                      <span>{name}</span>
                      <ChevronRight size={14} />
                    </button>
                  )
                })}
                {task?.passages.map((p, i) => (
                  <button
                    key={p.id}
                    type="button"
                    className={styles.navLink}
                    title={'Abrir seção · ' + task.checklist[i]}
                    onClick={() => readTask(app, task, p)}
                  >
                    <span>{task.checklist[i]}</span>
                    <ChevronRight size={14} />
                  </button>
                ))}
                {task && !task.passages.length && (
                  <p className={styles.peopleNote}>Nenhum trecho disponível.</p>
                )}
                {task?.issues.map((i) => (
                  <button
                    key={i.id}
                    type="button"
                    className={styles.reviewLink}
                    onClick={() => readTask(app, task)}
                  >
                    {i.type} · {i.title}
                  </button>
                ))}
              </div>
              {neighbors.length > 0 && (
                <div className={styles.navGroup}>
                  <div className={styles.navHead}>Relações · {neighbors.length}</div>
                  {neighbors.map(({ link, outgoing, id, title }) => {
                    const origin =
                      link.origin === 'code'
                        ? 'Sugestão por código'
                        : link.origin === 'relation'
                          ? link.type + ' · Notion'
                          : 'Referência no texto'
                    const direction = outgoing ? 'Aponta para' : 'Vem de'
                    return (
                      <button
                        key={JSON.stringify([link.from, link.to, link.propertyId])}
                        className={styles.relatedLink}
                        onClick={() => app.go({ ...loc, document: id })}
                        title={direction + ' · ' + title}
                      >
                        <span>
                          <small data-inferred={link.origin === 'code'}>
                            {direction} · {origin}
                          </small>
                          {title}
                        </span>
                        <BookOpen size={14} />
                      </button>
                    )
                  })}
                </div>
              )}
              {(!scope || scopeNode.kind === 'area' || scopeNode.kind === 'front') &&
                unlinked &&
                unlinked.length > 0 && (
                  <div className={styles.navGroup}>
                    <div className={styles.navHead}>Apoio sem vínculo · {unlinked.length}</div>
                    {unlinked.map((source) => (
                      <button
                        key={source.id}
                        className={styles.navLink}
                        title={source.title}
                        onClick={() => app.go({ ...loc, document: source.id })}
                      >
                        <span>{source.title}</span>
                        <BookOpen size={14} />
                      </button>
                    ))}
                  </div>
                )}
            </div>
          </aside>
        )}
      </div>

      <div className={styles.srOnly}>
        <table>
          <caption>
            {model.methodology
              ? 'Documentos por área, frente e metodologia'
              : 'Documentos por caminho no mapa'}
          </caption>
          <thead>
            <tr>
              {model.methodology ? (
                <>
                  <th scope="col">Área</th>
                  <th scope="col">Frente</th>
                </>
              ) : (
                <th scope="col">Caminho</th>
              )}
              <th scope="col">{model.methodology ? 'Metodologia' : 'Documento'}</th>
              <th scope="col">Status no Notion</th>
              <th scope="col">Aprovados</th>
              <th scope="col">Avisos</th>
            </tr>
          </thead>
          <tbody>
            {PROJECTS.map((p, i) => {
              const st = model.stats(model.PROJECT_NODE[i])
              const ancestors = model
                .pathTo(model.PROJECT_NODE[i])
                .slice(0, -1)
                .map((n) => NODES[n])
              return (
                <tr key={p.id}>
                  {model.methodology ? (
                    <>
                      <td>{ancestors.find((n) => n.kind === 'area')?.name}</td>
                      <td>{ancestors.find((n) => n.kind === 'front')?.name}</td>
                    </>
                  ) : (
                    <td>{ancestors.map((n) => n.name).join(' › ')}</td>
                  )}
                  <th scope="row">{p.name}</th>
                  <td>{p.primary.status || 'Sem status'}</td>
                  <td>
                    {st.approved} de {st.total}
                  </td>
                  <td>{st.issues}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <p className={styles.srOnly} aria-live="polite">
        {live}
      </p>
    </section>
  )
}

export default SemanticZoom
