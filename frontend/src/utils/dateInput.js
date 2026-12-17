import { dateFormat, dateLocale, t } from '../i18n/index.js'

const pad = (n) => String(n).padStart(2, '0')

export function dateToInputText(value, { order, sep } = dateFormat) {
  const raw = String(value ?? '').trim()
  if (!raw) return ''
  const full = raw.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (full) {
    const [, y, m, d] = full
    if (m === '01' && d === '01') return y
    const parts = { d, m, y }
    return order.split('').map((k) => parts[k]).join(sep)
  }
  const year = raw.match(/^(\d{4})$/)
  return year ? year[1] : raw
}

export function formatDigitsAsDate(text, { order, sep } = dateFormat) {
  const raw = String(text ?? '')
  if (!/^\d{5,8}$/.test(raw)) return raw
  if (order === 'ymd') return [raw.slice(0, 4), raw.slice(4, 6), raw.slice(6)].filter(Boolean).join(sep)
  return `${raw.slice(0, 2)}${sep}${raw.slice(2, 4)}${sep}${raw.slice(4)}`
}

const MONTHS = [
  ['janvier', 'january', 'januar', 'janner', 'gennaio'],
  ['fevrier', 'february', 'februar', 'febbraio'],
  ['mars', 'march', 'marz', 'marzo'],
  ['avril', 'april', 'aprile'],
  ['mai', 'may', 'maggio'],
  ['juin', 'june', 'juni', 'giugno'],
  ['juillet', 'july', 'juli', 'luglio'],
  ['aout', 'august', 'agosto'],
  ['septembre', 'september', 'settembre'],
  ['octobre', 'october', 'oktober', 'ottobre'],
  ['novembre', 'november'],
  ['decembre', 'december', 'dezember', 'dicembre'],
]
const normalize = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

function monthFromWord(word) {
  const w = normalize(word).replace(/\.$/, '')
  if (w.length < 3 || !/^[a-z]+$/.test(w)) return undefined
  const found = new Set(MONTHS.flatMap((names, i) => (names.some((n) => n.startsWith(w)) ? [i + 1] : [])))
  return found.size === 1 ? [...found][0] : undefined
}

function parseWritten(raw) {
  const words = raw.replace(/,/g, ' ').replace(/\b(\d{1,2})(er|st|nd|rd|th)\b/gi, '$1').replace(/^(\d{1,2})\.(?=\s)/, '$1')
    .split(/\s+/).filter(Boolean)
  if (words.length !== 3 || !/^\d{4}$/.test(words[2])) return undefined
  const [a, b, year] = words
  if (/^\d{1,2}$/.test(a) && monthFromWord(b)) return { day: a, month: monthFromWord(b), year }
  if (monthFromWord(a) && /^\d{1,2}$/.test(b)) return { day: b, month: monthFromWord(a), year }
  return undefined
}

function fromChinese(raw) {
  const text = raw.replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFEE0)).replace(/\s+/g, '')
  if (!/[年月日号约左右前后]/.test(text)) return raw
  const about = text.match(/^(?:大约|约|大概)(\d{4})年?$/) || text.match(/^(\d{4})年?(?:左右|前后)$/)
  if (about) return `~${about[1]}`
  const full = text.match(/^(\d{4})年(\d{1,2})月(\d{1,2})[日号]$/)
  if (full) return `${full[1]}-${full[2]}-${full[3]}`
  const month = text.match(/^(\d{4})年(\d{1,2})月$/)
  if (month) return `${month[1]}-${month[2]}`
  const year = text.match(/^(\d{4})年$/)
  return year ? year[1] : raw
}

