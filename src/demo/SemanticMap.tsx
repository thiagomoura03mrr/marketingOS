import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, List, MessageCircle, Network } from 'lucide-react'
import { SemanticZoom, type MapController } from '../arc/SemanticZoom'
import { WorkModel } from '../arc/zoom-data'
import { mapTarget } from '../methods/path'
import type { Source } from '../notion/types'
import { useApp } from '../store'
import { IconButton } from '../ui'
import { decisionLink, link, methods, methodSections } from './catalog'
import { cases, diagnosis, fronts, type Front } from './model'
import { useControl, useMapVisit } from './navigation'
import { Select, useDemo } from './ui'

// Only the excerpts already present in the demo. No requests, Notion IDs or fabricated links.
const pages: Source[] = methods.map((m) => ({
  id: m.key,
  title: m.code.startsWith('M') ? m.code + ' · ' + m.title : m.title,
  layer: m.code.startsWith('M') ? 'Metodologia' : m.key === 'rotina' ? 'Rotina' : 'Governança',
  status: m.status,
  version: m.version,
  area: ['Marketing'],
  fronts: [fronts[m.front]],
  active: true,
  warnings: m.excerpt ? [] : ['Documento sem conteúdo'],
  snippets: methodSections(m),
  tags: [],
  owners: [],
  url: '',
  lastEdited: '',
  verification: '',
  importedAt: '',
}))
const chapters = methods
  .filter((m) => m.code.startsWith('M'))
  .map((m) => ({
    id: m.key,
    code: m.code,
    name: m.title,
    summary: m.excerpt || 'Sem conteúdo no documento.',
    related: [],
  }))
const unlinked = pages.filter((p) => p.layer !== 'Metodologia')

export function SemanticMap({ overlayOpen }: { overlayOpen: boolean }) {
  const { open, go, state } = useDemo()
  const [details, setDetails] = useControl<string>('details', 'hidden')
  const { changes } = useApp()
  const { location, cameras, push, replace, move, canBack, canForward } = useMapVisit()
  const frame = useRef<HTMLDivElement>(null)
  const [portrait, setPortrait] = useState(false)
  useLayoutEffect(() => {
    const el = frame.current!
    const measure = () => setPortrait(el.clientWidth < el.clientHeight * 0.92)
    measure()
    const watch = new ResizeObserver(measure)
    watch.observe(el)
    return () => watch.disconnect()
  }, [])
  const model = useMemo(() => WorkModel.fromMethods(pages, chapters, undefined, portrait), [portrait])
  const focus = model.NODES[mapTarget(model, location.mapPath)]
  const sourceId = focus.kind === 3 ? model.TASKS[focus.ref].sourceId : focus.sourceId
  const method = methods.find((m) => m.key === sourceId)
  const related = method?.related
  const front = method?.front ?? (Object.keys(fronts) as Front[]).find((key) => fronts[key] === focus.name)
  const contextual = related ? (
    <a className="mo-map-use" href={decisionLink(related)}>
      <small>{method?.status === 'Aprovado' && method.excerpt ? 'Decisão relacionada' : 'Questão em aberto'}</small>
      <span>
        {cases[related].title} <ArrowRight />
      </span>
      <small>{diagnosis(state, related)}</small>
    </a>
  ) : front ? (
    <a className="mo-map-use" href={link('mapa/' + front)}>
      <span>
        Explorar {fronts[front]} <ArrowRight />
      </span>
      <small>Documentos e decisões da frente</small>
    </a>
  ) : null
  const controller: MapController = {
    location,
    workspace: location,
    changes,
    overlayOpen,
    mapMemory: cameras,
    canBack,
    canForward,
    details: details === 'open',
    setDetails: (show) => setDetails(show ? 'open' : 'hidden'),
    go: (next) =>
      next.document ? open({ kind: 'doc', key: next.document, section: next.notion?.section?.heading }) : push(next),
    change: replace,
  }
  return (
    <div ref={frame} className="mo-semantic">
      <SemanticZoom
        model={model}
        pages={pages}
        unlinked={unlinked.filter((doc) => !front || doc.fronts.includes(fronts[front]))}
        detailContent={contextual}
        controller={controller}
        editing={false}
        menu={
          <>
            <IconButton icon={ArrowLeft} label="Voltar no mapa" disabled={!canBack} onClick={() => move(-1)} />
            <IconButton icon={ArrowRight} label="Avançar no mapa" disabled={!canForward} onClick={() => move(1)} />
          </>
        }
        actions={
          <button
            className="ds-button is-primary"
            aria-label="Perguntar"
            onClick={() => open({ kind: 'ask', doc: method?.key, id: method?.related })}
          >
            <MessageCircle />
            <span>Perguntar</span>
          </button>
        }
        filters={(fit, fly) => (
          <nav className="mo-map-tools" aria-label="Visão do conhecimento">
            <button
              className="ds-chip"
              aria-current="page"
              aria-label="Mapa"
              title="Voltar à visão geral"
              onClick={fit}
            >
              <Network />
              Mapa
            </button>
            <a className="ds-chip" href={link('mapa/lista')}>
              <List />
              Lista
            </a>
            <Select<string>
              label="Explorar frente"
              options={[['', 'Frentes'], ...Object.entries(fronts).map(([id, label]) => [id, label] as const)]}
              value=""
              onSelect={(key) => {
                if (!key) return
                const node = model.NODES.find((n) => n.kind === 'front' && n.name === fronts[key as Front])
                if (node) fly(node.id)
                else go('mapa/' + key)
              }}
            />
          </nav>
        )}
      />
    </div>
  )
}
