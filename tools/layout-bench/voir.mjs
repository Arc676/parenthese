// Voir un placement : une image lisible (noms, tracé de l'app, défauts numérotés) et un texte qui les nomme.
// Usage : node --import ./register.mjs voir.mjs <source> [options]
//   <source> = un placement exporté par l'app (Alt+Maj+P, ou window.parenthesePlacement()) : ce que l'écran a montré
//            = un arbre du banc (archétype, desc-<graine>, fixtures/<nom>) avec --centre : vue recalculée, sans sentiers
//   --centre <id|prénom nom>   personne au centre (arbre du banc)
//   --vue auto|lignee|tout|<n> profondeur de la vue (défaut auto, celle de l'app)
//   --rejouer                  recalcule le placement exporté avec le code courant (SRC=…) au lieu de le relire
//   --nom <nom>                nom des fichiers de sortie
// Sorties dans out/ : voir-<nom>.png (vue entière), voir-<nom>-<i>.png (tranches de 1600 px à l'échelle 1 si la vue est
// plus large), voir-<nom>.txt (rangées de gauche à droite, foyers, défauts numérotés comme sur l'image).
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { Resvg } from '@resvg/resvg-js'
import { SRC, constants, layoutModule, loadTree } from './load.mjs'
import { checkInvariants } from './invariants.mjs'
import { computeDefects } from './defects.mjs'

const { PERSON_R, COMPACT_R, UNKNOWN_R } = constants
const blockLayout = await import(pathToFileURL(`${SRC}components/galaxy/blockLayout.js`).href)
const centred = await import(pathToFileURL(`${SRC}components/galaxy/centredView.js`).href)

const OUT = fileURLToPath(new URL('./out/', import.meta.url))
mkdirSync(OUT, { recursive: true })
const args = process.argv.slice(2)
const opt = (k) => { const i = args.indexOf(`--${k}`); return i >= 0 ? args[i + 1] : null }
const source = args[0]
if (!source) { console.error('usage : voir.mjs <placement.json | arbre> [--centre X] [--vue auto|lignee|tout|n] [--rejouer]'); process.exit(1) }

const BUS_DY = 100, RAIL_STEP = 6, SIB_STRAIGHT_DX = 48, SCREEN = 1440, TILE = 1600
const cxOf = (n) => n.x + n.width / 2
const cyOf = (n) => n.y + n.height / 2
const radius = (n) => (n._type === 'unknown' || n._data?.slot ? UNKNOWN_R : n._compact ? COMPACT_R : PERSON_R)
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const year = (v) => { const y = v != null ? parseInt(String(v).slice(0, 4), 10) : NaN; return Number.isFinite(y) ? y : null }

function depthOf(v) {
  if (!v || v === 'auto') return centred.AUTO_DEPTH
  if (v === 'lignee') return centred.DIRECT_LINE
  if (v === 'tout') return Infinity
  return Number(v)
}

function fromSnapshot(snap) {
  const children = snap.nodes.map((n) => ({ id: n.id, _type: n.type, x: n.x, y: n.y, width: n.w, height: n.h, _generation: n.gen, _compact: n.compact, _railLift: n.railLift, _sentier: n.sentier, _data: n.person }))
  const edges = snap.edges.map((e, i) => ({ id: `e${i}`, sources: [e.source], targets: [e.target], _renvoi: e.renvoi, _displayOrder: e.displayOrder, _parentageType: e.parentageType, _sentier: e.sentier }))
  const couples = snap.couples.map((c) => ({ elkId: c.union, p1Key: c.p1, p2Key: c.p2, virtual: c.virtual, _sentier: c.sentier }))
  return { result: { children, edges }, couples }
}

