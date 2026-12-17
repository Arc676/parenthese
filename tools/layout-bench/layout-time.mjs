// Temps du placement sans écran, et empreinte du résultat pour prouver qu'une optimisation ne change rien.
// Usage : node --import ./register.mjs layout-time.mjs [arbre ...]   (mêmes noms d'arbres que run.mjs)
//   SRC=<dossier frontend/src> mesure une autre version du code (un autre worktree), comme le banc.
// L'empreinte couvre positions, arêtes et couples : deux versions qui rendent la même empreinte placent l'arbre à
// l'identique.
import { createHash } from 'node:crypto'
import { pathToFileURL } from 'node:url'
import { performance } from 'node:perf_hooks'
import { loadTree, SRC, archetypeNames } from './load.mjs'

const bl = await import(pathToFileURL(`${SRC}components/galaxy/blockLayout.js`).href)
const elk = await import(pathToFileURL(`${SRC}components/galaxy/elkLayout.js`).href)

const fingerprint = (result) => {
  const h = createHash('sha1')
  for (const n of result.children) h.update(`${n.id}|${n.x.toFixed(2)}|${n.y.toFixed(2)}|${n.width}|${n._generation};`)
  for (const e of result.edges || []) h.update(`${e.id}|${e.sources}|${e.targets}|${e._external ? 1 : 0};`)
  h.update(JSON.stringify(elk.coupleBarMeta.map((m) => [m.elkId, m.p1Key, m.p2Key])))
  return h.digest('hex').slice(0, 12)
}
const timed = (f) => { const t = performance.now(); const v = f(); return [v, Math.round(performance.now() - t)] }

const names = process.argv.slice(2)
for (const name of names.length ? names : [...archetypeNames, 'desc-3', 'asc-23']) {
  const tree = loadTree(name)
  const ref = tree.reference
  const [whole, ms] = timed(() => bl.computeBlockLayout(tree.graph, ref))
  console.log(JSON.stringify({ name, persons: tree.graph.persons.length, ms_layout: ms, fingerprint: fingerprint(whole) }))
}
