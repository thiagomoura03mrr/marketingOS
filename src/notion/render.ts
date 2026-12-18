import MarkdownIt, { type Env, type StateBlock } from 'markdown-it'
import { xmlAttributes } from './imageSources'

type Attributes = Record<string, string>
const md = new MarkdownIt({ html: false, breaks: true })
const escape = md.utils.escapeHtml
// Preserve the exact signature of local image keys instead of normalizing URIs.
md.normalizeLink = (value) => value
const safeUrl = (value: string) => /^(?:https?:\/\/|mailto:)[^\s\\<>"\u0000-\u001f]+$/i.test(value)
function openLink(url: string, title = '') {
  const tip = title ? ` title="${escape(title)}"` : ''
  return safeUrl(url) ? `<a href="${escape(url)}" target="_blank" rel="noopener noreferrer"${tip}>` : '<a>'
}
function link(url: string, content: string, title = '') {
  return safeUrl(url) ? openLink(url, title) + content + '</a>' : content
}

function colorClasses({ color = '', underline }: Attributes) {
  const tone = /^(?:gray|brown|orange|yellow|green|blue|purple|pink|red)(?:_bg)?$/.test(color)
    ? 'nm-' + color
    : ''
  return [tone, underline === 'true' ? 'nm-underline' : ''].filter(Boolean).join(' ')
}
function color(attrs: Attributes) {
  const classes = colorClasses(attrs)
  return classes ? ` class="${classes}"` : ''
}

function picture(env: Env, url: string, alt: string, caption: string) {
  const src = (env.images as Attributes)[url]
  const content =
    typeof src === 'string' && /^\/api\/notion\/assets\/[a-f0-9]{64}$/.test(src)
      ? `<img src="${src}" alt="${escape(alt)}" loading="lazy" decoding="async">`
      : '<span class="nm-missing">Imagem indisponível nesta cópia</span>'
  return `<span class="nm-picture">${content}${caption ? `<span>${caption}</span>` : ''}</span>`
}

md.renderer.rules.image = (tokens, i, options, env, self) => {
  const token = tokens[i]
  const alt = self.renderInlineAsText(token.children ?? [], options, env)
  return picture(
    env!,
    String(token.attrGet('src') || ''),
    alt,
    self.renderInline(token.children ?? [], options, env),
  )
}
md.renderer.rules.link_open = (tokens, i) => {
  const url = tokens[i].attrGet('href') || ''
  return openLink(String(url), String(tokens[i].attrGet('title') ?? ''))
}
const tableStart = '<div class="nm-table" tabindex="0" role="region" aria-label="Tabela"><table>'
const tableEnd = '</table></div>'
md.renderer.rules.table_open = () => tableStart
md.renderer.rules.table_close = () => tableEnd

// Notion XML is a vocabulary, not arbitrary HTML. Rebuild only recognized
// elements with explicit, escaped attributes. All other markup stays literal.
const media: Attributes = {
  file: 'Arquivo',
  pdf: 'PDF',
  video: 'Vídeo',
  audio: 'Áudio',
  embed: 'Incorporação',
  bookmark: 'Link',
  page: 'Página',
  database: 'Base de dados',
  folder: 'Pasta',
  unknown: 'Bloco indisponível',
  'custom-block': 'Bloco personalizado',
  'link-preview': 'Prévia do link',
  external_object_instance: 'Anexo',
}
md.inline.ruler.before('html_inline', 'notion-inline', (state, silent) => {
  if (state.src[state.pos] !== '<' && !state.src.startsWith('[^', state.pos)) return false
  const source = state.src.slice(state.pos, state.posMax)
  const emit = (html: string, length: number) => {
    if (!silent) state.push('html_inline', '', 0).content = html
    state.pos += length
    return true
  }
  const citation = source.match(/^\[\^(https?:\/\/[^\]\s]+)\]/)
  if (citation) return emit(link(citation[1], '↗', 'Ver referência'), citation[0].length)
  const start = source.match(/^<(\/?)([\w-]+)([ \t][^<>\n]*)?\/?>/)
  if (!start) return false
  const [tag, close, name, attributes = ''] = start
  const attrs = xmlAttributes(attributes)
  if (['b', 'i', 's', 'u', 'span', 'br'].includes(name))
    return emit(`<${close}${name}${close ? '' : color(attrs)}>`, tag.length)
  if (close) return false
  if (name === 'date' || name === 'mention-date') {
    const begin = [attrs.start, attrs['start-time'] || attrs.startTime].filter(Boolean).join(' ')
    const end = [attrs.end, attrs['end-time'] || attrs.endTime].filter(Boolean).join(' ')
    return emit(
      `<span class="nm-mention">${escape([begin, end].filter(Boolean).join(' – '))}</span>`,
      tag.length,
    )
  }
  const mention = name === 'mention' || name.startsWith('mention-')
  if (!mention && !Object.hasOwn(media, name) && name !== 'image') return false
  const endTag = `</${name}>`
  const end = tag.endsWith('/>') ? -1 : source.indexOf(endTag, tag.length)
  const label = end < 0 ? '' : md.utils.unescapeAll(source.slice(tag.length, end).trim())
  const length = end < 0 ? tag.length : end + endTag.length
  const url = attrs.url || attrs.source || attrs.src || ''
  if (name === 'image')
    return emit(picture(state.env, attrs.source || attrs.src, label, escape(label)), length)
  if (mention)
    return emit(
      `<span class="nm-mention">${link(url, escape(label || (safeUrl(url) ? url : 'Menção')))}</span>`,
      length,
    )
  const description =
    label || (name === 'unknown' ? attrs.alt : '') || (safeUrl(url) ? url.split('/')[2] : '')
  const text = [media[name], description].filter(Boolean).map(escape).join(' · ')
  return emit(`<span class="nm-media">${link(url, text)}</span>`, length)
})

