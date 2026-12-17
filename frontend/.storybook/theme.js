import { create } from 'storybook/theming'
import { hexOf } from '../src/ui/foundations/tokens.js'

const paper = hexOf('color.background.page')
const surface = hexOf('color.background.surface')
const ink = hexOf('color.text.default')
const muted = hexOf('color.text.muted')
const line = hexOf('color.border.default')
const strong = hexOf('color.border.strong')
const accent = hexOf('color.accent.700')
const wash = hexOf('color.accent.50')

const sans = '"DM Sans", system-ui, sans-serif'

export const parenthese = (extra = {}) => create({
  base: 'light',
  colorPrimary: accent,
  colorSecondary: accent,
  appBg: paper,
  appContentBg: paper,
  appPreviewBg: paper,
  appHoverBg: wash,
  appBorderColor: line,
  appBorderRadius: 10,
  fontBase: sans,
  fontCode: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
  textColor: ink,
  textInverseColor: surface,
  textMutedColor: muted,
  barBg: paper,
  barTextColor: muted,
  barHoverColor: accent,
  barSelectedColor: accent,
  buttonBg: surface,
  buttonBorder: line,
  booleanBg: wash,
  booleanSelectedBg: surface,
  inputBg: surface,
  inputBorder: strong,
  inputTextColor: ink,
  inputBorderRadius: 10,
  ...extra,
})
