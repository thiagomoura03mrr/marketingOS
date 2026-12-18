import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from 'react'
import { ArrowLeft, ArrowRight, ChevronsLeftRight, ChevronsRightLeft } from 'lucide-react'
import { Button } from '../arc/button'
import { Drawer, DrawerContent, useDrawerItem } from '../arc/drawer'
import { Skeleton } from '../arc/skeleton'
import { useApp, type Location } from '../store'
import { AskButton, Empty, IconButton } from '../ui'
import { NotionReader } from './Reader'
import { request, useNotionSync } from './Sync'
import type { NotionDocument } from './types'

function DocumentContent({ location }: { location: Location }) {
  const { change, go } = useApp()
  const { all, layers } = useNotionSync()
  const options = location.notion ?? {}
  const latest = all?.find((page) => page.id === location.document)?.version
  const [refresh, setRefresh] = useState(0)
  const [doc, setDoc] = useState<NotionDocument>()
  const [error, setError] = useState(false)
  const url = 'documents/' + location.document + (options.version ? '?version=' + options.version : '')

  useEffect(() => {
    const controller = new AbortController()
    setError(false)
    request<NotionDocument>(url, controller.signal)
      .then((value) => {
        if (
          !layers.includes(value.layer) ||
          value.id !== location.document ||
          (options.version && value.version !== options.version)
        ) throw Error('Documento indisponível')
        if (!controller.signal.aborted) setDoc(value)
      })
      .catch(() => {
        if (!controller.signal.aborted) setError(true)
      })
    return () => controller.abort()
  }, [url, location.document, options.version, latest, refresh, layers])

  function followLink(event: MouseEvent) {
    if (event.defaultPrevented || event.metaKey || event.shiftKey || event.altKey || event.button !== 0) return
    const link = event.target instanceof Element
      ? event.target.closest<HTMLAnchorElement>('.notion-markdown a[href]')
      : null
    if (
      !link || link.hash ||
      !['app.notion.com', 'www.notion.so', 'notion.so', 'www.notion.com'].includes(link.hostname)
    ) return
    const id = link.pathname.replaceAll('-', '').match(/[a-f\d]{32}\/?$/i)?.[0].slice(0, 32).toLowerCase()
    if (!id || !all?.some((page) => page.id === id)) return
    event.preventDefault()
    if (id === location.document) return
    go({
      ...location,
      document: id,
      notion: { ...options, version: undefined, quote: undefined, section: undefined },
    })
  }

  if (error)
    return (
      <Empty text="Não foi possível abrir esta versão.">
        <Button onClick={() => setRefresh((value) => value + 1)}>Tentar novamente</Button>
      </Empty>
    )
  if (!doc || doc.id !== location.document || (options.version && doc.version !== options.version))
    return <Skeleton className="page-sheet" label="Abrindo documento" lines={6} />
  return (
    <NotionReader
      key={doc.id + (options.quote ?? '')}
      doc={doc}
      location={location}
      onLink={followLink}
      onVersion={(version) => change({ notion: { ...options, version, quote: undefined, section: undefined } })}
    />
  )
}

export function DocumentDrawer() {
  const { location, panel, previousDocument, nextDocument, back, forward, backToSources } = useApp()
  const open = !!location.document
  const item = useDrawerItem(open ? location : null)
  const [wide, setWide] = useState(false)
  const opener = useRef<HTMLElement | null>(null)
  const shown = useRef(false)

  useLayoutEffect(() => {
    if (open && !shown.current) {
      const active = document.activeElement
      opener.current = active instanceof HTMLElement && active !== document.body && !active.closest('[role="dialog"]')
        ? active
        : null
      setWide(false)
    }
    shown.current = open
  }, [open])

  if (!item) return null
  return (
    <Drawer
      open={open}
      onOpenChange={(value) => {
        if (!value && open && !panel) backToSources()
      }}
    >
      <DrawerContent
        title="Documento"
        closeLabel="Fechar documento"
        className={'document-drawer' + (wide ? ' expanded' : '')}
        overlayClassName="document-backdrop"
        leading={
          <>
            {previousDocument && <IconButton label="Documento anterior" icon={ArrowLeft} onClick={back} />}
            {nextDocument && <IconButton label="Próximo documento" icon={ArrowRight} onClick={forward} />}
          </>
        }
        actions={
          <>
            <AskButton />
            <span className="document-drawer__expand">
              <IconButton
                label={wide ? 'Recolher documento' : 'Expandir documento'}
                icon={wide ? ChevronsRightLeft : ChevronsLeftRight}
                onClick={() => setWide(!wide)}
              />
            </span>
          </>
        }
        onOpenAutoFocus={(event) => {
          event.preventDefault()
          if (event.target instanceof HTMLElement) event.target.focus({ preventScroll: true })
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          if (shown.current) return
          const target = opener.current
          opener.current = null
          const fallback = '[role="application"], .view-selector [aria-pressed="true"]'
          const active = target?.isConnected ? target : document.querySelector<HTMLElement>(fallback)
          active?.focus({ preventScroll: true })
        }}
      >
        <DocumentContent location={item} />
      </DrawerContent>
    </Drawer>
  )
}
