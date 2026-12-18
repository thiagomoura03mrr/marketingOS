import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { pages } from './catalog'
import { cases, type CaseId } from './model'
import type { Pane } from './ui'
import type { Location } from '../store'
import type { Viewport } from '../arc/zoom-engine'

type MapVisit = {
  history: Location[]
  index: number
  cameras: WeakMap<Location, { layout: string; camera: Viewport }>
}

// Each navigation entry gets its own view. The filters and panel positions never enter business data.
type View = {
  route: string
  from?: string
  scroll?: number
  panels?: Pane[]
  offsets?: number[]
  controls?: Record<string, string>
  map?: MapVisit
}
const cache = new Map<string, View>()
function view(): View | undefined {
  const item = cache.get(window.history.state?.mo)
  return item?.route === window.location.hash ? item : undefined
}
export function forgetViews() {
  cache.clear()
  if (window.history.state?.mo) cache.set(window.history.state.mo, { route: window.location.hash })
}
// Returning from an application or a decision restores the exact map and its own back stack.
export function useMapVisit() {
  const [visit, setVisit] = useState<MapVisit>(
    () =>
      view()?.map ?? {
        history: [{ page: 'Notion', notion: { map: true } }],
        index: 0,
        cameras: new WeakMap(),
      },
  )
  const cameras = useRef(visit.cameras)
  useEffect(() => {
    const entry = view()
    if (entry) entry.map = visit
  }, [visit])
  const { index, history } = visit
  const move = (by: number) => setVisit({ ...visit, index: index + by })
  const push = (loc: Location) => {
    const steps = [...history.slice(Math.max(0, index - 58), index + 1), loc]
    setVisit({ ...visit, history: steps, index: steps.length - 1 })
  }
  const replace = (patch: Partial<Location>) =>
    setVisit((prev) => ({
      ...prev,
      history: prev.history.map((loc, i) => (prev.index === i ? { ...loc, ...patch } : loc)),
    }))
  return {
    cameras,
    location: history[index],
    canBack: index > 0,
    canForward: index < history.length - 1,
    move,
    push,
    replace,
  }
}

export function useControl<T extends string>(name: string, initial: T) {
  const [value, set] = useState<T>(() => (view()?.controls?.[name] as T | undefined) ?? initial)
  const update = (v: T) => {
    const entry = view()
    if (entry) entry.controls = { ...entry.controls, [name]: v }
    set(v)
  }
  return [value, update] as const
}
export function useJourney(
  route: string,
  content: RefObject<HTMLElement | null>,
  panels: Pane[],
  restore: (panes: Pane[]) => void,
) {
  const going = useRef<string | null>(null)
  const [back, setBack] = useState<{ label: string; href: string }>()
  const leave = (target: string) => {
    if (target === route || !target.startsWith('#mvp')) return
    const entry = view()
    if (!entry) return
    entry.scroll = content.current?.scrollTop
    // Only readers can be restored. A confirmation must always be requested explicitly.
    entry.panels = panels.filter(
      (p) => p.kind === 'doc' || p.kind === 'ad' || p.kind === 'source' || p.kind === 'metric',
    )
    entry.offsets = Array.from(document.querySelectorAll('.mo-drawer[open]'), (d) => d.scrollTop)
    going.current = target
  }
  const previous = useRef<string | undefined>(undefined)
  useLayoutEffect(() => {
    let entry = view()
    if (!entry) {
      const id = crypto.randomUUID()
      entry = { route, from: going.current === route ? previous.current : undefined }
      window.history.replaceState({ ...window.history.state, mo: id }, '')
      cache.set(id, entry)
      if (cache.size > 80) cache.delete(cache.keys().next().value!)
    }
    previous.current = window.history.state.mo
    going.current = null
    const origin = entry.from && cache.get(entry.from)
    if (origin && /\/(decisoes|reunioes|mapa)\//.test(route)) {
      const [, page, id] = origin.route.split('/')
      const label =
        page === 'decisoes' && Object.hasOwn(cases, id)
          ? cases[id as CaseId].short
          : (pages[page as keyof typeof pages] ?? pages.hoje)
      setBack({ label, href: origin.route })
    } else setBack(undefined)
    const target = content.current
    target?.scrollTo(0, entry.scroll ?? 0)
    const active = target?.querySelector<HTMLElement>('[data-map] [role="application"]') ?? target
    active?.focus({ preventScroll: true })
    restore(entry.panels ?? [])
    const offsets = entry.offsets
    const frame = window.requestAnimationFrame(() => {
      if (offsets?.length)
        document.querySelectorAll('.mo-drawer[open]').forEach((d, i) => d.scrollTo(0, offsets[i] ?? 0))
    })
    return () => window.cancelAnimationFrame(frame)
  }, [route, content, restore])
  return { leave, back }
}
