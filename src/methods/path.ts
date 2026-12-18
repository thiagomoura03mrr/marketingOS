import type { WorkModel } from '../arc/zoom-data'

// Resolve a key within its own branch, including the root when a single area is shown.
// If a field disappears, keep the closest surviving ancestor.
export function mapTarget(model: WorkModel, path?: string[]) {
  let target = 0
  let candidates = model.NODES[0].kind === 0 ? model.NODES[0].children : [0]
  for (const key of path ?? []) {
    const id = candidates.find((id) => {
      const node = model.NODES[id]
      return node.kind !== 4 && node.key === key
    })
    if (id === undefined) break
    target = id
    candidates = model.NODES[id].children
  }
  return target
}
