import { lazy, Suspense, useMemo, useState, useSyncExternalStore } from 'react'
import { CalendarClock, CircleAlert, ShieldCheck } from 'lucide-react'
import { WorkModel } from '../arc/zoom-data'
import { Dialog } from '../arc/dialog'
import { StructureButton, StructureEditor } from './Structure'
import { defaultView, groupNames, linksWithin, project, visibleLinks } from './projection'
import { mapTarget } from './path'
import { Alert } from '../arc/alert'
import { Button } from '../arc/button'
import { ViewSelector, WorkspaceDock, WorkspaceHeader } from '../WorkspaceMenu'
import { Skeleton } from '../arc/skeleton'
import type { MethodMap, Source } from '../notion/types'
import { home, useApp } from '../store'
import { Empty, Select, Tip } from '../ui'
import '../map.css'
import './methods.css'

const SemanticZoom = lazy(() => import('../arc/SemanticZoom'))
const portrait = window.matchMedia('(orientation: portrait)')
function watchOrientation(update: () => void) {
  portrait.addEventListener('change', update)
  return () => portrait.removeEventListener('change', update)
}
type Props = {
  sources: Source[]
  methods?: MethodMap
  loading: boolean
  needsConnection: boolean
  error?: string | null
  onRetry: () => void
}
const support = [
  { layer: 'Governança', icon: ShieldCheck },
  { layer: 'Rotina', icon: CalendarClock },
] as const

