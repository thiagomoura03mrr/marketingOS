import { databaseId } from '../notion/types'
import { defaultView, type MapView } from './projection'

export type CustomView = Extract<MapView, { mode: 'custom' }>
export type MapPreferences = { active: MapView; saved: CustomView[] }
const key = 'murano.map.structure.v1.' + databaseId

const token = (s: unknown): s is string => typeof s === 'string' && s.length > 0 && s.length < 512
function isView(v: unknown): v is MapView {
  if (!v || typeof v !== 'object' || !('mode' in v)) return false
  const item = v as MapView
  switch (item.mode) {
    case 'methods':
      return true
    case 'notion':
      return token(item.viewId)
    case 'custom':
      return (
        token(item.name) &&
        token(item.id) &&
        Array.isArray(item.levels) &&
        item.levels.every(token) &&
        new Set(item.levels).size === item.levels.length
      )
    case 'relations':
      return (
        typeof item.reverse === 'boolean' &&
        typeof item.suggestions === 'boolean' &&
        (item.relation === '' || token(item.relation))
      )
    default:
      return false
  }
}

export function readMapPreferences(): MapPreferences {
  try {
    const data = JSON.parse(localStorage.getItem(key) ?? 'null')
    if (isView(data?.active) && Array.isArray(data?.saved))
      return {
        active: data.active,
        saved: data.saved.filter((v: unknown) => isView(v) && v.mode === 'custom'),
      }
  } catch {
    // The current session still works with storage disabled.
  }
  return { active: defaultView, saved: [] }
}

export function writeMapPreferences(data: MapPreferences) {
  try {
    localStorage.setItem(key, JSON.stringify(data))
    return true
  } catch {
    return false
  }
}
