import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ChevronsDownUp, ChevronsUpDown, CircleAlert, X } from 'lucide-react'
import { Alert } from '../arc/alert'
import { Button } from '../arc/button'
import { Kbd } from '../arc/kbd'
import { SearchField } from '../arc/search-field'
import SegmentedControl from '../arc/segmented-control'
import { Skeleton } from '../arc/skeleton'
import { home, useApp } from '../store'
import { WorkspaceDock } from '../WorkspaceMenu'
import { WorkspaceFrame } from '../WorkspaceFrame'
import { Methods } from '../methods/Methods'
import { Empty, Select } from '../ui'
import { DocumentDrawer } from './DocumentDrawer'
import { historical, type MethodMap, type Source } from './types'
import { request, useNotionSync } from './Sync'
import { documentGroups, frontsOf } from './documentGroups'
import { DocumentGroup } from './DocumentGroup'
import './notion.css'

const sort = new Intl.Collator('pt-BR', { sensitivity: 'base', numeric: true })
const choices = (list: string[]) =>
  [...new Set(list)]
    .filter(Boolean)
    .sort(sort.compare)
    .map((value) => ({ value, name: value }))
const caption = (n: number) => (n === 1 ? '1 documento' : n + ' documentos')

export default function Notion() {
  const {
    workspace: loc,
    change,
    go,
    open: openPanel,
    overlayOpen,
    switchView,
    scrollMemory,
  } = useApp()
  const options = loc.notion ?? {}
  const { all, state, serverError, busy, retry, layers } = useNotionSync()
  const filters = (update: typeof options) => change({ notion: { ...options, foldedResults: undefined, ...update } })
  const [methods, setMethods] = useState<MethodMap>()
  const loadedMap = useRef<{ documents: Source[]; refresh: number } | null>(null)
  const [mapError, setMapError] = useState(false)
  const [result, setResult] = useState<{ query: string; ids: Set<string> }>()
  const [searchError, setSearchError] = useState(false)
  const [refresh, reload] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const pendingFocus = useRef(false)
  const report = state?.report
  const query = (loc.query || '').trim()
  const listing = !options.map
  const listRef = useRef<HTMLDivElement>(null)
  function retryLoading() {
    void retry()
    reload((n) => n + 1)
  }
  useEffect(() => {
    if (!options.map || !all) return
    if (loadedMap.current?.documents === all && loadedMap.current.refresh === refresh) return
    const controller = new AbortController()
    setMapError(false)
    request<MethodMap>('methods', controller.signal)
      .then((value) => {
        if (controller.signal.aborted) return
        loadedMap.current = { documents: all, refresh }
        setMethods(value)
      })
      .catch(() => {
        if (!controller.signal.aborted) setMapError(true)
      })
    return () => controller.abort()
  }, [options.map, all, refresh])
  useEffect(() => {
    if (!listing) return
    setSearchError(false)
    if (!query) {
      setResult(undefined)
      return
    }
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      request<Source[]>('documents?q=' + encodeURIComponent(query), controller.signal)
        .then((rows) => setResult({ query, ids: new Set(rows.map((s) => s.id)) }))
        .catch(() => {
          if (!controller.signal.aborted) setSearchError(true)
        })
    }, 130)
    return () => {
      controller.abort()
      clearTimeout(timer)
    }
  }, [listing, query, all, refresh])
  useEffect(() => {
    if (listing && pendingFocus.current && input.current) {
      input.current.focus()
      input.current.select()
      pendingFocus.current = false
    }
  }, [listing, all])
  function search() {
    if (options.map) {
      pendingFocus.current = true
      go({ ...home })
    } else {
      input.current?.focus()
      input.current?.select()
    }
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        overlayOpen ||
        e.defaultPrevented ||
        (e.target instanceof HTMLElement && e.target.closest('[role=menu],[role=dialog],dialog,select'))
      )
        return
      if (e.key === '?' && !(e.target instanceof HTMLElement && e.target.closest('input,textarea,[contenteditable=true]'))) {
        e.preventDefault()
        openPanel({ type: 'help' })
        return
      }
      if (e.key === 'Escape') {
        if (query) searchFor('')
        else if (listing) switchView(true)
        return
      }
      if (
        ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') ||
        (e.key === '/' && e.target !== input.current)
      ) {
        e.preventDefault()
        search()
      }
      if ((e.metaKey || e.ctrlKey) && e.key === '\\') {
        e.preventDefault()
        switchView(!options.map)
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  function open(id: string) {
    go({
      ...loc,
      document: id,
      notion: { ...options, version: undefined, quote: undefined, section: undefined },
    })
  }
  function searchFor(value: string) {
    change({ query: value, notion: { ...options, foldedResults: undefined } })
  }
  const docs = all ?? []
  const history = docs.filter(historical)
  const active = useMemo(() => all?.filter((d) => !historical(d)) ?? [], [all])
  const shown = loc.archived ? history : active
  const matching = shown.filter(
    (s) =>
      (!options.front || frontsOf(s).includes(options.front)) &&
      (!options.status || s.status === options.status) &&
      (!options.layer || s.layer === options.layer) &&
      (!query || result?.ids.has(s.id)),
  )
  const flagged = matching.filter((s) => s.warnings.length)
  const visible = options.warnings ? flagged : matching
  const groups = documentGroups(visible, layers)
  const total = groups.reduce((sum, group) => sum + group.count, 0)
  const frontCount = new Set(visible.flatMap(frontsOf)).size
  const groupSummary = frontCount > 1 ? ' em ' + frontCount + ' frentes' : ''
  const warnings = flagged.length
  const waiting = query && result?.query !== query
  const hasFilter = query || options.status || options.warnings || options.layer || options.front
  const foldedKey = hasFilter ? 'foldedResults' : 'folded'
  const folded = options[foldedKey] ?? []
  const foldOffset = useRef<number | null>(null)
  const setFolded = (ids: string[]) => {
    foldOffset.current = listRef.current?.scrollTop ?? 0
    change({ notion: { ...options, [foldedKey]: ids } })
  }
  const anyOpen = groups.some((group) => !folded.includes(group.id))
  const first = groups.find((group) => !folded.includes(group.id))?.sections[0]?.documents[0]
  const reset = () => change({ query: '', notion: { folded: options.folded } })
  const switchTab = (archived: boolean) => {
    change({ archived, notion: {}, query: '' })
    listRef.current?.scrollTo(0, 0)
  }
  // Returning through the dock, the reader or history restores the same result set.
  // Wait for asynchronous search before restoring the offset to avoid clamping it to zero.
  useLayoutEffect(() => {
    if (!listing || waiting || !all || !listRef.current) return
    listRef.current.scrollTop = foldOffset.current ?? scrollMemory.current.get(loc) ?? 0
    scrollMemory.current.set(loc, listRef.current.scrollTop)
    foldOffset.current = null
  }, [listing, waiting, all, loc, scrollMemory])
  const errors = serverError
    ? 'Não foi possível acessar o servidor local. Verifique se o MarketingOS está aberto.'
    : state?.error
  return (
    <WorkspaceFrame onSearch={all && (report || all.length) ? search : undefined}>
      <div className="notion-library">
        {options.map && (
          <Methods
            sources={active}
            methods={methods}
            error={mapError ? 'Não foi possível abrir o mapa.' : errors}
            loading={!all || (!report && busy)}
            needsConnection={state?.credential === 'missing' && !all?.length}
            onRetry={retryLoading}
          />
        )}
        <div
          hidden={!listing}
          className="ns-scroll"
          ref={listRef}
          onScroll={(event) => {
            if (listing && !waiting) scrollMemory.current.set(loc, event.currentTarget.scrollTop)
          }}
        >
          <div className="page-sheet ns-sheet">
            <div className="ns-heading">
              <h1>Base de processos</h1>
            </div>
            {errors && (
              <Alert tone="warning" className="ns-warning">
                {errors}{' '}
                {serverError ? (
                  <button onClick={retryLoading}>Tentar novamente</button>
                ) : (
                  <button onClick={() => openPanel({ type: 'settings' })}>Abrir configurações</button>
                )}
              </Alert>
            )}
            {!errors && (!state || !all || (!report && busy && !all.length)) && (
              <Skeleton className="ns-loading" label="Abrindo base" lines={5} />
            )}
            {all && !all.length && !report && !busy && !errors && (
              <Empty text="Nenhum documento importado">
                <Button className="btn primary" onClick={() => openPanel({ type: 'settings' })}>
                  Abrir configurações
                </Button>
              </Empty>
            )}
            {all && (report || all.length > 0) && (
              <>
                <div className="ns-tabs">
                  <SegmentedControl
                    label="Coleção"
                    options={[
                      {
                        value: 'active',
                        label: 'Ativos',
                        accessory: <span className="ns-total">{active.length}</span>,
                      },
                      {
                        value: 'history',
                        label: 'Histórico privado',
                        accessory: <span className="ns-total">{history.length}</span>,
                      },
                    ]}
                    value={loc.archived ? 'history' : 'active'}
                    onValueChange={(value) => switchTab(value === 'history')}
                  />
                  {(warnings > 0 || options.warnings) && (
                    <Button
                      className={'btn glass' + (options.warnings ? ' selected' : '')}
                      aria-pressed={!!options.warnings}
                      onClick={() => filters({ warnings: !options.warnings })}
                    >
                      <CircleAlert className="amber" size={15} />
                      {warnings} {warnings === 1 ? 'aviso' : 'avisos'}
                    </Button>
                  )}
                </div>
                <div className="ns-toolbar">
                  <SearchField
                    className="ns-search"
                    label="Buscar documentos"
                    aria-keyshortcuts="Control+k Meta+k /"
                    clearLabel="Limpar pesquisa"
                    ref={input}
                    placeholder="Buscar título ou conteúdo"
                    autoComplete="off"
                    maxLength={300}
                    shortcut={<Kbd keys="mod+k" />}
                    value={loc.query ?? ''}
                    onValueChange={searchFor}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && first && !waiting && !searchError) open(first.id)
                    }}
                  />
                  <Select
                    label="Frentes"
                    value={options.front}
                    choices={choices(shown.flatMap(frontsOf))}
                    update={(front) => filters({ front })}
                  />
                  <Select
                    label="Camadas"
                    value={options.layer}
                    choices={layers.filter((layer) => shown.some((p) => p.layer === layer))
                      .map((name) => ({ value: name, name }))}
                    update={(layer) => filters({ layer })}
                  />
                  <Select
                    label="Status"
                    value={options.status}
                    choices={choices(shown.map((p) => p.status))}
                    update={(status) => filters({ status })}
                  />
                </div>
                <div className="ns-count">
                  <span aria-live="polite">
                    {waiting && !searchError ? 'Buscando…' : searchError ? 'Erro de busca' : caption(total) + groupSummary}
                  </span>
                  {!!hasFilter && (
                    <button onClick={reset}>
                      Limpar filtros <X size={12} />
                    </button>
                  )}
                  {!waiting && !searchError && groups.length > 1 && (
                    <button
                      className="ns-fold"
                      onClick={() => setFolded(anyOpen ? groups.map((group) => group.id) : [])}
                    >
                      {anyOpen ? <ChevronsDownUp size={14} /> : <ChevronsUpDown size={14} />}
                      {anyOpen ? 'Recolher tudo' : 'Expandir tudo'}
                    </button>
                  )}
                </div>
                {searchError ? (
                  <Empty text="Busca local indisponível">
                    <Button className="btn" onClick={() => reload((v) => v + 1)}>
                      Tentar de novo
                    </Button>
                  </Empty>
                ) : !waiting && groups.length ? (
                  <div className="ns-list">
                    {groups.map((group) => (
                      <DocumentGroup
                        key={group.id}
                        group={group}
                        expanded={!folded.includes(group.id)}
                        toggle={() => setFolded(folded.includes(group.id)
                          ? folded.filter((id) => id !== group.id)
                          : [...folded, group.id])}
                        onOpen={open}
                      />
                    ))}
                  </div>
                ) : !waiting ? (
                  <Empty
                    text={
                      hasFilter
                        ? 'Nenhum documento com esses filtros'
                        : loc.archived
                          ? 'Nenhum documento no histórico'
                          : 'Nenhuma página ativa encontrada'
                    }
                  >
                    {hasFilter && (
                      <Button className="btn" onClick={reset}>
                        Limpar busca e filtros
                      </Button>
                    )}
                  </Empty>
                ) : null}
              </>
            )}
          </div>
        </div>
        {listing && <WorkspaceDock />}
        <DocumentDrawer />
      </div>
    </WorkspaceFrame>
  )
}
