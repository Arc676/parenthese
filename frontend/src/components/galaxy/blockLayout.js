import { computeLayout, componentOrderPerGen, chainGap } from './elkLayout'
import { SIB_STRAIGHT_DX } from './constants'

const NODE_SPACING = 30
const FAMILY_GAP = 60
const DETACH_PX = Infinity
const RENVOI_FAR_PX = 1440
const PARENT_SHIFT_PX = 400
const RESERVE_PX = 400
const SIDE_SWITCH_PX = 1440
const SECOND_TRY_MAX = 300

export function filCroiseAutreFamille(nodes, childrenOfUnion, spouseKeysOf, u, c) {
  const byIdLocal = new Map(nodes.map(n => [n.id, n]))
  const kid = byIdLocal.get(c)
  const cx = (id) => byIdLocal.get(id).x + byIdLocal.get(id).width / 2
  const fratrie = [...new Set([c, ...(childrenOfUnion.get(u) || [])])]
  const excluded = new Set([...fratrie, ...fratrie.flatMap(k => [...(spouseKeysOf.get(k) || [])])])
  const lo = Math.min(cx(u), cx(c)), hi = Math.max(cx(u), cx(c))
  const un = byIdLocal.get(u)
  const parents = new Set([un?._data?.p1Key, un?._data?.p2Key].filter(Boolean))
  return nodes.some(n => n._type === 'person' && !excluded.has(n.id) && !parents.has(n.id)
    && (n._generation === kid._generation || n._generation === kid._generation - 1)
    && n.x + n.width > lo && n.x < hi)
}

function mergeRows(target, source, dx) {
  for (const [g, list] of source) {
    const t = target.get(g) || []
    const out = []
    let i = 0, j = 0
    while (i < t.length || j < list.length) {
      let a, b
      if (j >= list.length || (i < t.length && t[i][0] <= list[j][0] + dx)) { [a, b] = t[i++] } else { a = list[j][0] + dx; b = list[j][1] + dx; j++ }
      const last = out[out.length - 1]
      if (last && a <= last[1] + 1) last[1] = Math.max(last[1], b)
      else out.push([a, b])
    }
    target.set(g, out)
  }
}
const extentOf = (rows) => {
  let l = Infinity, r = -Infinity
  for (const list of rows.values()) for (const [a, b] of list) { l = Math.min(l, a); r = Math.max(r, b) }
  return [l, r]
}
const overlaps = (l, r, list, gap) => list.some(([a, b]) => l < b + gap && r > a - gap)

// Géométrie de traceSibship (renderers.js) : tronc sous l'union, ligne de fratrie, descente sur chaque enfant.
export function crossedLines(result) {
  const byId = new Map(result.children.map(n => [n.id, n]))
  const cx = (n) => n.x + n.width / 2
  const families = new Map()
  let count = 0
  for (const e of result.edges) {
    if (e._renvoi) { count++; continue }
    const u = byId.get(e.sources[0]), k = byId.get(e.targets[0])
    if (!u || !k) continue
    if (!families.has(u.id)) families.set(u.id, { gen: u._generation, x: cx(u), lift: u._railLift || 0, kids: [], l: cx(u), r: cx(u) })
    const f = families.get(u.id)
    f.kids.push(cx(k))
    if (Math.abs(cx(k) - f.x) >= SIB_STRAIGHT_DX) { f.l = Math.min(f.l, cx(k)); f.r = Math.max(f.r, cx(k)) }
  }
  const byRow = new Map()
  for (const f of families.values()) { if (!byRow.has(f.gen)) byRow.set(f.gen, []); byRow.get(f.gen).push(f) }
  const under = (x, f) => x > f.l + 1 && x < f.r - 1
  for (const row of byRow.values()) {
    for (const high of row) for (const low of row) {
      if (high.lift <= low.lift) continue
      if (under(low.x, high)) count++
      count += high.kids.filter(x => under(x, low)).length
    }
  }
  return count
}

export function computeBlockLayout(graphData, referenceId = null) {
  const direct = settleSides(graphData, referenceId, false)
  if (!direct._switched || graphData.persons.length > SECOND_TRY_MAX) return direct
  const reserved = settleSides(graphData, referenceId, true)
  return crossedLines(reserved) < crossedLines(direct) ? reserved : direct
}

function settleSides(graphData, referenceId, reserveFirst) {
  const forced = new Map()
  const learnedTurn = new Map()
  let result = layoutOnce(graphData, referenceId, forced, learnedTurn, reserveFirst)
  for (let pass = 0; pass < 4 && result._inlaws?.length; pass++) {
    const byId = new Map(result.children.map(n => [n.id, n]))
    const persons = result.children.filter(n => n._type === 'person')
    const pivot = persons.length ? (Math.min(...persons.map(n => n.x)) + Math.max(...persons.map(n => n.x + n.width))) / 2 : 0
    let changed = false
    for (const { anchorId, side } of result._inlaws) {
      const a = byId.get(anchorId)
      if (!a) continue
      const want = a.x + a.width / 2 < pivot ? -1 : 1
      if (want !== side && forced.get(anchorId) !== want) { forced.set(anchorId, want); changed = true }
    }
    if (!changed) break
    result = layoutOnce(graphData, referenceId, forced, learnedTurn, reserveFirst)
  }
  return result
}

