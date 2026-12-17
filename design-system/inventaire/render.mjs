const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const t = (en, fr) => `<span lang="en">${en}</span><span lang="fr">${fr}</span>`
const n = (v) => Number(v).toLocaleString('en-US').replace(/,/g, ' ')

function rgba(hex) {
  const h = hex.slice(1)
  const v = (i) => parseInt(h.slice(i, i + 2), 16)
  const a = h.length === 8 ? +(v(6) / 255).toFixed(2) : 1
  return a < 1 ? `rgba(${v(0)}, ${v(2)}, ${v(4)}, ${a})` : hex
}

function swatch(hex, size = '') {
  return `<span class="sw ${size}"><span style="background:${rgba(hex)}"></span></span>`
}

function figure(value, distinct, en, fr) {
  return `<div class="fig"><b>${n(value)}</b><small>${distinct !== null ? `${n(distinct)} ${t('values', 'valeurs')}` : '&nbsp;'}</small><span>${t(en, fr)}</span></div>`
}

function tokenList(tokens) {
  return tokens.map((tk) => `<li>${tk.color ? swatch(tk.color) : '<span class="sw none"></span>'}<code>${esc(tk.name)}</code><small>${esc(tk.value)}</small></li>`).join('')
}

function groupCard(g) {
  const members = g.members.slice(0, 12).map((m) => `<li title="${esc(rgba(m.value))}">${swatch(m.value, 'xs')}<code>${esc(m.value)}</code><small>${m.count}</small></li>`).join('')
  const more = g.members.length > 12 ? `<li class="more">+${g.members.length - 12}</li>` : ''
  const tok = g.token
    ? `<p class="tok ${g.token.match ? 'ok' : ''}">${swatch(g.token.value, 'xs')}<span>${g.token.match ? t('is', 'est') : t('nearest', 'le plus proche')}</span> <code>${esc(g.token.name)}</code> <small>ΔE ${g.token.distance}</small></p>`
    : ''
  return `<article class="grp">
    <div class="lead">${swatch(g.lead, 'lg')}<div><code>${esc(g.lead)}</code><b>${g.count}</b><small>${t(g.count > 1 ? 'uses' : 'use', g.count > 1 ? 'usages' : 'usage')}, ${g.members.length} ${t(g.members.length > 1 ? 'values' : 'value', g.members.length > 1 ? 'valeurs' : 'valeur')}</small></div></div>
    <ul class="members">${members}${more}</ul>
    ${tok}
  </article>`
}

function bars(list, render, max = Math.max(...list.map((x) => x.count))) {
  return list.map((x) => `<li>${render(x)}<span class="bar"><i style="width:${Math.max(2, (x.count / max) * 100)}%"></i></span><b>${x.count}</b><small>${Object.keys(x.files).length} ${t('files', 'fichiers')}</small></li>`).join('')
}

