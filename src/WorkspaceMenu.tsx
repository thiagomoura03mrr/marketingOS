import { useLayoutEffect, useRef } from 'react'
import { ArrowLeft, ArrowRight, List, Map } from 'lucide-react'
import { ButtonGroup } from './arc/button-group'
import SegmentedControl from './arc/segmented-control'
import { useApp } from './store'
import { AskButton, IconButton } from './ui'

const views = [
  { value: 'map', ariaLabel: 'Mapa', label: <><Map />Mapa</> },
  { value: 'list', ariaLabel: 'Lista', label: <><List />Lista</> },
]

export function ViewSelector() {
  const { workspace, switchView, focusSwitcher } = useApp()
  const value = workspace.notion?.map ? 'map' : 'list'
  const container = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (!focusSwitcher.current) return
    container.current?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus({ preventScroll: true })
    focusSwitcher.current = false
  }, [value, focusSwitcher])

  return (
    <div ref={container} className="view-selector">
      <SegmentedControl
        label="Visualização"
        value={value}
        options={views}
        onValueChange={(target) => {
          if (target === value) return
          focusSwitcher.current = !!container.current?.querySelector(':focus-visible')
          switchView(target === 'map')
        }}
      />
    </div>
  )
}

export function Navigation({ className }: { className?: string }) {
  const { canBack, canForward, back, forward } = useApp()
  return (
    <ButtonGroup label="Navegação" className={className} data-overlay="">
      <IconButton label="Voltar" disabled={!canBack} icon={ArrowLeft} onClick={back} />
      <IconButton label="Avançar" disabled={!canForward} icon={ArrowRight} onClick={forward} />
    </ButtonGroup>
  )
}

// Keep the map controls accessible when a view contains no documents.
export function WorkspaceHeader() {
  return (
    <div className="workspace-controls">
      <Navigation />
      <AskButton />
    </div>
  )
}

export function WorkspaceDock() {
  return (
    <div className="toolbar-surface workspace-dock">
      <ViewSelector />
    </div>
  )
}
