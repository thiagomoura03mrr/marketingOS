import { useEffect, useRef, useState } from 'react'
import {
  ArrowLeft, Check, ChevronRight, Copy as CopyIcon, Download,
  PanelLeftOpen, Search, X,
} from 'lucide-react'
import { currentPage, examples, exportTokens, foundations, link, normalize, pageIds, pages, tokens, type Copy, type Page } from './catalog'
import { Foundations, Overview } from './Foundations'
import { Components, componentGroups } from './Components'
import Analysis, { months } from './Analysis'
import { Assistant, Sources } from './Examples'

import { Brand, MediaSnapshot, Modal } from './Frame'

const keywords: Record<Page, string> = {
  inicio: 'marketingos design system',
  cores: 'paleta neutros superfícies bordas estados cores',
  tipografia: 'textos fontes newsreader inter escala pesos',
  layout: 'espaços tamanhos medidas raios sombra',
  componentes: componentGroups.join(' '),
  assistente: 'perguntar chat ia prompt',
  analise: 'métricas gráfico receita tabela roas mídia desempenho',
  fontes: 'lista cartões documentos integrações notion',
}

function Finder({ close, copy }: { close: () => void; copy: Copy }) {
  const [query, setQuery] = useState('')
  const phrase = normalize(query.trim()).replace(/^--/, '')
  const items = pageIds.filter(id => normalize(pages[id] + ' ' + keywords[id]).includes(phrase))
  const matches = phrase ? tokens.filter(t => normalize(t.name + ' ' + t.value + ' ' + t.group).includes(phrase)) : []
  return (
    <Modal label="Buscar no Design System" close={close}>
      <div className="ds-find" onKeyDown={e => {
        const results = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('.ds-results > *'))
        if (!results.length) return
        const index = results.indexOf(e.target as HTMLElement)
        if (e.key === 'Enter' && e.target instanceof HTMLInputElement) results[0].click()
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault()
          const next = e.key === 'ArrowDown' ? (index + 1) % results.length : index < 1 ? results.length - 1 : index - 1
          results[next].focus()
        }
      }}>
        <div className="ds-find-field">
          <Search />
          <input role="searchbox" inputMode="search" placeholder="Buscar seções ou tokens" aria-label="Buscar seções ou tokens" value={query}
            onChange={e => setQuery(e.target.value)} />
          <button className="ds-button is-icon" aria-label="Fechar busca" onClick={close}><X /></button>
        </div>
        <div className="ds-results">
          {items.map(id => <a key={id} href={link(id)} onClick={close}>{pages[id]}<ChevronRight /></a>)}
          {matches.map(t => (
            <button key={t.name} onClick={() => { copy('var(--' + t.name + ')'); close() }}>
              <span>--{t.name}</span><small>{t.value}</small><CopyIcon />
            </button>
          ))}
        </div>
        {!items.length && !matches.length && <p>Nenhum resultado para “{query}”.</p>}
        {matches.length > 0 && <footer>Selecione um token para copiar a variável CSS.</footer>}
      </div>
    </Modal>
  )
}

export default function DesignPreview({ route, returnTo }: { route: string; returnTo: string }) {
  const page = currentPage(route)
  const demo = examples.some(id => id === page)
  const [masked, setMasked] = useState(false)
  const [month, setMonth] = useState(months.length - 1)
  const [collapsed, setCollapsed] = useState(false)
  const [overlay, setOverlay] = useState<'search' | 'menu' | null>(null)
  const [feedback, setFeedback] = useState('')
  const timeout = useRef(0)
  const content = useRef<HTMLElement>(null)
  const close = () => setOverlay(null)
  const search = () => setOverlay('search')
  const copy = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value)
      setFeedback('Copiado')
    } catch {
      setFeedback('Não foi possível copiar. Selecione o texto manualmente.')
    }
    clearTimeout(timeout.current)
    timeout.current = window.setTimeout(() => setFeedback(''), 2200)
  }
  useEffect(() => {
    const shortcut = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === 'k' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault()
        search()
      }
    }
    window.addEventListener('keydown', shortcut)
    return () => {
      window.removeEventListener('keydown', shortcut)
      clearTimeout(timeout.current)
    }
  }, [])
  useEffect(() => {
    close()
    content.current?.scrollTo(0, 0)
    content.current?.focus({ preventScroll: true })
  }, [page])

  const navigation = (mobile: boolean) => (
    <aside className="ds-sidebar" aria-label="Menu do Design System">
      <Brand href={link('inicio')} searchLabel="Buscar no Design System" close={close} search={search}
        masked={masked} setMasked={setMasked} mobile={mobile} collapse={() => setCollapsed(true)} />
      <div className="ds-side-body" onClick={e => {
        const anchor = (e.target as Element).closest('a')
        if (!anchor) return
        if (anchor.hash === route) content.current?.scrollTo(0, 0)
        close()
      }}>
        <MediaSnapshot masked={masked} month={month} />
        {([
          ['Design System', ['inicio', ...foundations, 'componentes']],
          ['Telas de exemplo', examples],
        ] as const).map(([label, ids]) => (
          <nav key={label} aria-label={label}>
            <div>{label}</div>
            {ids.map(id => <a href={link(id)} key={id} aria-current={page === id ? 'page' : undefined}>
              {pages[id]}<ChevronRight />
            </a>)}
          </nav>
        ))}
        <a className="ds-return" href={returnTo}><ArrowLeft />Voltar ao MarketingOS</a>
      </div>
    </aside>
  )

  return (
    <div className="ds-preview" data-collapsed={collapsed}>
      {!collapsed && navigation(false)}
      <main className="ds-canvas" ref={content} tabIndex={-1} data-page={page}>
        <header className="ds-bar">
          <button className="ds-button is-icon ds-toggle" aria-label="Abrir menu" onClick={() => {
            if (window.matchMedia('(max-width: 960px)').matches) setOverlay('menu')
            else setCollapsed(false)
          }}><PanelLeftOpen /></button>
          {page === 'inicio' ? <a className="ds-crumb" href={returnTo}>MarketingOS</a>
            : <a className="ds-crumb" href={link('inicio')}><ArrowLeft /> Design System</a>}
          <span className="ds-slash">/</span>
          <span className="ds-current">{pages[page]}</span>
          <div className="ds-tools">
            {demo ? <span className="ds-badge">Dados de exemplo</span> : <>
              <button className="ds-button ds-search" aria-label="Buscar seções e tokens" onClick={search}>
                <Search /><span>Buscar</span><kbd>⌘K</kbd>
              </button>
              <button className="ds-button ds-download" aria-label="Baixar tokens CSS" title="Baixar tokens CSS" onClick={exportTokens}>
                <Download /><span>Tokens CSS</span>
              </button>
            </>}
          </div>
        </header>
        <div className="ds-content" key={page}>
          {page === 'inicio' && <Overview />}
          {foundations.map(id => id === page && <Foundations key={id} page={id} copy={copy} />)}
          {page === 'componentes' && <Components copy={copy} masked={masked} month={month} />}
          {page === 'assistente' && <Assistant />}
          {page === 'analise' && <Analysis masked={masked} month={month} setMonth={setMonth} />}
          {page === 'fontes' && <Sources />}
        </div>
      </main>
      {overlay === 'menu' && <Modal label="Navegação" drawer close={close}>{navigation(true)}</Modal>}
      {overlay === 'search' && <Finder close={close} copy={copy} />}
      <div role="status" className="ds-feedback">{feedback && <>{feedback === 'Copiado' && <Check />}{feedback}</>}</div>
    </div>
  )
}
