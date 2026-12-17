import {
  PERSON_W, PERSON_H, UNION_W, UNION_H,
  UNKNOWN_W, UNKNOWN_H, COMPACT_W, COMPACT_JOIN_GAP,
  JITTER_RADIUS, FLOAT_AMPLITUDE, FLOAT_SPEED,
  ANGLE_VARIATION, MAX_ORBIT_MEDIAS, ORBIT_RADIUS, SEPARATED_PAIR_PREFIX,
} from './constants'

export let coupleBarMeta = []
export let componentOrderPerGen = new Map()

export const layoutState = () => ({ coupleBarMeta, componentOrderPerGen })
export function restoreLayoutState(state) {
  coupleBarMeta = state.coupleBarMeta
  componentOrderPerGen = state.componentOrderPerGen
}

function toOrder(value) {
  return Number.isFinite(value) ? value : Number.MAX_SAFE_INTEGER
}

function compareByOrderThenId(a, b) {
  const orderDiff = toOrder(a.displayOrder) - toOrder(b.displayOrder)
  if (orderDiff !== 0) return orderDiff
  return String(a.id || '').localeCompare(String(b.id || ''))
}

export function chainGap(a, b, spacing) {
  const compactUnion = a?._compact && a._type === 'union' ? a : b?._compact && b._type === 'union' ? b : null
  if (!compactUnion) return spacing
  const other = compactUnion === a ? b : a
  if (other?.id === compactUnion._compactLone) return 0
  if (other?.id === compactUnion._compactPartner) return COMPACT_JOIN_GAP
  return spacing
}

function makePairKey(a, b) {
  const left = String(a)
  const right = String(b)
  return left < right ? `${left}|${right}` : `${right}|${left}`
}

export function separatedPairUnions(filiations = [], unions = []) {
  const coupled = new Set(unions.filter(u => u.partner1Id && u.partner2Id).map(u => makePairKey(u.partner1Id, u.partner2Id)))
  const unionPartners = new Map(unions.map(u => [u.id, [u.partner1Id, u.partner2Id]]))
  const byChild = new Map()
  filiations.forEach((f) => {
    if (!f.childId) return
    if (!byChild.has(f.childId)) byChild.set(f.childId, { direct: new Set(), viaUnion: new Set() })
    const entry = byChild.get(f.childId)
    if (f.unionId) (unionPartners.get(f.unionId) || []).forEach(id => id != null && entry.viaUnion.add(String(id)))
    else if (f.parentId) entry.direct.add(String(f.parentId))
  })
  const pairs = new Map()
  byChild.forEach(({ direct, viaUnion }) => {
    const parents = [...direct].filter(id => !viaUnion.has(id)).sort()
    if (parents.length < 2) return
    const key = makePairKey(parents[0], parents[1])
    if (coupled.has(key) || pairs.has(key)) return
    const original = (id) => filiations.find(f => String(f.parentId) === id)?.parentId ?? id
    pairs.set(key, {
      id: `${SEPARATED_PAIR_PREFIX}${parents[0]}:${parents[1]}`,
      partner1Id: original(parents[0]),
      partner2Id: original(parents[1]),
      separated: true,
      displayOrder: Number.MAX_SAFE_INTEGER,
    })
  })
  return [...pairs.values()]
}

