import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { useApp } from '../store'
import { allowedLayers, type Report, type Source, type SyncState } from './types'

export async function request<T>(path: string, signal?: AbortSignal, post = false): Promise<T> {
  const timeout = AbortSignal.timeout(15000)
  const res = await fetch('/api/notion/' + path, {
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    method: post ? 'POST' : 'GET',
    headers: { 'X-MarketingOS': '1' },
    cache: 'no-store',
  })
  if (!res.ok) throw new Error('Falha na consulta local')
  return res.json()
}

const sort = new Intl.Collator('pt-BR', { sensitivity: 'base', numeric: true })

export function syncSummary({ added, updated, removed, unchanged }: Report) {
  if (!added && !updated && !removed)
    return unchanged === 1 ? '1 documento sem alteração' : unchanged + ' documentos sem alteração'
  return [
    added && added + (added === 1 ? ' novo' : ' novos'),
    updated && updated + (updated === 1 ? ' atualizado' : ' atualizados'),
    removed && removed + (removed === 1 ? ' removido' : ' removidos'),
  ].filter(Boolean).join(' · ')
}

// The document list, map and settings share a single poller. Closing the settings
// drawer never cancels a manual import or resets the list, search or camera.
function useSync() {
  const { notify, panel, designPreview } = useApp()
  const demo = !!designPreview?.startsWith('#mvp')
  const [state, setState] = useState<SyncState>()
  const [all, setAll] = useState<Source[]>()
  const [layers, setLayers] = useState<readonly string[]>(allowedLayers)
  const [serverError, setServerError] = useState(false)
  const [syncing, setSyncing] = useState(false)
  const manual = useRef(false)
  const lastRefresh = useRef<string | undefined>(undefined)
  const timer = useRef(0)
  const controller = useRef<AbortController | null>(null)

  const inspect = useCallback(async function inspect(post = false) {
    clearTimeout(timer.current)
    controller.current?.abort()
    controller.current = new AbortController()
    const { signal } = controller.current
    if (post) {
      manual.current = true
      setSyncing(true)
    }
    let delay = 15000
    try {
      const value = await request<SyncState>(post ? 'sync' : 'status', signal, post)
      if (signal.aborted) return
      if (value.progress) delay = 700
      const version = value.report?.at || 'empty'
      if (lastRefresh.current !== version || (post && !value.progress)) {
        const sources = await request<Source[]>('documents', signal)
        if (signal.aborted) return
        const order: readonly string[] = value.layers ?? allowedLayers
        setLayers(order)
        setAll(
          sources
            .filter((s) => order.includes(s.layer))
            .sort((a, b) => order.indexOf(a.layer) - order.indexOf(b.layer) || sort.compare(a.title, b.title)),
        )
        lastRefresh.current = version
      }
      // Commit a successful report alongside the list for that version.
      setState(value)
      setServerError(false)
    } catch {
      if (!signal.aborted) setServerError(true)
    } finally {
      if (!signal.aborted) {
        setSyncing(false)
        timer.current = window.setTimeout(() => void inspect(), delay)
      }
    }
  }, [])

  useEffect(() => {
    if (demo) return
    void inspect()
    return () => {
      controller.current?.abort()
      clearTimeout(timer.current)
    }
  }, [inspect, demo])

  const busy = syncing || (!serverError && !!state?.progress)
  useEffect(() => {
    if (busy || !manual.current) return
    manual.current = false
    if (panel?.type === 'settings') return
    if (serverError || state?.error) notify('Falha ao sincronizar. Confira a conexão em Configurações.')
    else if (state?.report) notify('Sincronização concluída · ' + syncSummary(state.report))
  }, [busy, state, serverError, notify, panel])

  const retry = useCallback(() => inspect(), [inspect])
  const sync = useCallback(() => inspect(true), [inspect])
  return { state, all, busy, serverError, retry, sync, layers }
}

const Context = createContext<ReturnType<typeof useSync> | null>(null)

export function SyncProvider({ children }: { children: ReactNode }) {
  const value = useSync()
  return <Context.Provider value={value}>{children}</Context.Provider>
}

export const useNotionSync = () => useContext(Context)!