const task = (checked: boolean) =>
  `<span class="nm-check${checked ? ' nm-done' : ''}" role="img" aria-label="${checked ? 'Concluído' : 'Pendente'}">${checked ? '✓' : ''}</span>`
md.core.ruler.before('inline', 'notion-lists', ({ tokens }) => {
  tokens.forEach((token, i) => {
    if (token.type !== 'inline') return
    const item = tokens[i - 2]?.type === 'list_item_open' ? tokens[i - 2] : undefined
    const attrs = token.content.match(/[ \t]+\{(color="[\w]+")\}$/)
    if (attrs) {
      const className = colorClasses(xmlAttributes(attrs[1]))
      if (className) (item || tokens[i - 1])?.attrJoin('class', className)
      token.content = token.content.slice(0, attrs.index)
    }
    const checkbox = token.content.match(/^\[([ xX])\]\s+/)
    if (item && checkbox) {
      item.attrJoin('class', 'nm-task')
      token.content = token.content.slice(checkbox[0].length)
      item.meta = { checked: checkbox[1] !== ' ' }
    }
  })
})
md.renderer.rules.list_item_open = (tokens, i, options, _env, self) =>
  self.renderToken(tokens, i, options) + (tokens[i].meta ? task(Boolean(tokens[i].meta.checked)) : '')

function styledTable(source: string, attrs: Attributes, env: Env) {
  const columns = [...source.matchAll(/<col\b([^<>]*)>/g)].map((col) => xmlAttributes(col[1]).color)
  let html = tableStart,
    rowIndex = 0
  for (const [, options, body] of source.matchAll(/<tr\b([^<>]*)>([\s\S]*?)<\/tr>/g)) {
    const row = xmlAttributes(options)
    let column = 0
    html += '<tr>'
    for (const [, cell, raw, value] of body.matchAll(/<(th|td)\b([^<>]*)>([\s\S]*?)<\/\1>/g)) {
      const type =
        cell === 'th' ||
        (!rowIndex && attrs['header-row'] === 'true') ||
        (!column && attrs['header-column'] === 'true')
          ? 'th'
          : 'td'
      const tone = xmlAttributes(raw).color || row.color || columns[column]
      column++
      html += `<${type}${color({ color: tone })}>${md.renderInline(value.trim(), env)}</${type}>`
    }
    html += '</tr>'
    rowIndex++
  }
  return rowIndex ? html + tableEnd : escape(source)
}