export function Methods({
  sources: originals,
  methods,
  loading,
  error,
  needsConnection,
  onRetry,
}: Props) {
  const { go, change, workspace: location, open } = useApp()
  const stackGroups = useSyncExternalStore(watchOrientation, () => portrait.matches)
  const { front, warnings } = location.notion ?? {}
  const view = location.mapView ?? defaultView
  const [editing, setEditing] = useState(false)
  const sources = methods?.sources ?? originals
  const preset = view.mode === 'methods'
  const selectedIds =
    view.mode === 'notion' ? methods?.catalog?.views.find((v) => v.id === view.viewId)?.pageIds : undefined
  const available = useMemo(() => {
    if (!selectedIds) return sources
    const ids = new Set(selectedIds)
    return sources.filter((s) => ids.has(s.id))
  }, [sources, selectedIds])
  const fronts = [...new Set(available.flatMap((s) => groupNames(s.fronts, 'Sem frente')))].sort()
  const pages = useMemo(
    () => sources.map((s) => ({ ...s, snippets: methods?.excerpts[s.id] ?? [] })),
    [methods, sources],
  )
  // Camera and drawer state must never rebuild the world.
  const { model, problem } = useMemo(() => {
    if (!methods) return {}
    try {
      const tree = project(pages, methods, view, front, warnings)
      tree.layerColors = Object.fromEntries(
        (methods.catalog?.properties ?? [])
          .filter((p) => p.role === 'layer')
          .flatMap((p) => (p.options ?? []).flatMap((v) => (v.color ? [[v.name, v.color]] : []))),
      )
      return { model: WorkModel.fromTree(pages, tree, stackGroups) }
    } catch (e) {
      return { problem: e instanceof Error ? e.message : 'Não foi possível aplicar esta estrutura.' }
    }
  }, [methods, pages, view, front, warnings, stackGroups])
  const scope = model ? mapTarget(model, location.mapPath) : 0
  const branch = model ? model.pathTo(scope).map((i) => model.NODES[i]) : []
  const scopeIds =
    !preset && model && scope ? new Set(model.tasksOf(scope).map((i) => model.TASKS[i].sourceId)) : undefined
  const links = useMemo(() => {
    const all = methods?.links ?? []
    // The preset includes linked supports even when only their method has a warning.
    return preset ? all : visibleLinks(linksWithin(available, all, front, warnings), view)
  }, [methods, view, available, preset, front, warnings])
  const area = branch.find((n) => n.kind === 'area')?.name
  const selectedFront = branch.find((n) => n.kind === 'front')?.name ?? front
  const selection = available.filter(
    (s) =>
      (!scopeIds || scopeIds.has(s.id)) &&
      (!area || groupNames(s.area, 'Sem área').includes(area)) &&
      (!selectedFront || groupNames(s.fronts, 'Sem frente').includes(selectedFront)),
  )
  const flagged = selection.filter((s) => (!preset || s.layer === 'Metodologia') && s.warnings.length).length
  const linked = new Set(methods?.methods.flatMap((m) => m.related))
  const unlinked =
    !preset || warnings ? [] : selection.filter((s) => s.layer !== 'Metodologia' && !linked.has(s.id))
  function filter(next: { front?: string; warnings?: boolean }) {
    change({ mapPath: undefined, notion: { map: true, ...next } })
  }
  const list = (layer: string) => {
    const name = selectedFront ?? front
    go({ ...home, notion: { layer, front: name === 'Sem frente' ? undefined : name } })
  }
  const controls = (
    <div className="filters method-filters">
      <ViewSelector />
      <StructureButton data={methods} view={view} />
      {(fronts.length > 1 || front) && (
        <Select
          small
          label={
            methods?.catalog?.properties.find((p) => p.role === 'fronts' && p.name !== 'Frente')?.name ??
            'Frentes'
          }
          value={front}
          choices={fronts.map((value) => ({ name: value, value }))}
          update={(front) => filter({ front, warnings })}
        />
      )}
      {preset &&
        support.map(({ layer, icon: Icon }) => {
          const count = selection.filter((s) => s.layer === layer).length
          return (
            count > 0 && (
              <Tip key={layer} label={layer + ' · ' + count}>
                <Button
                  className="btn glass"
                  aria-label={layer + ' ' + count}
                  data-kind={layer}
                  onClick={() => list(layer)}
                >
                  <Icon size={15} />
                  {layer} {count}
                </Button>
              </Tip>
            )
          )
        })}
      {(flagged > 0 || warnings) && (
        <Tip label={preset ? 'Metodologias com avisos' : 'Documentos com avisos'}>
          <Button
            className={'btn glass' + (warnings ? ' selected' : '')}
            aria-pressed={!!warnings}
            aria-label="Só com avisos"
            onClick={() =>
              change({
                mapPath: preset
                  ? branch.filter((n) => n.kind === 'area' || n.kind === 'front').map((n) => n.key)
                  : location.mapPath,
                notion: { map: true, front, warnings: !warnings },
              })
            }
          >
            <CircleAlert size={15} className="amber" />
            Avisos {flagged}
          </Button>
        </Tip>
      )}
    </div>
  )
  const fallback = <Skeleton className="p-8" label="Abrindo o mapa" />
  const emptyTitle =
    problem ??
    (error
      ? 'Mapa indisponível'
      : needsConnection
        ? 'Conecte o Notion para abrir o mapa'
        : !preset
          ? 'Nenhum documento nesta seleção'
          : front || warnings
            ? 'Nenhuma metodologia nesta seleção'
            : 'Nenhuma metodologia ativa no Notion')
  return (
    <Dialog open={editing} onOpenChange={setEditing}>
      <div className="map-area method-map immersive">
        {error && (
          <Alert tone="warning" role="alert">
            {error} <button onClick={onRetry}>Tentar novamente</button>
          </Alert>
        )}
        {!model?.PROJECTS.length && <WorkspaceHeader />}
        {model?.PROJECTS.length ? (
          <Suspense fallback={fallback}>
            <SemanticZoom
              model={model}
              filters={controls}
              unlinked={unlinked}
              links={links}
              pages={pages}
              editing={editing}
            />
          </Suspense>
        ) : !error && (loading || !methods) ? (
          fallback
        ) : (
          <div className="map-empty">
            <Empty text={emptyTitle}>
              {(front || warnings) && (
                <Button className="btn" onClick={() => filter({})}>
                  Limpar filtros
                </Button>
              )}
              {needsConnection ? (
                <Button className="btn primary" onClick={() => open({ type: 'settings' })}>
                  Abrir configurações
                </Button>
              ) : (
                <Button className="btn primary" onClick={() => go(home)}>
                  Ver documentos
                </Button>
              )}
            </Empty>
          </div>
        )}
        {!model?.PROJECTS.length &&
          (methods && sources.length ? (
            <div className="toolbar-surface workspace-dock">
              <ViewSelector />
              <StructureButton data={methods} view={view} />
            </div>
          ) : (
            <WorkspaceDock />
          ))}
        {methods && (
          <StructureEditor view={view} data={methods} pages={pages} close={() => setEditing(false)} />
        )}
      </div>
    </Dialog>
  )
}
