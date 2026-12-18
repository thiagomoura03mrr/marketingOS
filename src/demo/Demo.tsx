import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronRight,
  PanelLeftOpen,
  RotateCcw,
  Search,
  X,
} from 'lucide-react'
import '../design-system/preview/foundations.css'
import '../design-system/preview/components.css'
import '../design-system/preview/examples.css'
import { Brand, MediaSnapshot, Modal } from '../design-system/preview/Frame'
import { active, ads, caseIds, cases, fronts, initial, norm, restore, storageKey, type State } from './model'
import { link, meetings, methods, navigation, pages, sources, version, type Page, type SourceKey } from './catalog'
import { Context, Row, Sheet, useDemo, type Pane, type Work } from './ui'
import { Decisions, Metric, Results, Today } from './Today'
import { AdDetail, Creatives } from './Creatives'
import { Approval, Decision, EditTask, Resolve } from './Decision'
import { DocumentDetail, Knowledge } from './Knowledge'
import { SemanticMap } from './SemanticMap'
import { BrandContext, EditBrand, Meetings, NewNote, Review, SourceDetail, Sources } from './Review'
import { Chat } from './Assistant'
import { forgetViews, useJourney } from './navigation'
import './demo.css'

type Hit = { title: string; sub?: string; terms?: string; page?: string; pane?: Pane }
function Finder() {
  const { state, close, go, open } = useDemo()
  const [text, setText] = useState('')
  const q = norm(text)
  const groups: [string, Hit[]][] = [
    [
      'Telas',
      Object.entries(pages).map(([page, title]) => ({
        page,
        title,
        terms: page === 'resultados' ? 'mídia receita roas' : page === 'criativos' ? 'Natal em prata campanha' : '',
      })),
    ],
    [
      'Decisões',
      caseIds.map((id) => ({
        title: cases[id].title,
        sub: cases[id].object,
        terms: cases[id].short,
        page: 'decisoes/' + id,
      })),
    ],
    [
      'Anúncios',
      (state.complete ? ads : ads.slice(0, 3)).map((ad) => ({
        title: ad.id + ' · ' + ad.name,
        terms: ad.piece + ' ' + ad.product,
        sub: state.labels[ad.id],
        pane: { kind: 'ad', id: ad.id },
      })),
    ],
    [
      'Documentos',
      methods.map((m) => ({
        title: version(m) + ' · ' + m.title,
        sub: fronts[m.front],
        terms: m.excerpt,
        pane: { kind: 'doc', key: m.key },
      })),
    ],
    ['Frentes', Object.entries(fronts).map(([key, title]) => ({ title, page: 'mapa/' + key }))],
    [
      'Reuniões',
      meetings.map((m) => ({
        title: m.title,
        sub: m.date,
        terms: m.lines.map((l) => l.text).join(' '),
        page: 'reunioes/' + m.id,
      })),
    ],
    [
      'Fontes',
      Object.entries(sources(state)).map(([key, item]) => ({
        title: item.title,
        sub: item.status,
        pane: { kind: 'source', key: key as SourceKey },
      })),
    ],
  ]
  const results = groups.flatMap(([label, items]) => {
    const hits = items.filter((i) => norm([i.title, i.sub, i.terms].join(' ')).includes(q))
    return hits.length ? [{ label, hits }] : []
  })
  return (
    <Modal label="Buscar no MarketingOS" close={close}>
      <div
        className="ds-find"
        onKeyDown={(e) => {
          const items = Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>('.ds-results button'))
          if (!items.length) return
          const i = items.indexOf(e.target as HTMLButtonElement)
          if (e.key === 'Enter' && i === -1) items[0].click()
          if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            e.preventDefault()
            items[e.key === 'ArrowDown' ? (i + 1) % items.length : i <= 0 ? items.length - 1 : i - 1].focus()
          }
        }}
      >
        <div className="ds-find-field">
          <Search />
          <input
            type="search"
            aria-label="Buscar no MarketingOS"
            placeholder="Buscar anúncio, decisão ou documento"
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <button className="ds-button is-icon" aria-label="Fechar busca" onClick={close}>
            <X />
          </button>
        </div>
        <div className="ds-results">
          {results.map(({ label, hits }) => (
            <section key={label} className="mo-hits">
              <span className="mo-note">{label}</span>
              {hits.map((hit) => (
                <button key={hit.title + hit.sub} onClick={() => (hit.pane ? open(hit.pane) : go(hit.page!))}>
                  <span>{hit.title}</span>
                  {hit.sub && <small>{hit.sub}</small>}
                  <ChevronRight />
                </button>
              ))}
            </section>
          ))}
        </div>
        {!results.length && <p>Nenhum resultado para “{text}”.</p>}
      </div>
    </Modal>
  )
}

