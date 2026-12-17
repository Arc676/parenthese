const add = (map, key, value) => {
  if (!map.has(key)) map.set(key, new Set())
  map.get(key).add(value)
}

export function familyIndex({ persons = [], unions = [], filiations = [] }) {
  const parents = new Map(), children = new Map(), partners = new Map()
  const unionById = new Map(unions.map((u) => [String(u.id), u]))
  for (const u of unions) {
    if (u.partner1Id == null || u.partner2Id == null) continue
    const a = String(u.partner1Id), b = String(u.partner2Id)
    add(partners, a, b)
    add(partners, b, a)
  }
  for (const f of filiations) {
    const child = String(f.childId)
    const u = f.unionId != null ? unionById.get(String(f.unionId)) : null
    const ids = u ? [u.partner1Id, u.partner2Id] : [f.parentId]
    for (const p of ids) {
      if (p == null) continue
      add(parents, child, String(p))
      add(children, String(p), child)
    }
  }
  return { ids: new Set(persons.map((p) => String(p.id))), parents, children, partners }
}

const neighbours = (index, id) => [
  ...(index.parents.get(id) || []),
  ...(index.children.get(id) || []),
  ...(index.partners.get(id) || []),
].filter((n) => index.ids.has(n))

function distancesFrom(index, start, depth) {
  const dist = new Map([[start, 0]])
  const queue = [start]
  for (let i = 0; i < queue.length; i++) {
    const id = queue[i]
    const d = dist.get(id)
    if (d >= depth) continue
    for (const n of neighbours(index, id)) {
      if (dist.has(n)) continue
      dist.set(n, d + 1)
      queue.push(n)
    }
  }
  return dist
}

export const AUTO_DEPTH = 'auto'
export const AUTO_TARGET = 30
export const DIRECT_LINE = 'lignee'

function lineOf(index, centre) {
  const ids = new Set([centre])
  const climb = (map) => {
    const queue = [centre]
    for (let i = 0; i < queue.length; i++) {
      for (const n of map.get(queue[i]) || []) if (index.ids.has(n) && !ids.has(n)) { ids.add(n); queue.push(n) }
    }
    return queue
  }
  climb(index.parents)
  for (const id of [centre, ...climb(index.children).slice(1)]) {
    for (const p of index.partners.get(id) || []) if (index.ids.has(p)) ids.add(p)
  }
  return withCoparents(index, ids)
}

function withCoparents(index, ids) {
  for (const child of [...ids]) {
    const parents = [...(index.parents.get(child) || [])]
    if (parents.some((p) => ids.has(p))) for (const p of parents) if (index.ids.has(p)) ids.add(p)
  }
  return ids
}

function viewAt(index, centre, depth) {
  const dist = distancesFrom(index, centre, depth)
  for (const id of [...dist.keys()]) {
    for (const p of index.partners.get(id) || []) if (index.ids.has(p) && !dist.has(p)) dist.set(p, dist.get(id) + 1)
  }
  return withCoparents(index, new Set(dist.keys()))
}

function autoView(index, centre) {
  let best = null
  for (let depth = 2; ; depth++) {
    const ids = viewAt(index, centre, depth)
    if (best && ids.size === best.size) return best
    if (!best || Math.abs(Math.log(ids.size / AUTO_TARGET)) < Math.abs(Math.log(best.size / AUTO_TARGET))) best = ids
    if (ids.size >= AUTO_TARGET) return best
  }
}

export function centredView(index, centreId, depth = Infinity) {
  const centre = centreId != null ? String(centreId) : null
  if (centre == null || !index.ids.has(centre)) return { personIds: null }
  if (depth === Infinity) return { personIds: new Set(index.ids) }
  if (depth === DIRECT_LINE) return { personIds: lineOf(index, centre) }
  return { personIds: depth === AUTO_DEPTH ? autoView(index, centre) : viewAt(index, centre, depth) }
}

export function defaultCentreId(index) {
  const near = (id) => new Set([...(index.parents.get(id) || []), ...(index.children.get(id) || []), ...(index.partners.get(id) || [])])
  let best = null, bestScore = -1
  for (const id of index.ids) {
    const seen = new Set()
    for (const r of near(id)) { seen.add(r); for (const rr of near(r)) seen.add(rr) }
    seen.delete(id)
    if (seen.size > bestScore) { best = id; bestScore = seen.size }
  }
  return best
}

export function closeFamily(index, id) {
  const key = String(id)
  const of = (map, k) => [...(map.get(k) || [])]
  const parents = of(index.parents, key), children = of(index.children, key)
  const ids = new Set([
    key, ...of(index.partners, key),
    ...parents, ...parents.flatMap((p) => of(index.parents, p)), ...parents.flatMap((p) => of(index.children, p)),
    ...children, ...children.flatMap((c) => of(index.children, c)),
  ])
  return new Set([...ids].filter((n) => index.ids.has(n)))
}
