import { describe, expect, it } from 'vitest'
import { AUTO_DEPTH, DIRECT_LINE, centredView, defaultCentreId, familyIndex } from './centredView'
import { computeBlockLayout, subgraphOf } from './blockLayout'
import { ALPHA_END, ALPHA_START, SENTIERS, FAMILY_SPREAD, FLOOR_SPREAD, MIN_TRAILS, computeSentiers, hiddenForest, keepTrails, pickTrails, revealOf, sentierAlpha, sentiersShownAt } from './sentiers'
import arbre300 from './__fixtures__/arbre-300.json'
import arbre3000 from './__fixtures__/arbre-3000.json'

const graphOf = (fx) => ({
  persons: Array.from({ length: fx.persons }, (_, i) => ({ id: `p${i}`, firstName: `p${i}`, lastName: '' })),
  unions: fx.unions.map(([a, b], i) => ({ id: `u${i}`, partner1Id: a == null ? null : `p${a}`, partner2Id: b == null ? null : `p${b}` })),
  filiations: fx.filiations.map(([c, u, p], i) => ({ id: `f${i}`, childId: `p${c}`, unionId: u == null ? null : `u${u}`, parentId: p == null ? null : `p${p}` })),
})


describe('sentiers : quand on les montre', () => {
  it('avec « La famille » et « Ascendants et descendants », jamais avec « Tout l’arbre »', () => {
    expect(sentiersShownAt(AUTO_DEPTH)).toBe(true)
    expect(sentiersShownAt(DIRECT_LINE)).toBe(true)
    expect(sentiersShownAt(Infinity)).toBe(false)
  })
})

describe('sentiers : opacité', () => {
  const node = { trail: 0, step: 1, len: 8, side: false }
  it('34 % au départ et 4 % au bout, quand on voit tout le sentier', () => {
    expect(sentierAlpha(node, 0.3)).toBeCloseTo(ALPHA_START, 2)
    expect(sentierAlpha({ ...node, step: 8 }, 0.3)).toBeCloseTo(ALPHA_END, 2)
  })
  it('décroît le long du sentier, plus pâle sur les côtés', () => {
    const steps = [1, 2, 3, 4, 5, 6, 7, 8].map((step) => sentierAlpha({ ...node, step }, 0.3))
    for (let i = 1; i < steps.length; i++) expect(steps[i]).toBeLessThan(steps[i - 1])
    expect(sentierAlpha({ ...node, step: 3, side: true }, 0.3)).toBeLessThan(sentierAlpha({ ...node, step: 3 }, 0.3))
  })
  it('au repos, le bout du sentier est caché ; en reculant, il apparaît', () => {
    expect(sentierAlpha({ ...node, step: 8 }, 1)).toBe(0)
    expect(sentierAlpha({ ...node, step: 8 }, 0.3)).toBeGreaterThan(0)
  })
})