function Panel({ pane, menu }: { pane: Pane; menu: () => React.ReactNode }) {
  const { open, close, clear, reset } = useDemo()
  switch (pane.kind) {
    case 'menu':
      return (
        <Modal label="Navegação" drawer close={close}>
          {menu()}
        </Modal>
      )
    case 'search':
      return <Finder />
    case 'demo':
      return (
        <Sheet title="Demonstração" compact>
          <p>
            Explore uma operação fictícia de 18 de dezembro de 2026. Os trechos das metodologias vêm de um recorte da
            Murano. Campanhas, valores, reuniões e respostas são exemplos.
          </p>
          <div className="dsx-card mo-list">
            <Row
              title="Revisar anúncios por classificar"
              sub="Teste como uma peça muda a leitura da campanha"
              href={link('decisoes/conceitos')}
              onClick={clear}
            />
            <Row
              title="Comparar critérios de escala"
              sub="Alterne a origem do ROAS e simule um orçamento"
              href={link('decisoes/vencedor')}
              onClick={clear}
            />
            <Row
              title="Propor uma revisão"
              sub="Compare a fala da reunião com a M04"
              href={link('reunioes/midia')}
              onClick={clear}
            />
          </div>
          <p className="mo-note">
            As mudanças ficam nesta aba. Nenhuma ação é enviada ao Notion, à mídia ou à equipe.
          </p>
          <div className="mo-tools">
            <button className="ds-button" onClick={() => open({ kind: 'reset' })}>
              <RotateCcw />
              Reiniciar exemplo
            </button>
            <a className="ds-button is-ghost" href="#design-system">
              Design System <ArrowUpRight />
            </a>
          </div>
        </Sheet>
      )
    case 'reset':
      return (
        <Sheet title="Reiniciar exemplo?" compact>
          <p>Os rascunhos, classificações e revisões desta demonstração voltarão ao estado inicial.</p>
          <div className="mo-tools">
            <button className="ds-button is-primary" onClick={reset}>
              Reiniciar demonstração
            </button>
            <button className="ds-button is-ghost" onClick={close}>
              Cancelar
            </button>
          </div>
        </Sheet>
      )
    case 'ad':
      return <AdDetail ad={ads.find((a) => a.id === pane.id)!} />
    case 'doc':
      return <DocumentDetail doc={pane.key} section={pane.section} />
    case 'source':
      return <SourceDetail source={pane.key} />
    case 'metric':
      return <Metric metric={pane.key} month={pane.month} />
    case 'task':
      return <EditTask id={pane.id} />
    case 'approve':
      return <Approval id={pane.id} />
    case 'postpone':
    case 'skip':
    case 'result':
      return <Resolve kind={pane.kind} id={pane.id} />
    case 'brand':
      return <EditBrand />
    case 'note':
      return <NewNote />
    case 'revision':
      return <Review line={pane.line} />
    case 'ask':
      return (
        <Sheet title="Assistente">
          <Chat inline id={pane.id} doc={pane.doc} question={pane.question} />
        </Sheet>
      )
  }
}

