import css from './tokens.css?raw'

export const pages = {
  inicio: 'Visão geral',
  cores: 'Cores',
  tipografia: 'Tipografia',
  layout: 'Espaçamento e layout',
  componentes: 'Componentes',
  assistente: 'Assistente',
  analise: 'Análise de mídia',
  fontes: 'Fontes de informação',
}

export type Page = keyof typeof pages
export const foundations = ['cores', 'tipografia', 'layout'] as const
export const examples = ['assistente', 'analise', 'fontes'] as const
export const pageIds = Object.keys(pages) as Page[]
export const link = (id: Page) => '#design-system' + (id === 'inicio' ? '' : '/' + id)

export function currentPage(route: string): Page {
  return pageIds.find(id => link(id) === route) ?? 'inicio'
}

export const groups = [
  ['Superfícies', 'surface-', 'cores'],
  ['Texto', /^text-(?!xs$|sm$|base$|md$|lg$|xl$|[234]xl$)/, 'cores'],
  ['Ações', 'action-', 'cores'],
  ['Bordas', /^border-(?!width-)/, 'cores'],
  ['Estados e destaques', /^(status|accent)-/, 'cores'],
  ['Gráficos', 'data-', 'cores'],
  ['Famílias', /^font-(display|sans)/, 'tipografia'],
  ['Escala', /^(text|leading)-/, 'tipografia'],
  ['Pesos', 'font-', 'tipografia'],
  ['Entreletras', 'tracking-', 'tipografia'],
  ['Espaçamento', 'space-', 'layout'],
  ['Larguras', 'layout-', 'layout'],
  ['Alturas', 'height-', 'layout'],
  ['Raios', 'radius-', 'layout'],
  ['Espessuras', 'border-width-', 'layout'],
  ['Sombras', 'shadow-', 'layout'],
] as const

// Tokens shown, copied and downloaded come from the same file as the rendered theme.
export const tokens = Array.from(css.matchAll(/--([\w-]+):\s*([^;]+);([^\n]*)/g), ([, name, value, comment]) => {
  const [group, , page] = groups.find(([, prefix]) =>
    typeof prefix === 'string' ? name.startsWith(prefix) : prefix.test(name)
  )!
  const note = comment.includes('não observado') ? 'Proposto'
    : comment.includes('aprox.') || name.startsWith('font-') || name.startsWith('tracking-') ? 'Aproximado' : ''
  return { name, value, group, page, note }
})
export type Token = typeof tokens[number]
export type Copy = (value: string) => void

export function exportTokens() {
  const url = URL.createObjectURL(new Blob([css], { type: 'text/css' }))
  const a = document.createElement('a')
  a.href = url
  a.download = 'marketingos-tokens.css'
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export const normalize = (text: string) => text.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '')
