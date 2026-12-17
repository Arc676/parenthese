#!/usr/bin/env node
import { readFileSync, readdirSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { join, relative, extname, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execSync } from 'node:child_process'
import { renderBoard } from './inventaire/render.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const repo = join(here, '..')
const src = join(repo, 'frontend/src')
const args = new Set(process.argv.slice(2))
const NEAR = 0.03
const SAME = 0.012
const HUE = 20
const GREY = 0.006
const PAGE_BG = '#fbfaf7'

function walk(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) walk(path, out)
    else if (/\.(css|jsx?|tsx?)$/.test(entry.name) && !/\.test\.[jt]sx?$/.test(entry.name)) out.push(path)
  }
  return out
}

function blank(text, re) {
  return text.replace(re, (m) => m.replace(/[^\n]/g, ' '))
}

function stripComments(text, isCss) {
  const block = blank(text, /\/\*[\s\S]*?\*\//g)
  return isCss ? block : blank(block, /(^|[^:'"`\\])\/\/[^\n]*/g)
}

function lineAt(text, index) {
  let line = 1
  for (let i = 0; i < index; i++) if (text.charCodeAt(i) === 10) line++
  return line
}

const COLOR_RE = /#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?)\([^()]*\)/g

function hslToRgb(h, s, l) {
  const k = (n) => (n + h / 30) % 12
  const a = s * Math.min(l, 1 - l)
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))
  return [f(0) * 255, f(8) * 255, f(4) * 255]
}

function parseColor(raw) {
  const s = raw.trim().toLowerCase()
  if (s.startsWith('#')) {
    const h = s.slice(1)
    if (![3, 4, 6, 8].includes(h.length)) return null
    const full = h.length <= 4 ? [...h].map((c) => c + c).join('') : h
    const n = (i) => parseInt(full.slice(i, i + 2), 16)
    return { r: n(0), g: n(2), b: n(4), a: full.length === 8 ? Math.round((n(6) / 255) * 100) / 100 : 1 }
  }
  const m = s.match(/^(rgba?|hsla?)\(([^)]*)\)$/)
  if (!m) return null
  const parts = m[2].split(/[\s,/]+/).filter(Boolean)
  if (parts.length < 3 || parts.some((p) => /var|calc|from/.test(p))) return null
  const alpha = parts[3] === undefined ? 1 : parts[3].endsWith('%') ? parseFloat(parts[3]) / 100 : parseFloat(parts[3])
  let rgb
  if (m[1].startsWith('rgb')) rgb = parts.slice(0, 3).map((p) => (p.endsWith('%') ? parseFloat(p) * 2.55 : parseFloat(p)))
  else rgb = hslToRgb(parseFloat(parts[0]), parseFloat(parts[1]) / 100, parseFloat(parts[2]) / 100)
  if (rgb.some(Number.isNaN) || Number.isNaN(alpha)) return null
  const [r, g, b] = rgb.map((v) => Math.round(Math.max(0, Math.min(255, v))))
  return { r, g, b, a: Math.round(alpha * 100) / 100 }
}

const hex2 = (v) => v.toString(16).padStart(2, '0')
function colorKey({ r, g, b, a }) {
  return `#${hex2(r)}${hex2(g)}${hex2(b)}${a < 1 ? hex2(Math.round(a * 255)) : ''}`
}

function over(c, bg) {
  return { r: c.r * c.a + bg.r * (1 - c.a), g: c.g * c.a + bg.g * (1 - c.a), b: c.b * c.a + bg.b * (1 - c.a), a: 1 }
}

function oklab({ r, g, b }) {
  const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }
  const [R, G, B] = [lin(r), lin(g), lin(b)]
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B)
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B)
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B)
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ]
}

const pageBg = parseColor(PAGE_BG)
function seen(c) {
  return oklab(c.a < 1 ? over(c, pageBg) : c)
}
function deltaE(a, b) {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
}
function hueOf(lab) {
  const chroma = Math.hypot(lab[1], lab[2])
  return chroma < GREY ? null : (Math.atan2(lab[2], lab[1]) * 180) / Math.PI
}
function sameHue(a, b) {
  const [ha, hb] = [hueOf(a), hueOf(b)]
  if (ha === null || hb === null) return ha === hb
  return Math.abs(((ha - hb + 540) % 360) - 180) < HUE
}

