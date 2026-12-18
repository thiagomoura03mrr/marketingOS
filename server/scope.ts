import { allowedLayer, allowedLayers } from '../src/notion/types.ts'

/** A server policy. Selecting a view never changes what the server can read. */
export type ImportScope = {
  readonly areas: readonly string[]
  readonly layers: readonly string[]
}

function names(raw: string | undefined, defaults: readonly string[]) {
  const values = new Set(raw?.split(',').map((item) => item.trim()).filter(Boolean))
  return Object.freeze(values.size ? [...values] : [...defaults])
}

export function importScope(env: NodeJS.ProcessEnv = {}): ImportScope {
  const layers = names(env.MARKETINGOS_LAYERS, allowedLayers)
  return Object.freeze({
    areas: names(env.MARKETINGOS_AREAS, ['Marketing']),
    layers: Object.freeze([...new Set(layers.map((name) => allowedLayer(name) ?? name))]),
  })
}

const key = (value: string) => value.trim().normalize('NFC').toLowerCase()
// Some Notion relation titles include a decorative icon before the name.
const areaKey = (value: string) => key(value.replace(/^[\p{Extended_Pictographic}\uFE0F\u200D\s]+/u, ''))

export function matchingArea(areas: readonly string[], value: string) {
  const name = areaKey(value)
  return name && areas.find((area) => areaKey(area) === name)
}

export function matchingLayer(layers: readonly string[], value: unknown) {
  if (typeof value !== 'string') return
  const name = key(value)
  return layers.find((layer) => key(layer) === name)
}

export function inScope(scope: ImportScope, page: { layer: unknown; area: unknown }) {
  return (
    !!matchingLayer(scope.layers, page.layer) &&
    Array.isArray(page.area) &&
    page.area.some((area) => typeof area === 'string' && matchingArea(scope.areas, area))
  )
}