export function renderBoard(r) {
  const s = r.summary
  const opaque = r.colorGroups.filter((g) => g.members.every((m) => m.value.length === 7))
  const translucent = r.colorGroups.filter((g) => !opaque.includes(g))
  const css = `
  :root { --bg:#fbfaf7; --surface:#fff; --ink:#2a2622; --ink2:#4f4841; --muted:#6b645d; --line:#ebe6df; --soft:#f2eee8; --a100:#f8e4db; --a700:#93402a;
    --serif:'Newsreader', Georgia, 'Times New Roman', serif; --sans:'DM Sans', system-ui, -apple-system, sans-serif; }
  * { box-sizing:border-box; }
  html[data-lang="en"] [lang="fr"], html[data-lang="fr"] [lang="en"] { display:none; }
  body { margin:0; background:var(--bg); color:var(--ink); font:400 15px/1.5 var(--sans); }
  main { max-width:1180px; margin:0 auto; padding:48px 24px 96px; }
  header { display:flex; justify-content:space-between; gap:24px; align-items:flex-start; flex-wrap:wrap; }
  h1 { font:400 40px/1.1 var(--serif); margin:0 0 8px; letter-spacing:-.01em; }
  h2 { font:400 26px/1.2 var(--serif); margin:56px 0 6px; }
  .lede, .note { color:var(--ink2); max-width:68ch; margin:0; }
  .note { color:var(--muted); font-size:13px; margin-top:4px; }
  .langs button { font:500 13px var(--sans); border:1px solid var(--line); background:var(--surface); color:var(--ink2); padding:6px 12px; border-radius:999px; cursor:pointer; }
  html[data-lang="en"] .langs [data-l="en"], html[data-lang="fr"] .langs [data-l="fr"] { background:var(--ink); color:#fff; border-color:var(--ink); }
  code { font:12px/1.3 ui-monospace, 'Cascadia Mono', Consolas, monospace; }
  small { color:var(--muted); }
  .figs { display:grid; grid-template-columns:repeat(auto-fit, minmax(150px, 1fr)); gap:12px; margin-top:32px; }
  .fig { background:var(--surface); border:1px solid var(--line); border-radius:14px; padding:16px; display:grid; }
  .fig b { font:400 34px/1 var(--serif); }
  .fig small { margin:4px 0 8px; }
  .fig span { color:var(--ink2); font-size:13px; }
  .sw { display:inline-block; width:18px; height:18px; border-radius:5px; flex:none; overflow:hidden; box-shadow:inset 0 0 0 1px rgba(42,38,34,.12);
    background:repeating-conic-gradient(#e9e5df 0 25%, #fff 0 50%) 0 0/8px 8px; }
  .sw > span { display:block; width:100%; height:100%; }
  .sw.xs { width:14px; height:14px; border-radius:4px; }
  .sw.lg { width:64px; height:64px; border-radius:12px; }
  .sw.none { background:var(--soft); }
  .tokens { list-style:none; padding:0; margin:20px 0 0; display:grid; grid-template-columns:repeat(auto-fill, minmax(260px, 1fr)); gap:6px 20px; }
  .tokens li { display:flex; gap:10px; align-items:center; min-width:0; }
  .tokens code { white-space:nowrap; }
  .tokens small { white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .grid { display:grid; grid-template-columns:repeat(auto-fill, minmax(260px, 1fr)); gap:12px; margin-top:20px; }
  .grp { background:var(--surface); border:1px solid var(--line); border-radius:14px; padding:14px; display:flex; flex-direction:column; gap:10px; }
  .lead { display:flex; gap:14px; align-items:center; }
  .lead > div { display:grid; }
  .lead b { font:400 28px/1.1 var(--serif); }
  .members { list-style:none; margin:0; padding:0; display:flex; flex-wrap:wrap; gap:4px 10px; }
  .members li { display:flex; gap:4px; align-items:center; }
  .members .more { color:var(--muted); font-size:12px; }
  .tok { margin:auto 0 0; padding-top:10px; border-top:1px solid var(--soft); display:flex; gap:6px; align-items:center; flex-wrap:wrap; font-size:13px; color:var(--muted); }
  .tok.ok { color:#2f6e3a; }
  .scale { list-style:none; padding:0; margin:20px 0 0; display:grid; gap:6px; }
  .scale li { display:grid; grid-template-columns:minmax(90px, 200px) 1fr 44px 72px; gap:12px; align-items:center; }
  .bar { height:8px; background:var(--soft); border-radius:99px; overflow:hidden; }
  .bar i { display:block; height:100%; background:var(--a700); border-radius:99px; }
  .scale b { text-align:right; font-weight:500; }
  .sample { white-space:nowrap; overflow:hidden; line-height:1.15; }
  .sample code { color:var(--muted); margin-left:8px; }
  .rad { display:flex; gap:10px; align-items:center; }
  .rad i { width:44px; height:30px; background:var(--a100); border:1.5px solid var(--a700); flex:none; }
  .shadows { display:grid; grid-template-columns:repeat(auto-fill, minmax(200px, 1fr)); gap:24px 16px; margin-top:24px; }
  .shadows figure { margin:0; }
  .shadows div { height:64px; background:var(--surface); border-radius:12px; }
  .shadows figcaption { margin-top:10px; font-size:12px; color:var(--muted); }
  table { border-collapse:collapse; width:100%; margin-top:20px; font-size:13px; }
  th, td { text-align:right; padding:6px 10px; border-bottom:1px solid var(--line); }
  th:first-child, td:first-child { text-align:left; }
  th { font-weight:500; color:var(--muted); }
  .wrap { overflow-x:auto; }
  footer { margin-top:64px; color:var(--muted); font-size:13px; }
  @media (max-width:640px) { main { padding:32px 16px 64px; } h1 { font-size:32px; } .scale li { grid-template-columns:minmax(80px, 1fr) 1fr 36px; } .scale li small { display:none; } }
  `
  return `<!DOCTYPE html>
<html lang="en" data-lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Parenthèse · design system inventory</title>
<style>${css}</style>
</head>
<body>
<main>
<header>
  <div>
    <h1>${t('Design system inventory', 'Inventaire du design system')}</h1>
    <p class="lede">${t(
      'Every colour, font size, radius, spacing and shadow written by hand in the front end, before they move to design tokens. Generated by <code>design-system/audit.mjs</code>.',
      'Chaque couleur, taille de texte, rayon, espacement et ombre écrits à la main dans le front, avant leur passage aux tokens. Généré par <code>design-system/audit.mjs</code>.',
    )}</p>
    <p class="note">${esc(r.date)}${r.commit ? ` · commit ${esc(r.commit)}` : ''} · ${esc(r.scope)}</p>
  </div>
  <div class="langs"><button data-l="en">English</button> <button data-l="fr">Français</button></div>
</header>

<section class="figs">
  ${figure(s.total.color, s.distinct.color, 'hard-coded colours', 'couleurs en dur')}
  ${figure(s.total.fontSize, s.distinct.fontSize, 'font sizes', 'tailles de texte')}
  ${figure(s.total.radius, s.distinct.radius, 'radii', 'rayons')}
  ${figure(s.total.spacing, s.distinct.spacing, 'spacings', 'espacements')}
  ${figure(s.total.shadow, s.distinct.shadow, 'shadows', 'ombres')}
  ${figure(s.tokens, null, `<code>--pz-*</code> tokens, used ${n(s.tokenUses)} times`, `tokens <code>--pz-*</code>, utilisés ${n(s.tokenUses)} fois`)}
</section>
<p class="note">${t(
  `${s.cssFiles} CSS files (${n(s.cssLines)} lines). Colours: ${s.colorsInCss} in CSS (${s.distinctColorsInCss} values), ${s.colorsInJs} in JavaScript (canvas drawing, inline styles, brand logos).`,
  `${s.cssFiles} fichiers CSS (${n(s.cssLines)} lignes). Couleurs : ${s.colorsInCss} en CSS (${s.distinctColorsInCss} valeurs), ${s.colorsInJs} en JavaScript (dessin du canvas, styles en ligne, logos de marques).`,
)}</p>

<h2>${t('The existing tokens', 'Les tokens existants')}</h2>
<p class="lede">${t('Declared once, used everywhere: the art direction already lives here.', 'Déclarés une fois, utilisés partout : la direction artistique vit déjà ici.')}</p>
<ul class="tokens">${tokenList(r.tokens)}</ul>

<h2>${t('Hard-coded colours, grouped', 'Couleurs en dur, regroupées')}</h2>
<p class="lede">${t(
  `${s.colorGroups} groups of colours the eye can barely tell apart (OKLab ΔE under 0.03). ${s.colorsMatchingToken} groups already sit on a token: they can be replaced without any visible change.`,
  `${s.colorGroups} groupes de couleurs que l'œil distingue à peine (ΔE OKLab sous 0,03). ${s.colorsMatchingToken} groupes tombent déjà sur un token : on peut les remplacer sans changement visible.`,
)}</p>
<div class="grid">${opaque.map(groupCard).join('')}</div>

