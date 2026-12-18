import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import type { Viewport } from './arc/zoom-engine'
import type { MeetingSection } from './meetings/types'
import type { Snippet } from './notion/types'
import { readMapPreferences, writeMapPreferences, type CustomView } from './methods/preferences'
import { defaultView, type MapView } from './methods/projection'

export type Location = {
  page: 'Notion'
  // Each step is an occurrence key within the previous parent.
  mapPath?: string[]
  mapView?: MapView
  document?: string
  query?: string
  archived?: boolean
  notion?: {
    map?: boolean
    front?: string
    status?: string
    layer?: string
    warnings?: boolean
    folded?: string[]
    foldedResults?: string[]
    version?: number
    quote?: string
    section?: Snippet
  }
}
export const home: Location = { page: 'Notion' }
export const methodHome: Location = { ...home, notion: { map: true } }
type Panel = { type: 'ask' | 'settings' | 'help' } | { type: 'meetings'; section?: MeetingSection }
type Entry = { location: Location; origin?: Location; panels: Panel[] }

const preferencesKey = 'murano.map.preferences.v1'
function loadPreferences() {
  try {
    const stored = localStorage.getItem(preferencesKey) ?? localStorage.getItem('murano.preview.v1')
    const prefs = stored && JSON.parse(stored)
    // Keep only display preferences, even when upgrading from the former local catalog.
    return { reduce: prefs?.reduce === true, hideMini: prefs?.hideMini === true }
  } catch {
    return { reduce: false, hideMini: false }
  }
}

