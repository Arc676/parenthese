import { AUTO_DEPTH, DIRECT_LINE, closeFamily } from './centredView'

export const SENTIERS = {
  desktop: { trails: 6, maxLen: 10, sides: 3 },
  phone: { trails: 4, maxLen: 8, sides: 2 },
}
export const MIN_LEN = 4
export const ALPHA_START = 0.34
export const ALPHA_END = 0.04
export const SIDE_ALPHA = 0.6

export const sentiersShownAt = (depth) => depth === AUTO_DEPTH || depth === DIRECT_LINE

const relations = (index, id) => [
  ...[...(index.parents.get(id) || [])].map((n) => [n, 'parent']),
  ...[...(index.children.get(id) || [])].map((n) => [n, 'child']),
  ...[...(index.partners.get(id) || [])].map((n) => [n, 'partner']),
].filter(([n]) => index.ids.has(n))

export function hiddenForest(index, shown) {
  const par = new Map(), hop = new Map(), rel = new Map()
  const order = []
  const queue = []
  for (const s of shown) for (const [n, r] of relations(index, s)) {
    if (shown.has(n) || par.has(n)) continue
    par.set(n, s); hop.set(n, 1); rel.set(n, r); queue.push(n)
  }
  for (let i = 0; i < queue.length; i++) {
    const id = queue[i]
    order.push(id)
    for (const [n, r] of relations(index, id)) {
      if (shown.has(n) || par.has(n)) continue
      par.set(n, id); hop.set(n, hop.get(id) + 1); rel.set(n, r); queue.push(n)
    }
  }
  const w = new Map(order.map((id) => [id, 1]))
  for (let i = order.length - 1; i >= 0; i--) {
    const p = par.get(order[i])
    if (w.has(p)) w.set(p, w.get(p) + w.get(order[i]))
  }
  const kids = new Map()
  for (const id of order) {
    const p = par.get(id)
    if (!kids.has(p)) kids.set(p, [])
    kids.get(p).push(id)
  }
  for (const list of kids.values()) list.sort((a, b) => w.get(b) - w.get(a) || (a < b ? -1 : 1))
  const doors = [...shown].filter((s) => kids.has(s))
    .map((id) => ({ id, count: kids.get(id).reduce((sum, k) => sum + w.get(k), 0) }))
    .sort((a, b) => b.count - a.count || (a.id < b.id ? -1 : 1))
  return { par, hop, rel, w, kids, doors }
}

export function revealOf(index, shown, id) {
  const { par } = hiddenForest(index, shown)
  const added = new Set()
  for (let at = String(id); at != null && !shown.has(at); at = par.get(at)) added.add(at)
  for (const n of closeFamily(index, id)) if (!shown.has(n)) added.add(n)
  const has = (n) => shown.has(n) || added.has(n)
  for (const p of [...added]) {
    for (const c of [p, ...(index.children.get(p) || [])]) {
      if (!has(c)) continue
      const parents = [...(index.parents.get(c) || [])].filter((n) => index.ids.has(n))
      if (parents.some(has)) for (const n of parents) if (!shown.has(n)) added.add(n)
    }
  }
  return added
}

export const trailLength = (count, maxLen) => Math.round(Math.min(maxLen, Math.max(MIN_LEN, 2 + 2.2 * Math.log10(count + 1))))

export function pickTrails(forest, { visible = null, distance = null, phone = false } = {}) {
  const rules = phone ? SENTIERS.phone : SENTIERS.desktop
  const seen = (d) => (visible?.has(d.id) ? 0 : 1)
  const far = (d) => (visible?.has(d.id) ? 0 : distance?.get(d.id) ?? 0)
  const doors = [...forest.doors].sort((a, b) => seen(a) - seen(b) || far(a) - far(b))
  const trails = []
  for (const door of doors) {
    if (trails.length >= rules.trails) break
    const len = trailLength(door.count, rules.maxLen)
    const path = []
    let cur = door.id
    while (path.length < len) {
      const next = forest.kids.get(cur)?.[0]
      if (!next) break
      path.push(next)
      cur = next
    }
    if (!path.length) continue
    const sides = []
    path.forEach((id, i) => {
      if (i === 0) return
      const spread = Math.min(rules.sides, Math.floor(Math.log10(forest.w.get(id) + 1) * 0.9))
      for (const k of forest.kids.get(path[i - 1]).filter((k) => k !== id).slice(0, spread)) sides.push({ id: k, step: i + 1 })
    })
    trails.push({ door: door.id, count: door.count, path, sides })
  }
  return trails
}