export function normalizeFiliationsForLayout(filiations = [], unions = []) {
  const unionsById = new Map(unions.map((union) => [union.id, union]))
  const bestUnionByPair = new Map()

  unions.forEach((union) => {
    if (!union.partner1Id || !union.partner2Id) return
    const key = makePairKey(union.partner1Id, union.partner2Id)
    const current = bestUnionByPair.get(key)
    if (!current || compareByOrderThenId(union, current) < 0) {
      bestUnionByPair.set(key, union)
    }
  })

  const byChild = new Map()
  filiations.forEach((filiation) => {
    const childId = filiation.childId
    if (!childId) return
    if (!byChild.has(childId)) byChild.set(childId, [])
    byChild.get(childId).push(filiation)
  })

  const normalized = []

  byChild.forEach((childFiliations) => {
    const ordered = [...childFiliations].sort(compareByOrderThenId)
    const unionFiliations = []
    const directByParent = new Map()
    const seenUnionIds = new Set()

    ordered.forEach((filiation) => {
      if (filiation.unionId) {
        if (!seenUnionIds.has(filiation.unionId)) {
          seenUnionIds.add(filiation.unionId)
          unionFiliations.push(filiation)
        }
        return
      }

      if (!filiation.parentId) return
      if (!directByParent.has(filiation.parentId)) {
        directByParent.set(filiation.parentId, filiation)
      }
    })

    const usedDirectParents = new Set()
    const directParents = [...directByParent.keys()].sort((left, right) => (
      compareByOrderThenId(directByParent.get(left), directByParent.get(right))
    ))

    unionFiliations.forEach((filiation) => {
      const union = unionsById.get(filiation.unionId)
      if (!union || !union.partner1Id || !union.partner2Id) return
      usedDirectParents.add(union.partner1Id)
      usedDirectParents.add(union.partner2Id)
    })

    const syntheticUnionFiliations = []
    for (let i = 0; i < directParents.length; i += 1) {
      const parentA = directParents[i]
      if (usedDirectParents.has(parentA)) continue

      for (let j = i + 1; j < directParents.length; j += 1) {
        const parentB = directParents[j]
        if (usedDirectParents.has(parentB)) continue

        const filiationA = directByParent.get(parentA)
        const matchingUnion = bestUnionByPair.get(makePairKey(parentA, parentB))
        if (!matchingUnion || seenUnionIds.has(matchingUnion.id)) continue

        syntheticUnionFiliations.push({
          id: `synthetic-${filiationA.childId}-${matchingUnion.id}`,
          childId: filiationA.childId,
          unionId: matchingUnion.id,
          parentId: null,
          parentageType: 'biologique',
          displayOrder: Math.min(toOrder(filiationA.displayOrder), toOrder(directByParent.get(parentB)?.displayOrder)),
          orderChosen: filiationA.orderChosen,
        })

        seenUnionIds.add(matchingUnion.id)
        usedDirectParents.add(parentA)
        usedDirectParents.add(parentB)
        break
      }
    }

    const directFiliations = directParents
      .filter((parentId) => !usedDirectParents.has(parentId))
      .map((parentId) => directByParent.get(parentId))

    normalized.push(...unionFiliations, ...syntheticUnionFiliations, ...directFiliations)
  })

  return normalized.sort((left, right) => {
    const childDiff = String(left.childId).localeCompare(String(right.childId))
    if (childDiff !== 0) return childDiff
    return compareByOrderThenId(left, right)
  })
}

const LAYER_SPACING = 60
const BASE_NODE_SPACING = 30
const BASE_FAMILY_GAP = 60
const LARGE_FAMILY_NODE_SPACING = 40
const LARGE_FAMILY_GAP = 80
const LARGE_FAMILY_THRESHOLD = 3
const CLUSTER_SPREAD_FACTOR = 6

