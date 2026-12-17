const PERSON_KEYS = ['id', 'firstName', 'lastName', 'nickname', 'birthYear', 'birthDate', 'deathYear', 'deathDate', 'isAlive', 'gender', 'ghost', 'slot']

const pick = (o, keys) => Object.fromEntries(keys.filter((k) => o?.[k] != null).map((k) => [k, o[k]]))

const nodeOf = (n, sentier = false) => ({
  id: n.id,
  type: n._type,
  x: Math.round(n.x * 10) / 10,
  y: Math.round(n.y * 10) / 10,
  w: n.width,
  h: n.height,
  gen: n._generation,
  ...(n._compact ? { compact: true } : {}),
  ...(n._railLift != null ? { railLift: n._railLift } : {}),
  ...(sentier ? { sentier: true } : {}),
  ...(n._type === 'person' ? { person: pick(n._data, PERSON_KEYS) } : {}),
})

const edgeOf = (e, sentier = false) => ({
  source: e.sources[0],
  target: e.targets[0],
  ...(e._renvoi ? { renvoi: true } : {}),
  ...(e._parentageType && e._parentageType !== 'biologique' ? { parentageType: e._parentageType } : {}),
  ...(e._ghost ? { ghost: true } : {}),
  ...(Number.isFinite(e._displayOrder) ? { displayOrder: e._displayOrder } : {}),
  ...(sentier ? { sentier: true } : {}),
})

const coupleOf = (c, sentier = false) => ({
  union: c.elkId,
  p1: c.p1Key,
  p2: c.p2Key,
  ...(c.virtual ? { virtual: true } : {}),
  ...(c._jump ? { jump: c._jump, hub: c._hub } : {}),
  ...(sentier ? { sentier: true } : {}),
})

export function placementSnapshot({ input, focusPersonId, depth, result, couples, sentier }) {
  return {
    format: 'parenthese-placement/1',
    at: new Date().toISOString(),
    focusPersonId: focusPersonId != null ? String(focusPersonId) : null,
    depth: depth === Infinity ? 'tout' : depth,
    input: {
      persons: input.persons.map((p) => pick(p, PERSON_KEYS)),
      unions: input.unions,
      filiations: input.filiations,
    },
    nodes: [...result.children.map((n) => nodeOf(n)), ...(sentier ? [...sentier.nodes, ...sentier.unions].map((n) => nodeOf(n, true)) : [])],
    edges: [...(result.edges || []).map((e) => edgeOf(e)), ...(sentier ? sentier.edges.map((e) => edgeOf(e, true)) : [])],
    couples: [...couples.map((c) => coupleOf(c)), ...(sentier ? sentier.couples.map((c) => coupleOf(c, true)) : [])],
  }
}

export function downloadPlacement(snapshot) {
  const blob = new Blob([JSON.stringify(snapshot)], { type: 'application/json' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `placement-${snapshot.focusPersonId ?? 'arbre'}.json`
  a.click()
  URL.revokeObjectURL(a.href)
}
