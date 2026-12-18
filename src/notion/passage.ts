import type { Snippet } from './types'

// A trailing ellipsis can be part of the original or added by the map.
export function previewText(text: string, body: string) {
  return text.endsWith('…') && !body.includes(text) ? text.slice(0, -1) : text
}

// Keep source offsets while skipping formatting that isn't in the map preview.
// Only mark a match inside the selected heading, never a similar paragraph elsewhere.
const fences = /^[ \t]*(\x60{3,}|~{3,})[^\n]*\n[\s\S]*?(?:^[ \t]*\1[ \t]*$|(?![\s\S]))/gm
const headings = /^[ \t]*(?:#{1,6}[ \t]+|<h[1-6]\b[^>\n]*>|<toggle\b[^>\n]*\bheading="h[1-4]"[^>\n]*>\s*).+/gm
const markup = /<\/?[\w-]+\b[^<>]*>|\{(?:color|toggle)="[^}]*"\}|\]\([^()\n]*\)/g
const listOrDivider = /^[ \t]*(?:(?:[-+*]|\d+[.)])[ \t]+(?:\[[ xX]\][ \t]+)?|\|?[-:]+[ \t:|-]*$)/gm
const visible = /[^\s\\*_\x60\[\]|>#]/g
const compact = (value: string) => value.match(visible)?.join('') ?? ''
const mask = (value: string) => ' '.repeat(value.length)

export function sourcePassage(markdown: string, section: Snippet) {
  const source = markdown.replace(fences, mask)
  const titles = [...source.matchAll(headings)]
  const heading = compact(section.heading)
  const i = section.heading
    ? titles.findIndex(([title]) => compact(title.replace(markup, '')) === heading)
    : -1
  if (section.heading && i < 0) return
  const start = i < 0 ? 0 : titles[i].index + titles[i][0].length
  const body = source.slice(start, titles[i + 1]?.index).replace(listOrDivider, mask).replace(markup, mask)
  const offsets: number[] = []
  let plain = ''
  for (const match of body.matchAll(visible)) {
    offsets.push(start + match.index)
    plain += match[0]
  }
  const target = previewText(compact(section.text), plain)
  const at = plain.indexOf(target)
  if (at < 0 || !target) return
  return { start: offsets[at], end: offsets[at + target.length - 1] + 1 }
}