export function computeLayout(graphData, referenceId = null) {
  const persons = graphData.persons
  const filiations = graphData.filiations
  const savedUnions = graphData.unions
  const unions = [...savedUnions, ...separatedPairUnions(filiations, savedUnions)]

  const normalizedFiliations = normalizeFiliationsForLayout(filiations, unions)

  const unionsById = new Map(unions.map(u => [u.id, u]))
  const filiationsByChild = new Map()
  normalizedFiliations.forEach(f => {
    if (!filiationsByChild.has(f.childId)) filiationsByChild.set(f.childId, [])
    filiationsByChild.get(f.childId).push(f)
  })

  const personIds = new Set(persons.map(p => p.id))
  const uf = new Map(persons.map(p => [p.id, p.id]))
  const find = (x) => { while (uf.get(x) !== x) { uf.set(x, uf.get(uf.get(x))); x = uf.get(x) } return x }
  const relatives = new Map(persons.map(p => [p.id, new Set()]))
  unions.forEach(u => {
    if (!personIds.has(u.partner1Id) || !personIds.has(u.partner2Id)) return
    uf.set(find(u.partner1Id), find(u.partner2Id))
    relatives.get(u.partner1Id).add(u.partner2Id)
    relatives.get(u.partner2Id).add(u.partner1Id)
  })

  const kinAdj = new Map()
  const kinEdges = new Set()
  const addKin = (parentId, childId) => {
    if (!personIds.has(parentId) || !personIds.has(childId)) return
    relatives.get(parentId).add(childId)
    relatives.get(childId).add(parentId)
    const a = find(parentId), b = find(childId)
    if (kinEdges.has(`${a}>${b}`)) return
    kinEdges.add(`${a}>${b}`)
    if (!kinAdj.has(a)) kinAdj.set(a, [])
    if (!kinAdj.has(b)) kinAdj.set(b, [])
    kinAdj.get(a).push([b, 1])
    kinAdj.get(b).push([a, -1])
  }
  normalizedFiliations.forEach(f => {
    if (f.unionId) {
      const u = unionsById.get(f.unionId)
      if (u) { addKin(u.partner1Id, f.childId); addKin(u.partner2Id, f.childId) }
    } else if (f.parentId) {
      addKin(f.parentId, f.childId)
    }
  })

  const closeness = (id) => {
    const seen = new Set(relatives.get(id))
    for (const r of relatives.get(id)) for (const rr of relatives.get(r)) seen.add(rr)
    seen.delete(id)
    return seen.size
  }
  const byCloseness = persons.map((p, i) => [p.id, closeness(p.id), i])
    .sort((a, b) => b[1] - a[1] || a[2] - b[2])
    .map(([id]) => id)
  const reference = personIds.has(referenceId) ? referenceId : byCloseness[0]

  const clusterGen = new Map()
  const components = []
  const conflictKeys = new Set()
  const visitFrom = (start) => {
    const members = [start]
    clusterGen.set(start, 0)
    for (let i = 0; i < members.length; i++) {
      const c = members[i]
      for (const [n, w] of (kinAdj.get(c) || [])) {
        const v = clusterGen.get(c) + w
        if (!clusterGen.has(n)) { clusterGen.set(n, v); members.push(n) }
        else if (clusterGen.get(n) !== v) conflictKeys.add(c < n ? `${c}|${n}` : `${n}|${c}`)
      }
    }
    components.push(members)
  }
  if (reference != null) visitFrom(find(reference))
  for (const id of byCloseness) { const c = find(id); if (!clusterGen.has(c)) visitFrom(c) }
  const generationConflicts = conflictKeys.size

  const birthYear = (p) => {
    const raw = p.birthYear ?? p.birthDate
    const y = raw != null ? parseInt(String(raw).slice(0, 4), 10) : NaN
    return Number.isFinite(y) ? y : null
  }
  const clusterIndex = new Map()
  components.forEach((members, i) => members.forEach(c => clusterIndex.set(c, i)))
  const dated = components.map(() => [])
  persons.forEach(p => {
    const y = birthYear(p)
    if (y != null) dated[clusterIndex.get(find(p.id))].push([clusterGen.get(find(p.id)), y])
  })
  let slope = 30, intercept = null
  const main = dated[0] || []
  if (main.length) {
    const mg = main.reduce((s, [g]) => s + g, 0) / main.length
    const my = main.reduce((s, [, y]) => s + y, 0) / main.length
    const sxx = main.reduce((s, [g]) => s + (g - mg) ** 2, 0)
    const sxy = main.reduce((s, [g, y]) => s + (g - mg) * (y - my), 0)
    if (sxx > 0) slope = Math.min(60, Math.max(15, sxy / sxx))
    intercept = my - slope * mg
  }
  const lowestGen = (i) => Math.min(...components[i].map(c => clusterGen.get(c)))
  const offsets = components.map(() => 0)
  for (let i = 1; i < components.length; i++) {
    if (intercept != null && dated[i].length) {
      const ks = dated[i].map(([g, y]) => (y - intercept) / slope - g).sort((a, b) => a - b)
      offsets[i] = Math.round(ks[Math.floor(ks.length / 2)])
    } else {
      offsets[i] = lowestGen(0) - lowestGen(i)
    }
  }
  const genMap = new Map()
  persons.forEach(p => { const c = find(p.id); genMap.set(p.id, clusterGen.get(c) + offsets[clusterIndex.get(c)]) })
  const lowest = persons.length ? Math.min(...genMap.values()) : 0
  persons.forEach(p => genMap.set(p.id, genMap.get(p.id) - lowest))

  const linkedByFiliation = new Set()
  normalizedFiliations.forEach(f => {
    linkedByFiliation.add(f.childId)
    if (f.parentId) linkedByFiliation.add(f.parentId)
    const u = f.unionId ? unionsById.get(f.unionId) : null
    if (u) { linkedByFiliation.add(u.partner1Id); linkedByFiliation.add(u.partner2Id) }
  })
  const unionCount = new Map()
  unions.forEach(u => {
    for (const pid of [u.partner1Id, u.partner2Id]) unionCount.set(pid, (unionCount.get(pid) || 0) + 1)
  })
  const isLoneSpouse = (pid) => !linkedByFiliation.has(pid) && unionCount.get(pid) === 1
  const STAR_MIN = 3
  const familySpouses = new Map()
  unions.forEach(u => {
    if (!u.partner1Id || !u.partner2Id) return
    for (const [pid, other] of [[u.partner1Id, u.partner2Id], [u.partner2Id, u.partner1Id]]) {
      if (!isLoneSpouse(other)) familySpouses.set(pid, (familySpouses.get(pid) || 0) + 1)
    }
  })
  const starCenters = new Set([...familySpouses].filter(([, n]) => n >= STAR_MIN).map(([pid]) => pid))
  const compactPartnerOf = new Map()
  const compactUnionIds = new Map()
  const compactLoneOfUnion = new Map()
  unions.forEach(u => {
    if (!u.partner1Id || !u.partner2Id) return
    let lone = null, partner = null
    if (isLoneSpouse(u.partner2Id)) { lone = u.partner2Id; partner = u.partner1Id }
    else if (isLoneSpouse(u.partner1Id) && !isLoneSpouse(u.partner2Id)) { lone = u.partner1Id; partner = u.partner2Id }
    if (!lone || starCenters.has(partner)) return
    compactPartnerOf.set(lone, partner)
    compactUnionIds.set(`u-${u.id}`, `p-${partner}`)
    compactLoneOfUnion.set(`u-${u.id}`, `p-${lone}`)
  })

  const allNodes = []
  const allEdges = []
  const pushedNodeIds = new Set()
  const personByElkId = new Map(persons.map(p => [`p-${p.id}`, p]))
  const unionEntryByElkId = new Map()

  const nodeIdx = new Map()
  function pushNode(node) {
    if (pushedNodeIds.has(node.id)) return
    pushedNodeIds.add(node.id)
    nodeIdx.set(node.id, allNodes.length)
    allNodes.push(node)
  }

  const virtualUnions = []
  const virtualByParent = new Set()
  normalizedFiliations.forEach(f => {
    if (!f.unionId && f.parentId && !virtualByParent.has(f.parentId)) {
      virtualByParent.add(f.parentId)
      virtualUnions.push({
        elkId: `vu-${f.parentId}`,
        unknownElkId: `unknown-${f.parentId}`,
        parentId: f.parentId,
        filiation: f,
      })
    }
  })

  const allUnionEntries = [
    ...unions.map(u => ({
      elkId: `u-${u.id}`, p1Key: `p-${u.partner1Id}`, p2Key: `p-${u.partner2Id}`, virtual: Boolean(u.separated), ghost: Boolean(u.ghost), slot: u.ghost?.source === 'slot',
    })),
    ...virtualUnions.map(vu => ({
      elkId: vu.elkId, p1Key: `p-${vu.parentId}`, p2Key: vu.unknownElkId, virtual: true,
    })),
  ]
  allUnionEntries.forEach(e => unionEntryByElkId.set(e.elkId, e))

  const adj = new Map()
  function ensureAdj(key) { if (!adj.has(key)) adj.set(key, []) }
  persons.forEach(p => ensureAdj(`p-${p.id}`))
  virtualUnions.forEach(vu => ensureAdj(vu.unknownElkId))
  allUnionEntries.forEach(ue => {
    ensureAdj(ue.p1Key)
    ensureAdj(ue.p2Key)
    adj.get(ue.p1Key).push({ unionElkId: ue.elkId, otherKey: ue.p2Key })
    adj.get(ue.p2Key).push({ unionElkId: ue.elkId, otherKey: ue.p1Key })
  })

  const genNodeKeys = new Map()
  persons.forEach(p => {
    const g = genMap.get(p.id) ?? 0
    if (!genNodeKeys.has(g)) genNodeKeys.set(g, new Set())
    genNodeKeys.get(g).add(`p-${p.id}`)
  })
  virtualUnions.forEach(vu => {
    const g = genMap.get(vu.parentId) ?? 0
    if (!genNodeKeys.has(g)) genNodeKeys.set(g, new Set())
    genNodeKeys.get(g).add(vu.unknownElkId)
  })

  const childrenByParentKey = new Map()
  normalizedFiliations.forEach(f => {
    const childKey = `p-${f.childId}`
    if (f.unionId) {
      const union = unionsById.get(f.unionId)
      if (!union) return
      for (const partnerId of [union.partner1Id, union.partner2Id]) {
        const pKey = `p-${partnerId}`
        if (!childrenByParentKey.has(pKey)) childrenByParentKey.set(pKey, [])
        childrenByParentKey.get(pKey).push(childKey)
      }
    } else if (f.parentId) {
      const pKey = `p-${f.parentId}`
      if (!childrenByParentKey.has(pKey)) childrenByParentKey.set(pKey, [])
      childrenByParentKey.get(pKey).push(childKey)
    }
  })

  const childrenBySourceId = new Map()
  normalizedFiliations.forEach(f => {
    const sourceId = f.unionId ? `u-${f.unionId}` : `vu-${f.parentId}`
    const targetId = `p-${f.childId}`
    if (!childrenBySourceId.has(sourceId)) childrenBySourceId.set(sourceId, [])
    childrenBySourceId.get(sourceId).push(targetId)
  })

  const parentUnionsByChild = new Map()
  for (const [sourceId, children] of childrenBySourceId) {
    for (const childId of children) {
      if (!parentUnionsByChild.has(childId)) parentUnionsByChild.set(childId, [])
      parentUnionsByChild.get(childId).push(sourceId)
    }
  }

  const sortedGens = [...genNodeKeys.keys()].sort((a, b) => a - b)
  componentOrderPerGen = new Map()

  function pushPersonKey(key, gen) {
    if (key.startsWith('p-')) {
      const person = personByElkId.get(key)
      if (!person) return
      const compactPartner = compactPartnerOf.get(person.id)
      pushNode({
        id: key, width: compactPartner ? COMPACT_W : PERSON_W, height: PERSON_H,
        _type: 'person', _data: person, _generation: gen,
        ...(compactPartner ? { _compact: true, _compactPartner: `p-${compactPartner}` } : {}),
      })
    } else if (key.startsWith('unknown-')) {
      pushNode({
        id: key, width: UNKNOWN_W, height: UNKNOWN_H,
        _type: 'unknown', _data: { label: 'Inconnu' }, _generation: gen,
      })
    }
  }

  function pushUnionKey(unionElkId, gen) {
    pushNode({
      id: unionElkId, width: compactUnionIds.has(unionElkId) ? 0 : UNION_W, height: UNION_H,
      ...(compactUnionIds.has(unionElkId) ? { _compact: true, _compactPartner: compactUnionIds.get(unionElkId), _compactLone: compactLoneOfUnion.get(unionElkId) } : {}),
      _type: 'union',
      _data: unionEntryByElkId.get(unionElkId) || { id: unionElkId },
      _generation: gen,
    })
  }

  function unionYear(unionElkId) {
    const u = unionsById.get(unionElkId.slice(2))
    const own = u?.startYear ?? (u?.startDate ? parseInt(String(u.startDate).slice(0, 4), 10) : null)
    if (Number.isFinite(own)) return own
    const years = (childrenBySourceId.get(unionElkId) || []).map(k => personByElkId.get(k)).filter(Boolean).map(birthYear).filter(y => y != null)
    return years.length ? Math.min(...years) : Number.MAX_SAFE_INTEGER
  }

  function starOf(component) {
    const partnersIn = (key) => (adj.get(key) || []).filter(n => component.has(n.otherKey))
    for (const key of component) {
      if (!starCenters.has(personByElkId.get(key)?.id)) continue
      const partners = partnersIn(key)
      if (partners.length < STAR_MIN || partners.length !== component.size - 1) continue
      if (!partners.every(({ otherKey }) => partnersIn(otherKey).length === 1)) continue
      const ordered = [...partners].sort((a, b) => {
        const dy = unionYear(a.unionElkId) - unionYear(b.unionElkId)
        if (dy) return dy
        return compareByOrderThenId(unionsById.get(a.unionElkId.slice(2)) || {}, unionsById.get(b.unionElkId.slice(2)) || {})
      })
      return { center: key, ordered }
    }
    return null
  }

  function pushStar({ center, ordered }, gen) {
    const left = Math.floor(ordered.length / 2)
    ordered.forEach(({ unionElkId }, i) => {
      const entry = unionEntryByElkId.get(unionElkId)
      if (entry) { entry._jump = i < left ? left - 1 - i : i - left; entry._hub = center }
    })
    for (let i = 0; i < left; i++) { pushPersonKey(ordered[i].otherKey, gen); pushUnionKey(ordered[i].unionElkId, gen) }
    pushPersonKey(center, gen)
    for (let i = left; i < ordered.length; i++) { pushUnionKey(ordered[i].unionElkId, gen); pushPersonKey(ordered[i].otherKey, gen) }
  }

  function traverseChain(component, gen, chainVisited) {
    const star = component.size > STAR_MIN ? starOf(component) : null
    if (star) { pushStar(star, gen); return }
    const isCompactKey = (key) => compactPartnerOf.has(personByElkId.get(key)?.id)
    const core = new Set([...component].filter(key => !isCompactKey(key)))
    const chainSet = core.size > 1 ? core : component
    const compactsOf = (key) => chainSet === component ? [] : (adj.get(key) || []).filter(n => component.has(n.otherKey) && isCompactKey(n.otherKey))
    const leaves = [...component].filter(key =>
      (adj.get(key) || []).filter(n => component.has(n.otherKey)).length <= 1
    )
    let leaf = leaves[0] || [...component][0]

    if (leaves.length > 1) {
      let bestIdx = Number.MAX_SAFE_INTEGER
      for (const leafKey of leaves) {
        const children = childrenByParentKey.get(leafKey) || []
        const minIdx = children.reduce((m, c) => Math.min(m, nodeIdx.get(c) ?? Number.MAX_SAFE_INTEGER), Number.MAX_SAFE_INTEGER)
        if (minIdx < bestIdx) { bestIdx = minIdx; leaf = leafKey }
      }
    }
    if (!chainSet.has(leaf)) leaf = `p-${compactPartnerOf.get(personByElkId.get(leaf).id)}`

    function traverse(key) {
      if (chainVisited.has(key)) return
      chainVisited.add(key)

      const neighbors = (adj.get(key) || [])
        .filter(n => chainSet.has(n.otherKey) && !chainVisited.has(n.otherKey))
      const compacts = compactsOf(key)

      if (neighbors.length && key !== leaf) {
        const ordered = (adj.get(key) || []).filter(n => (chainSet.has(n.otherKey) || compacts.includes(n)) && !chainVisited.has(n.otherKey))
        pushPersonKey(key, gen)
        for (const { unionElkId, otherKey } of ordered) {
          pushUnionKey(unionElkId, gen)
          traverse(otherKey)
        }
        return
      }
      compacts.forEach(({ otherKey }) => chainVisited.add(otherKey))
      if (neighbors.length) [...compacts].reverse().forEach(({ unionElkId, otherKey }) => { pushPersonKey(otherKey, gen); pushUnionKey(unionElkId, gen) })
      pushPersonKey(key, gen)
      if (!neighbors.length) compacts.forEach(({ unionElkId, otherKey }) => { pushUnionKey(unionElkId, gen); pushPersonKey(otherKey, gen) })
      for (const { unionElkId, otherKey } of neighbors) {
        pushUnionKey(unionElkId, gen)
        traverse(otherKey)
      }
    }

    traverse(leaf)
  }

  for (const gen of sortedGens) {
    const keysInGen = genNodeKeys.get(gen)
    const visited = new Set()
    const components = []

    for (const startKey of keysInGen) {
      if (visited.has(startKey)) continue
      const component = new Set()
      const queue = [startKey]
      component.add(startKey)
      while (queue.length > 0) {
        const cur = queue.shift()
        for (const { otherKey } of (adj.get(cur) || [])) {
          if (!component.has(otherKey) && keysInGen.has(otherKey)) {
            component.add(otherKey)
            queue.push(otherKey)
          }
        }
      }
      component.forEach(k => visited.add(k))
      components.push(component)
    }

    if (gen > 0) {
      const getAvgParentPos = (comp) => {
        let sum = 0, count = 0
        for (const key of comp) {
          for (const unionId of (parentUnionsByChild.get(key) || [])) {
            const idx = nodeIdx.get(unionId)
            if (idx !== undefined) { sum += idx; count++ }
          }
        }
        return count > 0 ? sum / count : Number.MAX_SAFE_INTEGER
      }
      sortWithSiblingGrouping(components, getAvgParentPos)
    }

    if (!componentOrderPerGen.has(gen)) componentOrderPerGen.set(gen, [])
    for (const component of components) {
      const countBefore = allNodes.length
      traverseChain(component, gen, new Set())
      const addedIds = allNodes.slice(countBefore).map(n => n.id)
      componentOrderPerGen.get(gen).push(addedIds)
    }
  }

  const validNodeIds = new Set(allNodes.map(n => n.id))
  coupleBarMeta = allUnionEntries
    .filter(e => validNodeIds.has(e.elkId) && validNodeIds.has(e.p1Key) && validNodeIds.has(e.p2Key))
    .map(e => ({ ...e }))

  normalizedFiliations.forEach(f => {
    const sourceId = f.unionId ? `u-${f.unionId}` : `vu-${f.parentId}`
    const targetId = `p-${f.childId}`
    if (!validNodeIds.has(sourceId) || !validNodeIds.has(targetId)) return
    allEdges.push({
      id: `e-${f.id}`, sources: [sourceId], targets: [targetId],
      _parentageType: f.parentageType,
      _displayOrder: f.displayOrder,
      _orderChosen: f.orderChosen,
      _ghost: Boolean(f.ghost),
      _slot: f.ghost?.source === 'slot',
    })
  })

  const nodeById = new Map(allNodes.map(n => [n.id, n]))

  function isLargeFamilyUnion(unionId) {
    return (childrenBySourceId.get(unionId) || []).length >= LARGE_FAMILY_THRESHOLD
  }

  function hasLargeFamilyContext(compNodeIds) {
    for (const nodeId of compNodeIds) {
      const node = nodeById.get(nodeId)
      if (node?._type === 'union' && isLargeFamilyUnion(nodeId)) return true
      for (const uid of (parentUnionsByChild.get(nodeId) || [])) {
        if (isLargeFamilyUnion(uid)) return true
      }
    }
    return false
  }

  function getSpacing(compNodeIds) {
    const isLarge = hasLargeFamilyContext(compNodeIds)
    const nodeSpacing = isLarge ? LARGE_FAMILY_NODE_SPACING : BASE_NODE_SPACING
    const baseGap = isLarge ? LARGE_FAMILY_GAP : BASE_FAMILY_GAP
    const extraGap = Math.min(Math.max(0, compNodeIds.length - 2), 15) * CLUSTER_SPREAD_FACTOR
    return { nodeSpacing, familyGap: baseGap + extraGap }
  }

  function getComponentWidth(compNodeIds, nodeSpacing) {
    const nodes = compNodeIds.map(id => nodeById.get(id)).filter(Boolean)
    return nodes.reduce((sum, n, i) => sum + n.width + (i ? chainGap(nodes[i - 1], n, nodeSpacing) : 0), 0)
  }

  function placeComponentAt(compNodeIds, left, nodeSpacing) {
    const nodes = compNodeIds.map(id => nodeById.get(id)).filter(Boolean)
    let x = left
    nodes.forEach((node, i) => {
      node.x = x
      x += node.width + chainGap(node, nodes[i + 1], nodeSpacing)
    })
  }

  function sortWithSiblingGrouping(components, getKey) {
    if (components.length <= 1) return

    const uf = Array.from({ length: components.length }, (_, i) => i)
    function find(x) {
      while (uf[x] !== x) { uf[x] = uf[uf[x]]; x = uf[x] }
      return x
    }
    function unite(a, b) { uf[find(a)] = find(b) }

    const unionToComp = new Map()
    components.forEach((comp, idx) => {
      for (const nodeId of comp) {
        for (const unionId of (parentUnionsByChild.get(nodeId) || [])) {
          if (unionToComp.has(unionId)) unite(idx, unionToComp.get(unionId))
          else unionToComp.set(unionId, idx)
        }
      }
    })

    const individualKeys = components.map(comp => getKey(comp))
    const groupMinKey = new Map()
    individualKeys.forEach((key, idx) => {
      const root = find(idx)
      const cur = groupMinKey.get(root)
      if (cur === undefined || key < cur) groupMinKey.set(root, key)
    })

    const entries = components.map((comp, idx) => ({
      comp, groupKey: groupMinKey.get(find(idx)), key: individualKeys[idx],
    }))
    entries.sort((a, b) => {
      const gd = a.groupKey - b.groupKey
      return gd !== 0 ? gd : a.key - b.key
    })

    for (let i = 0; i < components.length; i++) components[i] = entries[i].comp
  }

  const sortedGensAsc = [...componentOrderPerGen.keys()].sort((a, b) => a - b)
  for (const gen of sortedGensAsc) {
    const parentGen = gen - 1
    if (parentGen < 0 || !componentOrderPerGen.has(parentGen)) continue

    const nodeToParentFlatIdx = new Map()
    let flatIdx = 0
    componentOrderPerGen.get(parentGen).forEach(compIds => compIds.forEach(id => nodeToParentFlatIdx.set(id, flatIdx++)))

    const avgIdx = (compIds) => {
      let sum = 0, count = 0
      for (const nodeId of compIds) {
        for (const unionId of (parentUnionsByChild.get(nodeId) || [])) {
          const idx = nodeToParentFlatIdx.get(unionId)
          if (idx !== undefined) { sum += idx; count++ }
        }
      }
      return count > 0 ? sum / count : Number.MAX_SAFE_INTEGER
    }
    sortWithSiblingGrouping(componentOrderPerGen.get(gen), avgIdx)
  }

  function childrenCenterOf(compIds) {
    let sum = 0, count = 0
    for (const nodeId of compIds) {
      const node = nodeById.get(nodeId)
      if (!node || node._type !== 'union') continue
      for (const childId of (childrenBySourceId.get(nodeId) || [])) {
        const child = nodeById.get(childId)
        if (child?.x !== undefined) { sum += child.x + child.width / 2; count++ }
      }
    }
    return count > 0 ? sum / count : null
  }

  function parentCenterOf(compIds) {
    let sum = 0, count = 0
    for (const nodeId of compIds) {
      for (const unionId of (parentUnionsByChild.get(nodeId) || [])) {
        const pn = nodeById.get(unionId)
        if (pn?.x !== undefined) { sum += pn.x + pn.width / 2; count++ }
      }
    }
    return count > 0 ? sum / count : null
  }

  function currentCenterOf(compIds) {
    const fn = nodeById.get(compIds[0])
    if (fn?.x !== undefined) {
      const { nodeSpacing } = getSpacing(compIds)
      return fn.x + getComponentWidth(compIds, nodeSpacing) / 2
    }
    return 0
  }

  function placeGenSymmetric(gen, idealCenterFn) {
    const components = componentOrderPerGen.get(gen)
    if (!components || components.length === 0) return

    sortWithSiblingGrouping(components, idealCenterFn)

    const n = components.length
    const meta = components.map(comp => {
      const { nodeSpacing, familyGap } = getSpacing(comp)
      const width = getComponentWidth(comp, nodeSpacing)
      const ic = idealCenterFn(comp)
      const idealLeft = (ic !== null && Number.isFinite(ic)) ? ic - width / 2 : null
      return { comp, nodeSpacing, familyGap, width, idealLeft }
    })

    const leftLR = new Array(n)
    let cursor = -Infinity
    for (let i = 0; i < n; i++) {
      if (meta[i].idealLeft !== null) {
        leftLR[i] = Math.max(meta[i].idealLeft, cursor)
      } else {
        leftLR[i] = Number.isFinite(cursor) ? cursor : 0
      }
      cursor = leftLR[i] + meta[i].width + meta[i].familyGap
    }

    const leftRL = new Array(n)
    let rightBound = leftLR[n - 1] + meta[n - 1].width
    for (let i = n - 1; i >= 0; i--) {
      const maxLeft = rightBound - meta[i].width
      if (meta[i].idealLeft !== null) {
        leftRL[i] = Math.min(meta[i].idealLeft, maxLeft)
      } else {
        leftRL[i] = maxLeft
      }
      if (i > 0) rightBound = leftRL[i] - meta[i - 1].familyGap
    }

    for (let i = 0; i < n; i++) {
      const finalLeft = (leftLR[i] + leftRL[i]) / 2
      placeComponentAt(meta[i].comp, finalLeft, meta[i].nodeSpacing)
    }
  }

  const sortedGensDesc = [...componentOrderPerGen.keys()].sort((a, b) => b - a)
  if (sortedGensDesc.length === 0) {
    return { children: allNodes, edges: allEdges, generationConflicts, referenceId: reference ?? null }
  }
  const genMax = sortedGensDesc[0]
  const genMin = sortedGensDesc[sortedGensDesc.length - 1]

  for (const gen of sortedGensDesc) {
    placeGenSymmetric(gen, (comp) => childrenCenterOf(comp) ?? currentCenterOf(comp))
  }

  for (let iter = 0; iter < 4; iter++) {
    for (let g = genMin + 1; g <= genMax; g++) {
      placeGenSymmetric(g, (comp) => parentCenterOf(comp) ?? currentCenterOf(comp))
    }
    for (let g = genMax; g >= genMin; g--) {
      placeGenSymmetric(g, (comp) => childrenCenterOf(comp) ?? currentCenterOf(comp))
    }
  }

  let globalMinX = Infinity
  for (const node of allNodes) {
    if (node.x !== undefined && node.x < globalMinX) globalMinX = node.x
  }
  if (Number.isFinite(globalMinX) && globalMinX < 0) {
    for (const node of allNodes) {
      if (node.x !== undefined) node.x -= globalMinX
    }
  }

  for (const node of allNodes) {
    node.y = node._generation * (PERSON_H + LAYER_SPACING)
  }

  return { children: allNodes, edges: allEdges, generationConflicts, referenceId: reference ?? null }
}

