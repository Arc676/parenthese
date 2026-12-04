#!/usr/bin/env node
import { readFileSync, writeFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const audit = JSON.parse(readFileSync(join(here, '../inventaire/audit.json'), 'utf8'))
const CANVAS = /\/galaxy\/|\/Galaxy\.jsx$|\/useAnnotations\.js$/

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const t = (en, fr) => `<span lang="en">${en}</span><span lang="fr">${fr}</span>`
const px = (v) => (/rem$|em$/.test(v) && !/px$/.test(v) ? parseFloat(v) * 16 : parseFloat(v))
const fmt = (n) => String(+n.toFixed(2)).replace('.', ',')

function nearest(value, steps) {
  let best = steps[0]
  for (const s of steps) if (Math.abs(s - value) < Math.abs(best - value) || (Math.abs(s - value) === Math.abs(best - value) && s > best)) best = s
  return best
}

function occurrences(kind) {
  return audit.occurrences.filter((o) => o.kind === kind)
}

function shell({ file, title, question, body }) {
  return `<!DOCTYPE html>
<html lang="fr" data-lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Parenthèse · ${esc(title)}</title>
<link rel="stylesheet" href="../../frontend/src/assets/fonts/fonts.css">
<style>
:root { --bg:#fbfaf7; --surface:#fff; --ink:#2a2622; --ink2:#4f4841; --muted:#6b645d; --faint:#9a948d; --line:#ebe6df; --soft:#f2eee8;
  --a50:#fcf3ef; --a100:#f8e4db; --a300:#edb6a4; --a500:#d2694a; --a700:#93402a; --ok:#2f6e3a; --okbg:#e6f2e4; --ko:#b3261e; --kobg:#fbeae8;
  --serif:'Newsreader', Georgia, serif; --sans:'DM Sans', system-ui, sans-serif; }
* { box-sizing:border-box; }
html[data-lang="en"] [lang="fr"], html[data-lang="fr"] [lang="en"] { display:none; }
body { margin:0; background:var(--bg); color:var(--ink); font:400 15px/1.5 var(--sans); }
main { max-width:1240px; margin:0 auto; padding:40px 24px 96px; }
header.top { display:flex; justify-content:space-between; gap:24px; align-items:flex-start; flex-wrap:wrap; }
h1 { font:400 38px/1.1 var(--serif); margin:0 0 6px; letter-spacing:-.01em; }
h2 { font:400 26px/1.2 var(--serif); margin:52px 0 6px; }
h3 { font:500 13px/1.3 var(--sans); letter-spacing:.08em; text-transform:uppercase; color:var(--muted); margin:28px 0 10px; }
p { margin:0; }
.lede { color:var(--ink2); max-width:72ch; }
.note { color:var(--muted); font-size:13px; margin-top:6px; max-width:80ch; }
code { font:12px/1.3 ui-monospace, Consolas, monospace; }
small { color:var(--muted); }
.langs button { font:500 13px var(--sans); border:1px solid var(--line); background:var(--surface); color:var(--ink2); padding:6px 12px; border-radius:999px; cursor:pointer; }
html[data-lang="en"] .langs [data-l="en"], html[data-lang="fr"] .langs [data-l="fr"] { background:var(--ink); color:#fff; border-color:var(--ink); }
.reco { margin-top:24px; border:1px solid var(--a300); background:var(--a50); border-radius:14px; padding:16px 18px; display:grid; gap:6px; }
.reco b { font-weight:500; color:var(--a700); }
.cand { border-top:1px solid var(--line); margin-top:48px; padding-top:8px; }
.cand h2 { display:flex; gap:12px; align-items:baseline; flex-wrap:wrap; }
.cand h2 .id { font:500 13px var(--sans); color:#fff; background:var(--ink); border-radius:999px; padding:3px 10px; }
.cand h2 .rec { font:500 12px var(--sans); color:var(--a700); background:var(--a100); border-radius:999px; padding:3px 10px; }
.cols { display:grid; grid-template-columns:repeat(auto-fit, minmax(320px, 1fr)); gap:20px; align-items:start; }
.panel { background:var(--surface); border:1px solid var(--line); border-radius:14px; padding:18px; }
.bars { list-style:none; margin:16px 0 0; padding:0; display:grid; gap:4px; }
.bars li { display:grid; grid-template-columns:minmax(110px, 220px) 1fr 40px; gap:12px; align-items:center; }
.bar { height:8px; background:var(--soft); border-radius:99px; overflow:hidden; }
.bar i { display:block; height:100%; background:var(--a700); border-radius:99px; }
.bars b { text-align:right; font-weight:500; font-size:13px; }
table { border-collapse:collapse; width:100%; font-size:13px; }
th, td { text-align:left; padding:5px 8px; border-bottom:1px solid var(--soft); vertical-align:middle; }
th { font-weight:500; color:var(--muted); }
td.n, th.n { text-align:right; }
.same { color:var(--ok); }
.moved { color:var(--a700); }
a { color:var(--a700); text-underline-offset:3px; }
.retour { color:var(--ink2); }
.pill { display:inline-block; font:500 11px/1 var(--sans); padding:4px 7px; border-radius:999px; }
.pass { background:var(--okbg); color:var(--ok); }
.fail { background:var(--kobg); color:var(--ko); }
.sw { display:inline-block; width:18px; height:18px; border-radius:5px; vertical-align:middle; box-shadow:inset 0 0 0 1px rgba(42,38,34,.12);
  background:repeating-conic-gradient(#e9e5df 0 25%, #fff 0 50%) 0 0/8px 8px; overflow:hidden; flex:none; }
.sw > i { display:block; width:100%; height:100%; }
.seul .hors-seul { display:none !important; }
.seul main { padding-top:20px; }
.seul .cand { border:0; margin-top:0; }
@media (max-width:640px) { main { padding:24px 14px 64px; } h1 { font-size:30px; } .bars li { grid-template-columns:minmax(80px,1fr) 1fr 36px; } }
${body.css || ''}
</style>
</head>
<body>
<main>
<header class="top hors-seul">
  <div>
    <p class="note"><a class="retour" href="index.html">${t('Foundations', 'Fondations')}</a> · ${esc(file)}</p>
    <h1>${title}</h1>
    <p class="lede">${question}</p>
  </div>
  <div class="langs"><button data-l="fr">Français</button> <button data-l="en">English</button></div>
</header>
${body.html}
</main>
<script>
const root = document.documentElement
const q = new URLSearchParams(location.search)
const lang = q.get('lang') || localStorage.getItem('pz-fondations-lang') || (navigator.language.startsWith('fr') ? 'fr' : 'en')
root.dataset.lang = root.lang = lang
document.querySelectorAll('.langs button').forEach((b) => b.addEventListener('click', () => {
  root.dataset.lang = root.lang = b.dataset.l
  localStorage.setItem('pz-fondations-lang', b.dataset.l)
}))
const seul = q.get('seul')
if (seul) {
  document.body.classList.add('seul')
  document.querySelectorAll('[data-cand]').forEach((el) => { if (el.dataset.cand !== seul) el.remove() })
}
</script>
</body>
</html>
`
}

function bars(list, label) {
  const max = Math.max(...list.map((x) => x.count))
  return `<ul class="bars">${list.map((x) => `<li>${label(x)}<span class="bar"><i style="width:${Math.max(2, (x.count / max) * 100)}%"></i></span><b>${x.count}</b></li>`).join('')}</ul>`
}

function mappingTable(list, steps, name, unit = 'px') {
  const rows = list.map((x) => {
    const v = px(x.value)
    const to = nearest(v, steps)
    const d = to - v
    return `<tr><td><code>${esc(x.value)}</code></td><td class="n">${x.count}</td><td>→ <code>${name(to)}</code> <small>${fmt(to)}${unit}</small></td><td class="n ${d === 0 ? 'same' : 'moved'}">${d === 0 ? '=' : (d > 0 ? '+' : '') + fmt(d)}</td></tr>`
  })
  return `<table><thead><tr><th>${t('Today', "Aujourd'hui")}</th><th class="n">${t('uses', 'usages')}</th><th>${t('Becomes', 'Devient')}</th><th class="n">Δ</th></tr></thead><tbody>${rows.join('')}</tbody></table>`
}

function coverage(occ, steps) {
  const inScope = occ.filter((o) => !CANVAS.test(o.file))
  const exact = inScope.filter((o) => steps.includes(px(o.value))).length
  const maxShift = Math.max(...inScope.map((o) => Math.abs(nearest(px(o.value), steps) - px(o.value))))
  return { total: occ.length, replaced: inScope.length, exact, maxShift, canvas: occ.length - inScope.length }
}

const TEXT = [
  { id: 'A', fr: 'Fidèle', en: 'Faithful', steps: [12, 13, 14, 15, 17, 20, 24, 30], names: ['xs', 'sm', 'md', 'base', 'lg', 'xl', '2xl', '3xl'], rec: true,
    why: ["Keeps the sizes the interface is built on (12, 13, 14, 15, 30). Most values move by half a pixel; nobody will see the change, but 26 sizes become 8.", "Garde les tailles sur lesquelles l'interface est bâtie (12, 13, 14, 15, 30). La plupart des valeurs bougent d'un demi-pixel : personne ne verra le changement, mais 26 tailles deviennent 8."] },
  { id: 'B', fr: 'Rapport 1,2', en: 'Ratio 1.2', steps: [12, 13, 15, 18, 22, 26, 32], names: ['xs', 'sm', 'base', 'lg', 'xl', '2xl', '3xl'],
    why: ['A modular scale around the 15 px body text. 14 px disappears: menus and links move to 13 or 15. Clearer hierarchy, visible change.', 'Une échelle modulaire autour du texte courant de 15 px. Le 14 disparaît : menus et liens passent à 13 ou 15. Hiérarchie plus nette, changement visible.'] },
  { id: 'C', fr: 'Franche', en: 'Bold', steps: [12, 14, 16, 20, 26, 34], names: ['xs', 'sm', 'base', 'lg', 'xl', '2xl'],
    why: ['Six steps, 16 px body text as on most of the web. The interface grows by a pixel almost everywhere and titles get bigger.', "Six pas, texte courant à 16 px comme sur la plupart du web. L'interface grossit d'un pixel presque partout, les titres prennent de la place."] },
]

function textSample(size, steps, names) {
  const to = nearest(size, steps)
  return { size: to, name: names[steps.indexOf(to)] }
}

function ficheBlock(map) {
  const s = (v) => map(v)
  return `<div class="fiche">
    <p class="eyebrow" style="font-size:${s(12)}px">${t('Family tree', "L'arbre")} · Famille Exemple</p>
    <div class="fiche-head"><span class="portrait"></span><div>
      <p class="fiche-title" style="font-size:${s(30)}px">Odette <em>Moreau</em></p>
      <p class="meta" style="font-size:${s(13)}px">1931, Saumur · 2018 · 86 ${t('years old at death', 'ans au décès')}</p>
      <span class="tag" style="font-size:${s(12)}px">${t('Teacher', 'Institutrice')}</span>
    </div></div>
    <div class="tabs"><span class="on" style="font-size:${s(13.5)}px">${t('Memories', 'Souvenirs')} · 3</span><span style="font-size:${s(13.5)}px">${t('Life', 'Vie')}</span><span style="font-size:${s(13.5)}px">${t('Details', 'Infos')}</span></div>
    <p class="section" style="font-size:${s(20)}px">${t('Her life', 'Sa vie')}</p>
    <p class="body" style="font-size:${s(15)}px">${t('Born in Saumur in 1931, she taught in the village school for thirty years. Her pupils still remember the garden behind the classroom.', "Née à Saumur en 1931, elle a enseigné trente ans à l'école du village. Ses élèves se souviennent encore du jardin derrière la classe.")}</p>
    <p class="hint" style="font-size:${s(12.5)}px">${t('Added by Camille, 3 days ago', 'Ajouté par Camille, il y a 3 jours')}</p>
    <div class="actions"><span class="btn" style="font-size:${s(15)}px">${t('Add a memory', 'Ajouter un souvenir')}</span><span class="link" style="font-size:${s(14)}px">${t('See the tree', "Voir l'arbre")}</span></div>
  </div>`
}

function boardText() {
  const occ = occurrences('fontSize')
  const list = [...audit.fontSizes].sort((a, b) => px(a.value) - px(b.value))
  const cands = TEXT.map((c) => ({ ...c, cov: coverage(occ, c.steps) }))
  const rec = cands.find((c) => c.rec)
  const css = `
  .fiche { background:var(--surface); border:1px solid var(--line); border-radius:22px; padding:22px; display:grid; gap:10px; }
  .fiche .eyebrow { font-weight:500; letter-spacing:.1em; text-transform:uppercase; color:var(--muted); }
  .fiche-head { display:flex; gap:14px; align-items:center; }
  .portrait { width:64px; height:64px; border-radius:16px; background:linear-gradient(160deg,#a9c6de,#6f9a6b); flex:none; }
  .fiche-title { font-family:var(--serif); line-height:1.1; letter-spacing:-.01em; }
  .fiche-title em { font-weight:300; }
  .meta { color:var(--ink2); }
  .tag { display:inline-block; margin-top:6px; padding:4px 9px; border:1px solid var(--line); border-radius:999px; color:var(--ink2); background:var(--bg); font-weight:500; }
  .tabs { display:flex; gap:4px; padding:4px; background:var(--bg); border:1px solid var(--line); border-radius:999px; }
  .tabs span { flex:1; text-align:center; padding:7px 0; border-radius:999px; color:var(--muted); font-weight:500; }
  .tabs .on { background:var(--surface); color:var(--ink); }
  .section { font-family:var(--serif); }
  .body { color:var(--ink); line-height:1.55; }
  .hint { color:var(--muted); }
  .actions { display:flex; gap:16px; align-items:center; flex-wrap:wrap; }
  .btn { background:var(--ink); color:#fff; border-radius:999px; padding:12px 20px; font-weight:500; }
  .link { color:var(--a700); text-decoration:underline; text-underline-offset:3px; font-weight:500; }
  .steps { display:grid; gap:10px; }
  .step { display:grid; grid-template-columns:86px 1fr; gap:14px; align-items:baseline; border-bottom:1px solid var(--soft); padding-bottom:8px; }
  .step code { color:var(--muted); }
  .step .serif { font-family:var(--serif); }
  .sample-aa { font-family:var(--serif); }
  `
  const steps = (c) => `<div class="steps">${c.steps.map((s, i) => `<div class="step"><div><code>--pz-text-${c.names[i]}</code><br><small>${s} px</small></div>
    <div style="font-size:${s}px;line-height:1.25">${s >= 17 ? `<span class="serif">${t('Odette Moreau, a life', 'Odette Moreau, une vie')}</span><br>` : ''}<span>${t('Born in Saumur, a teacher', 'Née à Saumur, institutrice')}</span></div></div>`).join('')}</div>`
  const html = `
  <section class="reco hors-seul">
    <p><b>${t('Recommendation', 'Recommandation')} : ${rec.id}, ${t(rec.en, rec.fr)}</b> (${rec.steps.join(' · ')} px).</p>
    <p>${t(rec.why[0], rec.why[1])}</p>
    <p>${t(`It replaces <b>${rec.cov.replaced}</b> of the ${rec.cov.total} hard-coded font sizes (${rec.cov.exact} without any change, at most ${fmt(rec.cov.maxShift)} px). The ${rec.cov.canvas} sizes drawn on the tree canvas stay outside the scale.`, `Elle remplace <b>${rec.cov.replaced}</b> des ${rec.cov.total} tailles écrites en dur (${rec.cov.exact} sans aucun changement, ${fmt(rec.cov.maxShift)} px d'écart au plus). Les ${rec.cov.canvas} tailles dessinées sur le canvas de l'arbre restent hors échelle.`)}</p>
  </section>
  <section class="hors-seul">
    <h2>${t('Today: 26 sizes', "Aujourd'hui : 26 tailles")}</h2>
    <p class="note">${t('Every font size written by hand, with how often it is used.', 'Chaque taille de texte écrite à la main, avec son nombre d’usages.')}</p>
    ${bars(list, (x) => `<span style="font-size:${px(x.value)}px;white-space:nowrap" class="sample-aa">Aa <code>${esc(x.value)}</code></span>`)}
  </section>
  ${cands.map((c) => `<section class="cand" data-cand="${c.id}">
    <h2><span class="id">${c.id}</span> ${t(c.en, c.fr)} <small>${c.steps.length} ${t('steps', 'pas')} : ${c.steps.join(' · ')}</small>${c.rec ? `<span class="rec">${t('recommended', 'recommandée')}</span>` : ''}</h2>
    <p class="lede">${t(c.why[0], c.why[1])}</p>
    <p class="note">${t(`Replaces ${c.cov.replaced} of ${c.cov.total} values: ${c.cov.exact} unchanged, at most ${fmt(c.cov.maxShift)} px of change.`, `Remplace ${c.cov.replaced} valeurs sur ${c.cov.total} : ${c.cov.exact} inchangées, ${fmt(c.cov.maxShift)} px d'écart au plus.`)}</p>
    <div class="cols" style="margin-top:18px">
      <div><h3>${t('The scale', "L'échelle")}</h3>${steps(c)}</div>
      <div><h3>${t('A person’s card, with this scale', 'Une fiche, avec cette échelle')}</h3>${ficheBlock((v) => nearest(v, c.steps))}
        <h3 class="hors-seul">${t('Today, for comparison', "Aujourd'hui, pour comparer")}</h3><div class="hors-seul">${ficheBlock((v) => v)}</div></div>
      <div class="hors-seul"><h3>${t('Where each size goes', 'Où va chaque taille')}</h3>${mappingTable(list, c.steps, (to) => `--pz-text-${c.names[c.steps.indexOf(to)]}`)}</div>
    </div>
  </section>`).join('')}`
  return { title: t('Type scale', 'Échelle de texte'), question: t('26 font sizes are written by hand. Which scale replaces them?', '26 tailles de texte sont écrites à la main. Quelle échelle les remplace ?'), body: { css, html }, rec, cands }
}

const SPACE = [
  { id: 'A', fr: 'Base 4', en: 'Base 4', steps: [2, 4, 8, 12, 16, 20, 24, 32, 40, 48, 64], rec: true,
    why: ['Multiples of 4, plus 2 for hairline gaps. The 6, 10 and 14 px of today (264 uses) round up to 8, 12 and 16: a little more air in buttons, fields and lists.', "Des multiples de 4, plus 2 pour les écarts d'un trait. Les 6, 10 et 14 px d'aujourd'hui (264 usages) montent à 8, 12 et 16 : un peu plus d'air dans les boutons, les champs et les listes."] },
  { id: 'B', fr: 'Base 4 et demi-pas', en: 'Base 4 with half steps', steps: [2, 4, 6, 8, 10, 12, 14, 16, 20, 24, 32, 40, 48, 64],
    why: ['Keeps the even values below 16 that the interface uses most. Almost nothing moves, but the scale has 14 steps: it decides little.', "Garde les valeurs paires sous 16 que l'interface utilise le plus. Presque rien ne bouge, mais l'échelle a 14 pas : elle décide peu."] },
  { id: 'C', fr: 'Courte', en: 'Short', steps: [4, 8, 12, 16, 24, 32, 48, 64],
    why: ['Eight steps that double. The most decided, and the most visible: 20 px becomes 24, 2 px gaps become 4.', 'Huit pas qui doublent. La plus tranchée, et la plus visible : 20 px devient 24, les écarts de 2 px passent à 4.'] },
]
const SPACE_ROLES = { pad: 28, title: 8, section: 18, label: 6, fieldY: 11, fieldX: 14, fields: 14, btnX: 22, btns: 10, row: 10, rowPad: 12 }

function windowBlock(sp) {
  const s = (k) => sp(SPACE_ROLES[k])
  return `<div class="win" style="padding:${s('pad')}px;gap:${s('section')}px">
    <div style="display:grid;gap:${s('title')}px"><p class="win-t">${t('Share the tree', "Partager l'arbre")}</p><p class="win-s">${t('Anyone with the link and the password can see the tree.', "Toute personne qui a le lien et le mot de passe voit l'arbre.")}</p></div>
    <div style="display:grid;gap:${s('fields')}px">
      <label style="display:grid;gap:${s('label')}px"><span class="lab">${t('Link', 'Lien')}</span><span class="field" style="padding:${s('fieldY')}px ${s('fieldX')}px">arbre.exemple.fr/arbre/famille-exemple</span></label>
      <label style="display:grid;gap:${s('label')}px"><span class="lab">${t('Password', 'Mot de passe')}</span><span class="field" style="padding:${s('fieldY')}px ${s('fieldX')}px">••••••••</span></label>
    </div>
    <ul class="rows" style="gap:${sp(4)}px">${['Odette Moreau', 'Henri Moreau', 'Camille Martin'].map((n) => `<li style="padding:${sp(8)}px ${s('rowPad')}px;gap:${s('row')}px"><span class="dot"></span>${n}</li>`).join('')}</ul>
    <div class="acts" style="gap:${s('btns')}px"><span class="b2" style="padding:0 ${s('btnX')}px">${t('Close', 'Fermer')}</span><span class="b1" style="padding:0 ${s('btnX')}px">${t('Copy the link', 'Copier le lien')}</span></div>
  </div>`
}

function boardSpacing() {
  const occ = occurrences('spacing').filter((o) => /px$/.test(o.value) && px(o.value) > 0 && px(o.value) <= 64)
  const all = occurrences('spacing')
  const list = audit.spacing.filter((x) => /px$|rem$/.test(x.value) && px(x.value) > 0 && px(x.value) <= 64).sort((a, b) => px(a.value) - px(b.value))
  const outside = all.length - occ.length
  const cands = SPACE.map((c) => ({ ...c, cov: coverage(occ, c.steps) }))
  const rec = cands.find((c) => c.rec)
  const css = `
  .win { background:var(--surface); border:1px solid var(--line); border-radius:22px; display:grid; max-width:440px; }
  .win-t { font:400 26px/1.1 var(--serif); }
  .win-s { color:var(--ink2); font-size:14px; }
  .lab { font:500 13px/1.3 var(--sans); color:var(--ink2); }
  .field { border:1px solid var(--line); border-radius:10px; font-size:15px; color:var(--ink); background:var(--surface); }
  .rows { list-style:none; margin:0; padding:0; display:grid; }
  .rows li { display:flex; align-items:center; border-radius:10px; background:var(--bg); font-size:14px; }
  .dot { width:22px; height:22px; border-radius:50%; background:var(--a100); flex:none; }
  .acts { display:flex; justify-content:flex-end; }
  .acts span { min-height:44px; display:inline-flex; align-items:center; border-radius:999px; font-weight:500; font-size:15px; }
  .b1 { background:var(--ink); color:#fff; } .b2 { background:var(--surface); box-shadow:inset 0 0 0 1px var(--line); }
  .ruler { display:flex; align-items:flex-end; gap:10px; flex-wrap:wrap; margin-top:12px; }
  .ruler div { display:grid; justify-items:center; gap:4px; font-size:12px; color:var(--muted); }
  .ruler i { display:block; background:var(--a300); width:14px; }
  `
  const html = `
  <section class="reco hors-seul">
    <p><b>${t('Recommendation', 'Recommandation')} : ${rec.id}, ${t(rec.en, rec.fr)}</b> (${rec.steps.join(' · ')} px).</p>
    <p>${t(rec.why[0], rec.why[1])}</p>
    <p>${t(`It replaces <b>${rec.cov.replaced}</b> of the ${all.length} hard-coded spacings (${rec.cov.exact} without change, at most ${fmt(rec.cov.maxShift)} px). The ${outside} others (negative offsets, percentages, layout widths over 64 px) are layout, not spacing: they stay outside the scale.`, `Elle remplace <b>${rec.cov.replaced}</b> des ${all.length} espacements écrits en dur (${rec.cov.exact} sans changement, ${fmt(rec.cov.maxShift)} px d'écart au plus). Les ${outside} autres (décalages négatifs, pourcentages, largeurs de mise en page au-delà de 64 px) relèvent de la mise en page : ils restent hors échelle.`)}</p>
  </section>
  <section class="hors-seul">
    <h2>${t('Today: 65 values', "Aujourd'hui : 65 valeurs")}</h2>
    <p class="note">${t('Padding, margin, gap and offsets between 1 and 64 px, with their uses.', 'Marges, gouttières et décalages entre 1 et 64 px, avec leurs usages.')}</p>
    ${bars(list, (x) => `<code>${esc(x.value)}</code>`)}
  </section>
  ${cands.map((c) => `<section class="cand" data-cand="${c.id}">
    <h2><span class="id">${c.id}</span> ${t(c.en, c.fr)} <small>${c.steps.length} ${t('steps', 'pas')}</small>${c.rec ? `<span class="rec">${t('recommended', 'recommandée')}</span>` : ''}</h2>
    <p class="lede">${t(c.why[0], c.why[1])}</p>
    <p class="note">${t(`Replaces ${c.cov.replaced} values: ${c.cov.exact} unchanged, at most ${fmt(c.cov.maxShift)} px of change.`, `Remplace ${c.cov.replaced} valeurs : ${c.cov.exact} inchangées, ${fmt(c.cov.maxShift)} px d'écart au plus.`)}</p>
    <div class="ruler">${c.steps.map((s) => `<div><i style="height:${s}px"></i>${s}</div>`).join('')}</div>
    <div class="cols" style="margin-top:18px">
      <div><h3>${t('A window, with this scale', 'Une fenêtre, avec cette échelle')}</h3>${windowBlock((v) => nearest(v, c.steps))}</div>
      <div class="hors-seul"><h3>${t('Today, for comparison', "Aujourd'hui, pour comparer")}</h3>${windowBlock((v) => v)}</div>
      <div class="hors-seul"><h3>${t('Where each value goes', 'Où va chaque valeur')}</h3>${mappingTable(list, c.steps, (to) => `--pz-space-${to}`)}</div>
    </div>
  </section>`).join('')}`
  return { title: t('Spacing scale', "Échelle d'espacement"), question: t('65 spacing values are written by hand. Which base-4 scale replaces them?', '65 valeurs d’espacement sont écrites à la main. Quelle échelle en base 4 les remplace ?'), body: { css, html }, rec, cands }
}

const RADIUS = [
  { id: 'A', fr: 'Les rayons d’aujourd’hui', en: 'Today’s radii', steps: [4, 10, 14, 22, 26], names: ['xs', 's', 'm', 'l', 'xl'], rec: true,
    why: ['Keeps the three radius tokens the art direction already uses (10, 14, 22), plus 4 for small marks and 26 for sheets. Cards, fields and windows do not move.', "Garde les trois rayons que la DA utilise déjà (10, 14, 22), plus 4 pour les petites marques et 26 pour les feuilles. Cartes, champs et fenêtres ne bougent pas."] },
  { id: 'B', fr: 'Échelle régulière', en: 'Regular scale', steps: [4, 8, 12, 20, 28], names: ['xs', 's', 'm', 'l', 'xl'],
    why: ['A cleaner progression. Fields lose 2 px of roundness, cards 2 px, sheets gain 2 px: a quieter, slightly sharper look.', 'Une progression plus régulière. Les champs perdent 2 px d’arrondi, les cartes 2 px, les feuilles en gagnent 2 : un ensemble un peu plus net.'] },
]

function radiusBlock(r) {
  return `<div class="rb">
    <div class="rb-card" style="border-radius:${r(22)}px">
      <div class="rb-head"><span class="rb-port" style="border-radius:50%"></span><span class="rb-port sq" style="border-radius:24%"></span><div><p class="rb-t">Odette <em>Moreau</em></p><span class="rb-tag">${t('Teacher', 'Institutrice')}</span></div></div>
      <span class="rb-field" style="border-radius:${r(10)}px">${t('Birth name', 'Nom de naissance')}</span>
      <div class="rb-thumbs">${['#a9c6de', '#d8c3a5', '#b9c9a8'].map((c) => `<span style="background:${c};border-radius:${r(8)}px"></span>`).join('')}<span class="rb-check" style="border-radius:${r(4)}px"></span></div>
      <div class="rb-menu" style="border-radius:${r(14)}px"><span style="border-radius:${r(10)}px">${t('Edit', 'Modifier')}</span><span style="border-radius:${r(10)}px">${t('Share', 'Partager')}</span></div>
      <span class="rb-btn">${t('Add a memory', 'Ajouter un souvenir')}</span>
    </div>
    <div class="rb-sheet" style="border-radius:${r(26)}px ${r(26)}px 0 0">${t('A sheet, on a phone', 'Une feuille, au téléphone')}</div>
  </div>`
}

function boardRadius() {
  const occ = occurrences('radius')
  const pxOcc = occ.filter((o) => /px$/.test(o.value) && px(o.value) < 999)
  const pill = occ.filter((o) => px(o.value) >= 999).length
  const round = occ.filter((o) => o.value === '50%').length
  const pct = occ.filter((o) => /%$/.test(o.value) && o.value !== '50%').length
  const list = [...audit.radii].sort((a, b) => px(a.value) - px(b.value) || a.value.localeCompare(b.value))
  const cands = RADIUS.map((c) => ({ ...c, cov: coverage(pxOcc, c.steps) }))
  const rec = cands.find((c) => c.rec)
  const css = `
  .rb { display:grid; gap:18px; max-width:420px; }
  .rb-card { background:var(--surface); border:1px solid var(--line); padding:20px; display:grid; gap:14px; }
  .rb-head { display:flex; gap:10px; align-items:center; }
  .rb-port { width:52px; height:52px; background:linear-gradient(160deg,#a9c6de,#6f9a6b); flex:none; }
  .rb-port.sq { background:linear-gradient(160deg,#e3c4b4,#9a6a5f); }
  .rb-t { font:400 24px/1.1 var(--serif); } .rb-t em { font-weight:300; }
  .rb-tag { display:inline-block; margin-top:6px; border:1px solid var(--line); border-radius:999px; padding:3px 9px; font-size:12px; color:var(--ink2); }
  .rb-field { border:1px solid var(--line); padding:11px 14px; color:var(--muted); font-size:15px; }
  .rb-thumbs { display:flex; gap:8px; align-items:center; } .rb-thumbs span { width:64px; height:48px; }
  .rb-thumbs .rb-check { width:20px; height:20px; background:var(--a700); }
  .rb-menu { border:1px solid var(--line); padding:4px; display:grid; gap:2px; } .rb-menu span { padding:8px 12px; font-size:14px; } .rb-menu span:first-child { background:var(--soft); }
  .rb-btn { justify-self:start; background:var(--ink); color:#fff; border-radius:999px; padding:12px 20px; font-weight:500; }
  .rb-sheet { background:var(--surface); border:1px solid var(--line); border-bottom:0; padding:22px 20px 40px; color:var(--ink2); }
  .rscale { display:flex; gap:14px; flex-wrap:wrap; margin-top:12px; }
  .rscale div { display:grid; justify-items:center; gap:4px; font-size:12px; color:var(--muted); }
  .rscale i { width:56px; height:40px; background:var(--a100); border:1.5px solid var(--a700); }
  `
  const scale = (c) => `<div class="rscale">${c.steps.map((s, i) => `<div><i style="border-radius:${s}px"></i><code>--pz-radius-${c.names[i]}</code>${s} px</div>`).join('')}<div><i style="border-radius:999px"></i><code>--pz-radius-pill</code>999 px</div><div><i style="border-radius:50%;width:40px"></i><code>--pz-radius-round</code>50 %</div></div>`
  const html = `
  <section class="reco hors-seul">
    <p><b>${t('Recommendation', 'Recommandation')} : ${rec.id}, ${t(rec.en, rec.fr)}</b> (${rec.steps.join(' · ')} px, ${t('plus pill and round', 'plus la pilule et le rond')}).</p>
    <p>${t(rec.why[0], rec.why[1])}</p>
    <p>${t(`It replaces <b>${rec.cov.replaced + pill + round}</b> of the ${occ.length} hard-coded radii: ${rec.cov.replaced} pixel values (${rec.cov.exact} unchanged, at most ${fmt(rec.cov.maxShift)} px), ${pill} pills and ${round} circles. The ${pct} other percentages shape the portraits of the tree: they become one portrait token.`, `Elle remplace <b>${rec.cov.replaced + pill + round}</b> des ${occ.length} rayons écrits en dur : ${rec.cov.replaced} valeurs en pixels (${rec.cov.exact} inchangées, ${fmt(rec.cov.maxShift)} px d'écart au plus), ${pill} pilules et ${round} ronds. Les ${pct} autres pourcentages dessinent les portraits de l'arbre : ils deviennent un token de portrait.`)}</p>
  </section>
  <section class="hors-seul">
    <h2>${t('Today: 24 values', "Aujourd'hui : 24 valeurs")}</h2>
    ${bars(list, (x) => `<span style="display:flex;gap:10px;align-items:center"><i style="width:40px;height:28px;background:var(--a100);border:1.5px solid var(--a700);border-radius:${esc(x.value)};flex:none"></i><code>${esc(x.value)}</code></span>`)}
  </section>
  ${cands.map((c) => `<section class="cand" data-cand="${c.id}">
    <h2><span class="id">${c.id}</span> ${t(c.en, c.fr)} <small>${c.steps.join(' · ')} px + ${t('pill, round', 'pilule, rond')}</small>${c.rec ? `<span class="rec">${t('recommended', 'recommandée')}</span>` : ''}</h2>
    <p class="lede">${t(c.why[0], c.why[1])}</p>
    ${scale(c)}
    <div class="cols" style="margin-top:18px">
      <div><h3>${t('Button, field, card, menu, sheet, portrait', 'Bouton, champ, carte, menu, feuille, portrait')}</h3>${radiusBlock((v) => nearest(v, c.steps))}</div>
      <div class="hors-seul"><h3>${t('Today, for comparison', "Aujourd'hui, pour comparer")}</h3>${radiusBlock((v) => v)}</div>
      <div class="hors-seul"><h3>${t('Where each value goes', 'Où va chaque valeur')}</h3>${mappingTable(list.filter((x) => /px$/.test(x.value) && px(x.value) < 999), c.steps, (to) => `--pz-radius-${c.names[c.steps.indexOf(to)]}`)}</div>
    </div>
  </section>`).join('')}`
  return { title: t('Radii', 'Rayons'), question: t('24 radii are written by hand. Which short scale replaces them?', '24 rayons sont écrits à la main. Quelle échelle courte les remplace ?'), body: { css, html }, rec, cands }
}

function rgb(hex) {
  const h = hex.slice(1)
  const v = (i) => parseInt(h.slice(i, i + 2), 16)
  return { r: v(0), g: v(2), b: v(4), a: h.length === 8 ? v(6) / 255 : 1 }
}
function css(hex) {
  const c = rgb(hex)
  return c.a < 1 ? `rgba(${c.r}, ${c.g}, ${c.b}, ${+c.a.toFixed(2)})` : hex
}
function lum(hex, bg = '#fbfaf7') {
  let c = rgb(hex)
  if (c.a < 1) { const b = rgb(bg); c = { r: c.r * c.a + b.r * (1 - c.a), g: c.g * c.a + b.g * (1 - c.a), b: c.b * c.a + b.b * (1 - c.a) } }
  const ch = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }
  return 0.2126 * ch(c.r) + 0.7152 * ch(c.g) + 0.0722 * ch(c.b)
}
function contrast(fg, bg) {
  const a = lum(fg, bg), b = lum(bg)
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
}

const PALETTE = [
  { group: ['Text', 'Texte'], tokens: [
    ['text.default', '--pz-ink', '#2a2622', ['Body text, titles', 'Texte courant, titres']],
    ['text.secondary', '--pz-ink-2', '#4f4841', ['Subtitles, labels', 'Sous-titres, libellés']],
    ['text.muted', '--pz-muted', '#6b645d', ['Hints, details', 'Aides, détails']],
    ['text.faint', '--pz-faint', '#9a948d', ['Decoration only, never text to read', 'Décor seulement, jamais un texte à lire']],
  ] },
  { group: ['Backgrounds', 'Fonds'], tokens: [
    ['background.page', '--pz-bg', '#fbfaf7', ['The paper', 'Le papier']],
    ['background.surface', '--pz-surface', '#ffffff', ['Cards, windows, fields', 'Cartes, fenêtres, champs']],
    ['background.sunken', '--pz-sunken', '#f2eee8', ['Hover, tabs track, inactive areas (new, same value as border.soft)', 'Survol, rail des onglets, zones en retrait (nouveau, même valeur que border.soft)']],
    ['background.glass', '--pz-glass', '#ffffffeb', ['Bars and buttons laid over the tree (new: 33 uses today)', "Barres et boutons posés sur l'arbre (nouveau : 33 usages aujourd'hui)"]],
    ['background.scrim', '--pz-scrim', '#2a262266', ['Behind a window (new)', 'Derrière une fenêtre (nouveau)']],
  ] },
  { group: ['Borders', 'Bordures'], tokens: [
    ['border.default', '--pz-line', '#ebe6df', ['Cards, fields, menus', 'Cartes, champs, menus']],
    ['border.soft', '--pz-line-soft', '#f2eee8', ['Separators inside a surface', 'Séparateurs dans une surface']],
    ['border.strong', '--pz-line-strong', '#d6cec3', ['Field hover, empty portraits (new: 3 uses)', 'Survol des champs, portraits vides (nouveau : 3 usages)']],
  ] },
  { group: ['Accent', 'Accent'], tokens: [
    ['accent.default', '--pz-a700', '#93402a', ['Accent buttons, accent text', "Boutons d'accent, texte d'accent"]],
    ['accent.strong', '--pz-a800', '#7a3421', ['Hover and pressed', 'Survol et appui']],
    ['accent.soft', '--pz-a100', '#f8e4db', ['Soft fill, selected', 'Fond doux, sélection']],
    ['accent.wash', '--pz-a50', '#fcf3ef', ['Lightest wash', 'Le lavis le plus léger']],
    ['accent.line', '--pz-a300', '#edb6a4', ['Accent borders', "Bordures d'accent"]],
    ['link', '--pz-link', '#93402a', ['Links (alias of accent.default)', 'Liens (alias de accent.default)']],
    ['focus', '--pz-focus', '#d2694a', ['Focus ring, 2 px, never text', 'Anneau de focus, 2 px, jamais du texte']],
  ] },
  { group: ['Feedback', 'Retours'], tokens: [
    ['danger.default', '--pz-danger', '#b3261e', ['Errors, destructive actions (absorbs #c0392b)', 'Erreurs, actions destructrices (absorbe #c0392b)']],
    ['danger.background', '--pz-danger-bg', '#fbeae8', ['Behind an error', 'Derrière une erreur']],
    ['success.default', '--pz-success', '#2f6e3a', ['Confirmations', 'Confirmations']],
    ['success.background', '--pz-success-bg', '#e6f2e4', ['Behind a confirmation', 'Derrière une confirmation']],
  ] },
  { group: ['The tree', "L'arbre"], tokens: [
    ['tree.thread', '--pz-tree-thread', '#e3a590', ['Lines between people', 'Fils entre les personnes']],
    ['tree.knot', '--pz-tree-knot', '#d2694a', ['Dot where a couple meets', 'Point où se rejoint un couple']],
    ['tree.portrait-empty', '--pz-tree-empty', '#d6cec3', ['Portrait without a photo', 'Portrait sans photo']],
    ['memory.place', '--pz-place', '#2f6b4e', ['Places on memories and maps', 'Lieux sur les souvenirs et la carte']],
    ['memory.route', '--pz-route', '#37668f', ['Routes and map lines', 'Trajets et tracés de carte']],
    ['tree.birthday', '--pz-birthday', '#b4532f', ['Birthday text', "Texte d'anniversaire"]],
  ] },
]

const PAIRS = [
  ['#2a2622', '#fbfaf7', 'text.default / page'], ['#2a2622', '#ffffff', 'text.default / surface'],
  ['#4f4841', '#fbfaf7', 'text.secondary / page'], ['#4f4841', '#ffffff', 'text.secondary / surface'],
  ['#6b645d', '#fbfaf7', 'text.muted / page'], ['#6b645d', '#ffffff', 'text.muted / surface'], ['#6b645d', '#f2eee8', 'text.muted / sunken'],
  ['#9a948d', '#ffffff', 'text.faint / surface'],
  ['#93402a', '#fbfaf7', 'accent / page'], ['#93402a', '#ffffff', 'link / surface'], ['#7a3421', '#f8e4db', 'accent.strong / accent.soft'],
  ['#ffffff', '#2a2622', 'white / text.default (primary button)'], ['#ffffff', '#93402a', 'white / accent (accent button)'], ['#ffffff', '#b3261e', 'white / danger'],
  ['#b3261e', '#fbeae8', 'danger / danger.background'], ['#2f6e3a', '#e6f2e4', 'success / success.background'],
  ['#2a2622', '#ffffffeb', 'text.default / glass'], ['#2f6b4e', '#ffffff', 'place / surface'], ['#37668f', '#ffffff', 'route / surface'], ['#b4532f', '#fbfaf7', 'birthday / page'],
]
const NON_TEXT = [['#d2694a', '#fbfaf7', 'focus / page'], ['#d2694a', '#ffffff', 'focus / surface'], ['#ebe6df', '#ffffff', 'border / surface'], ['#d6cec3', '#ffffff', 'border.strong / surface']]

const FATE = {
  '#c0392b': ['merge', '--pz-danger'], '#c0392b1a': ['merge', '--pz-danger-bg'], '#c0392b29': ['merge', '--pz-danger-bg'], '#93201a': ['merge', '--pz-a800 (danger hover)'],
  '#000000': ['merge', '--pz-ink'], '#191817': ['merge', '--pz-ink'], '#3d3731': ['token', '--pz-ink-hover'],
  '#ffffffeb': ['token', '--pz-glass'], '#2a262233': ['token', '--pz-scrim / ink 20 %'], '#2a262226': ['token', 'ink 15 %'], '#2a26229e': ['merge', '--pz-muted'],
  '#2a26224d': ['token', '--pz-scrim'], '#2a262240': ['token', '--pz-scrim'], '#2a26228c': ['merge', '--pz-faint'], '#2a262266': ['token', '--pz-scrim'],
  '#d6cec3': ['token', '--pz-line-strong'], '#e3a590': ['token', '--pz-tree-thread'], '#2f6b4e': ['token', '--pz-place'], '#37668f': ['token', '--pz-route'],
  '#b4532f': ['token', '--pz-birthday'], '#48735a21': ['token', '--pz-place 13 %'], '#38679121': ['token', '--pz-route 13 %'],
  '#27ae60': ['keep', 'annotation'], '#2980b9': ['keep', 'annotation'], '#8e44ad': ['keep', 'annotation'], '#f39c12': ['keep', 'annotation'], '#2c3e50': ['keep', 'annotation'],
  '#4285f4': ['keep', 'brand'], '#ea4335': ['keep', 'brand'], '#fbbc05': ['keep', 'brand'],
  '#9ca3af': ['merge', '--pz-faint'], '#bab6b2': ['merge', '--pz-line-strong'], '#862f2f': ['merge', '--pz-a800'], '#9a6a5f': ['merge', '--pz-muted'], '#f1c9c4': ['merge', '--pz-a200'],
}

function fateOf(g) {
  if (FATE[g.lead]) return FATE[g.lead]
  if (g.token?.match) return ['merge', g.token.name]
  return ['gone', g.token?.name || '']
}

function boardPalette() {
  const groups = audit.colorGroups.map((g) => ({ ...g, fate: fateOf(g) }))
  const tally = (k) => groups.filter((g) => g.fate[0] === k).reduce((n, g) => n + g.count, 0)
  const counts = { merge: tally('merge'), token: tally('token'), gone: tally('gone'), keep: tally('keep') }
  const LABEL = { merge: ['merges into', 'fusionne dans'], token: ['becomes a token', 'devient un token'], gone: ['disappears, nearest', 'disparaît, au plus proche'], keep: ['kept as is', 'gardée telle quelle'] }
  const sw = (hex, big) => `<span class="sw" style="${big ? 'width:44px;height:44px;border-radius:10px' : ''}"><i style="background:${css(hex)}"></i></span>`
  const aa = (r, large) => `<span class="pill ${r >= (large ? 3 : 4.5) ? 'pass' : 'fail'}">${fmt(+r.toFixed(2))}:1 ${r >= 7 ? 'AAA' : r >= 4.5 ? 'AA' : r >= 3 ? (large ? 'AA' : 'AA large') : '✗'}</span>`
  const css2 = `
  .pal { display:grid; grid-template-columns:repeat(auto-fill, minmax(280px, 1fr)); gap:10px; margin-top:12px; }
  .tok { display:flex; gap:12px; align-items:center; background:var(--surface); border:1px solid var(--line); border-radius:12px; padding:10px; }
  .tok div { display:grid; } .tok small { line-height:1.35; }
  .groups { display:grid; grid-template-columns:repeat(auto-fill, minmax(220px, 1fr)); gap:8px; margin-top:12px; }
  .grp { display:flex; gap:10px; align-items:center; background:var(--surface); border:1px solid var(--line); border-radius:10px; padding:8px; font-size:12px; }
  .grp b { font:400 20px/1 var(--serif); min-width:28px; text-align:right; }
  .grp.gone { opacity:.75; border-style:dashed; }
  .fate { display:block; color:var(--muted); }
  .fate.merge { color:var(--ok); } .fate.token { color:var(--a700); } .fate.gone { color:var(--ko); }
  .pairs td:first-child { width:60px; }
  .demo { display:inline-flex; align-items:center; padding:6px 10px; border-radius:8px; font-size:14px; font-weight:500; }
  .legend { display:flex; gap:18px; flex-wrap:wrap; margin-top:12px; font-size:13px; }
  `
  const html = `
  <section class="reco hors-seul">
    <p><b>${t('Recommendation', 'Recommandation')}</b> : ${t(`the semantic palette below, ${PALETTE.reduce((n, g) => n + g.tokens.length, 0)} tokens in six groups.`, `la palette sémantique ci-dessous, ${PALETTE.reduce((n, g) => n + g.tokens.length, 0)} tokens en six groupes.`)}</p>
    <p>${t(`Of the ${audit.summary.total.color} hard-coded colours, <b>${counts.merge + counts.token}</b> can be replaced: ${counts.merge} merge into an existing token, ${counts.token} into a new one. ${counts.gone} disappear for their nearest token (look at them below). ${counts.keep} stay: the drawing colours offered in annotations and the colours of brand logos.`, `Sur les ${audit.summary.total.color} couleurs écrites en dur, <b>${counts.merge + counts.token}</b> peuvent être remplacées : ${counts.merge} fusionnent dans un token existant, ${counts.token} dans un nouveau. ${counts.gone} disparaissent au profit du token le plus proche (à regarder ci-dessous). ${counts.keep} restent : les couleurs de dessin proposées dans les annotations et celles des logos de marques.`)}</p>
    <p>${t('Two changes of role: <code>text.faint</code> fails contrast for reading, it stays for decoration only; links get their own name (<code>link</code>), same colour as the accent.', 'Deux changements de rôle : <code>text.faint</code> échoue au contraste de lecture, il reste pour le décor seulement ; le lien a son propre nom (<code>link</code>), de la couleur de l’accent.')}</p>
  </section>
  <section data-cand="A">
    <h2>${t('The proposed palette', 'La palette proposée')}</h2>
    ${PALETTE.map((g) => `<h3>${t(g.group[0], g.group[1])}</h3><div class="pal">${g.tokens.map(([path, name, hex, role]) => `<div class="tok">${sw(hex, true)}<div><code>${name}</code><small>${path} · ${hex}</small><small>${t(role[0], role[1])}</small></div></div>`).join('')}</div>`).join('')}
    <h2>${t('Contrast, measured', 'Le contraste, mesuré')}</h2>
    <p class="note">${t('WCAG 2.2: 4.5:1 for text (AA), 3:1 for large text and for borders and focus rings.', 'WCAG 2.2 : 4,5:1 pour le texte (AA), 3:1 pour le grand texte, les bordures et les anneaux de focus.')}</p>
    <div class="cols" style="margin-top:12px">
      <table class="pairs"><thead><tr><th></th><th>${t('Text on background', 'Texte sur fond')}</th><th class="n">${t('Ratio', 'Rapport')}</th></tr></thead><tbody>
      ${PAIRS.map(([fg, bg, label]) => `<tr><td><span class="demo" style="color:${css(fg)};background:${css(bg)};box-shadow:inset 0 0 0 1px var(--line)">Aa</span></td><td>${label}</td><td class="n">${aa(contrast(fg, bg))}</td></tr>`).join('')}
      </tbody></table>
      <table class="pairs"><thead><tr><th></th><th>${t('Non-text (3:1 needed)', 'Hors texte (3:1 demandé)')}</th><th class="n">${t('Ratio', 'Rapport')}</th></tr></thead><tbody>
      ${NON_TEXT.map(([fg, bg, label]) => `<tr><td><span class="demo" style="background:${css(bg)};box-shadow:inset 0 0 0 2px ${css(fg)}">&nbsp;&nbsp;&nbsp;</span></td><td>${label}</td><td class="n">${aa(contrast(fg, bg), true)}</td></tr>`).join('')}
      </tbody></table>
    </div>
    <p class="note">${t('Borders at 1.2:1 are below 3:1 on purpose: they separate surfaces that already differ, they are not the only way to see a field. A field must keep its label and its own background; border.strong is there where the border carries meaning alone.', "Les bordures à 1,2:1 sont sous 3:1 à dessein : elles séparent des surfaces qui diffèrent déjà, ce n'est jamais le seul moyen de voir un champ. Un champ garde son libellé et son fond ; border.strong sert là où la bordure porte seule le sens.")}</p>
  </section>
  <section class="hors-seul">
    <h2>${t('Today: 81 groups, and where each one goes', "Aujourd'hui : 81 groupes, et où va chacun")}</h2>
    <div class="legend">${Object.entries(LABEL).map(([k, l]) => `<span class="fate ${k}">● ${t(l[0], l[1])} : ${counts[k]} ${t('uses', 'usages')}</span>`).join('')}</div>
    <div class="groups">${groups.map((g) => `<div class="grp ${g.fate[0]}">${sw(g.lead, true)}<div><code>${g.lead}</code> <small>${g.members.length > 1 ? `+${g.members.length - 1}` : ''}</small><span class="fate ${g.fate[0]}">${t(LABEL[g.fate[0]][0], LABEL[g.fate[0]][1])} <code>${esc(g.fate[1])}</code></span></div><b>${g.count}</b></div>`).join('')}</div>
  </section>`
  return { title: t('Colour palette', 'Palette'), question: t('157 colours, 81 groups. Which palette replaces them, and is it readable?', '157 couleurs, 81 groupes. Quelle palette les remplace, et se lit-elle bien ?'), body: { css: css2, html }, counts }
}

function boardShadows() {
  const list = audit.shadows
  const isRing = (v) => v.split(/,(?![^(]*\))/).every((l) => /^\s*(inset\s+)?0 0 0 [\d.]+px/.test(l) || /^\s*var\(/.test(l))
  const rings = list.filter((x) => isRing(x.value))
  const drops = list.filter((x) => !isRing(x.value))
  const nRings = rings.reduce((n, x) => n + x.count, 0)
  const nDrops = drops.reduce((n, x) => n + x.count, 0)
  const scene = (mode) => {
    const card = mode === 'now' ? 'box-shadow:0 1px 2px rgba(42,38,34,.05), 0 8px 24px rgba(42,38,34,.07)' : mode === 'soft' ? 'box-shadow:none' : 'box-shadow:none'
    const win = mode === 'now' ? 'box-shadow:0 30px 80px rgba(42,38,34,.22), 0 2px 6px rgba(42,38,34,.06)' : mode === 'soft' ? 'box-shadow:0 12px 32px rgba(42,38,34,.10)' : 'box-shadow:none'
    const scrim = mode === 'flat' ? 'rgba(42,38,34,.40)' : 'rgba(42,38,34,.28)'
    return `<div class="scene">
      <div class="sc-card" style="${card}"><p class="sc-t">Odette <em>Moreau</em></p><small>1931 · 2018</small></div>
      <div class="sc-menu" style="${mode === 'now' ? win : mode === 'soft' ? 'box-shadow:0 6px 18px rgba(42,38,34,.08)' : 'box-shadow:none'}"><span>${t('Edit', 'Modifier')}</span><span>${t('Share', 'Partager')}</span><span>${t('Settings', 'Paramètres')}</span></div>
      <div class="sc-over" style="background:${scrim}"><div class="sc-win" style="${win}"><p class="sc-t">${t('Share the tree', "Partager l'arbre")}</p><span class="sc-field">arbre.exemple.fr/arbre/…</span><span class="sc-btn">${t('Copy the link', 'Copier le lien')}</span></div></div>
    </div>`
  }
  const css2 = `
  .scene { position:relative; height:330px; background:var(--bg); border:1px solid var(--line); border-radius:14px; overflow:hidden; padding:20px; }
  .sc-card { width:200px; background:var(--surface); border:1px solid var(--line); border-radius:22px; padding:16px; }
  .sc-t { font:400 21px/1.1 var(--serif); } .sc-t em { font-weight:300; }
  .sc-menu { position:absolute; left:20px; top:120px; width:180px; background:var(--surface); border:1px solid var(--line); border-radius:14px; padding:4px; display:grid; }
  .sc-menu span { padding:8px 12px; font-size:14px; border-radius:10px; } .sc-menu span:first-child { background:var(--soft); }
  .sc-over { position:absolute; inset:0 0 0 45%; display:grid; place-items:center; }
  .sc-win { width:86%; background:var(--surface); border:1px solid var(--line); border-radius:22px; padding:20px; display:grid; gap:12px; }
  .sc-field { border:1px solid var(--line); border-radius:10px; padding:10px 12px; font-size:14px; color:var(--muted); }
  .sc-btn { justify-self:end; background:var(--ink); color:#fff; border-radius:999px; padding:10px 18px; font-weight:500; font-size:14px; }
  .shots { display:grid; grid-template-columns:repeat(auto-fill, minmax(190px, 1fr)); gap:22px 14px; margin-top:16px; }
  .shots figure { margin:0; } .shots .cadre { position:relative; overflow:hidden; isolation:isolate; padding:14px; border-radius:14px; background:var(--bg); } .shots .cadre div { height:56px; background:var(--surface); border-radius:12px; }
  .shots figcaption { margin-top:8px; font-size:12px; color:var(--muted); word-break:break-word; }
  `
  const CANDS = [
    { id: 'A', fr: 'Sans ombre', en: 'No shadow', mode: 'flat', rec: true, why: ['Cards and menus keep their 1 px border and sit on a white surface over the paper. A window is separated by a darker veil (ink 40 %), not by a shadow. Focus and selection rings stay: they are outlines, not shadows.', "Cartes et menus gardent leur filet d'un pixel et leur surface blanche sur le papier. Une fenêtre se détache par un voile plus sombre (encre à 40 %), pas par une ombre. Les anneaux de focus et de sélection restent : ce sont des contours, pas des ombres."] },
    { id: 'B', fr: 'Une ombre, pour ce qui flotte', en: 'One shadow, for what floats', mode: 'soft', why: ['Cards lose their shadow. Menus and windows, which float above the page, keep one soft shadow, much lighter than today.', 'Les cartes perdent leur ombre. Menus et fenêtres, qui flottent au-dessus de la page, gardent une ombre douce, bien plus légère qu’aujourd’hui.'] },
    { id: 'C', fr: "Aujourd'hui", en: 'Today', mode: 'now', why: ['The two shadow tokens as they are: cards raised, windows with a deep shadow.', "Les deux tokens d'ombre tels quels : cartes surélevées, fenêtres avec une ombre profonde."] },
  ]
  const html = `
  <section class="reco hors-seul">
    <p><b>${t('Recommendation', 'Recommandation')} : A, ${t('no shadow', 'sans ombre')}</b>.</p>
    <p>${t(CANDS[0].why[0], CANDS[0].why[1])}</p>
    <p>${t(`Of the ${audit.summary.total.shadow} hard-coded shadows, <b>${nRings}</b> are rings (focus, selection, borders drawn as shadows): they become two tokens, <code>--pz-ring-focus</code> and <code>--pz-ring-selected</code>. The <b>${nDrops}</b> drop shadows go away, as do <code>--pz-shadow</code> and <code>--pz-shadow-lg</code>.`, `Sur les ${audit.summary.total.shadow} ombres écrites en dur, <b>${nRings}</b> sont des anneaux (focus, sélection, bordures tracées en ombre) : ils deviennent deux tokens, <code>--pz-ring-focus</code> et <code>--pz-ring-selected</code>. Les <b>${nDrops}</b> ombres portées disparaissent, avec <code>--pz-shadow</code> et <code>--pz-shadow-lg</code>.`)}</p>
  </section>
  ${CANDS.map((c) => `<section class="cand" data-cand="${c.id}">
    <h2><span class="id">${c.id}</span> ${t(c.en, c.fr)}${c.rec ? `<span class="rec">${t('recommended', 'recommandée')}</span>` : ''}</h2>
    <p class="lede">${t(c.why[0], c.why[1])}</p>
    <div style="margin-top:16px">${scene(c.mode)}</div>
  </section>`).join('')}
  <section class="hors-seul">
    <h2>${t(`Today: ${list.length} shadows, ${audit.summary.total.shadow} uses`, `Aujourd'hui : ${list.length} ombres, ${audit.summary.total.shadow} usages`)}</h2>
    <h3>${t(`Drop shadows (${nDrops} uses)`, `Ombres portées (${nDrops} usages)`)}</h3>
    <div class="shots">${drops.map((x) => `<figure><div class="cadre"><div style="box-shadow:${esc(x.value)}"></div></div><figcaption><b>${x.count}×</b> <code>${esc(x.value)}</code></figcaption></figure>`).join('')}</div>
    <h3>${t(`Rings and outlines (${nRings} uses)`, `Anneaux et contours (${nRings} usages)`)}</h3>
    <div class="shots">${rings.map((x) => `<figure><div class="cadre"><div style="box-shadow:${esc(x.value)}"></div></div><figcaption><b>${x.count}×</b> <code>${esc(x.value)}</code></figcaption></figure>`).join('')}</div>
  </section>`
  return { title: t('Shadows', 'Ombres'), question: t('The art direction is quiet, and drop shadows are not part of it. What replaces them?', 'La DA est discrète, et les ombres portées n’en font pas partie. Qu’est-ce qui les remplace ?'), body: { css: css2, html }, nRings, nDrops }
}

const boards = [
  ['texte.html', boardText()],
  ['espacement.html', boardSpacing()],
  ['rayons.html', boardRadius()],
  ['palette.html', boardPalette()],
  ['ombres.html', boardShadows()],
]
for (const [file, b] of boards) writeFileSync(join(here, file), shell({ file, ...b }))

const index = shell({
  file: 'index.html',
  title: t('Foundations: the decisions', 'Fondations : les décisions'),
  question: t('Five boards, one decision each. Each shows today’s values, the candidates on real interface, and a recommendation.', 'Cinq planches, une décision chacune. Chacune montre les valeurs d’aujourd’hui, les candidates sur de la vraie interface, et une recommandation.'),
  body: { html: `<ol style="display:grid;gap:10px;margin-top:24px;font-size:17px">${boards.map(([file, b]) => `<li><a href="${file}">${b.title}</a></li>`).join('')}</ol>` },
})
writeFileSync(join(here, 'index.html'), index)
console.log(boards.map(([f]) => `design-system/fondations/${f}`).join('\n'))
