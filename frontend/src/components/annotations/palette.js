import tokens from '../../styles/tokens.js'

export const ANNOT_COLORS = ['terracotta', 'ink', 'red', 'blue', 'green', 'amber', 'violet', 'navy'].map((name) => tokens[`--pz-annot-${name}`])
export const ANNOT_DEFAULT_COLOR = tokens['--pz-annot-terracotta']
export const ANNOT_INK = tokens['--pz-annot-ink']
export const ANNOT_TEXT_SIZE = Number(tokens['--pz-annot-text-size'])
export const ANNOT_STICKER_SIZE = Number(tokens['--pz-annot-sticker-size'])
export const isAnnotColor = (a, b) => a?.toLowerCase() === b?.toLowerCase()