function load() {
  if (source.endsWith('.json') && existsSync(source)) {
    const snap = JSON.parse(readFileSync(source, 'utf8'))
    if (snap.format !== 'parenthese-placement/1') throw new Error(`${source} n'est pas un placement exporté`)
    const name = opt('nom') || `${(snap.focusPersonId || 'arbre').slice(-6)}${args.includes('--rejouer') ? '-rejoue' : ''}`
    const graph = snap.input
    if (!args.includes('--rejouer')) return { name, graph, focus: snap.focusPersonId, vue: snap.depth, ...fromSnapshot(snap) }
    const sentier = new Set(snap.nodes.filter((n) => n.sentier).map((n) => n.id))
    const result = blockLayout.computeBlockLayout(graph, snap.focusPersonId)
    for (const n of result.children) if (sentier.has(n.id)) n._sentier = true
    return { name, graph, focus: snap.focusPersonId, vue: `${snap.depth}, rejoué`, result, couples: [...layoutModule.coupleBarMeta].map((c) => ({ ...c, _sentier: sentier.has(c.p1Key) && sentier.has(c.p2Key) })) }
  }
  const tree = loadTree(source)
  const who = opt('centre')
  const person = who ? tree.graph.persons.find((p) => String(p.id) === who || `${p.firstName} ${p.lastName}`.trim() === who || p.firstName === who) : tree.graph.persons.find((p) => p.id === tree.reference)
  if (who && !person) throw new Error(`personne introuvable : ${who}`)
  const focus = person ? String(person.id) : null
  const depth = depthOf(opt('vue'))
  const view = focus ? centred.centredView(centred.familyIndex(tree.graph), focus, depth) : { personIds: null }
  const graph = view.personIds ? blockLayout.subgraphOf(view.personIds, tree.graph) : tree.graph
  const result = blockLayout.computeBlockLayout(graph, focus)
  return { name: opt('nom') || `${source}${person ? `-${(person.firstName || person.id).toLowerCase()}` : ''}`, graph, focus, vue: `${opt('vue') || 'auto'}, sans sentiers`, result, couples: [...layoutModule.coupleBarMeta] }
}

const { name, graph, focus, vue, result, couples } = load()
const nodes = result.children
const byId = new Map(nodes.map((n) => [n.id, n]))
const label = (id) => {
  const n = byId.get(id)
  if (!n) return id
  if (n._type === 'unknown') return 'Inconnu'
  if (n._type === 'union') {
    const c = couples.find((x) => x.elkId === id)
    return c ? `${label(c.p1Key)} + ${label(c.p2Key)}` : `parent seul ${id.replace(/^vu-/, 'p-') === id ? id : label(id.replace(/^vu-/, 'p-'))}`
  }
  const p = n._data || {}
  return [p.firstName, p.lastName].filter(Boolean).join(' ') || id
}
const parentsOf = (uid) => {
  const c = couples.find((x) => x.elkId === uid)
  if (c) return `${label(c.p1Key)} et ${label(c.p2Key)}`
  if (uid.startsWith('vu-')) return label(`p-${uid.slice(3)}`)
  return label(uid)
}

const inv = checkInvariants(result, couples, graph, focus)
const def = computeDefects(result, couples, graph, focus)
const linked = new Set()
for (const e of result.edges) { linked.add(e.sources[0]); linked.add(e.targets[0]) }
for (const c of couples) { linked.add(c.p1Key); linked.add(c.p2Key) }
const extra = nodes.filter((n) => n._type === 'person' && !n._sentier && !linked.has(n.id)).map((n) => ({ type: 'sans_lien_visible', ids: [n.id], at: { x: cxOf(n), y: cyOf(n) } }))
const cases = [...inv.cas, ...def.cas, ...extra].sort((a, b) => a.at.y - b.at.y || a.at.x - b.at.x).map((c, i) => ({ ...c, n: i + 1 }))