export function trailMembers(trails, forest, index, shown) {
  const members = [], links = [], seen = new Map()
  const add = (id, t, step, side, link, pair = false) => {
    if (shown.has(id) || !index.ids.has(id)) return
    const known = seen.get(`${t}:${id}`)
    if (known != null) { members[known].pair ||= pair; return }
    seen.set(`${t}:${id}`, members.length)
    members.push({ personId: id, trail: t, door: trails[t].door, step, side, pair, len: trails[t].path.length })
    links.push(link)
  }
  const own = (id, t, step, side) => add(id, t, step, side, { from: forest.par.get(id), to: id, relation: forest.rel.get(id) })
  trails.forEach((trail, t) => trail.path.forEach((id, i) => own(id, t, i + 1, false)))
  trails.forEach((trail, t) => trail.sides.forEach((s) => own(s.id, t, s.step, true)))
  for (let i = 0; i < members.length; i++) {
    const m = members[i], { from, relation } = links[i]
    const child = relation === 'parent' ? from : relation === 'child' ? m.personId : null
    if (child == null) continue
    const partnerOf = relation === 'parent' ? m.personId : from
    for (const p of index.parents.get(child) || []) add(p, m.trail, m.step, true, { from: partnerOf, to: p, relation: 'partner' }, !m.side)
  }
  return { members, links }
}

export const FAMILY_SPREAD = 1.1

const widthOf = (boxes, ids) => {
  let lo = Infinity, hi = -Infinity
  for (const id of ids) { const b = boxes.get(id); if (b) { lo = Math.min(lo, b.x); hi = Math.max(hi, b.x + b.width) } }
  return hi - lo
}

export const MIN_TRAILS = 2
export const FLOOR_SPREAD = 1.25

export function keepTrails(found, shown, layoutOf, spread = FAMILY_SPREAD) {
  const ids = [...shown].map(String)
  const base = widthOf(layoutOf(shown), ids)
  const fits = (list, limit) => widthOf(layoutOf(new Set([...shown, ...list.map((i) => found.members[i].personId)])), ids) <= base * limit + 1
  const inTrail = (t) => found.members.map((m, i) => i).filter((i) => found.members[i].trail === t)
  const upTo = (list, step) => list.filter((i) => (!found.members[i].side || found.members[i].pair) && found.members[i].step <= step)
  let kept = []
  const done = new Set()
  const tryTrail = (trail, t, limit) => {
    const taken = new Set(kept.map((i) => found.members[i].personId))
    const all = inTrail(t).filter((i) => !taken.has(found.members[i].personId))
    const tries = [all, upTo(all, Infinity), ...Array.from({ length: trail.path.length - 1 }, (_, k) => upTo(all, trail.path.length - 1 - k))]
    const fit = tries.find((list) => list.length && fits([...kept, ...list], limit))
    if (fit) { kept = [...kept, ...fit]; done.add(t) }
  }
  found.trails.forEach((trail, t) => tryTrail(trail, t, spread))
  found.trails.forEach((trail, t) => { if (done.size < MIN_TRAILS && !done.has(t)) tryTrail(trail, t, Math.max(spread, FLOOR_SPREAD)) })
  return { members: kept.map((i) => found.members[i]), links: kept.map((i) => found.links[i]) }
}

export function computeSentiers(index, shown, { visible = null, distance = null, phone = false } = {}) {
  const forest = hiddenForest(index, shown)
  const trails = pickTrails(forest, { visible, distance, phone })
  return { trails, ...trailMembers(trails, forest, index, shown) }
}

const smooth = (t) => { const c = Math.min(1, Math.max(0, t)); return c * c * (3 - 2 * c) }

export function sentierAlpha(node, zoomRatio) {
  const span = Math.max(1, node.len - 1)
  const along = (node.step - 1) / span
  let a = ALPHA_END + (ALPHA_START - ALPHA_END) * (1 - along) ** 1.4
  const visibleLen = node.len * (0.55 + 0.45 * smooth((1 - zoomRatio) / 0.6))
  a *= smooth(visibleLen - node.step + 1)
  if (node.side) a *= SIDE_ALPHA
  return a
}
