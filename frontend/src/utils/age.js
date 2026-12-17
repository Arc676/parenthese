import { t } from '../i18n/index.js'
import { isYearOnly } from './dateInput.js'

const partsOf = (value) => {
  if (value === null || value === undefined || value === '') return null
  if (Number.isFinite(value)) return { year: Number(value), md: null }
  const text = String(value).slice(0, 10)
  const m = text.match(/^(\d{4})(?:-(\d{2})-(\d{2}))?/)
  if (!m) return null
  return { year: Number(m[1]), md: m[2] && !isYearOnly(text) ? `${m[2]}-${m[3]}` : null }
}

const today = () => {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

export function ageInYears(birth, end = today()) {
  const from = partsOf(birth)
  const to = partsOf(end)
  if (!from || !to) return null
  const age = to.year - from.year
  return from.md && to.md && to.md < from.md ? age - 1 : age
}

const side = (precision, lower, upper) => {
  if (precision === lower) return 'atLeast'
  if (precision === upper) return 'atMost'
  return precision === 'between' ? 'unknown' : null
}

export function ageBound(birthPrecision, endPrecision) {
  const sides = [side(birthPrecision, 'before', 'after'), side(endPrecision, 'after', 'before')].filter(Boolean)
  if (sides.includes('unknown') || new Set(sides).size > 1) return null
  return sides[0] || 'exact'
}

export function ageText(age, bound, { atDeath = false } = {}) {
  if (age === null || age === undefined || !bound) return null
  if (bound === 'atLeast') return atDeath ? t('au moins {age} ans au décès', { age }) : t('au moins {age} ans', { age })
  if (bound === 'atMost') return atDeath ? t('au plus {age} ans au décès', { age }) : t('au plus {age} ans', { age })
  return atDeath ? t('{age} ans au décès', { age }) : t('{age} ans', { age })
}