const describe = (c) => {
  const names = (ids) => ids.map(label).join(', ')
  switch (c.type) {
    case 'fratrie_coupee': return `fratrie de ${parentsOf(c.union)} (${names(c.ids)}) coupée par ${names(c.intrus)}`
    case 'fratrie_desordre': return `fratrie de ${parentsOf(c.union)} hors de l'ordre choisi : ${names(c.ids)}`
    case 'chevauchement': return `${names(c.ids)} se chevauchent`
    case 'couple_separe': return `couple ${names(c.ids)} séparé sur sa rangée`
    case 'couple_sur_deux_rangees': return `couple ${names(c.ids)} sur deux rangées`
    case 'rangee_fausse': return `${names(c.ids)} sur la rangée ${byId.get(c.ids[0])._generation}, attendue ${c.attendue}`
    case 'croisement': return `la ligne des enfants de ${parentsOf(c.unions[0])} croise la descente de ${parentsOf(c.unions[1])}`
    case 'lignes_superposees': return `les lignes de ${parentsOf(c.unions[0])} et de ${parentsOf(c.unions[1])} se superposent`
    case 'ligne_plus_large_qu_un_ecran': return `la ligne des enfants de ${parentsOf(c.unions[0])} fait ${c.largeur} px (un écran : ${SCREEN})`
    case 'ligne_au_dessus_d_un_etranger': return `la ligne des enfants de ${parentsOf(c.unions[0])} passe au-dessus de ${names(c.ids)}, qui n'en sont pas`
    case 'sans_lien_visible': return `${names(c.ids)} n'a aucun fil dessiné`
    default: return c.type
  }
}
const flagged = new Set(cases.flatMap((c) => [...(c.ids || []), ...(c.intrus || [])]))
const flaggedUnions = new Set(cases.flatMap((c) => [...(c.unions || []), ...(c.union ? [c.union] : [])]))

const pad = 90, left = 130
const minX = Math.min(...nodes.map((n) => n.x)) - pad - left
const minY = Math.min(...nodes.map((n) => n.y)) - pad - 40
const maxX = Math.max(...nodes.map((n) => n.x + n.width)) + pad
const maxY = Math.max(...nodes.map((n) => n.y + n.height)) + pad + 40
const W = Math.ceil(maxX - minX), H = Math.ceil(maxY - minY)

const svg = []
svg.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${minX} ${minY} ${W} ${H}" width="${W}" height="${H}" font-family="Georgia, serif">`)
svg.push(`<rect x="${minX}" y="${minY}" width="${W}" height="${H}" fill="#FDF8EC"/>`)
const rows = new Map()
for (const n of nodes) if (n._type === 'person' || n._type === 'unknown') { if (!rows.has(n._generation)) rows.set(n._generation, []); rows.get(n._generation).push(n) }
for (const [g, list] of rows) {
  const y = Math.min(...list.map(cyOf))
  svg.push(`<line x1="${minX}" y1="${y}" x2="${maxX}" y2="${y}" stroke="#E9DFCC" stroke-width="1" stroke-dasharray="2 8"/>`)
  svg.push(`<text x="${minX + 14}" y="${y + 5}" font-size="15" fill="#A08C78">rangée ${g}</text>`)
}
for (let x = Math.ceil(minX / SCREEN) * SCREEN; x < maxX; x += SCREEN) svg.push(`<line x1="${x}" y1="${minY}" x2="${x}" y2="${maxY}" stroke="#EADCC4" stroke-width="1"/>`)

