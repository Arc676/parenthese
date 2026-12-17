import tokens from '../../styles/tokens.js'

export const token = (name) => tokens[`--pz-${name}`]

export function withAlpha(name, alpha) {
  const hex = token(name)
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}
