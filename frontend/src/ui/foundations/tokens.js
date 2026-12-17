import primitives from '../../../../design-system/tokens/primitives.tokens.json'
import semantic from '../../../../design-system/tokens/semantic.tokens.json'
import components from '../../../../design-system/tokens/components.tokens.json'

const sources = { primitives, semantic, components }

function flatten(tree, path = [], inherited, out = []) {
  for (const [key, node] of Object.entries(tree)) {
    if (key.startsWith('$') || node === null || typeof node !== 'object') continue
    const type = node.$type ?? inherited
    if ('$value' in node) out.push({ path: [...path, key], type, value: node.$value, description: node.$description ?? '', extensions: node.$extensions })
    else flatten(node, [...path, key], type, out)
  }
  return out
}

const all = Object.fromEntries(Object.entries(sources).map(([set, tree]) => [set, flatten(tree)]))
const byPath = new Map([...all.primitives, ...all.semantic, ...all.components].map((t) => [t.path.join('.'), t]))

function resolve(value) {
  if (typeof value === 'string' && value.startsWith('{') && value.endsWith('}')) return resolve(byPath.get(value.slice(1, -1)).value)
  return value
}

const varName = (token) => token.extensions?.['io.parenthese']?.var ?? `--pz-${token.path.join('-')}`

const toCss = (value) => {
  if (value && typeof value === 'object' && 'unit' in value) return `${value.value}${value.unit}`
  if (value && typeof value === 'object' && 'hex' in value) return value.hex
  return String(value)
}

export const tokens = all.semantic.concat(all.components).map((t) => ({ ...t, name: varName(t), resolved: resolve(t.value) }))

export const group = (prefix) => tokens.filter((t) => t.path.join('.').startsWith(prefix))

export const colors = () => group('color.').map((t) => ({ ...t, hex: t.resolved.hex, alpha: t.resolved.alpha ?? 1, alias: /^\{.+\}$/.test(t.value) ? t.value.slice(1, -1) : null }))

export const sizes = (prefix) => group(prefix).map((t) => ({ ...t, css: toCss(t.resolved), alias: /^\{.+\}$/.test(t.value) ? t.value.slice(1, -1) : null }))

function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

export function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

export const hexOf = (path) => resolve(byPath.get(path).value).hex
