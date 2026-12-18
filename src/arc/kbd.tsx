// Adapted from Arc UI · https://uiarc.dev/r/kbd.json
import type { ReactNode } from 'react'

function platform() {
  const nav = navigator as Navigator & { userAgentData?: { platform?: string } }
  return /mac|iphone|ipad|ipod/i.test(nav.userAgentData?.platform || nav.platform || nav.userAgent)
}

export function Kbd({ children, keys }: { children?: ReactNode; keys?: string }) {
  if (!keys) return <kbd>{children}</kbd>
  const mac = platform()
  const tokens = keys
    .toLowerCase()
    .split('+')
    .map((key) => {
      if (key === 'mod') return mac ? { glyph: '⌘', name: 'Command' } : { glyph: 'Ctrl', name: 'Control' }
      return { glyph: key.toUpperCase(), name: key.toUpperCase() }
    })
  return <kbd aria-label={tokens.map((k) => k.name).join(' + ')}>{tokens.map((k) => k.glyph).join(' ')}</kbd>
}