export function routeFor(hash: string): Location {
  const target = hash.match(/^#(?:documentos|notion)(?:\/([a-f\d]{32}))?$/i)
  return target ? { ...home, document: target[1]?.toLowerCase() } : { ...methodHome }
}

function useWorkspace() {
  // This preview has its own browser history. Keep it out of the map and reader stacks.
  const previewRoute = () => window.location.hash.match(/^#(?:design-system|mvp)(?:\/(.*))?$/)?.[0] ?? null
  const [designPreview, setDesignPreview] = useState(previewRoute)
  // The history entries own their last free camera position. No render is
  // needed while moving, and discarded entries release their snapshots.
  const mapMemory = useRef(new WeakMap<Location, { layout: string; camera: Viewport }>())
  const [changes, setChanges] = useState(loadPreferences)
  const [failure, setFailure] = useState(false)
  useEffect(() => {
    try {
      localStorage.setItem(preferencesKey, JSON.stringify(changes))
      setFailure(false)
    } catch {
      setFailure(true)
    }
  }, [changes])
  const [structures, setStructures] = useState(readMapPreferences)
  const initialLocation = (hash: string) => {
    const route = routeFor(hash)
    return route.notion?.map ? { ...route, mapView: structures.active } : route
  }
  const [stack, setStack] = useState(() => ({
    past: [] as Entry[],
    now: {
      location: initialLocation(window.location.hash),
      panels: window.location.hash === '#reunioes' ? [{ type: 'meetings' }] : [],
    } as Entry,
    next: [] as Entry[],
  }))
  const { past, now, next } = stack
  const { location, panels } = now
  // A document is an overlay. Its origin keeps the same location object, including
  // the camera and list scroll keys, across links, version changes and history.
  const workspace = location.document ? now.origin ?? home : location
  const panel = panels.at(-1)
  const overlayOpen = !!location.document || !!panel
  const [wide, setWide] = useState(false)
  // Keep the original map location as the key for the camera snapshot.
  // Visiting a document never replaces either view's last position.
  const views = useRef<{ map?: Location; list?: Location }>({})
  const focusSwitcher = useRef(false)
  const scrollMemory = useRef(new WeakMap<Location, number>())
  useLayoutEffect(() => {
    if (!location.document) views.current[location.notion?.map ? 'map' : 'list'] = location
  }, [location])

  function switchView(map: boolean) {
    if (!location.document && !!location.notion?.map === map) return
    const previous = map ? views.current.map : views.current.list
    if (previous) return go(previous)
    if (map) return go({ ...methodHome, mapView: structures.active })
    const front = views.current.map?.notion?.front
    go(front && front !== 'Sem frente' ? { ...home, notion: { front } } : { ...home })
  }

  const [notice, setNotice] = useState('')
  const timer = useRef(0)
  const notify = (message: string) => {
    setNotice(message)
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setNotice(''), 3000)
  }
  function go(loc: Location) {
    setStack((s) => ({
      past: [...s.past.slice(-59), { ...s.now, panels: [] }],
      now: {
        location: loc,
        origin: loc.document ? (s.now.location.document ? s.now.origin ?? home : s.now.location) : undefined,
        panels: [],
      },
      next: [],
    }))
  }
  function change(update: Partial<Location>) {
    setStack((s) => ({ ...s, now: { ...s.now, location: { ...s.now.location, ...update } } }))
  }
  function applyStructure(active: MapView, saved: CustomView[]) {
    const data = { active, saved }
    setStructures(data)
    if (!writeMapPreferences(data)) notify('A estrutura será usada somente nesta sessão.')
    // Keep a single definition per saved view, including the origins of open readers.
    // Preserve the object identity (and camera) of unaffected entries.
    function refresh(loc: Location): Location {
      const view = loc.mapView
      if (view?.mode !== 'custom') return loc
      const current = saved.find(s => s.id === view.id)
      if (JSON.stringify(current) === JSON.stringify(view)) return loc
      return { ...loc, mapView: current ?? defaultView, mapPath: undefined }
    }
    const reconcile = (entry: Entry): Entry => ({
      ...entry, location: refresh(entry.location), origin: entry.origin && refresh(entry.origin),
    })
    setStack(s => {
      const past = s.past.map(reconcile)
      const now = reconcile(s.now)
      if (JSON.stringify(now.location.mapView) === JSON.stringify(active))
        return { past, now, next: s.next.map(reconcile) }
      const location = { ...now.location, mapView: active, mapPath: undefined }
      return { past: [...past.slice(-59), now], now: {location, panels: []}, next: [] }
    })
  }
  function back() {
    setStack((s) =>
      s.past.length ? { past: s.past.slice(0, -1), now: s.past.at(-1)!, next: [s.now, ...s.next] } : s,
    )
  }
  function forward() {
    setStack((s) => (s.next.length ? { past: [...s.past, s.now], now: s.next[0], next: s.next.slice(1) } : s))
  }
  function backToSources() {
    setStack((s) => {
      const index = s.past.findLastIndex((entry) => !entry.location.document)
      if (index === -1)
        return { past: [], now: { location: s.now.origin ?? home, panels: [] }, next: [...s.past, s.now, ...s.next] }
      return {
        past: s.past.slice(0, index),
        now: s.past[index],
        next: [...s.past.slice(index + 1), s.now, ...s.next],
      }
    })
  }
  function open(p: Panel) {
    setStack((s) => ({ ...s, now: { ...s.now, panels: [...s.now.panels, p] } }))
    setWide(false)
  }
  function close(all = false) {
    setStack((s) => ({ ...s, now: { ...s.now, panels: all ? [] : s.now.panels.slice(0, -1) } }))
  }
  useEffect(() => {
    function navigate() {
      const preview = previewRoute()
      setDesignPreview(preview)
      if (preview) {
        close(true)
        return
      }
      if (designPreview && window.location.hash === (location.notion?.map ? '#metodologias' : '#documentos')) return
      if (window.location.hash === '#reunioes') {
        setStack(s => ({ ...s, now: { ...s.now, panels: [{ type: 'meetings' }] } }))
        return
      }
      go(initialLocation(window.location.hash))
    }
    window.addEventListener('hashchange', navigate)
    return () => window.removeEventListener('hashchange', navigate)
  }, [structures.active, designPreview, location])
  return {
    designPreview,
    location,
    workspace,
    overlayOpen,
    previousDocument: !!past.at(-1)?.location.document,
    nextDocument: !!next[0]?.location.document,
    mapMemory,
    panel,
    panels,
    go,
    change,
    back,
    backToSources,
    forward,
    canBack: !!past.length,
    canForward: !!next.length,
    open,
    close,
    wide,
    setWide,
    switchView,
    savedStructures: structures.saved,
    applyStructure,
    focusSwitcher,
    scrollMemory,
    notice,
    notify,
    changes,
    setChanges,
    failure,
  }
}
const Context = createContext<ReturnType<typeof useWorkspace> | null>(null)
export function Provider({ children }: { children: ReactNode }) {
  const state = useWorkspace()
  return <Context.Provider value={state}>{children}</Context.Provider>
}
export const useApp = () => useContext(Context)!
