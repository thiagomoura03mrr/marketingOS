import { useLayoutEffect, useRef } from 'react'
import DOMPurify from 'dompurify'
import { previewText } from './passage'
import { renderNotion } from './render'
import type { Snippet } from './types'
import './markdown.css'

type Props = { markdown: string; images: Record<string, string>; quote?: string; section?: Snippet }

function expandDetails(element: HTMLElement) {
  let parent = element.closest('details')
  while (parent) {
    parent.open = true
    parent = parent.parentElement?.closest('details') ?? null
  }
}

// A passage may span inline formatting, list items or table cells. Locate it
// in the sanitized text, then mark each participating text node in place.
function markText(content: DocumentFragment, text: string, section?: Range) {
  const walker = document.createTreeWalker(content, NodeFilter.SHOW_TEXT)
  const spans: { node: Text; start: number; end: number }[] = []
  const skip = section ? 'nav, pre, s, .nm-check, .nm-picture, aside > span:first-child' : 'nav'
  let full = ''
  while (walker.nextNode()) {
    const node = walker.currentNode as Text
    if (section && !section.intersectsNode(node)) continue
    if (node.parentElement?.closest(skip)) continue
    const start = full.length
    full += node.data.replace(/\s/g, '')
    spans.push({ node, start, end: full.length })
  }
  const compact = text.replace(/\s/g, '')
  const target = section ? previewText(compact, full) : compact
  const at = full.indexOf(target)
  if (at < 0 || !target) return false
  let previous: HTMLElement | undefined
  for (const { node, start, end } of spans) {
    if (end <= at || at + target.length <= start || start === end) continue
    const indices = [...node.data.matchAll(/\S/g)].map((m) => m.index)
    const range = document.createRange()
    range.setStart(node, start > at ? 0 : indices[at - start])
    range.setEnd(node, end < at + target.length ? node.length : indices[at + target.length - start - 1] + 1)
    const mark = document.createElement('mark')
    mark.dataset[section ? 'passage' : 'citation'] = ''
    range.surroundContents(mark)
    // Bold or linked words split a passage into several marks. Pad only the
    // outside edges so adjacent backgrounds don't overlap within a paragraph.
    if (section) {
      const block = mark.closest('p, li, th, td, summary, div')
      if (previous && block?.contains(previous)) {
        previous.classList.add('nm-join-right')
        mark.classList.add('nm-join-left')
      }
      previous = mark
    }
    expandDetails(mark)
  }
  return true
}

function markPassage(content: DocumentFragment, section: Snippet) {
  const headings = Array.from(content.querySelectorAll<HTMLElement>('h1,h2,h3,h4,h5,h6,summary[class^="nm-h"]'))
  const index = section.heading
    ? headings.findIndex((el) => el.textContent.replace(/\s+/g, ' ').trim() === section.heading)
    : -1
  if (section.heading && index < 0) return
  const heading = headings[index]
  const next = headings[index + 1]
  const body = document.createRange()
  body.selectNodeContents(content)
  if (heading) body.setStartAfter(heading)
  if (next) body.setEndBefore(next)
  if (!markText(content, section.text, body) && heading) {
    // Keep the original section destination if a sync changed the preview.
    heading.dataset.passage = ''
    expandDetails(heading)
  }
}

// In-page navigation stays inside this reader, including version history and
// heading toggles. Do not assign IDs or replace the application's URL hash.
function buildIndex(content: DocumentFragment) {
  const index = content.querySelector('nav')
  if (!index) return
  const headings = content.querySelectorAll<HTMLElement>('h1,h2,h3,h4,summary[class^="nm-h"]')
  if (!headings.length) return index.remove()
  headings.forEach((heading) => {
    const button = document.createElement('button')
    button.type = 'button'
    button.textContent = heading.textContent
    button.className =
      'nm-level-' + (heading.matches('summary') ? heading.className.at(-1) : heading.tagName.at(-1))
    button.onclick = () => {
      expandDetails(heading)
      if (!heading.matches('summary')) heading.tabIndex = -1
      heading.focus({ preventScroll: true })
      heading.scrollIntoView({ block: 'start' })
    }
    index.append(button)
  })
}

export function NotionMarkdown({ markdown, images, quote, section }: Props) {
  const root = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = root.current
    if (!el) return
    try {
      const content = DOMPurify.sanitize(renderNotion(markdown, images), {
        ALLOWED_TAGS: [
          'h1',
          'h2',
          'h3',
          'h4',
          'h5',
          'h6',
          'blockquote',
          'pre',
          'code',
          'hr',
          'br',
          'ol',
          'ul',
          'li',
          'details',
          'summary',
          'div',
          'span',
          'p',
          'strong',
          'em',
          'b',
          'i',
          'u',
          's',
          'img',
          'aside',
          'a',
          'table',
          'thead',
          'tbody',
          'tr',
          'th',
          'td',
          'nav',
        ],
        ALLOWED_ATTR: [
          'class',
          'src',
          'alt',
          'loading',
          'decoding',
          'href',
          'target',
          'rel',
          'title',
          'start',
          'type',
          'role',
          'tabindex',
        ],
        ALLOW_DATA_ATTR: false,
        RETURN_DOM_FRAGMENT: true,
      })
      buildIndex(content)
      if (quote && !markText(content, quote)) {
        const message = document.createElement('p')
        message.className = 'amber'
        message.textContent =
          'Não foi possível destacar este trecho na visualização. Citação salva na consulta — “' + quote + '”'
        content.prepend(message)
      } else if (section && !quote) markPassage(content, section)
      el.replaceChildren(content)
    } catch {
      el.textContent =
        'Não foi possível formatar esta versão. Acesse a aba Markdown para ler o texto original.'
    }
  }, [markdown, images, quote, section])
  return <div className="notion-markdown" ref={root} />
}