const sibs = new Map()
for (const e of result.edges) {
  if (e._renvoi) continue
  const key = `${e.sources[0]}|${e._parentageType || ''}`
  if (!sibs.has(key)) sibs.set(key, { u: e.sources[0], type: e._parentageType, sentier: e._sentier, kids: [] })
  sibs.get(key).kids.push(e.targets[0])
}
for (const { u, type, sentier, kids } of sibs.values()) {
  const s = byId.get(u)
  if (!s) continue
  const sx = cxOf(s), sy = cyOf(s), by = sy + BUS_DY - RAIL_STEP * (s._railLift || 0)
  const d = []
  for (const k of kids) {
    const t = byId.get(k)
    if (!t) continue
    const ex = cxOf(t), ey = cyOf(t) - radius(t), dx = ex - sx
    if (Math.abs(dx) < SIB_STRAIGHT_DX) { const h = ey - by; d.push(`M${sx},${sy} L${sx},${by} C${sx},${by + h * 0.55} ${ex},${ey - h * 0.45} ${ex},${ey}`) }
    else d.push(`M${sx},${sy} L${sx},${by} L${ex},${by} L${ex},${ey}`)
  }
  const bad = flaggedUnions.has(u)
  const dash = type === 'inconnu' || sentier ? ' stroke-dasharray="5 4"' : ''
  svg.push(`<path d="${d.join(' ')}" fill="none" stroke="${bad ? '#D2462F' : '#B98F75'}" stroke-width="${bad ? 2.4 : 1.4}" stroke-opacity="${sentier ? 0.45 : 1}"${dash}/>`)
}
for (const c of couples) {
  const a = byId.get(c.p1Key), b = byId.get(c.p2Key), u = byId.get(c.elkId)
  if (!a || !b || !u) continue
  const [l, r] = cxOf(a) < cxOf(b) ? [a, b] : [b, a]
  svg.push(`<path d="M${cxOf(l) + radius(l)},${cyOf(l)} L${cxOf(u)},${cyOf(u)} L${cxOf(r) - radius(r)},${cyOf(r)}" fill="none" stroke="#B98F75" stroke-width="1.4" stroke-opacity="${c._sentier ? 0.45 : 1}"${c.virtual ? ' stroke-dasharray="4 4"' : ''}/>`)
  svg.push(`<circle cx="${cxOf(u)}" cy="${cyOf(u)}" r="3" fill="#B98F75"/>`)
}
for (const n of nodes) {
  if (n._type === 'union') continue
  const x = cxOf(n), y = cyOf(n), r = radius(n)
  const isFocus = n._data?.id != null && String(n._data.id) === String(focus)
  const op = n._sentier ? 0.4 : 1
  const stroke = flagged.has(n.id) ? '#D2462F' : isFocus ? '#1F5FA8' : '#B98F75'
  svg.push(`<g fill-opacity="${op}" stroke-opacity="${op}"><circle cx="${x}" cy="${y}" r="${r}" fill="#FFFDF8" stroke="${stroke}" stroke-width="${flagged.has(n.id) || isFocus ? 3 : 1.4}"${n._type === 'unknown' ? ' stroke-dasharray="3 3"' : ''}/>`)
  if (n._type === 'unknown') svg.push(`<text x="${x}" y="${y + 5}" font-size="14" text-anchor="middle" fill="#A08C78">?</text>`)
  const p = n._data || {}
  const lines = n._type === 'unknown' ? ['Inconnu'] : [p.firstName || '?', p.lastName || '', [year(p.birthYear ?? p.birthDate), year(p.deathYear ?? p.deathDate)].filter(Boolean).join('–')].filter(Boolean)
  const size = n._compact ? 10 : 12.5
  lines.forEach((t, i) => svg.push(`<text x="${x}" y="${y + r + 16 + i * (size + 2)}" font-size="${size}" text-anchor="middle" fill="${i === 0 ? '#3B2F27' : '#7A6656'}"${i === 0 ? ' font-weight="bold"' : ''}>${esc(t)}</text>`))
  svg.push('</g>')
}
for (const c of cases) {
  const y = c.unions ? c.at.y : c.at.y - 46
  svg.push(`<circle cx="${c.at.x}" cy="${y}" r="13" fill="#D2462F" stroke="#FDF8EC" stroke-width="2"/>`)
  svg.push(`<text x="${c.at.x}" y="${y + 5}" font-size="14" font-weight="bold" text-anchor="middle" fill="#fff" font-family="Arial, sans-serif">${c.n}</text>`)
}
const centreName = focus ? label(`p-${focus}`) : '—'
svg.push(`<text x="${minX + 14}" y="${minY + 28}" font-size="20" fill="#3B2F27">${esc(`${name} · centre ${centreName} · vue ${vue} · ${cases.length} défaut(s)`)}</text>`)
svg.push('</svg>')
const svgText = svg.join('\n')
writeFileSync(`${OUT}voir-${name}.svg`, svgText)

