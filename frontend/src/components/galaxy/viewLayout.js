import { computeBlockLayout, subgraphOf } from './blockLayout'
import { layoutState } from './elkLayout'
import { keepTrails } from './sentiers'
import { hasGhosts, withGhosts } from '../../utils/ghosts'

const boxesOf = (result) => new Map(result.children.filter((n) => n._type === 'person').map((n) => [String(n._data.id), n]))
const keyOf = (ids) => [...ids].map(String).sort().join()

function placed(graph, focus) {
  const result = computeBlockLayout(graph, focus)
  return { result, state: layoutState() }
}

function trailsLayout({ found, shownIds, full, focus, ghosts, base }) {
  const shown = new Set(shownIds)
  const ghosted = hasGhosts(ghosts)
  const layouts = new Map(ghosted || !base ? [] : [[keyOf(shown), base]])
  const layoutOf = (ids) => {
    const key = keyOf(ids)
    if (!layouts.has(key)) layouts.set(key, boxesOf(computeBlockLayout(subgraphOf(ids, full), focus)))
    return layouts.get(key)
  }
  const kept = keepTrails(found, shown, layoutOf)
  if (!kept.members.length) return { kept }
  const wide = subgraphOf(new Set([...shown, ...kept.members.map((m) => m.personId)]), full)
  const input = ghosted ? withGhosts(wide, ghosts, false) : wide
  return { kept, input, ...placed(input, focus) }
}

export function runLayoutJob(job) {
  return job.kind === 'trails' ? trailsLayout(job) : placed(job.graph, job.focus)
}

export { boxesOf }
