// Adapted from Arc UI · https://uiarc.dev/r/button-group.json
// Keep the map's own buttons, live zoom value and mobile drawer trigger as children.
import type { KeyboardEvent, ReactNode } from 'react'

type Props = {
  label: string
  children: ReactNode
  className?: string
  'data-overlay'?: string
}

export function ButtonGroup({
  label,
  children,
  className = 'toolbar-surface control-group',
  ...props
}: Props) {
  // Tab visits the individual actions. The arrows skip disabled and collapsed segments.
  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
    const group = event.currentTarget
    const list = Array.from(group.querySelectorAll<HTMLButtonElement>(':scope > button:enabled')).filter(
      (node) => node.getClientRects().length > 0,
    )
    const index = list.findIndex((node) => node === document.activeElement)
    if (index < 0) return
    const rtl = getComputedStyle(group).direction === 'rtl'
    const forward = rtl ? 'ArrowLeft' : 'ArrowRight'
    const last = list.length - 1
    const target =
      event.key === 'Home'
        ? 0
        : event.key === 'End'
          ? last
          : event.key === forward
            ? index === last
              ? 0
              : index + 1
            : index === 0
              ? last
              : index - 1
    event.preventDefault()
    list[target].focus()
  }
  return (
    <div {...props} role="group" aria-label={label} className={className} onKeyDown={onKeyDown}>
      {children}
    </div>
  )
}