const png = (file, viewBox, width) => {
  const [vx, vy, vw, vh] = viewBox || []
  const text = viewBox ? svgText.replace(/viewBox="[^"]+" width="[^"]+" height="[^"]+"([^>]*)>/, `viewBox="0 0 ${vw} ${vh}" width="${vw}" height="${vh}"$1><g transform="translate(${-vx} ${-vy})">`).replace(/<\/svg>$/, '</g></svg>') : svgText
  writeFileSync(file, new Resvg(text, { fitTo: { mode: 'width', value: width }, font: { loadSystemFonts: true } }).render().asPng())
  return file
}
const files = [png(`${OUT}voir-${name}.png`, null, Math.min(W, 2400))]
if (W > TILE) {
  const count = Math.ceil((W - 200) / (TILE - 200))
  const step = (W - TILE) / Math.max(1, count - 1)
  for (let i = 0; i < count; i++) files.push(png(`${OUT}voir-${name}-${i + 1}.png`, [Math.round(minX + i * step), minY, TILE, H], TILE))
}

const txt = []
txt.push(`${name} · centre ${centreName} · vue ${vue}`)
txt.push(`${nodes.filter((n) => n._type === 'person').length} personnes (${nodes.filter((n) => n._type === 'person' && n._sentier).length} en sentier, estompées) · largeur ${W - pad * 2 - left} px · x des écrans de ${SCREEN} px tracés en fond`)
txt.push('')
txt.push('RANGÉES, de gauche à droite (x du centre ; ═ couple ; ~ sentier ; [c] petit conjoint)')
for (const g of [...rows.keys()].sort((a, b) => a - b)) {
  const list = rows.get(g).sort((a, b) => a.x - b.x)
  const spouse = new Set(couples.map((c) => [c.p1Key, c.p2Key].sort().join('|')))
  const parts = list.map((n, i) => {
    const joined = i > 0 && spouse.has([list[i - 1].id, n.id].sort().join('|'))
    return `${joined ? '═ ' : i ? '· ' : ''}${n._sentier ? '~' : ''}${label(n.id)}${n._compact ? ' [c]' : ''} @${Math.round(cxOf(n))}`
  })
  txt.push(`  ${String(g).padStart(3)} : ${parts.join(' ')}`)
}
txt.push('')
txt.push('FOYERS (parents → enfants, étendue de la ligne de fratrie)')
for (const { u, kids } of sibs.values()) {
  const s = byId.get(u)
  if (!s) continue
  const xs = kids.map((k) => byId.get(k)).filter(Boolean).map(cxOf)
  txt.push(`  ${parentsOf(u)} @${Math.round(cxOf(s))} → ${kids.map(label).join(', ')} · ligne ${Math.round(Math.min(cxOf(s), ...xs))}..${Math.round(Math.max(cxOf(s), ...xs))}`)
}
const renvois = result.edges.filter((e) => e._renvoi)
if (renvois.length) { txt.push(''); txt.push('RENVOIS (filiation en pastille, pas de fil)'); for (const e of renvois) txt.push(`  ${parentsOf(e.sources[0])} → ${label(e.targets[0])}`) }
txt.push('')
txt.push(`DÉFAUTS (${cases.length}), numérotés comme sur l'image`)
for (const c of cases) txt.push(`  ${String(c.n).padStart(2)}. [${c.type}] ${describe(c)} · près de x=${Math.round(c.at.x)}`)
writeFileSync(`${OUT}voir-${name}.txt`, txt.join('\n') + '\n')
console.log(txt.slice(0, 2).join('\n'))
console.log(`${cases.length} défaut(s) · ${files.join(' · ')} · ${OUT}voir-${name}.txt`)
