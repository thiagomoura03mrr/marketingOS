import { notionColors, type NotionColor } from '../notion/types'

// Canvas cannot resolve var() in fillStyle. Read once per theme change, outside the draw loop.
export function readPalette(root: HTMLElement, title: HTMLElement) {
  const style = getComputedStyle(root)
  const token = (name: string) => style.getPropertyValue(name).trim()
  const surface = token('--surface')
  const muted = token('--surface-sunken')
  const card = token('--surface-card')
  const tile = token('--surface-elevated')
  const strong = token('--border-strong')
  // Approved documents stay neutral, including those with a warning or a Notion color.
  const approved = {
    ink: token('--notion-status-approved'),
    edge: strong,
    card: `oklch(from ${card} l 0 0)`,
    tile: `oklch(from ${tile} l 0 0)`,
  }
  const statuses = {} as Record<NotionColor, typeof approved>
  for (const name of notionColors) {
    const ink = token(`--notion-status-${name}`)
    statuses[name] = {
      ink,
      edge: ink,
      card: `color-mix(in srgb, ${ink} 7%, ${card})`,
      tile: `color-mix(in srgb, ${ink} 18%, ${tile})`,
    }
  }
  return {
    surface,
    statuses: { ...statuses, approved },
    muted,
    fg: token('--foreground'),
    secondary: token('--text-secondary'),
    border: token('--border'),
    subtle: token('--border-subtle'),
    strong,
    accent: token('--accent'),
    warning: token('--warning'),
    danger: token('--danger'),
    body: style.fontFamily,
    display: getComputedStyle(title).fontFamily,
    kinds: new Map([
      ['Metodologia', token('--kind-method')],
      ['Governança', token('--kind-governance')],
      ['Rotina', token('--kind-routine')],
    ]),
  }
}
export type Palette = ReturnType<typeof readPalette>