export default function Demo({ route, returnTo }: { route: string; returnTo: string }) {
  const [, key, arg] = route.split('/')
  const page = (Object.hasOwn(pages, key) ? key : 'hoje') as Page
  const id = page === 'decisoes' && caseIds.find((k) => k === arg)
  const meeting = page === 'reunioes' && meetings.find((m) => m.id === arg)
  const semantic = page === 'mapa' && (!arg || (arg !== 'lista' && !Object.hasOwn(fronts, arg)))
  const parent = !!id || !!meeting || (page === 'mapa' && !!arg)
  const title = id
    ? cases[id].short
    : meeting
      ? 'Transcrição'
      : page === 'mapa' && arg === 'lista'
        ? 'Lista'
        : page === 'mapa' && Object.hasOwn(fronts, arg)
          ? fronts[arg as keyof typeof fronts]
          : pages[page]
  const [state, setState] = useState(restore)
  const [panels, setPanels] = useState<Pane[]>([])
  const [collapsed, setCollapsed] = useState(false)
  const [month, setMonth] = useState(11)
  const [masked, setMasked] = useState(false)
  const [message, setMessage] = useState('')
  const [session, setSession] = useState(0)
  const content = useRef<HTMLElement>(null)
  const { leave, back } = useJourney(route, content, panels, setPanels)
  const timer = useRef(0)
  const toast = (value: string) => {
    setMessage(value)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setMessage(''), 2600)
  }
  const commit = (next: State, msg: string) => {
    setState(next)
    if (msg) toast(msg)
  }
  const change: Work['change'] = (patch, event) =>
    commit(
      {
        ...state,
        ...patch,
        ...(event ? { events: [event, ...state.events] } : {}),
      },
      event?.title ?? '',
    )
  const open = (pane: Pane) =>
    setPanels((stack) =>
      stack.at(-1)?.kind === 'menu' ? [pane] : stack.at(-1)?.kind === pane.kind ? stack : [...stack, pane],
    )
  const close = () => setPanels((stack) => stack.slice(0, -1))
  const clear = () => setPanels([])
  const go = (path: string) => {
    leave(link(path))
    clear()
    if (link(path) === route) content.current?.scrollTo(0, 0)
    window.location.hash = link(path)
  }
  const reset = () => {
    forgetViews()
    commit(initial(), 'Demonstração reiniciada')
    setSession((n) => n + 1)
    setMonth(11)
    setMasked(false)
    go('hoje')
  }
  const search = () => open({ kind: 'search' })
  useEffect(() => {
    const shortcut = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setPanels((stack) =>
          stack.at(-1)?.kind === 'search'
            ? stack.slice(0, -1)
            : [...stack.filter((p) => p.kind !== 'menu'), { kind: 'search' }],
        )
      }
    }
    window.addEventListener('keydown', shortcut)
    return () => {
      window.removeEventListener('keydown', shortcut)
      clearTimeout(timer.current)
    }
  }, [])
  useEffect(() => {
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(state))
    } catch {
      toast('Memória da aba indisponível. As alterações duram até recarregar.')
    }
  }, [state])
  useLayoutEffect(() => {
    if (page !== 'resultados') setMonth(11)
    if (semantic) setMessage('')
  }, [route, page, semantic])
  const count = caseIds.filter((k) => active(state.decisions[k].status)).length
  const sidebar = (mobile: boolean) => (
    <aside className="ds-sidebar" aria-label="Menu do MarketingOS">
      <Brand
        href={link()}
        searchLabel="Buscar na demonstração"
        close={clear}
        search={search}
        masked={masked}
        setMasked={setMasked}
        collapse={() => setCollapsed(true)}
        mobile={mobile}
      />
      <div
        className="ds-side-body"
        onClick={(e) => {
          const anchor = (e.target as Element).closest('a')
          if (anchor) {
            if (anchor.hash === route) content.current?.scrollTo(0, 0)
            clear()
          }
        }}
      >
        <MediaSnapshot masked={masked} month={month} href={link('resultados')} />
        {navigation.map(([name, items]) => (
          <nav aria-label={name} key={name}>
            <div>{name}</div>
            {items.map((k) => (
              <a key={k} href={link(k)} aria-current={k === page ? 'page' : undefined}>
                {pages[k]}
                {k === 'decisoes' && count > 0 && <small>{count}</small>}
                <ChevronRight />
              </a>
            ))}
          </nav>
        ))}
        <a className="ds-return" href={returnTo}>
          <ArrowLeft />
          Voltar ao MarketingOS
        </a>
      </div>
    </aside>
  )
  return (
    <Context.Provider value={{ state, commit, change, open, close, clear, go, toast, reset }}>
      <div
        className="ds-preview mo-demo"
        data-collapsed={collapsed}
        onClickCapture={(event) => {
          const a = (event.target as Element).closest('a')
          if (a && !event.metaKey && !event.ctrlKey && !event.shiftKey) leave(a.hash)
        }}
        onKeyDown={(event) => {
          if (
            event.key === 'Escape' &&
            !panels.length &&
            back &&
            !(event.target as Element).closest('input,textarea,select')
          ) {
            event.preventDefault()
            window.history.back()
          }
        }}
      >
        {!collapsed && sidebar(false)}
        <main
          ref={content}
          tabIndex={-1}
          className="ds-canvas"
          data-semantic={semantic}
          data-page={page === 'resultados' ? 'analise' : page}
        >
          <header className="ds-bar">
            <button
              className="ds-button is-icon ds-toggle"
              aria-label="Abrir menu"
              onClick={() => {
                if (window.matchMedia('(max-width: 960px)').matches) open({ kind: 'menu' })
                else setCollapsed(false)
              }}
            >
              <PanelLeftOpen />
            </button>
            <a
              className="ds-crumb"
              href={back?.href ?? (parent ? link(page) : link())}
              onClick={(e) => {
                if (back && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
                  e.preventDefault()
                  window.history.back()
                }
              }}
            >
              {parent && <ArrowLeft />}
              {back?.label ?? (parent ? pages[page] : 'MarketingOS')}
            </a>
            <span className="ds-slash">/</span>
            <span className="ds-current">{title}</span>
            <div className="ds-tools">
              <button className="ds-button ds-search" aria-label="Buscar no MarketingOS" onClick={search}>
                <Search />
                <span>Buscar</span>
                <kbd>⌘K</kbd>
              </button>
              <button className="ds-badge mo-demo-btn" onClick={() => open({ kind: 'demo' })}>
                Demonstração <ChevronDown />
              </button>
            </div>
          </header>
          <div className="ds-content" key={route + session}>
            {page === 'hoje' && <Today />}
            {page === 'criativos' && <Creatives filter={arg} />}
            {page === 'decisoes' && (id ? <Decision id={id} /> : <Decisions />)}
            {page === 'resultados' && <Results month={month} setMonth={setMonth} masked={masked} />}
            {page === 'assistente' && <Chat />}
            {semantic && <SemanticMap overlayOpen={panels.length > 0} />}
            {page === 'mapa' && !semantic && <Knowledge part={arg} resume={back?.href === link('mapa')} />}
            {page === 'reunioes' && <Meetings slug={arg} />}
            {page === 'murano' && <BrandContext />}
            {page === 'fontes' && <Sources />}
          </div>
        </main>
        {panels.map((pane, i) => (
          <Panel pane={pane} key={i + pane.kind} menu={() => sidebar(true)} />
        ))}
        <div role="status" className="ds-feedback">
          {message && (
            <>
              <Check />
              {message}
            </>
          )}
        </div>
      </div>
    </Context.Provider>
  )
}
