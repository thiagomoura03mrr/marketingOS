import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type MouseEvent, type ReactNode } from 'react'
import { ChevronRight, CircleHelp, PanelLeftOpen, Search, Settings2 } from 'lucide-react'
import { Brand, Modal, SidebarMetrics } from './design-system/Frame'
import { useApp } from './store'
import { TranscriptionMenu } from './meetings/TranscriptionMenu'
import { useMeetings } from './meetings/session'
import { AskButton, IconButton } from './ui'
import { Navigation } from './WorkspaceMenu'
import { Kbd } from './arc/kbd'

const narrow = window.matchMedia('(max-width: 960px)')
function watchWidth(notify: () => void) {
  narrow.addEventListener('change', notify)
  return () => narrow.removeEventListener('change', notify)
}
const preference = 'murano.workspace.sidebar.v1'
function readPreferences() {
  try {
    const saved = JSON.parse(localStorage.getItem(preference) ?? '{}')
    return { collapsed: saved?.collapsed === true, masked: saved?.masked === true }
  } catch {
    return { collapsed: false, masked: false }
  }
}

export function WorkspaceFrame({ children, onSearch }: { children: ReactNode; onSearch?: () => void }) {
  const { workspace, panel, open, switchView, canBack, canForward } = useApp()
  const { status } = useMeetings()
  const map = !!workspace.notion?.map
  const meetings = panel?.type === 'meetings'
  const mobile = useSyncExternalStore(watchWidth, () => narrow.matches)
  const [prefs, setPrefs] = useState(readPreferences)
  const [drawer, setDrawer] = useState(false)
  const toggle = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLElement>(null)
  const moveFocus = useRef(false)
  const searchAfterClose = useRef(false)
  const sidebarVisible = !mobile && !prefs.collapsed

  useEffect(() => {
    try {
      localStorage.setItem(preference, JSON.stringify(prefs))
    } catch {
      // A browser without storage can still use both controls in this session.
    }
  }, [prefs])
  useLayoutEffect(() => {
    if (!mobile && drawer) setDrawer(false)
    if (moveFocus.current) {
      moveFocus.current = false
      const target = sidebarVisible ? menu.current?.querySelector<HTMLElement>('[aria-current="page"]') : toggle.current
      target?.focus({ preventScroll: true })
    }
    if (!drawer && searchAfterClose.current) {
      searchAfterClose.current = false
      onSearch?.()
    }
  }, [mobile, sidebarVisible, drawer, onSearch])

  function toggleMenu() {
    if (mobile) return setDrawer(true)
    moveFocus.current = true
    setPrefs((prev) => ({ ...prev, collapsed: !prev.collapsed }))
  }
  function close() {
    setDrawer(false)
  }
  function show(type: 'meetings' | 'settings' | 'help') {
    close()
    if (type === 'meetings') open({ type, section: 'history' })
    else open({ type })
  }
  function navigate(e: MouseEvent<HTMLAnchorElement>, target: 'map' | 'list' | 'meetings') {
    if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || e.button !== 0) return
    e.preventDefault()
    if (target === 'meetings') return show('meetings')
    close()
    // Keep the same map camera, list filters and reading stack as the floating switcher.
    switchView(target === 'map')
  }
  function search() {
    if (!drawer) return onSearch?.()
    // The list input is inert until the mobile dialog releases its focus trap.
    searchAfterClose.current = true
    close()
  }

  const sidebar = (
    <aside className="ds-sidebar" aria-label="Menu do MarketingOS" ref={menu}>
      <Brand
        href="#metodologias"
        onHome={(e) => navigate(e, 'map')}
        searchLabel="Buscar na base"
        search={onSearch ? search : undefined}
        close={close}
        masked={prefs.masked}
        setMasked={(masked) => setPrefs((prev) => ({ ...prev, masked }))}
        collapse={toggleMenu}
        mobile={mobile}
      />
      <div className="ds-side-body">
        <SidebarMetrics masked={prefs.masked} />
        <nav aria-label="Conhecimento">
          <div>Conhecimento</div>
          <a href="#metodologias" aria-current={!meetings && map ? 'page' : undefined} onClick={(e) => navigate(e, 'map')}>
            Mapa de metodologias <ChevronRight />
          </a>
          <a href="#documentos" aria-current={!meetings && !map ? 'page' : undefined} onClick={(e) => navigate(e, 'list')}>
            Documentos <ChevronRight />
          </a>
          <a href="#reunioes" aria-current={meetings ? 'page' : undefined} onClick={(e) => navigate(e, 'meetings')}>
            Reuniões
            {status.phase === 'recording' && <small className="workspace-recording">Gravando</small>}
            <ChevronRight />
          </a>
        </nav>
        <footer className="workspace-utilities">
          <button onClick={() => show('help')}><CircleHelp />Ajuda e atalhos</button>
          <button onClick={() => show('settings')}><Settings2 />Configurações</button>
        </footer>
      </div>
    </aside>
  )

  return (
    <div className="ds-workspace" data-collapsed={prefs.collapsed}
      onKeyDown={(event) => {
        if (drawer && onSearch && (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
          event.preventDefault()
          search()
        }
      }}
    >
      {sidebarVisible && sidebar}
      <main>
        <header className="ds-bar">
          {!sidebarVisible && (
            <button className="ds-button is-icon ds-toggle" ref={toggle} aria-label="Abrir menu"
              aria-expanded={drawer} onClick={toggleMenu}>
              <PanelLeftOpen />
            </button>
          )}
          {!map && (canBack || canForward) && <Navigation />}
          <span className="ds-crumb">MarketingOS</span>
          <span className="ds-slash">/</span>
          <span className="ds-current">{map ? <>Mapa<span> de metodologias</span></> : 'Documentos'}</span>
          <div className="ds-tools">
            {!sidebarVisible && (
              <>
                <IconButton label="Ajuda e atalhos" icon={CircleHelp} onClick={() => show('help')} />
                <IconButton label="Configurações" icon={Settings2} onClick={() => show('settings')} />
              </>
            )}
            {map && onSearch && (
              <button className="ds-button ds-search" aria-label="Buscar no conhecimento" onClick={search}>
                <Search /><span>Buscar</span><Kbd keys="mod+k" />
              </button>
            )}
            <TranscriptionMenu />
            {!map && <AskButton />}
          </div>
        </header>
        {children}
      </main>
      {mobile && drawer && (
        <Modal label="Navegação" drawer close={close}>{sidebar}</Modal>
      )}
    </div>
  )
}
