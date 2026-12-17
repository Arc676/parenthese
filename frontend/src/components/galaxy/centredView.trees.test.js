import { describe, expect, it } from 'vitest'
import { AUTO_DEPTH, AUTO_TARGET, DIRECT_LINE, centredView, closeFamily, familyIndex } from './centredView'
import { computeBlockLayout, subgraphOf } from './blockLayout'
import arbre300 from './__fixtures__/arbre-300.json'
import arbre3000 from './__fixtures__/arbre-3000.json'

const graphOf = (fx) => ({
  persons: Array.from({ length: fx.persons }, (_, i) => ({ id: `p${i}`, firstName: `p${i}`, lastName: '' })),
  unions: fx.unions.map(([a, b], i) => ({ id: `u${i}`, partner1Id: a == null ? null : `p${a}`, partner2Id: b == null ? null : `p${b}` })),
  filiations: fx.filiations.map(([c, u, p], i) => ({ id: `f${i}`, childId: `p${c}`, unionId: u == null ? null : `u${u}`, parentId: p == null ? null : `p${p}` })),
})

const DEPTHS = [DIRECT_LINE, AUTO_DEPTH, Infinity]

for (const [name, fx, layoutEvery] of [['arbre de 302', arbre300, 1], ['arbre de 3 006', arbre3000, 15]]) {
  describe(`vue centrée, ${name}`, () => {
    const graph = graphOf(fx)
    const index = familyIndex(graph)
    const linked = graph.persons.map((p) => p.id).filter((id) => index.parents.get(id)?.size || index.children.get(id)?.size || index.partners.get(id)?.size)

    it('une personne qui a un lien n’est jamais seule, à chaque profondeur', () => {
      const alone = []
      for (const id of linked) for (const d of DEPTHS) if (centredView(index, id, d).personIds.size < 2) alone.push(`${id}@${d}`)
      expect(alone).toEqual([])
    }, 60000)

    it('chaque proche direct est dans la vue de la famille', () => {
      const missing = []
      for (const id of linked) {
        const shown = centredView(index, id, AUTO_DEPTH).personIds
        for (const n of [...(index.parents.get(id) || []), ...(index.children.get(id) || []), ...(index.partners.get(id) || [])]) if (!shown.has(n)) missing.push(`${id}→${n}`)
      }
      expect(missing).toEqual([])
    })

    it('ascendants et descendants : toute la lignée, jusqu’en haut et jusqu’en bas, sans les frères et sœurs', () => {
      const wrong = []
      const all = (map, id, seen = new Set()) => { for (const n of map.get(id) || []) if (!seen.has(n)) { seen.add(n); all(map, n, seen) } return seen }
      linked.forEach((id, i) => {
        const shown = centredView(index, id, DIRECT_LINE).personIds
        for (const n of [...all(index.parents, id), ...all(index.children, id)]) if (index.ids.has(n) && !shown.has(n)) wrong.push(`${id}→${n}`)
        const ancestors = all(index.parents, id), descendants = all(index.children, id)
        for (const p of index.parents.get(id) || []) for (const s of index.children.get(p) || []) if (s !== id && !descendants.has(s) && !ancestors.has(s) && shown.has(s) && !(index.partners.get(id)?.has(s))) wrong.push(`${id}: frère ${s}`)
        if (i % (layoutEvery * 5)) return
        const drawn = new Set(computeBlockLayout(subgraphOf(shown, graph), id).children.filter((n) => n._type === 'person').map((n) => n.id))
        for (const n of shown) if (!drawn.has(`p-${n}`)) wrong.push(`${id}→${n} (non dessiné)`)
      })
      expect(wrong.slice(0, 20)).toEqual([])
    }, 180000)

    it('la profondeur automatique montre une trentaine de personnes, quelle que soit la place dans la famille', () => {
      const sizes = linked.map((id) => centredView(index, id, AUTO_DEPTH).personIds.size).sort((a, b) => a - b)
      const at = (q) => sizes[Math.floor(q * (sizes.length - 1))]
      expect(at(0.5)).toBeGreaterThanOrEqual(AUTO_TARGET * 0.8)
      expect(at(0.5)).toBeLessThanOrEqual(AUTO_TARGET * 1.2)
      expect(at(0.1)).toBeGreaterThanOrEqual(AUTO_TARGET * 0.6)
      expect(at(0.9)).toBeLessThanOrEqual(AUTO_TARGET * 1.5)
    }, 60000)

    it('la famille proche est toujours là et dessinée : grands-parents, parents, frères et sœurs, conjoints, enfants, petits-enfants', () => {
      const missing = []
      linked.forEach((id, i) => {
        const close = closeFamily(index, id)
        const view = centredView(index, id, AUTO_DEPTH)
        for (const n of close) if (!view.personIds.has(n)) missing.push(`${id}→${n}`)
        if (i % layoutEvery) return
        const drawn = new Set(computeBlockLayout(subgraphOf(view.personIds, graph), id).children.filter((n) => n._type === 'person').map((n) => n.id))
        for (const n of close) if (!drawn.has(`p-${n}`)) missing.push(`${id}→${n} (non dessiné)`)
      })
      expect(missing.slice(0, 20)).toEqual([])
    }, 180000)

    it('le placement dessine la personne au centre et ses proches', () => {
      const lonely = []
      linked.filter((_, i) => i % layoutEvery === 0).forEach((id) => {
        const view = centredView(index, id, AUTO_DEPTH)
        const drawn = computeBlockLayout(subgraphOf(view.personIds, graph), id).children.filter((n) => n._type === 'person')
        if (drawn.length < 2 || !drawn.some((n) => n.id === `p-${id}`)) lonely.push(id)
      })
      expect(lonely).toEqual([])
    }, 120000)
  })
}