for (const [name, fx, every] of [['arbre de 302', arbre300, 7], ['arbre de 3 006', arbre3000, 60]]) {
  describe(`sentiers, ${name}`, () => {
    const graph = graphOf(fx)
    const index = familyIndex(graph)
    const linked = graph.persons.map((p) => p.id).filter((id) => index.parents.get(id)?.size || index.children.get(id)?.size || index.partners.get(id)?.size)
    const centres = [defaultCentreId(index), ...linked.filter((_, i) => i % every === 0)]

    it('suivent les règles : 6 sentiers (4 au téléphone), 4 à 10 pas (8), 3 personnes sur les côtés (2)', () => {
      const wrong = []
      for (const id of centres) for (const depth of [AUTO_DEPTH, DIRECT_LINE]) for (const phone of [false, true]) {
        const shown = centredView(index, id, depth).personIds
        const forest = hiddenForest(index, shown)
        const rules = phone ? SENTIERS.phone : SENTIERS.desktop
        const trails = pickTrails(forest, { phone })
        if (trails.length > rules.trails) wrong.push(`${id} ${trails.length} sentiers`)
        if (forest.doors.length && !trails.length) wrong.push(`${id} aucun sentier`)
        for (const t of trails) {
          if (t.path.length > rules.maxLen) wrong.push(`${id} sentier de ${t.path.length}`)
          const deepest = (from) => { let n = 0, cur = from; while (forest.kids.get(cur)?.length && n < 4) { cur = forest.kids.get(cur)[0]; n++ } return n }
          if (t.path.length < Math.min(4, deepest(t.door))) wrong.push(`${id} sentier court ${t.path.length}`)
          const perStep = new Map()
          for (const s of t.sides) perStep.set(s.step, (perStep.get(s.step) || 0) + 1)
          for (const [step, n] of perStep) if (n > rules.sides) wrong.push(`${id} pas ${step} : ${n} côtés`)
          for (const p of [...t.path, ...t.sides.map((s) => s.id)]) if (shown.has(p)) wrong.push(`${id} ${p} déjà affiché`)
        }
      }
      expect(wrong.slice(0, 20)).toEqual([])
    }, 120000)

    it('partent d’abord des personnes visibles à l’arrivée, puis des plus proches de l’écran', () => {
      const wrong = []
      for (const id of centres) {
        const shown = centredView(index, id, AUTO_DEPTH).personIds
        const forest = hiddenForest(index, shown)
        const visible = new Set(forest.doors.slice(-2).map((d) => d.id))
        const trails = pickTrails(forest, { visible })
        const firstHidden = trails.findIndex((t) => !visible.has(t.door))
        if (firstHidden >= 0 && trails.slice(firstHidden).some((t) => visible.has(t.door))) wrong.push(id)
        const distance = new Map(forest.doors.map((d, i) => [d.id, forest.doors.length - i]))
        const near = pickTrails(forest, { distance }).map((t) => distance.get(t.door))
        if (near.some((d, i) => i && d < near[i - 1])) wrong.push(`${id} pas du plus proche au plus loin`)
      }
      expect(wrong).toEqual([])
    }, 60000)

    it('sont dans le vrai placement de l’arbre, à leur génération, sans écarter la famille', () => {
      const wrong = []
      let kept = 0
      for (const id of centres.filter((_, i) => i % 3 === 0)) {
        const shown = centredView(index, id, AUTO_DEPTH).personIds
        const layoutOf = (ids) => new Map(computeBlockLayout(subgraphOf(ids, graph), id).children.filter((n) => n._type === 'person').map((n) => [String(n._data.id), n]))
        const { members, links } = keepTrails(computeSentiers(index, shown, {}), shown, layoutOf)
        kept += members.length
        const family = layoutOf(shown)
        const all = layoutOf(new Set([...shown, ...members.map((m) => m.personId)]))
        const width = (boxes) => Math.max(...[...shown].map((s) => boxes.get(s).x + boxes.get(s).width)) - Math.min(...[...shown].map((s) => boxes.get(s).x))
        const limit = new Set(members.map((m) => m.trail)).size > MIN_TRAILS ? FAMILY_SPREAD : FLOOR_SPREAD
        if (width(all) > width(family) * limit + 1) wrong.push(`${id} famille écartée`)
        const placed = new Set(shown)
        members.forEach((m, i) => {
          const { from, to, relation } = links[i]
          const a = all.get(from), b = all.get(to)
          if (!placed.has(from) || !a) wrong.push(`${id} ${to} sans attache`)
          else if (relation === 'parent' && !(b.y < a.y)) wrong.push(`${id} ${to} parent pas au-dessus`)
          else if (relation === 'child' && !(b.y > a.y)) wrong.push(`${id} ${to} enfant pas en dessous`)
          else if (relation === 'partner' && b.y !== a.y) wrong.push(`${id} ${to} conjoint pas sur la même ligne`)
          placed.add(m.personId)
        })
      }
      expect(wrong.slice(0, 20)).toEqual([])
      expect(kept).toBeGreaterThan(0)
    }, 300000)
  })
}

describe('sentiers : cliquer un fantôme ouvre sa branche', () => {
  for (const [name, fx] of [['arbre de 302', arbre300], ['arbre de 3 006', arbre3000]]) {
    it(`${name} : la branche se rattache à la famille, avec les deux parents de chaque enfant`, () => {
      const graph = graphOf(fx)
      const index = familyIndex(graph)
      const centre = defaultCentreId(index)
      const shown = centredView(index, centre, AUTO_DEPTH).personIds
      const { members } = computeSentiers(index, shown)
      const far = members.filter((m) => !m.side).sort((a, b) => b.step - a.step)[0]
      const added = revealOf(index, shown, far.personId)
      expect(added.has(far.personId)).toBe(true)
      expect(added.size).toBeGreaterThan(far.step)
      const all = new Set([...shown, ...added])
      for (const id of added) {
        const near = [...(index.parents.get(id) || []), ...(index.children.get(id) || []), ...(index.partners.get(id) || [])]
        expect(near.some((n) => all.has(n))).toBe(true)
        const parents = [...(index.parents.get(id) || [])]
        if (parents.some((n) => all.has(n))) for (const n of parents) expect(all.has(n)).toBe(true)
      }
      const people = computeBlockLayout(subgraphOf(all, graph), centre).children.filter((n) => n._type === 'person')
      expect(people.length).toBe(all.size)
    })
  }
})