<h2>${t('Translucent colours', 'Couleurs translucides')}</h2>
<p class="lede">${t('Compared as they appear over the page background.', 'Comparées telles qu’elles apparaissent sur le fond de page.')}</p>
<div class="grid">${translucent.map(groupCard).join('')}</div>

<h2>${t('Font sizes', 'Tailles de texte')}</h2>
<ul class="scale">${bars(r.fontSizes, (x) => `<span class="sample" style="font-size:${esc(x.value)}">Aa<code>${esc(x.value)}</code></span>`)}</ul>

<h2>${t('Radii', 'Rayons')}</h2>
<ul class="scale">${bars(r.radii, (x) => `<span class="rad"><i style="border-radius:${esc(x.value)}"></i><code>${esc(x.value)}</code></span>`)}</ul>

<h2>${t('Spacing', 'Espacements')}</h2>
<p class="note">${t('Padding, margin, gap and offsets, each length counted once.', 'Marges intérieures et extérieures, gouttières et décalages, chaque longueur comptée une fois.')}</p>
<ul class="scale">${bars(r.spacing, (x) => `<code>${esc(x.value)}</code>`)}</ul>

<h2>${t('Shadows', 'Ombres')}</h2>
<div class="shadows">${r.shadows.slice(0, 24).map((x) => `<figure><div style="box-shadow:${esc(x.value)}"></div><figcaption><b>${x.count}×</b> <code>${esc(x.value)}</code></figcaption></figure>`).join('')}</div>

<h2>${t('By file', 'Par fichier')}</h2>
<div class="wrap"><table>
<thead><tr><th>${t('File', 'Fichier')}</th><th>${t('Colours', 'Couleurs')}</th><th>${t('Font sizes', 'Tailles')}</th><th>${t('Radii', 'Rayons')}</th><th>${t('Spacing', 'Espacements')}</th><th>${t('Shadows', 'Ombres')}</th><th>Total</th></tr></thead>
<tbody>${r.perFile.slice(0, 30).map((f) => `<tr><td><code>${esc(f.file.replace('frontend/src/', ''))}</code></td><td>${f.color}</td><td>${f.fontSize}</td><td>${f.radius}</td><td>${f.spacing}</td><td>${f.shadow}</td><td><b>${f.total}</b></td></tr>`).join('')}</tbody>
</table></div>

<footer>${t('Every occurrence, with its file and line, is in <code>audit.json</code> next to this page.', 'Chaque occurrence, avec son fichier et sa ligne, est dans <code>audit.json</code> à côté de cette page.')}</footer>
</main>
<script>
const root = document.documentElement
const saved = localStorage.getItem('pz-inventory-lang')
if (saved) root.dataset.lang = saved
else if (navigator.language.startsWith('fr')) root.dataset.lang = 'fr'
root.lang = root.dataset.lang
document.querySelectorAll('.langs button').forEach((b) => b.addEventListener('click', () => {
  root.dataset.lang = root.lang = b.dataset.l
  localStorage.setItem('pz-inventory-lang', b.dataset.l)
}))
</script>
</body>
</html>
`
}
