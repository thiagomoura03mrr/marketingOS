// No runtime dependencies. The Node importer and browser reader must agree on
// the exact signed URL, including parameter order and percent-encoding.
const attribute = /(?:^|\s)([\w-]+)\s*=\s*(["'])(.*?)\2/g
function decode(value: string) {
  return value
    .replaceAll('&quot;', '"')
    .replaceAll('&apos;', "'")
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&amp;', '&')
}

export function xmlAttributes(text: string): Record<string, string> {
  const values: Record<string, string> = Object.create(null)
  for (const [, key, , value] of text.matchAll(attribute)) values[key] = decode(value)
  return values
}

// Notion uses ![caption](url) and <image source="url">caption</image>.
// Yield just the URL spans. A caption, code sample, link or mention with
// the same URL is not an image and must not change the version comparison.
function* imageSpans(markdown: string) {
  let fence = ''
  for (const { 0: line, index: offset } of markdown.matchAll(/[^\r\n]+/g)) {
    const marker = line.match(/^\s*(?:>\s*)*(`{3,}|~{3,})/)?.[1]
    if (marker) {
      if (!fence) fence = marker
      else if (marker.startsWith(fence)) fence = ''
      continue
    }
    if (fence || (!line.includes('![') && !line.includes('<image'))) continue
    const pattern = /\\.|`+|<image\s+([^<>]*)>|!\[(?:\\.|[^\\[\]]|\[[^[\]]*\])*\]\(\s*/g
    let match
    while ((match = pattern.exec(line))) {
      const [tag, attrs] = match
      if (tag.startsWith('\\')) continue
      if (tag.startsWith('`')) {
        const end = line.indexOf(tag, pattern.lastIndex)
        if (end !== -1) pattern.lastIndex = end + tag.length
        continue
      }
      if (attrs !== undefined) {
        const attr = [...attrs.matchAll(attribute)].find((m) => m[1] === 'source' || m[1] === 'src')
        if (!attr?.[3]) continue
        // attrs stops immediately before '>' and attr[0] includes its closing quote.
        const attrsStart = offset + pattern.lastIndex - 1 - attrs.length
        const end = attrsStart + attr.index + attr[0].length - 1
        yield { start: end - attr[3].length, end, url: decode(attr[3]) }
        continue
      }
      const wrapped = line[pattern.lastIndex] === '<'
      const start = pattern.lastIndex + Number(wrapped)
      let end = start,
        depth = 0
      for (; end < line.length; end++) {
        const ch = line[end]
        if (ch === '\\') end++
        else if (wrapped) {
          if (ch === '>') break
        } else if (ch === '(') depth++
        else if (/\s/.test(ch) || (ch === ')' && !depth)) break
        else if (ch === ')') depth--
      }
      const after = end + Number(wrapped)
      if (!/^\s*(?:(?:"[^"]*"|'[^']*'|\([^)]*\))\s*)?\)/.test(line.slice(after))) continue
      // CommonMark permits backslash escapes on ASCII punctuation.
      const url = decode(line.slice(start, end).replace(/\\([\x21-\x2f\x3a-\x40\x5b-\x60\x7b-\x7e])/g, '$1'))
      if (url) yield { start: offset + start, end: offset + end, url }
      pattern.lastIndex = after
    }
  }
}

export function imageSources(markdown: string): string[] {
  const sources = new Set<string>()
  for (const { url } of imageSpans(markdown)) sources.add(url)
  return [...sources]
}

export function normalizeImageSources(markdown: string, transform: (url: string) => string) {
  let result = '',
    offset = 0
  for (const { start, end, url } of imageSpans(markdown)) {
    result += markdown.slice(offset, start) + transform(url)
    offset = end
  }
  return result + markdown.slice(offset)
}