export function parseDateInput(text, { order } = dateFormat) {
  const raw = fromChinese(String(text ?? '').trim())
  if (!raw) return ''
  if (/^\d{4}$/.test(raw)) return `${raw}-01-01`
  let day
  let month
  let year
  const yearLast = raw.match(/^(\d{1,2})[/.\-\s](\d{1,2})[/.\-\s](\d{4})$/)
  const yearFirst = raw.match(/^(\d{4})[/.\-\s](\d{1,2})[/.\-\s](\d{1,2})$/)
  const written = yearLast || yearFirst ? undefined : parseWritten(raw)
  if (yearLast && order === 'mdy') [, month, day, year] = yearLast
  else if (yearLast) [, day, month, year] = yearLast
  else if (yearFirst) [, year, month, day] = yearFirst
  else if (written) ({ day, month, year } = written)
  else return undefined
  const d = Number(day)
  const m = Number(month)
  const y = Number(year)
  const date = new Date(Date.UTC(y, m - 1, d))
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return undefined
  return `${year}-${pad(m)}-${pad(d)}`
}

export const isYearOnly = (value) => /^\d{4}(-01-01)?$/.test(String(value ?? '').slice(0, 10))

const ABOUT_WORDS = ['vers', 'v', 'env', 'environ', 'about', 'abt', 'around', 'circa', 'ca', 'c', 'um', 'etwa', 'ungefahr', 'gegen', 'verso']
function stripAbout(raw) {
  const tilde = raw.match(/^~\s*(.+)$/)
  if (tilde) return tilde[1]
  const match = raw.match(/^([^\s\d]+)\.?\s+(.+)$/)
  if (match && ABOUT_WORDS.includes(normalize(match[1]).replace(/\.$/, ''))) return match[2].replace(/^(?:nel|il)\s+/i, '')
  return null
}

function parseMonthYear(raw) {
  const words = raw.replace(/,/g, ' ').split(/\s+/).filter(Boolean)
  let month
  let year
  if (words.length === 2 && /^\d{4}$/.test(words[1]) && monthFromWord(words[0])) [month, year] = [monthFromWord(words[0]), words[1]]
  const digits = raw.match(/^(\d{1,2})[/.\-\s](\d{4})$/) || raw.match(/^(\d{4})[/.-](\d{1,2})$/)
  if (!month && digits) [month, year] = /^\d{4}$/.test(digits[1]) ? [Number(digits[2]), digits[1]] : [Number(digits[1]), digits[2]]
  const compact = raw.replace(/[/.\-\s]/g, '')
  if (!month && /^\d{5,6}$/.test(compact) && Number(compact.slice(-4)) >= 1500) [month, year] = [Number(compact.slice(0, -4)), compact.slice(-4)]
  if (!month || month < 1 || month > 12) return undefined
  return `${year}-${pad(month)}-01`
}

