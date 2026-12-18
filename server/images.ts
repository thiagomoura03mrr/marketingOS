import { createHash } from 'node:crypto'
import { imageSources } from '../src/notion/imageSources.ts'

const maxSize = 16 * 1024 * 1024
export type Asset = { hash: string; type: string; bytes: Buffer }
export const sha = (s: Buffer | string) => createHash('sha256').update(s).digest('hex')

// Only Notion storage. No credentials, no proxying arbitrary URLs from documents.
export function trustedImage(url: URL) {
  if (url.protocol !== 'https:' || url.port || url.username || url.password) return false
  const host = url.hostname
  return (
    [
      'file.notion.so',
      'secure.notion-static.com',
      'www.notion.so',
      'images.notionusercontent.com',
      'attachment.notionusercontent.com',
    ].includes(host) ||
    /^(?:prod-files-secure|secure\.notion-static\.com|s3-us-west-2)\.s3(?:[.-][a-z0-9-]+)?\.amazonaws\.com$/.test(
      host,
    ) ||
    (/^s3(?:[.-][a-z0-9-]+)?\.amazonaws\.com$/.test(host) &&
      /^\/(?:secure\.notion-static\.com|prod-files-secure)\//.test(url.pathname))
  )
}

function mediaType(bytes: Buffer) {
  if (bytes.subarray(0, 8).toString('hex') === '89504e470d0a1a0a') return 'image/png'
  if (bytes.subarray(0, 3).toString('hex') === 'ffd8ff') return 'image/jpeg'
  if (/^GIF8[79]a$/.test(bytes.toString('latin1', 0, 6))) return 'image/gif'
  if (bytes.toString('latin1', 0, 4) === 'RIFF' && bytes.toString('latin1', 8, 12) === 'WEBP')
    return 'image/webp'
  if (/^ftypavi[fs]$/.test(bytes.toString('latin1', 4, 12))) return 'image/avif'
}

// Signed Notion URLs can rotate without a change to the underlying file.
export function identity(src: string) {
  try {
    const url = new URL(src)
    if (trustedImage(url)) {
      for (const key of [...url.searchParams.keys()]) {
        if (/^(x-amz-.+|expires|signature|awsaccesskeyid|cache)$/i.test(key)) url.searchParams.delete(key)
      }
      return url.toString()
    }
  } catch {
    /* Invalid source is reported in the reader. */
  }
  return src
}

async function download(source: string, fetcher: typeof fetch): Promise<Asset | undefined> {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 15000)
  try {
    let url = new URL(source)
    for (let i = 0; i < 4 && trustedImage(url); i++) {
      const response = await fetcher(url, {
        redirect: 'manual',
        signal: controller.signal,
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
      })
      const next = response.headers.get('location')
      if (response.status >= 300 && response.status < 400 && next) {
        await response.body?.cancel()
        url = new URL(next, url)
        continue
      }
      if (!response.ok || !response.body || Number(response.headers.get('content-length')) > maxSize) return
      const parts: Buffer[] = []
      let size = 0
      for await (const part of response.body) {
        size += part.length
        if (size > maxSize) return
        parts.push(Buffer.from(part))
      }
      const bytes = Buffer.concat(parts)
      const type = mediaType(bytes)
      if (type) return { hash: sha(bytes), type, bytes }
      return
    }
  } catch {
    /* Networking issues do not erase the text. */
  } finally {
    controller.abort()
    clearTimeout(timeout)
  }
}

export async function cacheImages(
  markdown: string,
  cached: Record<string, string>,
  save: (asset: Asset) => void,
  fetcher: typeof fetch,
) {
  const images: Record<string, string> = Object.create(null)
  const known = new Map(Object.entries(cached).map(([url, local]) => [identity(url), local]))
  let missing = 0,
    retry = false
  for (const source of new Set(imageSources(markdown))) {
    const key = identity(source),
      local = known.get(key)
    if (local) {
      images[source] = local
      continue
    }
    const asset = await download(source, fetcher)
    if (!asset) {
      missing++
      try {
        if (trustedImage(new URL(source))) retry = true
      } catch {
        /* invalid */
      }
      continue
    }
    save(asset)
    images[source] = '/api/notion/assets/' + asset.hash
    known.set(key, images[source])
  }
  return { images, missing, retry }
}