export function generateNodeRandomData(children, edges = []) {
  const data = new Map()
  const renvoiChildren = new Set([...edges.filter(e => e._renvoi).map(e => e.targets[0]), ...children.filter(n => n._familyTab).map(n => n.id)])
  const deg = (d) => d * Math.PI / 180
  const compactSide = new Map()
  const byId = new Map(children.map(n => [n.id, n]))
  children.forEach(node => {
    const partner = node._compact && node._type === 'person' ? byId.get(node._compactPartner) : null
    if (partner) compactSide.set(partner.id, node.x > partner.x ? 1 : -1)
  })
  const orbitAngle = (nodeId, i) => {
    const side = compactSide.get(nodeId)
    if (renvoiChildren.has(nodeId)) {
      const angles = side ? [180, 152, 208] : [175, 5, 150]
      return deg(side < 0 ? 180 - angles[i] : angles[i])
    }
    if (!side) return (3 * Math.PI / 4) + (Math.PI * 1.5 * (i + 0.5) / MAX_ORBIT_MEDIAS)
    const a = (3 * Math.PI / 4) + (Math.PI * (i + 0.5) / MAX_ORBIT_MEDIAS)
    return side > 0 ? a : Math.PI - a
  }

  children.forEach(node => {
    const angle = Math.random() * Math.PI * 2
    const radius = Math.random() * JITTER_RADIUS
    data.set(node.id, {
      offsetX: Math.cos(angle) * radius,
      offsetY: Math.sin(angle) * radius,
      floatPhaseX: Math.random() * Math.PI * 2,
      floatPhaseY: Math.random() * Math.PI * 2,
      floatAmpX: FLOAT_AMPLITUDE * (0.5 + Math.random() * 0.5),
      floatAmpY: FLOAT_AMPLITUDE * (0.5 + Math.random() * 0.5),
      floatSpeedX: FLOAT_SPEED * (0.7 + Math.random() * 0.6),
      floatSpeedY: FLOAT_SPEED * (0.7 + Math.random() * 0.6),
      anchorAngleOffset: (Math.random() - 0.5) * ANGLE_VARIATION * 2,
      labelRotation: (Math.random() - 0.5) * 0.12,
      frameRotation: (Math.random() - 0.5) * 0.15,
      orbitSlots: node._compact ? [] : Array.from({ length: MAX_ORBIT_MEDIAS }, (_, i) => ({
        angle: orbitAngle(node.id, i) + (Math.random() - 0.5) * (renvoiChildren.has(node.id) ? 0.2 : 0.5),
        dist: ORBIT_RADIUS + (Math.random() - 0.5) * 12,
        rot: (Math.random() - 0.5) * 0.3,
      })),
    })
  })
  children.forEach(node => {
    if (!node._compact) return
    const rdPartner = data.get(node._compactPartner)
    if (!rdPartner) return
    const rd = data.get(node.id)
    rd.offsetX = rdPartner.offsetX
    rd.offsetY = rdPartner.offsetY
    rd.anchorAngleOffset = 0
  })
  return data
}