const LENGTH_RE = /(-?\d*\.?\d+)(px|rem|em|%)/g
const SPACING_PROPS = /^(padding|margin)(-(top|right|bottom|left|inline|block)(-(start|end))?)?$|^(gap|row-gap|column-gap|inset|top|right|bottom|left)$/
const RADIUS_PROPS = /^border(-(top|bottom)-(left|right))?-radius$/
const SHADOW_PROPS = /^(box-shadow|text-shadow)$/

function lengths(value) {
  return [...value.matchAll(LENGTH_RE)].map((m) => `${+m[1]}${m[2]}`).filter((v) => parseFloat(v) !== 0)
}

function fontSizeOf(prop, value) {
  if (prop === 'font-size') return /^-?\d*\.?\d+(px|rem|em)$/.test(value.trim()) ? value.trim() : null
  if (prop !== 'font') return null
  const m = value.match(/(?:^|\s)(\d*\.?\d+(?:px|rem|em))(?=\s*\/|\s+['"a-zA-Z])/)
  return m ? m[1] : null
}

export function scanCss(text) {
  const found = []
  const decl = /([a-zA-Z-]+)\s*:\s*([^;{}]+)(?=[;}])/g
  for (const m of text.matchAll(decl)) {
    const prop = m[1].toLowerCase()
    const value = m[2]
    const at = m.index
    if (prop.startsWith('--pz-')) continue
    for (const c of value.matchAll(COLOR_RE)) found.push({ kind: 'color', raw: c[0], at: at + m[0].indexOf(c[0]) })
    const size = fontSizeOf(prop, value)
    if (size) found.push({ kind: 'fontSize', raw: size, at })
    if (RADIUS_PROPS.test(prop)) for (const v of lengths(value)) found.push({ kind: 'radius', raw: v, at })
    if (SPACING_PROPS.test(prop) && !/calc\(|env\(/.test(value)) for (const v of lengths(value.replace(/var\([^()]*\)/g, '')).filter((l) => !l.endsWith('%'))) found.push({ kind: 'spacing', raw: v, at })
    if (SHADOW_PROPS.test(prop) && !/^\s*(none|var\([^)]*\))\s*(!important\s*)?$/.test(value)) found.push({ kind: 'shadow', raw: value.trim().replace(/\s+/g, ' '), at })
  }
  return found
}

function scanJs(text) {
  const found = []
  const strings = /(['"`])((?:\\.|(?!\1)[^\\\n])*)\1/g
  for (const s of text.matchAll(strings)) {
    for (const c of s[2].matchAll(COLOR_RE)) {
      if (c[0].startsWith('#') && !/^#[0-9a-fA-F]+$/.test(s[2].slice(c.index).split(/[\s,;)]/)[0])) continue
      found.push({ kind: 'color', raw: c[0], at: s.index + 1 + c.index })
    }
  }
  const inline = /\b(fontSize|borderRadius)\s*:\s*['"]?(\d*\.?\d+)(px|rem|em|%)?['"]?/g
  for (const m of text.matchAll(inline)) {
    const v = `${+m[2]}${m[3] || 'px'}`
    if (parseFloat(v) === 0) continue
    found.push({ kind: m[1] === 'fontSize' ? 'fontSize' : 'radius', raw: v, at: m.index })
  }
  return found
}

function readTokens() {
  const tokens = []
  for (const file of walk(src).filter((f) => f.endsWith('.css'))) {
    const text = stripComments(readFileSync(file, 'utf8'), true)
    for (const m of text.matchAll(/(--pz-[\w-]+)\s*:\s*([^;]+);/g)) {
      if (tokens.some((t) => t.name === m[1])) continue
      const color = parseColor(m[2])
      tokens.push({ name: m[1], value: m[2].trim(), file: relative(repo, file).replaceAll('\\', '/'), color: color ? colorKey(color) : null })
    }
  }
  return tokens
}

function tally(items) {
  const map = new Map()
  for (const it of items) {
    const e = map.get(it.key) || { value: it.key, count: 0, files: {} }
    e.count++
    e.files[it.file] = (e.files[it.file] || 0) + 1
    map.set(it.key, e)
  }
  return [...map.values()].sort((a, b) => b.count - a.count || String(a.value).localeCompare(String(b.value)))
}

function toPx(v) {
  const n = parseFloat(v)
  return v.endsWith('rem') || v.endsWith('em') ? n * 16 : n
}

function groupColors(colors, tokens) {
  const tokenLabs = tokens.filter((t) => t.color).map((t) => ({ ...t, lab: seen(parseColor(t.color)) }))
  const groups = []
  for (const c of colors) {
    const color = parseColor(c.value)
    const lab = seen(color)
    const base = oklab(color)
    const translucent = color.a < 1
    let group = groups.find((g) => g.translucent === translucent && deltaE(g.lab, lab) < NEAR && deltaE(g.base, base) < NEAR * 2)
    if (!group) {
      group = { lead: c.value, translucent, lab, base, count: 0, members: [] }
      groups.push(group)
    }
    group.members.push({ value: c.value, count: c.count, distance: +deltaE(group.lab, lab).toFixed(4) })
    group.count += c.count
  }
  for (const g of groups) {
    const near = tokenLabs.map((t) => ({ name: t.name, value: t.color, distance: deltaE(t.lab, g.lab) })).sort((a, b) => a.distance - b.distance)[0]
    g.token = near ? { name: near.name, value: near.value, distance: +near.distance.toFixed(4), match: near.distance < NEAR } : null
    delete g.lab
    delete g.base
  }
  return groups.sort((a, b) => b.count - a.count)
}

const EXCEPTIONS = join(here, 'exceptions.json')

export function applyExceptions(items, exceptions) {
  const used = new Set()
  const kept = []
  const justified = []
  for (const item of items) {
    const i = exceptions.findIndex((e) => e.file === item.file && e.kind === item.kind && e.value === item.key)
    if (i < 0) kept.push(item)
    else {
      justified.push({ ...item, reason: exceptions[i].reason })
      used.add(i)
    }
  }
  return { kept, justified, unused: exceptions.filter((_, i) => !used.has(i)) }
}

export function audit() {
  const files = walk(src)
  const found = []
  for (const file of files) {
    const rel = relative(repo, file).replaceAll('\\', '/')
    if (/styles\/tokens\.(css|js)$/.test(rel)) continue
    const isCss = extname(file) === '.css'
    const text = stripComments(readFileSync(file, 'utf8'), isCss)
    for (const f of isCss ? scanCss(text) : scanJs(text)) {
      let key = f.raw
      if (f.kind === 'color') {
        const c = parseColor(f.raw)
        if (!c) continue
        key = colorKey(c)
      }
      found.push({ ...f, key, file: rel, line: lineAt(text, f.at) })
    }
  }
  const exceptions = existsSync(EXCEPTIONS) ? JSON.parse(readFileSync(EXCEPTIONS, 'utf8')).exceptions : []
  const { kept: items, justified, unused } = applyExceptions(found, exceptions)
  const perFile = {}
  for (const it of items) {
    perFile[it.file] ??= { color: 0, fontSize: 0, radius: 0, spacing: 0, shadow: 0 }
    perFile[it.file][it.kind]++
  }
  const tokens = readTokens()
  const byKind = (kind) => tally(items.filter((i) => i.kind === kind))
  const colors = byKind('color')
  const sizeSort = (list) => list.sort((a, b) => toPx(a.value) - toPx(b.value))
  const cssFiles = files.filter((f) => f.endsWith('.css') && !f.endsWith('tokens.css'))
  const tokenUses = files.reduce((n, f) => n + (readFileSync(f, 'utf8').match(/var\(--pz-[\w-]+/g) || []).length, 0)
  let commit = null
  try { commit = execSync('git rev-parse --short HEAD', { cwd: repo, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim() } catch { commit = null }
  const kinds = ['color', 'fontSize', 'radius', 'spacing', 'shadow']
  const total = Object.fromEntries(kinds.map((k) => [k, items.filter((i) => i.kind === k).length]))
  const distinct = { color: colors.length, fontSize: byKind('fontSize').length, radius: byKind('radius').length, spacing: byKind('spacing').length, shadow: byKind('shadow').length }
  return {
    date: new Date().toISOString().slice(0, 10),
    commit,
    scope: 'frontend/src (*.css, *.js, *.jsx; tests and the generated tokens.css and tokens.js excluded)',
    summary: {
      files: files.length,
      cssFiles: cssFiles.length,
      cssLines: cssFiles.reduce((n, f) => n + readFileSync(f, 'utf8').split('\n').length, 0),
      tokens: tokens.length,
      tokenUses,
      total,
      distinct,
      colorsInCss: items.filter((i) => i.kind === 'color' && i.file.endsWith('.css')).length,
      colorsInJs: items.filter((i) => i.kind === 'color' && !i.file.endsWith('.css')).length,
      distinctColorsInCss: new Set(items.filter((i) => i.kind === 'color' && i.file.endsWith('.css')).map((i) => i.key)).size,
      colorGroups: 0,
      colorsMatchingToken: 0,
    },
    tokens,
    colorGroups: groupColors(colors, tokens),
    fontSizes: sizeSort(byKind('fontSize')),
    radii: sizeSort(byKind('radius')),
    spacing: sizeSort(byKind('spacing')),
    shadows: byKind('shadow'),
    perFile: Object.entries(perFile).map(([file, n]) => ({ file, ...n, total: kinds.reduce((s, k) => s + n[k], 0) })).sort((a, b) => b.total - a.total),
    occurrences: items.map(({ kind, raw, key, file, line }) => ({ kind, raw, value: key, file, line })),
    exceptions: justified.map(({ kind, raw, key, file, line, reason }) => ({ kind, raw, value: key, file, line, reason })),
    unusedExceptions: unused,
  }
}

function summaryText(r) {
  const s = r.summary
  const lines = [
    `Parenthèse design system audit, ${r.date}${r.commit ? ` (${r.commit})` : ''}`,
    `Scope: ${r.scope}`,
    `Files scanned: ${s.files}, of which ${s.cssFiles} CSS files (${s.cssLines} lines)`,
    `--pz-* tokens: ${s.tokens}, used ${s.tokenUses} times`,
    '',
    'Hard-coded values (occurrences / distinct values):',
    `  colours      ${s.total.color} / ${s.distinct.color}   (CSS ${s.colorsInCss} / ${s.distinctColorsInCss}, JS ${s.colorsInJs})`,
    `  font sizes   ${s.total.fontSize} / ${s.distinct.fontSize}`,
    `  radii        ${s.total.radius} / ${s.distinct.radius}`,
    `  spacing      ${s.total.spacing} / ${s.distinct.spacing}`,
    `  shadows      ${s.total.shadow} / ${s.distinct.shadow}`,
    `Justified exceptions (design-system/exceptions.json), not counted: ${r.exceptions.length}`,
    '',
    `Colour groups (OKLab ΔE < ${NEAR}, translucent colours seen over ${PAGE_BG}): ${s.colorGroups}, of which ${s.colorsMatchingToken} sit on a --pz-* token`,
  ]
  for (const g of r.colorGroups.slice(0, 15)) {
    const tok = g.token ? `${g.token.match ? '=' : '≈'} ${g.token.name} (ΔE ${g.token.distance})` : ''
    lines.push(`  ${g.lead.padEnd(10)} ${String(g.count).padStart(4)} uses, ${g.members.length} values  ${tok}`)
  }
  lines.push('', 'Files with the most hard-coded values:')
  for (const f of r.perFile.slice(0, 10)) lines.push(`  ${String(f.total).padStart(4)}  ${f.file}`)
  return lines.join('\n')
}

const RATCHET = ['color', 'fontSize', 'radius', 'spacing', 'shadow']
const LABEL = { color: 'colours', fontSize: 'font sizes', radius: 'radii', spacing: 'spacing', shadow: 'shadows' }
const LABEL_FR = { color: 'couleurs', fontSize: 'tailles de texte', radius: 'rayons', spacing: 'espacements', shadow: 'ombres' }
const BASELINE = join(here, 'baseline.json')
const BASELINE_CMD = 'npm --prefix design-system run baseline'

function counts(report) {
  const files = {}
  for (const o of report.occurrences) {
    if (!RATCHET.includes(o.kind)) continue
    const f = (files[o.file] ??= {})
    const k = (f[o.kind] ??= {})
    k[o.value] = (k[o.value] || 0) + 1
  }
  const sorted = Object.fromEntries(Object.keys(files).sort().map((file) => [file,
    Object.fromEntries(RATCHET.filter((k) => files[file][k]).map((k) => [k,
      Object.fromEntries(Object.entries(files[file][k]).sort(([a], [b]) => a.localeCompare(b)))]))]))
  const total = Object.fromEntries(RATCHET.map((k) => [k, report.summary.total[k]]))
  return { total, files: sorted }
}

const sum = (values) => Object.values(values || {}).reduce((n, v) => n + v, 0)

function scale(report, re) {
  const steps = new Map()
  for (const t of report.tokens) if (re.test(t.name) && /^[\d.]+(px|rem)$/.test(t.value)) {
    const v = toPx(t.value)
    steps.set(v, [...(steps.get(v) || []), t.name])
  }
  return [...steps].sort((a, b) => a[0] - b[0])
}

function nearest(steps, px) {
  return steps.reduce((best, s) => (Math.abs(s[0] - px) < Math.abs(best[0] - px) || (Math.abs(s[0] - px) === Math.abs(best[0] - px) && s[0] > best[0]) ? s : best))
}

const vars = (names) => names.map((n) => `var(${n})`).join(' or ')

export function hint(report, kind, value) {
  if (kind === 'color') {
    const c = parseColor(value)
    const lab = seen(c)
    const own = oklab(c)
    const tokens = report.tokens.filter((t) => t.color).map((t) => {
      const tc = parseColor(t.color)
      return { name: t.name, d: deltaE(seen(tc), lab), alpha: tc.a, hue: sameHue(oklab(tc), own) }
    }).sort((a, b) => a.d - b.d)
    const same = tokens.find((t) => t.d < SAME && t.hue && Math.abs(t.alpha - c.a) <= 0.05)
    if (same) return `use var(${same.name}), the same colour`
    const near = tokens.find((t) => t.hue)
    if (!near || near.d >= NEAR * 3) return 'no token of this hue yet: propose one (design-system/CONTRIBUTING.md) rather than change the colour'
    return `closest token of the same hue: var(${near.name}) (ΔE ${near.d.toFixed(3)}), check on screen that nothing changes`
  }
  if (kind === 'fontSize') {
    const steps = scale(report, /^--pz-text-/)
    if (!steps.length) return ''
    const [px, names] = nearest(steps, toPx(value))
    const read = steps.find((s) => s[0] >= 14)
    if (px < 14 && read) return `${read[0]}px, ${vars(read[1])}: text people read is 14px or more; ${px}px, ${vars(names)}, only for a small badge nobody needs to read`
    return `${px === toPx(value) ? 'use' : `${px}px,`} ${vars(names)}`
  }
  if (kind === 'radius') {
    if (value === '50%') return 'use var(--pz-radius-round)'
    if (value.endsWith('%')) return 'a portrait: use var(--pz-radius-portrait)'
    if (toPx(value) >= 100) return 'use var(--pz-radius-pill)'
    const steps = scale(report, /^--pz-radius-(sheet|card|control|inner)$/)
    if (!steps.length) return ''
    const [px, names] = nearest(steps, toPx(value))
    return `${px === toPx(value) ? 'use' : 'closest level:'} ${vars(names)}; inside another element, its radius minus the padding (decisions/0005)`
  }
  if (kind === 'spacing') {
    const steps = scale(report, /^--pz-space-\d+$/)
    if (!steps.length) return ''
    const want = toPx(value)
    const [px, names] = nearest(steps, Math.abs(want))
    const sign = want < 0 ? -1 : 1
    const refs = sign < 0 ? names.map((n) => `calc(-1 * var(${n}))`).join(' or ') : vars(names)
    return `${px * sign === want ? 'use' : `${px * sign}px,`} ${refs}`
  }
  const layers = value.split(/,(?![^(]*\))/).map((l) => l.trim())
  if (layers.every((l) => /^(inset\s+)?0(px)?\s+0(px)?\s+0(px)?\s+-?\d*\.?\d+px\s/.test(l))) return 'an outline, not a shadow: keep the box-shadow, with a colour token (a --pz-*-border token or var(--pz-line)), or use var(--pz-ring-focus) / var(--pz-ring-selected)'
  return 'no drop shadows (decisions/0004): a border with var(--pz-line), var(--pz-scrim) behind a window, or var(--pz-ring-focus) / var(--pz-ring-selected)'
}

function replacements(report, filter) {
  const rows = report.occurrences.filter((o) => !filter || o.file.includes(filter))
  if (!rows.length) return console.log('No hard-coded values.')
  let file = ''
  for (const o of rows) {
    if (o.file !== file) console.log(`
${(file = o.file)}`)
    console.log(`  line ${o.line}: ${o.raw}  → ${hint(report, o.kind, o.value)}`)
  }
}

function check(report) {
  if (!existsSync(BASELINE)) {
    console.error(`design-system/baseline.json is missing. Create it with: ${BASELINE_CMD}`)
    return 1
  }
  const base = JSON.parse(readFileSync(BASELINE, 'utf8'))
  const now = counts(report)
  const rises = []
  let lower = 0
  for (const file of new Set([...Object.keys(now.files), ...Object.keys(base.files)])) {
    for (const kind of RATCHET) {
      const was = sum(base.files[file]?.[kind])
      const is = sum(now.files[file]?.[kind])
      if (is > was) rises.push({ file, kind, was, is })
      if (is < was) lower += was - is
    }
  }
  const line = RATCHET.map((k) => `${LABEL[k]} ${now.total[k]}`).join(', ')
  if (report.unusedExceptions.length) {
    console.error(['design-system/exceptions.json lists values that are no longer in the code. Remove them:', ...report.unusedExceptions.map((e) => `  ${e.file}: ${e.kind} ${e.value}`)].join('\n'))
    return 1
  }
  if (!rises.length) {
    console.log(`Hard-coded values: ${line}. None went up.`)
    if (lower) console.log(`${lower} fewer than design-system/baseline.json: lock the progress in with ${BASELINE_CMD}`)
    return 0
  }
  const out = ['Hard-coded values went up. Use a design token, var(--pz-*), instead (design-system/README.md).', '']
  for (const r of rises) {
    out.push(`${r.file}: ${LABEL[r.kind]} ${r.was} → ${r.is}`)
    const was = base.files[r.file]?.[r.kind] || {}
    const is = now.files[r.file]?.[r.kind] || {}
    const added = new Set(Object.keys(is).filter((v) => is[v] > (was[v] || 0)))
    const lines = report.occurrences.filter((o) => o.file === r.file && o.kind === r.kind && (!added.size || added.has(o.value)))
    for (const o of lines) out.push(`  line ${o.line}: ${o.raw}  ${hint(report, o.kind, o.value)}`)
  }
  out.push('', `A file may not gain hard-coded values; it never fails for the ones already there.`)
  out.push(`If a hard-coded value is truly needed, say why in the pull request and run: ${BASELINE_CMD}`)
  console.error(out.join('\n'))
  return 1
}

function counterTable(total, fr) {
  const labels = fr ? LABEL_FR : LABEL
  const head = fr ? '| Catégorie | Valeurs en dur restantes |\n|---|---|' : '| Category | Hard-coded values left |\n|---|---|'
  return `${head}\n${RATCHET.map((k) => `| ${labels[k][0].toUpperCase()}${labels[k].slice(1)} | ${total[k]} |`).join('\n')}`
}

function writeBaseline(report) {
  const c = counts(report)
  writeFileSync(BASELINE, JSON.stringify(c, null, 2) + '\n')
  for (const [file, fr] of [['README.md', false], ['README.fr.md', true]]) {
    const path = join(here, file)
    const text = readFileSync(path, 'utf8')
    const next = text.replace(/(<!-- counter:start -->)[\s\S]*?(<!-- counter:end -->)/, `$1\n${counterTable(c.total, fr)}\n$2`)
    if (next !== text) writeFileSync(path, next)
  }
  console.log(`design-system/baseline.json written: ${RATCHET.map((k) => `${LABEL[k]} ${c.total[k]}`).join(', ')}`)
}

function main() {
  const report = audit()
  report.summary.colorGroups = report.colorGroups.length
  report.summary.colorsMatchingToken = report.colorGroups.filter((g) => g.token?.match).length

  if (args.has('--check')) process.exit(check(report))
  if (args.has('--replacements')) {
    replacements(report, process.argv.slice(2).find((a) => !a.startsWith('--')))
    process.exit(0)
  }
  if (args.has('--baseline')) {
    writeBaseline(report)
    process.exit(0)
  }

  if (args.has('--json')) {
    process.stdout.write(JSON.stringify(report, null, 2) + '\n')
  } else {
    console.log(summaryText(report))
  }

  if (args.has('--write')) {
    const out = join(here, 'inventaire')
    mkdirSync(out, { recursive: true })
    writeFileSync(join(out, 'audit.json'), JSON.stringify(report, null, 2) + '\n')
    writeFileSync(join(out, 'index.html'), renderBoard(report))
    if (!args.has('--json')) console.log(`\nWritten: design-system/inventaire/audit.json, design-system/inventaire/index.html`)
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main()