const BEFORE_WORDS = ['avant', 'av', 'bef', 'before', 'vor', 'prima', 'ante']
const AFTER_WORDS = ['apres', 'ap', 'aft', 'after', 'nach', 'dopo', 'post']
const BETWEEN_WORDS = ['entre', 'between', 'bet', 'btw', 'zwischen', 'tra', 'fra']
const AND_WORDS = ['et', 'and', 'und', 'e', '&']
const ARTICLES = ['le', 'l', 'the', 'dem', 'den', 'il', 'del', 'nel', 'al']
const word = (w) => normalize(w).replace(/[.']$/, '')
const withoutArticle = (words) => (words.length > 1 && ARTICLES.includes(word(words[0])) ? words.slice(1) : words).join(' ')

function splitQualifier(raw) {
  const compact = raw.replace(/\s+/g, '')
  const zhBetween = compact.match(/^(?:从|在)(.+?)(?:到|至|和|与)(.+?)(?:之间)?$/) || compact.match(/^(.+?)(?:到|至|和|与)(.+?)之间$/)
  if (zhBetween) return { precision: 'between', start: zhBetween[1], end: zhBetween[2] }
  const zhBefore = compact.match(/^(\d.*?)(?:以前|之前|前)$/)
  if (zhBefore) return { precision: 'before', start: zhBefore[1] }
  const zhAfter = compact.match(/^(\d.*?)(?:以后|之后|后)$/)
  if (zhAfter && !zhAfter[1].endsWith('前')) return { precision: 'after', start: zhAfter[1] }
  const symbol = raw.match(/^([<>])\s*(.+)$/)
  if (symbol) return { precision: symbol[1] === '<' ? 'before' : 'after', start: symbol[2] }
  const words = raw.split(/\s+/).filter(Boolean)
  if (words.length < 2) return null
  const head = word(words[0])
  const rest = words.slice(1)
  if (BEFORE_WORDS.includes(head)) return { precision: 'before', start: withoutArticle(rest) }
  if (AFTER_WORDS.includes(head)) return { precision: 'after', start: withoutArticle(rest) }
  if (!BETWEEN_WORDS.includes(head)) return null
  const and = rest.findIndex((w, i) => i > 0 && AND_WORDS.includes(word(w)))
  if (and < 0) return null
  return { precision: 'between', start: withoutArticle(rest.slice(0, and)), end: withoutArticle(rest.slice(and + 1)) }
}

function parseQualified(raw, format) {
  const split = splitQualifier(raw)
  if (!split) return undefined
  const date = parseDateInput(split.start, format)
  if (!date) return undefined
  if (split.precision !== 'between') return { date, precision: split.precision }
  const end = parseDateInput(split.end, format)
  return end && end > date ? { date, precision: 'between', end } : undefined
}

export function parseDateEntry(text, format = dateFormat) {
  const raw = fromChinese(String(text ?? '').trim())
  const exact = parseDateInput(raw, format)
  if (exact !== undefined) return { date: exact, precision: null }
  const month = parseMonthYear(raw)
  if (month) return { date: month, precision: 'month' }
  const qualified = parseQualified(raw, format)
  if (qualified) return qualified
  const about = stripAbout(raw)
  if (about && /^\d{4}$/.test(about.trim())) return { date: `${about.trim()}-01-01`, precision: 'about' }
  return undefined
}

const QUALIFIERS = ['exact', 'about', 'before', 'after', 'between']
export const qualifierOf = (precision) => {
  if (['about', 'estimated', 'calculated'].includes(precision)) return 'about'
  return QUALIFIERS.includes(precision) ? precision : 'exact'
}

const monthText = (value) => {
  const parts = String(value).match(/^(\d{4})-(\d{2})/)
  return new Date(Date.UTC(Number(parts[1]), Number(parts[2]) - 1, 1)).toLocaleDateString(dateLocale, { month: 'long', year: 'numeric', timeZone: 'UTC' })
}

export function dateEntryToText(value, precision, format = dateFormat, end = null) {
  const raw = String(value ?? '').trim()
  if (!/^\d{4}-\d{2}/.test(raw)) return dateToInputText(value, format)
  if (qualifierOf(precision) === 'about') return t('vers {year}', { year: raw.slice(0, 4) })
  if (precision === 'month') return monthText(raw)
  if (precision === 'before') return t('avant {year}', { year: dateToInputText(raw, format) })
  if (precision === 'after') return t('après {year}', { year: dateToInputText(raw, format) })
  if (precision === 'between' && end) return t('entre {year} et {end}', { year: dateToInputText(raw, format), end: dateToInputText(end, format) })
  return dateToInputText(value, format)
}

export function readableDate(value) {
  const raw = String(value ?? '').trim()
  if (!/^\d{4}/.test(raw)) return raw
  if (isYearOnly(raw)) return raw.slice(0, 4)
  return new Date(`${raw.slice(0, 10)}T00:00:00Z`).toLocaleDateString(dateLocale, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
}

export function describeEntry(value, precision, end = null) {
  const raw = String(value ?? '').trim()
  if (!/^\d{4}/.test(raw)) return raw
  const year = raw.slice(0, 4)
  const exactDay = !isYearOnly(raw)
  switch (qualifierOf(precision)) {
    case 'about': return t('vers {year}', { year })
    case 'before': return exactDay ? t('avant le {date}', { date: readableDate(raw) }) : t('avant {year}', { year })
    case 'between':
      if (end && (exactDay || !isYearOnly(end))) return t('entre le {date} et le {end}', { date: readableDate(raw), end: readableDate(end) })
      if (end) return t('entre {year} et {end}', { year, end: String(end).slice(0, 4) })
      return exactDay ? t('après le {date}', { date: readableDate(raw) }) : t('après {year}', { year })
    case 'after': return exactDay ? t('après le {date}', { date: readableDate(raw) }) : t('après {year}', { year })
    default: return precision === 'month' ? monthText(raw) : readableDate(raw)
  }
}

export function qualifiedYear(year, precision, end = null) {
  return qualifiedYearText(year, precision, end).replace(/ (?=\d)/g, ' ')
}

function qualifiedYearText(year, precision, end) {
  if (!year) return ''
  const endYear = end ? String(end).slice(0, 4) : ''
  switch (qualifierOf(precision)) {
    case 'about': return t('v. {year}', { year })
    case 'before': return t('av. {year}', { year })
    case 'after': return t('ap. {year}', { year })
    case 'between': return endYear ? `${year}/${endYear}` : t('ap. {year}', { year })
    default: return String(year)
  }
}

export function lifeSpanLabel(person) {
  const birth = qualifiedYear(person.birthYear, person.birthDatePrecision, person.birthDateEnd)
  const death = qualifiedYear(person.deathYear, person.deathDatePrecision, person.deathDateEnd)
  if (death) return `${birth || '?'}–${death}`
  if (person.isAlive === false) return birth ? `${birth}–?` : ''
  return birth
}

export function datePrecisionsOf(person = {}) {
  const birthDatePrecision = person.birthDate ? person.birthDatePrecision || null : null
  const deathDatePrecision = person.deathDate ? person.deathDatePrecision || null : null
  return {
    birthDatePrecision,
    birthDateEnd: birthDatePrecision === 'between' ? person.birthDateEnd || null : null,
    deathDatePrecision,
    deathDateEnd: deathDatePrecision === 'between' ? person.deathDateEnd || null : null,
  }
}

const isoToday = () => {
  const now = new Date()
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}
const yearOf = (value) => Number(String(value).slice(0, 4))
const isRough = (value, precision) => isYearOnly(value) || Boolean(precision)

export function dateWarnings({ birthDate, deathDate, birthDatePrecision = null, deathDatePrecision = null } = {}, today = isoToday()) {
  const out = { birth: '', death: '' }
  const inFuture = (value, precision) => Boolean(value) && (isRough(value, precision) ? yearOf(value) > yearOf(today) : String(value).slice(0, 10) > today)
  if (inFuture(birthDate, birthDatePrecision)) out.birth = t('Cette date est dans le futur')
  if (inFuture(deathDate, deathDatePrecision)) out.death = t('Cette date est dans le futur')
  else if (birthDate && deathDate) {
    const rough = isRough(birthDate, birthDatePrecision) || isRough(deathDate, deathDatePrecision)
    const before = rough ? yearOf(deathDate) < yearOf(birthDate) : String(deathDate).slice(0, 10) < String(birthDate).slice(0, 10)
    if (before) out.death = t('Le décès est avant la naissance')
  }
  return out
}

export function formatLongDate(value) {
  if (!value) return ''
  const [year, month, day] = String(value).split('-').map(Number)
  if (!month) return String(year)
  const date = new Date(Date.UTC(year, month - 1, day || 1))
  const options = day ? { day: 'numeric', month: 'long', year: 'numeric' } : { month: 'long', year: 'numeric' }
  const text = date.toLocaleDateString(dateLocale, { ...options, timeZone: 'UTC' })
  return dateLocale.startsWith('fr') && day === 1 ? text.replace(/^1 /, '1er ') : text
}

const ABOUT_PRECISIONS = ['about', 'estimated', 'calculated']
const shownPrecision = (precision) => (ABOUT_PRECISIONS.includes(precision) ? 'about' : ['month', 'before', 'after'].includes(precision) ? precision : null)

function wordedPhrase(precision, year) {
  if (precision === 'before') return t('avant {year}', { year })
  if (precision === 'after' || precision === 'between') return t('après {year}', { year })
  if (precision === 'from') return t('depuis {year}', { year })
  if (precision === 'to') return t('jusqu’en {year}', { year })
  return ''
}

export function datePhrase({ date, precision }) {
  const year = String(date).slice(0, 4)
  const worded = wordedPhrase(precision, year)
  if (worded) return worded
  const shown = shownPrecision(precision)
  if (shown === 'about') return t('vers {year}', { year })
  if (shown === 'month') return t('en {date}', { date: formatLongDate(String(date).slice(0, 7)) })
  if (isYearOnly(date)) return t('en {date}', { date: year })
  return t('le {date}', { date: formatLongDate(String(date).slice(0, 10)) })
}

export function sincePhrase({ date, precision }) {
  const year = String(date).slice(0, 4)
  const worded = wordedPhrase(precision, year)
  if (worded) return worded
  const shown = shownPrecision(precision)
  if (shown === 'about') return t('depuis environ {year}', { year })
  if (shown === 'month') return t('depuis {date}', { date: formatLongDate(String(date).slice(0, 7)) })
  if (isYearOnly(date)) return t('depuis {year}', { year })
  return t('depuis le {date}', { date: formatLongDate(String(date).slice(0, 10)) })
}

const SPAN_SEPARATORS = /\s*[–—-]\s*|\s+(?:à|au|a|to|until|bis|al)\s+|\s*[至到]\s*/giu
const SPAN_PREFIX = /^(?:de|du|dal|von|vom|from)\s+/iu

function spanSplits(raw) {
  return [...raw.matchAll(SPAN_SEPARATORS)].map((m) => [raw.slice(0, m.index), raw.slice(m.index + m[0].length)])
}

function endsBefore(start, end) {
  const rough = isRough(start.date, start.precision) || isRough(end.date, end.precision)
  return rough ? yearOf(end.date) < yearOf(start.date) : end.date < start.date
}

export function parseDateSpan(text, { allowMonth = true, format = dateFormat } = {}) {
  const raw = String(text ?? '').trim()
  if (!raw) return { status: 'empty', start: null, end: null }
  const bound = (value) => {
    const entry = parseDateEntry(value, format)
    if (!entry?.date || entry.precision === 'between' || (!allowMonth && entry.precision === 'month')) return undefined
    return entry
  }
  const single = bound(raw)
  if (single) return { status: 'ok', start: single, end: null }
  const unprefixed = raw.replace(SPAN_PREFIX, '')
  const splits = unprefixed === raw ? spanSplits(raw) : spanSplits(unprefixed).filter(([left]) => left.trim())
  for (const [left, right] of splits) {
    const end = bound(right)
    const start = left.trim() ? bound(left) : null
    if (!end || start === undefined) continue
    return { status: start && endsBefore(start, end) ? 'reversed' : 'ok', start, end }
  }
  return { status: 'invalid', start: null, end: null }
}

export function dateSpanToText(start, end, format = dateFormat) {
  const text = (bound) => (bound?.date ? dateEntryToText(bound.date, shownPrecision(bound.precision), format) : '')
  const last = text(end)
  return last ? `${text(start)}–${last}` : text(start)
}

const storedDay = (value) => (/^\d{4}$/.test(String(value)) ? `${value}-01-01` : String(value).slice(0, 10))

function sameBound(typed, stored) {
  if (!typed || !stored?.date) return !typed && !stored?.date
  return typed.date === storedDay(stored.date) && (typed.precision || null) === shownPrecision(stored.precision)
}

export function keepUnchangedBounds(span, start, end) {
  if (span.status !== 'ok' && span.status !== 'empty') return null
  const startKept = sameBound(span.start, start)
  const endKept = sameBound(span.end, end)
  return {
    start: startKept ? (start?.date ? start : null) : span.start,
    end: endKept ? (end?.date ? end : null) : span.end,
    startChanged: !startKept,
    endChanged: !endKept,
  }
}
