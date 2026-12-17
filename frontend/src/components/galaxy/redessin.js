const REDESSIN = { glideMs: 560, threads: { maxMs: 1000, coolMs: 520 } }

const clamp01 = (v) => Math.min(1, Math.max(0, v))
const ACCENT = [210, 105, 74]
const FIL_RGB = [227, 165, 144]

function adjacency(layout, couples) {
  const adj = new Map()
  const link = (a, b) => {
    if (!adj.has(a)) adj.set(a, [])
    if (!adj.has(b)) adj.set(b, [])
    adj.get(a).push(b)
    adj.get(b).push(a)
  }
  for (const e of layout.edges || []) if (!e._renvoi) link(e.sources[0], e.targets[0])
  for (const m of couples) { link(m.p1Key, m.elkId); link(m.p2Key, m.elkId) }
  return adj
}

function bfs(adj, starts) {
  const hop = new Map(), origin = new Map()
  const queue = []
  for (const s of starts) { hop.set(s, 0); origin.set(s, s); queue.push(s) }
  for (let i = 0; i < queue.length; i++) {
    const id = queue[i]
    for (const n of adj.get(id) || []) {
      if (hop.has(n)) continue
      hop.set(n, hop.get(id) + 1)
      origin.set(n, origin.get(id))
      queue.push(n)
    }
  }
  return { hop, origin }
}

const centreOf = (n) => ({ x: n.x + n.width / 2, y: n.y + n.height / 2 })
const inRect = (c, r) => c.x >= r.x0 && c.x <= r.x1 && c.y >= r.y0 && c.y <= r.y1

export function planRedessin({ layout, couples, prevLayout, prevCouples, born, anchor, view, pace = 1 }) {
  const plan = { ...REDESSIN, bornStart: new Map(), bornMs: 300, endMs: REDESSIN.glideMs }
  const newIds = new Set(layout.children.map((n) => n.id))
  const staying = prevLayout.children.filter((n) => newIds.has(n.id)).map((n) => n.id)
  plan.fold = bfs(adjacency(prevLayout, prevCouples), staying).origin
  if (!anchor) return plan
  const { hop } = bfs(adjacency(layout, couples), [anchor.id])
  let maxHop = 1
  for (const n of layout.children) if (hop.has(n.id) && inRect(centreOf(n), view)) maxHop = Math.max(maxHop, hop.get(n.id))
  const step = Math.min(150, Math.max(70, REDESSIN.threads.maxMs / maxHop)) * pace
  plan.threads = { ...REDESSIN.threads, hop, step, old: new Set(staying) }
  for (const id of born) if (hop.has(id)) plan.bornStart.set(id, (hop.get(id) - 0.6) * step)
  plan.bornMs = 320 * pace
  plan.endMs = Math.max(plan.glideMs, maxHop * step + REDESSIN.threads.coolMs)
  return plan
}

function colorAt(heat) {
  const c = FIL_RGB.map((v, i) => Math.round(v + (ACCENT[i] - v) * heat))
  return `rgb(${c[0]}, ${c[1]}, ${c[2]})`
}

export function threadReveal(plan, elapsed) {
  const th = plan.threads
  if (!th) return null
  const { hop, step, coolMs, old } = th
  return {
    faint: 1 - 0.72 * clamp01(elapsed / 180),
    colorAt,
    thread(a, b) {
      const isOld = old.has(a) && old.has(b)
      const ha = hop.get(a), hb = hop.get(b)
      if (ha == null || hb == null) return { p: 1, heat: 0, reverse: false, old: isOld }
      const start = Math.min(ha, hb) * step
      const p = clamp01((elapsed - start) / step)
      const heat = p < 1 ? 1 : clamp01(1 - (elapsed - start - step) / coolMs)
      return { p, heat: heat * heat, reverse: hb < ha, old: isOld }
    },
  }
}
