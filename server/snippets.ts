import { xmlAttributes } from '../src/notion/imageSources.ts'

type Snippet = { heading: string; text: string }
const limit = 220
const placeholder =
  /^(?:a (?:definir|documentar|construir|preencher|vincular|validar)\b|registrar decisoes pendentes, se houver|status\s*:|(?:tbd|todo|pendente|em construcao|nao se aplica|n\/a)[.!… ]*$)/
const unsafe =
  /:\/\/|www\.|mailto:|@\w|\b[\w.-]+\.(?:com|org|net|io|br|so|site)\b|(?:token|signature|secret|api[_-]?key|senha)\s*[:=]|\b(?:sk-|ntn_|bearer\s)\S+/i
const entities: Record<string, string> = {
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&apos;': "'",
  '&amp;': '&',
  '&nbsp;': ' ',
  '&mdash;': '—',
  '&ndash;': '–',
}

function plain(value: string) {
  return value
    .replace(/!\[[^\]\n]*\]\((?:[^()\n]|\([^()\n]*\))*\)/g, '')
    .replace(/\[([^\]\n]+)\]\((?:[^()\n]|\([^()\n]*\))*\)/g, '$1')
    .replace(/<date\b([^<>]*)\/>/g, (_, options: string) => {
      const attrs = xmlAttributes(options)
      const begin = [attrs.start, attrs['start-time']].filter(Boolean).join(' ')
      const end = [attrs.end, attrs['end-time']].filter(Boolean).join(' ')
      return [begin, end].filter(Boolean).join(' – ')
    })
    .replace(/<\/?(?:span|b|i|s|u|mention(?:-[\w-]+)?)\b[^<>]*>/g, '')
    .replace(/<\/?[\w-]+\b[^<>]*>/g, ' ')
    .replace(/\{(?:color|toggle)="[^}]*"\}/g, '')
    .replace(/(\*\*|__|~~|`)(.+?)\1/g, '$2')
    .replace(/(?<!\w)([*_])(.+?)\1(?!\w)/g, '$2')
    .replace(/\\([\x21-\x2f\x3a-\x40\x5b-\x60\x7b-\x7e])/g, '$1')
    .replace(/&(?:lt|gt|quot|apos|amp|nbsp|mdash|ndash);/g, (entity) => entities[entity])
    .replace(/\s+/g, ' ')
    .trim()
}

function shorten(text: string) {
  if (text.length <= limit) return text
  const prefix = text.slice(0, limit - 1).replace(/[\uD800-\uDBFF]$/, '')
  const end = prefix.lastIndexOf(' ')
  return (end > 0 ? prefix.slice(0, end) : prefix) + '…'
}

export function snippets(markdown: string): Snippet[] {
  // Notion exports headings in Markdown, XML and collapsible sections. Ignore
  // fenced examples before looking for section boundaries in the actual text.
  const lines = markdown
    .replace(/\r\n?/g, '\n')
    .replace(/^[ \t]*(`{3,}|~{3,})[^\n]*\n[\s\S]*?(?:^[ \t]*\1[ \t]*$|(?![\s\S]))/gm, '\n')
    .replace(
      /<h([1-6])\b[^<>]*>([\s\S]*?)<\/h\1>/g,
      (_, level: string, title: string) => '\n' + '#'.repeat(+level) + ' ' + title.trim() + '\n',
    )
    .replace(/<toggle\b([^<>]*)>\s*/g, (_, opts: string) => {
      const level = xmlAttributes(opts).heading?.match(/^h([1-4])$/)
      return level ? '\n' + '#'.repeat(+level[1]) + ' ' : '\n'
    })
    .replace(/<(image|video|file|embed|bookmark|pdf|audio)\b[^<>]*?(?:\/>|>[\s\S]*?<\/\1>)/g, '\n')
    .replace(/<table\b[^<>]*>[\s\S]*?<\/table>/g, (table) => '\n' + table.replace(/\s+/g, ' ') + '\n')
    .replace(/<br\s*\/?>/g, ' ')
    .split('\n')
  const sections: Snippet[] = []
  const fallback: Snippet[] = []
  const seen = new Set<string>()
  let current: Snippet | undefined = { heading: '', text: '' }
  let level = 0
  function finish() {
    if (!current?.text) return
    current.text = shorten(current.text)
    if (level === 2 || level === 3) sections.push(current)
    else fallback.push(current)
    current = undefined
  }
  for (const raw of lines) {
    const line = raw.trim()
    const match = line.match(/^(#{1,6})\s+(.+)/)
    if (match) {
      finish()
      if (sections.length === 5) break
      const heading = plain(match[2].replace(/\s+#+\s*$/, ''))
      level = match[1].length
      current = heading && !unsafe.test(heading) && !seen.has(heading) ? { heading, text: '' } : undefined
      seen.add(heading)
      continue
    }
    if (!current) continue
    if (/^\|?[\s:|-]+\|[\s:|-]*$/.test(line)) continue
    // Removing strikethrough formatting could present a retired rule as active.
    if (/<s(?:\s|>)|~~.+?~~/.test(line)) {
      finish()
      continue
    }
    const body = line.startsWith('|') ? line.replace(/(?<!\\)\|/g, ' ') : line
    const text = plain(body.replace(/^(?:>\s*)*(?:(?:[-+*]|\d+[.)])\s+(?:\[[ xX]\]\s+)?)?/, ''))
    const key = text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
    if (!/[\p{L}\p{N}]/u.test(text) || unsafe.test(text) || placeholder.test(key)) {
      // Never join text across a skipped paragraph or a private URL.
      finish()
      continue
    }
    current.text += (current.text ? ' ' : '') + text
    if (current.text.length >= limit) finish()
  }
  finish()
  return sections.length ? sections : fallback.slice(0, 5)
}