function layoutOnce(graphData, referenceId, forcedSide, learnedTurn, reserveFirst) {
  const result = computeLayout(graphData, referenceId)
  const nodes = result.children
  const byId = new Map(nodes.map(n => [n.id, n]))

  const chainOf = new Map()
  const chains = []
  for (const gen of [...componentOrderPerGen.keys()].sort((a, b) => a - b)) {
    for (const ids of componentOrderPerGen.get(gen)) {
      const chain = [...ids]
      chains.push(chain)
      for (const id of chain) chainOf.set(id, chain)
    }
  }
  const genOf = (chain) => byId.get(chain[0])._generation

  const childrenOfUnion = new Map()
  const parentUnionOf = new Map()
  for (const e of result.edges) {
    const u = e.sources[0], c = e.targets[0]
    if (!childrenOfUnion.has(u)) childrenOfUnion.set(u, [])
    childrenOfUnion.get(u).push(c)
    if (!parentUnionOf.has(c)) parentUnionOf.set(c, u)
  }
  const toOrder = (v) => (Number.isFinite(v) ? v : Number.MAX_SAFE_INTEGER)
  const edgeOrder = new Map(result.edges.map(e => [`${e.sources[0]}>${e.targets[0]}`, toOrder(e._displayOrder)]))
  for (const [u, kids] of childrenOfUnion) kids.sort((a, b) => edgeOrder.get(`${u}>${a}`) - edgeOrder.get(`${u}>${b}`))
  const chosenUnions = new Set(result.edges.filter(e => e._orderChosen).map(e => e.sources[0]))
  const hasParents = (chain) => chain.some(id => parentUnionOf.has(id))

  const unionsOfPerson = new Map()
  for (const n of nodes) {
    if (n._type !== 'union') continue
    for (const k of [n._data?.p1Key, n._data?.p2Key]) {
      if (!k) continue
      if (!unionsOfPerson.has(k)) unionsOfPerson.set(k, [])
      unionsOfPerson.get(k).push(n.id)
    }
  }
  const blood = new Set()
  const lineage = new Set()
  const referenceKey = result.referenceId != null ? `p-${result.referenceId}` : null
  if (referenceKey && byId.has(referenceKey)) {
    const up = [referenceKey]
    blood.add(referenceKey)
    while (up.length) {
      const pu = parentUnionOf.get(up.shift())
      if (!pu) continue
      for (const p of [byId.get(pu)?._data?.p1Key, byId.get(pu)?._data?.p2Key]) {
        if (p && byId.get(p)?._type === 'person' && !blood.has(p)) { blood.add(p); up.push(p) }
      }
    }
    for (const id of blood) lineage.add(id)
    const down = [...blood]
    while (down.length) {
      const id = down.shift()
      for (const u of (unionsOfPerson.get(id) || [])) for (const k of (childrenOfUnion.get(u) || [])) if (!blood.has(k)) { blood.add(k); down.push(k) }
    }
    const heirs = [referenceKey]
    const seen = new Set(heirs)
    while (heirs.length) {
      const id = heirs.shift()
      for (const u of (unionsOfPerson.get(id) || [])) for (const k of (childrenOfUnion.get(u) || [])) if (!seen.has(k)) { seen.add(k); heirs.push(k) }
    }
    const climb = [...seen]
    while (climb.length) {
      const id = climb.shift()
      lineage.add(id)
      const pu = parentUnionOf.get(id)
      for (const p of pu ? [byId.get(pu)?._data?.p1Key, byId.get(pu)?._data?.p2Key] : []) if (p && byId.get(p)?._type === 'person' && !lineage.has(p)) climb.push(p)
    }
  }
  const isBloodChain = (chain) => chain.some(id => blood.has(id))

  const gapAfter = (chain, i) => chainGap(byId.get(chain[i]), byId.get(chain[i + 1]), NODE_SPACING)
  const chainWidth = (chain) => chain.reduce((s, id, i) => s + byId.get(id).width + (i < chain.length - 1 ? gapAfter(chain, i) : 0), 0)
  const chainOffsets = (chain) => {
    const offsets = new Map()
    let x = 0
    chain.forEach((id, i) => { offsets.set(id, x); x += byId.get(id).width + (i < chain.length - 1 ? gapAfter(chain, i) : 0) })
    return offsets
  }

  const spreadStar = (chain, unionsOfChain, childBlocks, packed) => {
    const want = new Map()
    for (const u of unionsOfChain) {
      const g = childBlocks.map((b, i) => (b.unionId === u ? [packed.xs[i] + b.chain[0], packed.xs[i] + b.chain[1]] : null)).filter(Boolean)
      if (g.length) want.set(u, (Math.min(...g.map(r => r[0])) + Math.max(...g.map(r => r[1]))) / 2 - byId.get(u).width / 2)
    }
    const anchors = chain.map((id, i) => (want.has(id) ? i : -1)).filter(i => i >= 0)
    if (!anchors.length) return null
    const w = (i) => byId.get(chain[i]).width
    const step = (i) => w(i) + gapAfter(chain, i)
    const pos = new Array(chain.length)
    pos[anchors[0]] = want.get(chain[anchors[0]])
    for (let i = anchors[0] + 1; i < chain.length; i++) {
      const min = pos[i - 1] + step(i - 1)
      pos[i] = want.has(chain[i]) ? Math.max(min, want.get(chain[i])) : min
    }
    for (let i = anchors[0] - 1; i >= 0; i--) pos[i] = pos[i + 1] - step(i)
    for (let k = 0; k < anchors.length - 1; k++) {
      const a = anchors[k], b = anchors[k + 1]
      if (b - a < 2) continue
      const slack = pos[b] - (pos[b - 1] + step(b - 1))
      for (let i = a + 1; i < b; i++) pos[i] += slack / 2
    }
    const left = pos[0]
    return {
      rowX: left,
      rowW: pos[chain.length - 1] + w(chain.length - 1) - left,
      offsets: new Map(chain.map((id, i) => [id, pos[i] - left])),
    }
  }

  function topChainOf(chain) {
    let cur = chain
    const seen = new Set()
    while (!seen.has(cur)) {
      seen.add(cur)
      const m = cur.find(id => parentUnionOf.has(id) && blood.has(id)) || cur.find(id => parentUnionOf.has(id))
      if (!m) break
      cur = chainOf.get(parentUnionOf.get(m))
    }
    return cur
  }

  const pathSide = new Map()
  const inlawSide = (chain, id, outer) => (chain.length === 3 && pathSide.get(chain)) || ((chain.length === 3 && outer) ? outer : (forcedSide.get(id) ?? (chain.indexOf(id) < chain.length / 2 ? -1 : 1)))
  const turned = []
  const turn = (chain) => { chain.reverse(); turned.push(chain) }
  function orient(chain, kid, side) {
    if (!kid) return
    if (chain.length === 3) {
      const spouse = chain[0] === kid ? chain[2] : chain[0]
      if (chain[1] !== chain.find(id => byId.get(id)._type === 'union') || !parentUnionOf.has(spouse)) return
      if ((side < 0 && chain[0] !== spouse) || (side > 0 && chain[2] !== spouse)) turn(chain)
      return
    }
    const i = chain.indexOf(kid)
    if (i !== 0 && i !== chain.length - 1) return
    if ((side < 0 && i === 0) || (side > 0 && i === chain.length - 1)) turn(chain)
  }

  const pos = new Map()
  const placed = new Set()
  const externalEdges = new Set()
  const detached = []
  const attachedEdges = new Set()

  function packBlocks(blocks, gap) {
    const acc = new Map()
    const xs = []
    for (const b of blocks) {
      let off = 0
      for (const [g, list] of b.rows) {
        const a = acc.get(g)
        if (a?.length) off = Math.max(off, a[a.length - 1][1] + gap - list[0][0])
      }
      xs.push(off)
      mergeRows(acc, b.rows, off)
    }
    return { xs, rows: acc }
  }

  function pushHybrid(blockRows, ideal, rows, side, gap) {
    let d = ideal
    for (let iter = 0; iter < 500; iter++) {
      let push = 0
      for (const [g, list] of blockRows) {
        const occ = rows.get(g)
        if (!occ?.length) continue
        for (const [l0, r0] of list) {
          const l = l0 + d, r = r0 + d
          let lo = 0, hi = occ.length
          if (side > 0) {
            while (lo < hi) { const m = (lo + hi) >> 1; if (occ[m][0] - gap < r) lo = m + 1; else hi = m }
            const o = occ[lo - 1]
            if (o && l < o[1] + gap) push = Math.max(push, o[1] + gap - l)
          } else {
            while (lo < hi) { const m = (lo + hi) >> 1; if (occ[m][1] + gap > l) hi = m; else lo = m + 1 }
            const o = occ[lo]
            if (o && r > o[0] - gap) push = Math.max(push, r - (o[0] - gap))
          }
        }
      }
      if (push <= 0) break
      d += side * push
    }
    return d
  }

  const ghostBlock = (kid) => {
    const n = byId.get(kid)
    return { ghost: true, kid, rows: new Map([[n._generation, [[0, n.width]]]]), members: new Set(), external: [], gen: n._generation, chain: [0, n.width], rel: () => null, width: n.width, place() {} }
  }

  let anchor = null
  const pathOf = (kid) => {
    const s = new Set([chainOf.get(kid)])
    let cur = chainOf.get(parentUnionOf.get(kid))
    while (cur && !s.has(cur)) {
      s.add(cur)
      const m = cur.find(id => parentUnionOf.has(id) && blood.has(id)) || cur.find(id => parentUnionOf.has(id))
      cur = m ? chainOf.get(parentUnionOf.get(m)) : null
    }
    return s
  }
  const inlaws = []
  const reserves = new Map()
  let switched = false

  const chainsOf = (members) => new Set([...members].map(m => chainOf.get(m)).filter(Boolean))
  const unplace = (members) => { for (const ch of chainsOf(members)) placed.delete(ch) }
  const externalLog = []
  const attachedLog = []
  const addExternal = (e) => { if (!externalEdges.has(e)) { externalEdges.add(e); externalLog.push(e) } }
  const addAttached = (e) => { if (!attachedEdges.has(e)) { attachedEdges.add(e); attachedLog.push(e) } }
  const rewind = (set, log, mark) => { while (log.length > mark) set.delete(log.pop()) }

  function buildBlock(chain, ownerUnion = null, outer = 0, attempt = 0, replay = null) {
    const before = { external: externalLog.length, inlaws: inlaws.length, turned: turned.length }
    placed.add(chain)
    const gen = genOf(chain)
    const childBlocks = []
    const external = []
    const kidsOfChain = []
    const unionsAtStart = chain.filter(id => byId.get(id)._type === 'union')
    const chainKey = [...unionsAtStart].sort().join()
    const learned = !replay && learnedTurn.get(chainKey)
    const buildOrder = replay || learned?.order || unionsAtStart
    for (const id of buildOrder) {
      for (const k of (childrenOfUnion.get(id) || [])) kidsOfChain.push({ unionId: id, kid: k })
    }
    const kidsHere = chain.filter(id => byId.get(id)._type === 'person' && ownerUnion && parentUnionOf.get(id) === ownerUnion)
    const kidOfChain = kidsHere.length === 1 ? kidsHere[0] : null
    let retournee = false
    const plannedSide = new Map()
    if (learned) {
      if (unionsAtStart[0] !== learned.first) turn(chain)
      retournee = true
    }
    const start = !replay && !learned && buildOrder.filter(u => childrenOfUnion.get(u)?.length).length > 1
      ? { external: externalLog.length, attached: attachedLog.length, inlaws: inlaws.length }
      : null
    if (start) {
      const trial = [...chain]
      for (const id of chain) {
        const pu = parentUnionOf.get(id)
        if (byId.get(id)._type !== 'person' || !pu || pu === ownerUnion) continue
        const pc = chainOf.get(pu)
        const top = topChainOf(pc)
        if (placed.has(pc) || placed.has(top)) continue
        plannedSide.set(id, inlawSide(trial, id, outer))
        orient(trial, kidOfChain, plannedSide.get(id))
      }
      retournee = trial.find(id => byId.get(id)._type === 'union') !== buildOrder[0]
      if (trial[0] !== chain[0]) turn(chain)
    }
    const unionsOfChain = chain.filter(id => byId.get(id)._type === 'union')
    const sideOfUnion = (unionId) => {
      if (unionsOfChain.length < 2) return 0
      return unionsOfChain.indexOf(unionId) < (unionsOfChain.length - 1) / 2 ? -1 : 1
    }
    kidsOfChain.forEach(({ unionId, kid }, i) => {
      const kc = chainOf.get(kid)
      const duSang = anchor && !kc.some(id => blood.has(id) && parentUnionOf.get(id) === unionId) && kc.some(id => blood.has(id) && byId.get(id)._type === 'person' && parentUnionOf.has(id))
      if (placed.has(kc) || duSang) {
        external.push({ kid, unionId })
        addExternal(`${unionId}>${kid}`)
        childBlocks.push({ ...ghostBlock(kid), unionId })
        return
      }
      if (anchor && anchor.path.has(kc) && kc.length === 3) {
        const sp = kc[0] === kid ? kc[2] : kc[0]
        const spu = parentUnionOf.get(sp)
        const small = spu && (childrenOfUnion.get(spu) || []).every(s => s === sp || !(chainOf.get(s) || []).some(id => (childrenOfUnion.get(id) || []).length))
        const sibs = (childrenOfUnion.get(unionId) || []).length > 1
        if (small && sibs) pathSide.set(kc, anchor.end === 'right' ? 1 : -1)
      }
      const side = sideOfUnion(unionId) || outer || (i < (kidsOfChain.length - 1) / 2 ? -1 : 1)
      const b = buildBlock(kc, unionId, side)
      childBlocks.push({ ...b, unionId, kid, side })
    })
    const offCenter = (b) => (b.chain[0] + b.chain[1]) / 2 - b.width / 2
    const byOffCenter = (list, end = 0) => [...list].sort((a, b) => end * ((b.retournee ? 1 : 0) - (a.retournee ? 1 : 0)) || offCenter(b) - offCenter(a))
    const kids = unionsOfChain.flatMap(u => {
      const group = childBlocks.filter(b => b.unionId === u)
      if (chosenUnions.has(u)) return group
      return [...byOffCenter(group.filter(b => b.attachSide < 0), 1), ...byOffCenter(group.filter(b => !b.attachSide)), ...byOffCenter(group.filter(b => b.attachSide > 0), -1)]
    })
    if (anchor) {
      const i = kids.findIndex(b => b.kid != null && (b.ghost || !chosenUnions.has(b.unionId)) && anchor.path.has(chainOf.get(b.kid)))
      if (i >= 0) { const [b] = kids.splice(i, 1); if (anchor.end === 'right') kids.push(b); else kids.unshift(b) }
    }
    childBlocks.length = 0
    childBlocks.push(...kids)
    const packed = packBlocks(childBlocks, FAMILY_GAP)
    const rows = new Map()
    childBlocks.forEach((b, i) => { if (!b.ghost) mergeRows(rows, b.rows, packed.xs[i]) })

    const built = []
    for (const id of [...chain]) {
      if (byId.get(id)._type !== 'person') continue
      const pu = parentUnionOf.get(id)
      if (!pu || pu === ownerUnion) continue
      const pc = chainOf.get(pu)
      if (placed.has(pc)) continue
      const top = topChainOf(pc)
      if (placed.has(top)) continue
      const side = plannedSide.get(id) ?? inlawSide(chain, id, outer)
      const saved = anchor
      anchor = { kid: id, end: side < 0 ? 'right' : 'left', path: pathOf(id) }
      const block = buildBlock(top, null, side)
      anchor = saved
      const entry = { block, anchorId: id, side, pu, pc }
      built.push(entry)
      orient(chain, kidOfChain ?? (chain.length === 3 ? (chain[0] === id ? chain[2] : chain[0]) : null), side)
    }

    const unionsNow = chain.filter(id => byId.get(id)._type === 'union')
    if (start && unionsNow[0] !== unionsOfChain[0] && new Set(childBlocks.map(b => b.unionId)).size > 1) {
      unplace(new Set([...chain, ...childBlocks.flatMap(b => [...b.members]), ...built.flatMap(p => [...p.block.members])]))
      rewind(externalEdges, externalLog, start.external)
      rewind(attachedEdges, attachedLog, start.attached)
      inlaws.length = start.inlaws
      learnedTurn.set(chainKey, { first: unionsNow[0], order: buildOrder })
      const again = buildBlock(chain, ownerUnion, outer, attempt, buildOrder)
      again.retournee = true
      return again
    }
    let rowW = chainWidth(chain)
    let offsets = chainOffsets(chain)
    const kidRowL = childBlocks.length ? Math.min(...childBlocks.map((b, i) => packed.xs[i] + b.chain[0])) : 0
    const kidRowR = childBlocks.length ? Math.max(...childBlocks.map((b, i) => packed.xs[i] + b.chain[1])) : rowW
    const avoidObstacles = (x) => {
      const obstacles = rows.get(gen) || []
      if (!overlaps(x, x + rowW, obstacles, FAMILY_GAP)) return x
      const candidates = obstacles.flatMap(([l, r]) => [r + FAMILY_GAP, l - FAMILY_GAP - rowW])
        .filter(c => !overlaps(c, c + rowW, obstacles, FAMILY_GAP))
      const over = candidates.filter(c => c + rowW > kidRowL && c < kidRowR)
      const pool = over.length ? over : candidates
      return pool.length ? pool.reduce((best, c) => (Math.abs(c - x) < Math.abs(best - x) ? c : best)) : x
    }
    let rowX = (kidRowL + kidRowR) / 2 - rowW / 2
    const starRow = childBlocks.length && unionsOfChain.some(u => byId.get(u)?._data?._hub) ? spreadStar(chain, unionsOfChain, childBlocks, packed) : null
    if (starRow) {
      ({ rowX, rowW, offsets } = starRow)
      rowX = avoidObstacles(rowX)
    } else if (childBlocks.length) {
      if (unionsOfChain.length > 1) {
        const groups = unionsOfChain.map(u => {
          const g = childBlocks.map((b, i) => (b.unionId === u ? [packed.xs[i] + b.chain[0], packed.xs[i] + b.chain[1]] : null)).filter(Boolean)
          return g.length ? [Math.min(...g.map(r => r[0])), Math.max(...g.map(r => r[1]))] : null
        })
        const at = (u) => offsets.get(u) + byId.get(u).width / 2
        const cost = (x) => unionsOfChain.reduce((s, u, i) => {
          if (!groups[i]) return s
          const c = x + at(u)
          return s + Math.max(0, c - groups[i][1]) + Math.max(0, groups[i][0] - c)
        }, 0)
        const centered = rowX
        const candidates = [centered]
        unionsOfChain.forEach((u, i) => { if (groups[i]) for (const target of [groups[i][0], (groups[i][0] + groups[i][1]) / 2, groups[i][1]]) candidates.push(target - at(u)) })
        rowX = candidates.reduce((best, x) => {
          const cb = cost(best), cx = cost(x)
          return cx < cb - 0.5 || (Math.abs(cx - cb) <= 0.5 && Math.abs(x - centered) < Math.abs(best - centered)) ? x : best
        })
      }
      rowX = avoidObstacles(rowX)
    }

    const idealOf = (p, rx) => {
      const at = p.block.rel(p.anchorId)
      const anchorX = rx + offsets.get(p.anchorId)
      return at == null ? anchorX - p.block.width / 2 : anchorX - at
    }
    const rowsBase = new Map([...rows].map(([g, l]) => [g, l.map(i => [...i])]))
    const parentsSpan = (rx) => {
      if (kidOfChain && (chain.indexOf(kidOfChain) === 0 || chain.indexOf(kidOfChain) === chain.length - 1)) {
        const k = rx + offsets.get(kidOfChain)
        return chain.indexOf(kidOfChain) === 0 ? [rx - FAMILY_GAP, k + byId.get(kidOfChain).width + FAMILY_GAP] : [k - FAMILY_GAP, rx + rowW + FAMILY_GAP]
      }
      return [rx - FAMILY_GAP, rx + rowW + FAMILY_GAP]
    }
    const reserveAbove = (r, rx) => {
      if (ownerUnion) mergeRows(r, new Map([[gen - 1, [parentsSpan(rx)]]]), 0)
      if (reserves.has(chain)) mergeRows(r, reserves.get(chain), rx)
    }
    {
      const trial = new Map([...rowsBase].map(([g, l]) => [g, l.map(i => [...i])]))
      mergeRows(trial, new Map([[gen, [[rowX, rowX + rowW]]]]), 0)
      reserveAbove(trial, rowX)
      for (const p of built) {
        if (chain.length !== 3) break
        if (reserveFirst && attempt < 3 && lineage.has(p.anchorId)) continue
        const ideal = idealOf(p, rowX)
        const x = pushHybrid(p.block.rows, ideal, trial, p.side, FAMILY_GAP)
        const other = -p.side
        const mirrored = (chain[0] === p.anchorId ? chain[2] : chain[0])
        const idealOther = ideal + (offsets.get(mirrored) - offsets.get(p.anchorId))
        const xOther = pushHybrid(p.block.rows, idealOther, trial, other, FAMILY_GAP)
        if (Math.abs(xOther - idealOther) + SIDE_SWITCH_PX < Math.abs(x - ideal)) {
          if (lineage.has(p.anchorId)) switched = true
          p.side = other
          orient(chain, mirrored, other)
          offsets = chainOffsets(chain)
        }
      }
    }
    const placeAll = (rx) => {
      const r = new Map([...rowsBase].map(([g, l]) => [g, l.map(i => [...i])]))
      mergeRows(r, new Map([[gen, [[rx, rx + rowW]]]]), 0)
      reserveAbove(r, rx)
      const list = []
      let maxPush = 0, sideOfMax = 0
      for (const p of built) {
        const ideal = idealOf(p, rx)
        const x = pushHybrid(p.block.rows, ideal, r, p.side, FAMILY_GAP)
        if (Math.abs(x - ideal) > maxPush) { maxPush = Math.abs(x - ideal); sideOfMax = p.side }
        list.push({ block: p.block, x, ideal, anchorId: p.anchorId, side: p.side })
        mergeRows(r, p.block.rows, x)
      }
      const out = new Map([...rowsBase].map(([g, l]) => [g, l.map(i => [...i])]))
      mergeRows(out, new Map([[gen, [[rx, rx + rowW]]]]), 0)
      for (const a of list) mergeRows(out, a.block.rows, a.x)
      return { rows: out, list, maxPush, sideOfMax }
    }
    const placeBest = () => {
      let res = placeAll(rowX)
      if (childBlocks.length && res.maxPush > PARENT_SHIFT_PX && kidRowR - kidRowL > rowW) {
        const edge = avoidObstacles(res.sideOfMax < 0 ? kidRowL : kidRowR - rowW)
        const alt = placeAll(edge)
        if (alt.maxPush < res.maxPush) { rowX = edge; res = alt }
      }
      return res
    }
    let result = placeBest()
    function centerCouples() {
      let moved = false
      const mid = (id) => byId.get(id).width / 2
      childBlocks.forEach((b, i) => {
        if (b.ghost || !b.couple || childBlocks.filter(c => c.unionId === b.unionId).length !== 1) return
        const inlawRel = b.rel(b.couple.inlaw)
        if (inlawRel == null) return
        const own = packed.xs[i] + b.rel(b.couple.union) + mid(b.couple.union)
        const inlaw = packed.xs[i] + inlawRel + mid(b.couple.inlaw)
        const dx = (rowX + offsets.get(b.unionId) + mid(b.unionId) + inlaw) / 2 - own
        if (Math.abs(dx) < 2 * FAMILY_GAP || (inlaw - own) * dx <= 0) return
        const obstacles = new Map()
        childBlocks.forEach((o, j) => { if (j !== i && !o.ghost) mergeRows(obstacles, o.rows, packed.xs[j]) })
        mergeRows(obstacles, b.fixedRows(), packed.xs[i])
        for (const a of result.list) mergeRows(obstacles, a.block.rows, a.x)
        const moving = b.movingRows()
        const free = (d) => [...moving].every(([g, list]) => !list.some(([l, r]) => overlaps(l + packed.xs[i] + Math.min(0, d), r + packed.xs[i] + Math.max(0, d), obstacles.get(g) || [], FAMILY_GAP)))
        const d = [1, 0.75, 0.5, 0.25].map(f => dx * f).find(x => Math.abs(x) >= 2 * FAMILY_GAP && free(x))
        if (d == null) return
        b.slide(d)
        moved = true
      })
      return moved
    }
    const cutsSiblings = (p, at) => {
      const row = p.block.rows.get(gen)
      if (!row?.length) return false
      const a = rowX + offsets.get(p.anchorId) + byId.get(p.anchorId).width / 2
      const l = row[0][0] + at, r = row[row.length - 1][1] + at
      const [lo, hi] = a < l ? [a, l] : r < a ? [r, a] : [a, a]
      return hi > lo && (rowsBase.get(gen) || []).some(([fl, fr]) => fl < hi && fr > lo)
    }
    function claimAbove() {
      const wish = new Map([...rowsBase].filter(([g]) => g >= gen).map(([g, l]) => [g, l.map(i => [...i])]))
      mergeRows(wish, new Map([[gen, [[rowX, rowX + rowW]]]]), 0)
      reserveAbove(wish, rowX)
      const claimed = new Map()
      if (reserves.has(chain)) mergeRows(claimed, reserves.get(chain), rowX)
      built.forEach((p, k) => {
        const ideal = idealOf(p, rowX)
        const x = pushHybrid(p.block.rows, ideal, wish, p.side, FAMILY_GAP)
        mergeRows(wish, p.block.rows, x)
        const placedAt = result.list[k]
        if (lineage.has(p.anchorId) && Math.abs(placedAt.x - placedAt.ideal) - Math.abs(x - ideal) > RESERVE_PX) mergeRows(claimed, new Map([...p.block.rows].filter(([g]) => g < gen)), x)
        if (lineage.has(p.anchorId) && cutsSiblings(p, placedAt.x)) {
          const own = new Map([[gen, [[rowX, rowX + rowW]]]])
          reserveAbove(own, rowX)
          const near = pushHybrid(p.block.rows, ideal, own, p.side, FAMILY_GAP)
          mergeRows(claimed, new Map([...p.block.rows].filter(([g]) => g <= gen)), near)
        }
      })
      let changed = false
      childBlocks.forEach((b, i) => {
        if (b.ghost) return
        const at = packed.xs[i] + b.chain[0]
        const claim = new Map()
        for (const [g, list] of claimed) {
          const occ = g <= gen && b.rows.get(g)
          if (!occ) continue
          const hit = list.filter(([l, r]) => overlaps(l, r, occ.map(([a, c]) => [a + packed.xs[i], c + packed.xs[i]]), FAMILY_GAP))
          if (hit.length) claim.set(g, hit.map(([l, r]) => [l - at, r - at]))
        }
        if (!claim.size) return
        const kc = chainOf.get(b.kid)
        if (JSON.stringify([...claim]) === JSON.stringify([...(reserves.get(kc) || [])])) return
        reserves.set(kc, claim)
        changed = true
      })
      return changed
    }
    if (attempt < 3 && claimAbove()) {
      unplace(new Set([...chain, ...childBlocks.flatMap(b => [...b.members]), ...built.flatMap(p => [...p.block.members])]))
      rewind(externalEdges, externalLog, before.external)
      inlaws.length = before.inlaws
      while (turned.length > before.turned) turned.pop().reverse()
      return buildBlock(chain, ownerUnion, outer, attempt + 1, replay)
    }
    if (centerCouples()) {
      const out = new Map()
      childBlocks.forEach((b, i) => { if (!b.ghost) mergeRows(out, b.rows, packed.xs[i]) })
      mergeRows(out, new Map([[gen, [[rowX, rowX + rowW]]]]), 0)
      for (const a of result.list) mergeRows(out, a.block.rows, a.x)
      result.rows = out
    }
    rows.clear()
    for (const [g, l] of result.rows) rows.set(g, l)
    const attachments = result.list.map(a => ({ block: a.block, x: a.x }))
    for (const a of result.list) {
      addAttached(`${parentUnionOf.get(a.anchorId)}>${a.anchorId}`)
    }
    const overhang = (s) => [...rows].some(([g, list]) => g <= gen && list.some(([l, r]) => (s < 0 ? l < rowX - 1 : r > rowX + rowW + 1)))
    const attachSide = built.length
      ? (built.every(p => p.side < 0) ? -1 : built.every(p => p.side > 0) ? 1 : 0)
      : (overhang(-1) && !overhang(1) ? -1 : overhang(1) && !overhang(-1) ? 1 : 0)
    for (const p of built) inlaws.push({ anchorId: p.anchorId, side: p.side })

    const members = new Set(chain)
    for (const b of childBlocks) { for (const m of b.members) members.add(m); external.push(...b.external) }
    for (const a of attachments) { for (const m of a.block.members) members.add(m); external.push(...a.block.external) }
    const ghosts = new Map()
    childBlocks.forEach((b, i) => { if (b.ghost) ghosts.set(b.kid, packed.xs[i]) })

    const [minL] = extentOf(rows)
    for (const [g, list] of rows) rows.set(g, list.map(([l, r]) => [l - minL, r - minL]))
    rowX -= minL
    const kidXs = packed.xs.map(x => x - minL)
    for (const [k, x] of ghosts) ghosts.set(k, x - minL)
    for (const a of attachments) a.x -= minL

    const rel = (id) => {
      if (offsets.has(id)) return rowX + offsets.get(id)
      if (ghosts.has(id)) return ghosts.get(id)
      for (let i = 0; i < childBlocks.length; i++) {
        if (childBlocks[i].ghost) continue
        const r = childBlocks[i].rel(id)
        if (r != null) return kidXs[i] + r
      }
      for (const a of attachments) {
        const r = a.block.rel(id)
        if (r != null) return a.x + r
      }
      return null
    }
    const movingRows = () => {
      const m = new Map([[gen, [[rowX, rowX + rowW]]]])
      childBlocks.forEach((b, i) => { if (!b.ghost) mergeRows(m, b.rows, kidXs[i]) })
      return m
    }
    const fixedRows = () => {
      const f = new Map()
      for (const a of attachments) mergeRows(f, a.block.rows, a.x)
      return f
    }
    const spouse = chain.length === 3 && built.length === 1 && attachments.length === 1 && lineage.has(built[0].anchorId) ? built[0].anchorId : null
    const block = {
      rows, members, external, gen, rel, attachSide, movingRows, fixedRows, retournee,
      couple: spouse ? { union: chain[1], inlaw: parentUnionOf.get(spouse) } : null,
      chain: [rowX, rowX + rowW],
      width: extentOf(rows)[1],
      slide(dx) {
        rowX += dx
        kidXs.forEach((x, i) => { kidXs[i] = x + dx })
        for (const [k, x] of ghosts) ghosts.set(k, x + dx)
        const next = movingRows()
        mergeRows(next, fixedRows(), 0)
        rows.clear()
        for (const [g, l] of next) rows.set(g, l)
        block.chain = [rowX, rowX + rowW]
        block.width = extentOf(rows)[1]
      },
      place(x0) {
        for (const id of chain) pos.set(id, x0 + rowX + offsets.get(id))
        childBlocks.forEach((b, i) => b.place(x0 + kidXs[i]))
        attachments.forEach(a => a.block.place(x0 + a.x))
      },
    }
    return block
  }

  const birthYearOf = (chain) => Math.min(...chain.map(id => {
    const d = byId.get(id)._data
    const raw = d?.birthYear ?? d?.birthDate
    const y = raw != null ? parseInt(String(raw).slice(0, 4), 10) : NaN
    return Number.isFinite(y) ? y : 9999
  }))
  const descCount = new Map()
  const countDesc = (chain, seen = new Set()) => {
    if (descCount.has(chain)) return descCount.get(chain)
    if (seen.has(chain)) return 0
    seen.add(chain)
    let n = chain.length
    for (const id of chain) for (const k of (childrenOfUnion.get(id) || [])) n += countDesc(chainOf.get(k), seen)
    descCount.set(chain, n)
    return n
  }
  const roots = chains.filter(c => !hasParents(c)).sort((a, b) => (
    (isBloodChain(b) - isBloodChain(a)) || countDesc(b) - countDesc(a) || genOf(a) - genOf(b) || birthYearOf(a) - birthYearOf(b) || String(a[0]).localeCompare(String(b[0]))
  ))
  const free = []
  for (const r of roots) if (!placed.has(r)) free.push(buildBlock(r))
  for (const c of chains) if (!placed.has(c)) free.push(buildBlock(c))
  free.push(...detached)
  const forest = packBlocks(free, FAMILY_GAP * 2)
  free.forEach((b, i) => b.place(forest.xs[i]))
  let minX = Infinity
  for (const n of nodes) if (pos.has(n.id)) minX = Math.min(minX, pos.get(n.id))
  for (const n of nodes) if (pos.has(n.id)) n.x = pos.get(n.id) - minX
  const compactRows = () => {
    const units = []
    const unitByChain = new Map()
    const unitOf = new Map()
    for (const n of nodes) {
      if (!pos.has(n.id)) continue
      const ch = chainOf.get(n.id) || [n.id]
      let u = unitByChain.get(ch)
      if (!u) { u = { nodes: [], gen: n._generation, w: 1 }; unitByChain.set(ch, u); units.push(u) }
      u.nodes.push(n)
      unitOf.set(n.id, u)
    }
    const links = []
    for (const e of result.edges) {
      const a = e.sources[0], b = e.targets[0]
      if (externalEdges.has(`${a}>${b}`) && !attachedEdges.has(`${a}>${b}`)) continue
      const ua = unitOf.get(a), ub = unitOf.get(b)
      if (!ua || !ub || ua === ub) continue
      links.push([byId.get(a), byId.get(b), ua, ub])
    }
    const kidUnion = new Map()
    for (const [a, , , ub] of links) kidUnion.set(ub, a.id)
    const left = (u) => Math.min(...u.nodes.map(n => n.x))
    const right = (u) => Math.max(...u.nodes.map(n => n.x + n.width))
    const cx = (n) => n.x + n.width / 2
    const rowsOf = new Map()
    for (const u of units) { if (!rowsOf.has(u.gen)) rowsOf.set(u.gen, []); rowsOf.get(u.gen).push(u) }
    for (const list of rowsOf.values()) {
      list.sort((a, b) => left(a) - left(b))
      for (let i = 1; i < list.length; i++) {
        const cur = left(list[i]) - right(list[i - 1])
        const sib = kidUnion.get(list[i]) && kidUnion.get(list[i]) === kidUnion.get(list[i - 1])
        list[i].gap = Math.min(cur, sib ? NODE_SPACING : FAMILY_GAP)
      }
    }
    const gens = [...rowsOf.keys()].sort((a, b) => a - b)
    const famOf = new Map()
    for (const [a, b, , ub] of links) {
      if (!famOf.has(a.id)) famOf.set(a.id, { u: a, kidUnits: new Set(), kids: [] })
      famOf.get(a.id).kidUnits.add(ub)
      famOf.get(a.id).kids.push(b)
    }
    const famsOnRow = new Map()
    for (const f of famOf.values()) {
      const g = f.kids[0]._generation
      if (!famsOnRow.has(g)) famsOnRow.set(g, [])
      famsOnRow.get(g).push(f)
    }
    const strangers = (g) => {
      const fams = famsOnRow.get(g)
      if (!fams) return 0
      const pts = []
      for (const u of (rowsOf.get(g) || [])) for (const n of u.nodes) pts.push([cx(n), u])
      pts.sort((a, b) => a[0] - b[0])
      let c = 0
      for (const f of fams) {
        let lo = cx(f.u), hi = lo
        for (const k of f.kids) { const x = cx(k); if (x < lo) lo = x; if (x > hi) hi = x }
        let a = 0, b = pts.length
        while (a < b) { const m = (a + b) >> 1; if (pts[m][0] <= lo) a = m + 1; else b = m }
        const seen = new Set()
        for (let i = a; i < pts.length && pts[i][0] < hi; i++) {
          const u = pts[i][1]
          if (!f.kidUnits.has(u) && !seen.has(u)) { seen.add(u); c++ }
        }
      }
      return c
    }
    const linksOf = new Map()
    for (const l of links) for (const u of [l[2], l[3]]) { if (!linksOf.has(u)) linksOf.set(u, []); linksOf.get(u).push(l) }
    for (let it = 0; it < 40; it++) {
      for (const g of (it % 2 ? [...gens].reverse() : gens)) {
        const list = rowsOf.get(g)
        const want = list.map(u => {
          let su = 0, nu = 0, sd = 0, nd = 0
          for (const [a, b, ua, ub] of (linksOf.get(u) || [])) {
            if (ua === u) { sd += cx(b) - cx(a); nd++ } else if (ub === u) { su += cx(a) - cx(b); nu++ }
          }
          const n = nu + nd
          return { d: n ? (su + sd) / n : 0, wt: n || 0.01 }
        })
        let cum = 0
        const items = list.map((u, i) => {
          if (i > 0) cum += right(list[i - 1]) - left(list[i - 1]) + list[i].gap
          const y = left(u) + want[i].d - cum
          return { y, wt: want[i].wt, cum }
        })
        const blocks = []
        for (let i = 0; i < items.length; i++) {
          blocks.push({ v: items[i].y, wt: items[i].wt, from: i, to: i })
          while (blocks.length > 1 && blocks[blocks.length - 2].v > blocks[blocks.length - 1].v) {
            const b2 = blocks.pop(), b1 = blocks.pop()
            const wt = b1.wt + b2.wt
            blocks.push({ v: (b1.v * b1.wt + b2.v * b2.wt) / wt, wt, from: b1.from, to: b2.to })
          }
        }
        const dxs = list.map(() => 0)
        for (const b of blocks) for (let i = b.from; i <= b.to; i++) dxs[i] = b.v + items[i].cum - left(list[i])
        const move = (f) => list.forEach((u, i) => { for (const n of u.nodes) n.x += dxs[i] * f })
        const before = strangers(g) + strangers(g + 1)
        let applied = 0
        for (const f of [1, 0.5, 0.25]) {
          move(f - applied)
          applied = f
          if (strangers(g) + strangers(g + 1) <= before) break
          if (f === 0.25) { move(-applied); applied = 0 }
        }
      }
    }
    const m = Math.min(...nodes.filter(n => pos.has(n.id)).map(n => n.x))
    for (const n of nodes) if (pos.has(n.id)) n.x -= m
  }

  const fillHoles = () => {
    const placedNodes = nodes.filter(n => pos.has(n.id))
    const rowsOf = new Map()
    for (const n of placedNodes) { if (!rowsOf.has(n._generation)) rowsOf.set(n._generation, []); rowsOf.get(n._generation).push(n) }
    const units = new Map()
    for (const n of placedNodes) {
      const ch = chainOf.get(n.id) || [n.id]
      if (!units.has(ch)) units.set(ch, [])
      units.get(ch).push(n)
    }
    const cx = n => n.x + n.width / 2
    for (const [ch, members] of units) {
      if (ch.some(id => (childrenOfUnion.get(id) || []).some(k => pos.has(k)))) continue
      const links = members.filter(n => n._type === 'person' && pos.has(parentUnionOf.get(n.id))).map(n => [cx(n) - members[0].x, cx(byId.get(parentUnionOf.get(n.id)))])
      if (!links.length) continue
      const lo0 = Math.min(...members.map(n => n.x)), w = Math.max(...members.map(n => n.x + n.width)) - lo0
      const cost = (x) => links.reduce((c, [off, t]) => c + Math.abs(x - lo0 + members[0].x + off - t), 0)
      const now = cost(lo0)
      if (now < SIDE_SWITCH_PX * links.length) continue
      const row = rowsOf.get(members[0]._generation).filter(m => !members.includes(m)).sort((a, b) => a.x - b.x)
      let best = lo0, bestCost = now
      const consider = (lo, hi) => {
        if (hi < lo) return
        for (const [off, t] of links) {
          const x = Math.min(Math.max(t - off - members[0].x + lo0, lo), hi)
          const c = cost(x)
          if (c < bestCost) { best = x; bestCost = c }
        }
      }
      consider(-Infinity, (row[0]?.x ?? Infinity) - FAMILY_GAP - w)
      for (let i = 0; i + 1 < row.length; i++) consider(row[i].x + row[i].width + FAMILY_GAP, row[i + 1].x - FAMILY_GAP - w)
      if (row.length) consider(row.at(-1).x + row.at(-1).width + FAMILY_GAP, Infinity)
      if (best !== lo0) for (const n of members) n.x += best - lo0
    }
    const m = Math.min(...placedNodes.map(n => n.x))
    for (const n of placedNodes) n.x -= m
  }

  const swapCouples = () => {
    const cx = n => n.x + n.width / 2
    const seen = new Set()
    for (const n of nodes) {
      const ch = chainOf.get(n.id)
      if (!ch || ch.length !== 3 || seen.has(ch) || !ch.every(id => pos.has(id))) continue
      seen.add(ch)
      const [a, b] = [byId.get(ch[0]), byId.get(ch[2])]
      const pull = (p, c) => { const pu = byId.get(parentUnionOf.get(p.id)); return pu && pos.has(pu.id) ? Math.abs(c - cx(pu)) : 0 }
      const ca = cx(a), cb = cx(b)
      const L = a.x, R = b.x + b.width
      const na = R - a.width, nb = L
      if (pull(a, na + a.width / 2) + pull(b, nb + b.width / 2) + 1 < pull(a, ca) + pull(b, cb)) {
        a.x = na
        b.x = nb
        const u = byId.get(ch[1])
        u.x = (nb + b.width + na) / 2 - u.width / 2
      }
    }
  }
  compactRows()
  fillHoles()
  swapCouples()

  const spouseKeysOf = new Map()
  for (const n of nodes) {
    if (n._type !== 'union' || !n._data?.p1Key || !n._data?.p2Key) continue
    const { p1Key, p2Key } = n._data
    if (!spouseKeysOf.has(p1Key)) spouseKeysOf.set(p1Key, new Set())
    if (!spouseKeysOf.has(p2Key)) spouseKeysOf.set(p2Key, new Set())
    spouseKeysOf.get(p1Key).add(p2Key)
    spouseKeysOf.get(p2Key).add(p1Key)
  }
  const renvoisByUnion = new Map()
  for (const e of result.edges) {
    const u = e.sources[0], c = e.targets[0]
    if (!externalEdges.has(`${u}>${c}`) || attachedEdges.has(`${u}>${c}`)) continue
    const far = Math.abs((byId.get(u).x + byId.get(u).width / 2) - (byId.get(c).x + byId.get(c).width / 2)) > RENVOI_FAR_PX
    if (!far && !filCroiseAutreFamille(nodes, childrenOfUnion, spouseKeysOf, u, c)) continue
    e._renvoi = true
    e._renvoiIndex = renvoisByUnion.get(u) || 0
    renvoisByUnion.set(u, e._renvoiIndex + 1)
  }

  const rails = new Map()
  for (const e of result.edges) {
    if (e._renvoi) continue
    const u = byId.get(e.sources[0]), k = byId.get(e.targets[0])
    if (!u || !k) continue
    const ux = u.x + u.width / 2
    const r = rails.get(u.id) || { id: u.id, gen: u._generation, ux, l: ux, r: ux }
    r.l = Math.min(r.l, k.x + k.width / 2); r.r = Math.max(r.r, k.x + k.width / 2)
    rails.set(u.id, r)
  }
  const byRow = new Map()
  for (const r of rails.values()) { if (!byRow.has(r.gen)) byRow.set(r.gen, []); byRow.get(r.gen).push(r) }
  for (const list of byRow.values()) {
    list.sort((a, b) => a.l - b.l)
    const below = new Map(list.map(r => [r.id, []]))
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const a = list[i], b = list[j]
      if (b.l >= a.r) break
      const aIn = a.l <= b.l && a.r >= b.r, bIn = b.l <= a.l && b.r >= a.r
      let upper
      if (aIn && !bIn) upper = a
      else if (bIn && !aIn) upper = b
      else {
        const aOut = a.ux < b.l || a.ux > b.r, bOut = b.ux < a.l || b.ux > a.r
        upper = aOut && !bOut ? a : bOut && !aOut ? b : (a.r - a.l >= b.r - b.l ? a : b)
      }
      below.get(upper.id).push(upper === a ? b.id : a.id)
    }
    const lift = new Map()
    const visiting = new Set()
    const liftOf = (id) => {
      if (lift.has(id)) return lift.get(id)
      if (visiting.has(id)) return 0
      visiting.add(id)
      const v = below.get(id).reduce((m, o) => Math.max(m, liftOf(o) + 1), 0)
      visiting.delete(id)
      lift.set(id, v)
      return v
    }
    for (const r of list) byId.get(r.id)._railLift = Math.min(4, liftOf(r.id))
  }

  result._inlaws = inlaws
  result._switched = switched

  return result
}

export function subgraphOf(personIds, graphData) {
  const keep = new Set([...personIds].map(String))
  const persons = graphData.persons.filter(p => keep.has(String(p.id)))
  const unions = graphData.unions.filter(u => keep.has(String(u.partner1Id)) && keep.has(String(u.partner2Id)))
  const unionIds = new Set(unions.map(u => String(u.id)))
  const filiations = graphData.filiations.filter(f => keep.has(String(f.childId)) && (f.unionId ? unionIds.has(String(f.unionId)) : keep.has(String(f.parentId))))
  return { persons, unions, filiations }
}