// A v1 container indents its contents with tabs, v2 leaves them unindented.
// Remove the common prefix without flattening indentation of nested lists.
function dedent(text: string) {
  const lines = text.replace(/^\n|\n\s*$/g, '').split('\n')
  const indents = lines.filter((line) => line.trim()).map((line) => line.search(/\S/))
  const offset = indents.reduce((a, b) => Math.min(a, b), indents[0] ?? 0)
  return lines
    .map((line) => line.slice(offset))
    .join('\n')
    .trim()
}
function block(name: string, attrs: Attributes, body: string, env: Env) {
  const tone = color(attrs)
  const content = (text: string) => md.render(text, env)
  const inline = (text: string) => md.renderInline(text, env)
  if (name === 'table') return styledTable(body, attrs, env)
  if (name === 'toggle' || name === 'details' || name === 'tab') {
    const summary = body.match(/^<summary>([\s\S]*?)<\/summary>/)
    const title = summary?.[1] || body.split('\n')[0]
    const heading = /^h[1-4]$/.test(attrs.heading) ? ` class="nm-${attrs.heading}"` : ''
    const children = dedent(body.slice(summary?.[0].length ?? title.length))
    return `<details${tone}><summary${heading}>${inline(title) || 'Detalhes'}</summary>${content(children)}</details>`
  }
  if (name === 'callout') {
    const emoji =
      attrs.icon?.length <= 16 && /\p{Extended_Pictographic}/u.test(attrs.icon) ? escape(attrs.icon) : 'ⓘ'
    return `<aside${tone}><span>${emoji}</span><div>${content(body)}</div></aside>`
  }
  if (name === 'todo')
    return `<div class="nm-task">${task(attrs.checked === 'true')}<div${tone}>${content(body)}</div></div>`
  if (name === 'equation') return `<pre${tone}>${escape(body)}</pre>`
  if (/^h[1-4]$/.test(name)) return `<${name}${tone}>${inline(body)}</${name}>`
  if (name === 'columns' || name === 'ol' || name === 'ul' || name === 'tabs') {
    const children = body.replace(/(<\/(?:column|li|tab)>)\s*(?=<(?:column|li|tab)\b)/g, '$1\n\n')
    if (name === 'columns' || name === 'tabs') return `<div class="nm-${name}">${content(children)}</div>`
    const type = ['a', 'i'].includes(attrs.type) ? ` type="${attrs.type}"` : ''
    return `<${name}${type}${tone}>${content(children)}</${name}>`
  }
  const tag = name === 'quote' ? 'blockquote' : name === 'li' ? 'li' : 'div'
  return `<${tag}${tone}>${content(body)}</${tag}>`
}

function notionBlock(state: StateBlock, start: number, end: number, silent: boolean) {
  const line = (n: number) => state.src.slice(state.bMarks[n] + state.tShift[n], state.eMarks[n])
  const head = line(start)
  const emit = (last: number, render: () => string) => {
    if (!silent) {
      state.push('html_block', '', 0).content = render() + '\n'
      state.line = last + 1
    }
    return true
  }
  if (/^<(?:p|empty-block)\s*\/>\s*$/.test(head)) return emit(start, () => '<br>')
  if (/^<table[-_]of[-_]contents\b[^<>]*\/>\s*$/.test(head))
    return emit(start, () => '<nav aria-label="Índice do documento"></nav>')
  const depth = Number(state.env.depth || 0)
  if (depth >= 30) return false
  // v1 headings may own a tab-indented subtree instead of a <toggle>.
  const heading = head.match(/^(#{1,4})\s+(.+?)\s+\{([^{}]*toggle="true"[^{}]*)\}$/)
  if (heading) {
    let last = start
    while (last + 1 < end && (state.isEmpty(last + 1) || state.sCount[last + 1] > state.sCount[start])) last++
    return emit(last, () => {
      const body = heading[2] + '\n' + state.getLines(start + 1, last + 1, state.blkIndent, false)
      const attrs = { ...xmlAttributes(heading[3]), heading: 'h' + heading[1].length }
      return block('toggle', attrs, body, { images: state.env.images, depth: depth + 1 })
    })
  }
  if (head[0] !== '<') return false
  const match = head.match(
    /^<(toggle|details|callout|quote|columns?|table|[ou]l|li|todo|equation|h[1-4]|p|tabs?|synced[-_]block(?:[-_]reference)?|meeting-notes)(\s[^<>]*)?>/,
  )
  if (!match || match[0].endsWith('/>')) return false
  const [open, name, options] = match
  let count = 0,
    fence = ''
  const delimiter = new RegExp(`<(/?)${name}(?:\\s[^<>]*)?>`, 'g')
  for (let n = start; n < end; n++) {
    const text = line(n)
    const marker = text.match(/^(`{3,}|~{3,})/)?.[1]
    if (marker) {
      if (!fence) fence = marker
      else if (marker.startsWith(fence)) fence = ''
      continue
    }
    if (fence) continue
    for (const [tag, close] of text.matchAll(delimiter)) {
      if (!tag.endsWith('/>')) count += close ? -1 : 1
    }
    if (count === 0 && text.trimEnd().endsWith(`</${name}>`)) {
      return emit(n, () => {
        const raw = state.getLines(start, n + 1, state.blkIndent, false).trim()
        const body = dedent(raw.slice(open.length, -(name.length + 3)))
        return block(name, xmlAttributes(options || ''), body, { images: state.env.images, depth: depth + 1 })
      })
    }
  }
  return false
}
md.block.ruler.before('html_block', 'notion-block', notionBlock, {
  alt: ['paragraph', 'reference', 'blockquote', 'list'],
})

export function renderNotion(markdown: string, images: Attributes) {
  return md.render(markdown, { images })
}
