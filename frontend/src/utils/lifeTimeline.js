import { t, dateLocale } from '../i18n/index.js'
import { shortNameLabel, treeNameLabel } from './personName.js'
import { formatPlace } from './place.js'
import { ageBound, ageInYears, ageText } from './age.js'
import { datePhrase, describeEntry, qualifiedYear, sincePhrase } from './dateInput.js'

const EVENT_LABELS = {
  baptism: t('Baptême'),
  burial: t('Inhumation'),
  cremation: t('Crémation'),
  residence: t('Résidence'),
  occupation: t('Métier'),
  education: t('Études'),
  graduation: t('Diplôme'),
  degree: t('Diplôme'),
  religion: t('Religion'),
  confirmation: t('Confirmation'),
  first_communion: t('Première communion'),
  bar_mitzvah: t('Bar-mitzvah'),
  bat_mitzvah: t('Bat-mitzvah'),
  ordination: t('Ordination'),
  adoption: t('Adoption'),
  emigration: t('Émigration'),
  immigration: t('Immigration'),
  naturalization: t('Naturalisation'),
  census: t('Recensement'),
  title: t('Titre'),
  property: t('Biens'),
  retirement: t('Retraite'),
  will: t('Testament'),
  probate: t('Succession'),
  military: t('Service militaire'),
  medical: t('Santé'),
  divorce: t('Divorce'),
  divorce_filed: t('Demande de divorce'),
  annulment: t('Annulation du mariage'),
  engagement: t('Fiançailles'),
  marriage_banns: t('Bans du mariage'),
  marriage_contract: t('Contrat de mariage'),
  marriage_license: t('Autorisation de mariage'),
  marriage_settlement: t('Accord de mariage'),
}

export const foldWord = (value) => String(value ?? '').trim().toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')

export function typeOfTitle(text) {
  const folded = foldWord(text)
  if (!folded) return null
  return Object.keys(EVENT_LABELS).find((type) => foldWord(EVENT_LABELS[type]) === folded) || null
}

export const DESCRIBED_TYPES = ['occupation', 'education', 'graduation', 'degree', 'title']

export function eventTitle(event) {
  if (DESCRIBED_TYPES.includes(event.type) && event.description) return event.description
  const base = event.label || (event.type === 'custom' ? '' : EVENT_LABELS[event.type]) || t('Événement')
  return event.description ? `${base}, ${event.description}` : base
}

const yearOf = (value) => {
  const match = String(value ?? '').match(/^(\d{4})/)
  return match ? Number(match[1]) : null
}


function dayMonth(value) {
  const match = String(value ?? '').match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (!match || (match[2] === '01' && match[3] === '01')) return ''
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])))
  return date.toLocaleDateString(dateLocale, { day: 'numeric', month: 'long', timeZone: 'UTC' })
}

export function describeDate(date, end, precision) {
  const year = yearOf(date)
  const endYear = yearOf(end)
  if (!year) return ''
  switch (precision) {
    case 'month': {
      const month = String(date).match(/^\d{4}-(\d{2})/)
      return month ? new Date(Date.UTC(year, Number(month[1]) - 1, 1)).toLocaleDateString(dateLocale, { month: 'long', timeZone: 'UTC' }) : ''
    }
    case 'about':
    case 'estimated':
    case 'calculated':
      return t('vers {year}', { year })
    case 'before':
    case 'after':
    case 'between':
      return describeEntry(date, precision, end)
    case 'from': return endYear ? t('jusqu’en {end}', { end: endYear }) : t('depuis {year}', { year })
    case 'to': return t('jusqu’en {year}', { year })
    default: return dayMonth(date)
  }
}

const ROUGH_PRECISIONS = ['about', 'estimated', 'calculated']

function yearLabel(year, precision) {
  if (ROUGH_PRECISIONS.includes(precision)) return t('vers {year}', { year })
  if (precision === 'before') return t('avant {year}', { year })
  if (precision === 'after') return t('après {year}', { year })
  return String(year)
}

export function unionPeriod({ startYear, endYear, endReason, startDatePrecision = null, endDatePrecision = null } = {}, stillTogether = false) {
  const start = startYear ? yearLabel(startYear, startDatePrecision) : ''
  const end = endYear ? yearLabel(endYear, endDatePrecision) : ''
  if (start && end) return start === end ? start : `${start}–${end}`
  if (end) return end === String(endYear) ? t('jusqu’en {end}', { end: endYear }) : t('fin {end}', { end })
  if (!start) return ''
  if (!stillTogether || endReason) return start
  if (ROUGH_PRECISIONS.includes(startDatePrecision)) return t('depuis environ {year}', { year: startYear })
  return start === String(startYear) ? t('depuis {year}', { year: startYear }) : start
}

export function unionSentence(married, start, end) {
  if (!start) return t('Fin {end}.', { end: datePhrase(end) })
  if (!end) return married ? t('Mariage {when}.', { when: datePhrase(start) }) : t('En couple {since}.', { since: sincePhrase(start) })
  return married
    ? t('Mariage {when}, fin {end}.', { when: datePhrase(start), end: datePhrase(end) })
    : t('En couple {when}, fin {end}.', { when: datePhrase(start), end: datePhrase(end) })
}

const isDeceased = (p) => Boolean(p && (p.isAlive === false || p.deathDate || p.deathYear))

export const bothAlive = (person, partner) => Boolean(partner) && !isDeceased(person) && !isDeceased(partner)

const UNION_END_LABELS = {
  divorce: t('Divorce'),
  separation: t('Séparation'),
}

const ageAt = (birth, end, bound = 'exact') => {
  const age = ageInYears(birth, end || null)
  return age > 0 ? ageText(age, bound) || '' : ''
}
const joinMeta = (...parts) => parts.filter(Boolean).join(' · ')

const linkTo = (p, name = shortNameLabel(p)) => (p?.id != null && name ? { personId: p.id, name } : null)

const parentWord = (p) => {
  if (p.sex === 'male' || p.sex === 'M') return t('Décès de son père {name}', { name: shortNameLabel(p) })
  if (p.sex === 'female' || p.sex === 'F') return t('Décès de sa mère {name}', { name: shortNameLabel(p) })
  return t('Décès de {name}, son parent', { name: shortNameLabel(p) })
}

const siblingWord = (p) => {
  if (p.sex === 'male' || p.sex === 'M') return t('Naissance de son frère {name}', { name: shortNameLabel(p) })
  if (p.sex === 'female' || p.sex === 'F') return t('Naissance de sa sœur {name}', { name: shortNameLabel(p) })
  return t('Naissance de {name}, sa fratrie', { name: shortNameLabel(p) })
}

const milestoneFields = (row, milestone) => ({ mediaIds: row?.mediaIds || [], event: row || null, milestone })

export function buildLifeTimeline(person, family = {}, life = null) {
  const details = life?.person || {}
  const lifeUnions = new Map((life?.unions || []).map((u) => [String(u.id), u]))
  const events = life?.events || []
  const birthYear = yearOf(person.birthDate) ?? person.birthYear ?? null
  const birthDate = person.birthDate || birthYear
  const deathYear = yearOf(person.deathDate) ?? person.deathYear ?? null
  const birthPrecision = details.birthDatePrecision ?? person.birthDatePrecision ?? null
  const deathPrecision = details.deathDatePrecision ?? person.deathDatePrecision ?? null
  const birthBound = ageBound(birthPrecision, null)
  const lastKnownYear = deathPrecision === 'after' ? new Date().getFullYear() : deathPrecision === 'between' ? yearOf(details.deathDateEnd) ?? deathYear : deathYear
  const [firstYear, lastYear] = birthYear && deathYear && deathYear < birthYear
    ? [deathYear, birthYear]
    : [birthYear, lastKnownYear ?? new Date().getFullYear()]
  const within = (year) => year && (!firstYear || year >= firstYear) && year <= lastYear
  const sourcesOf = (type, unionId = null) => events.find((e) => e.type === type && (unionId ? String(e.unionId) === String(unionId) : !e.unionId))
  const out = []

  if (birthYear) {
    const place = formatPlace(person.birthPlace || '')
    const extra = sourcesOf('birth')
    out.push({
      key: 'birth', year: birthYear, yearLabel: qualifiedYear(birthYear, birthPrecision, details.birthDateEnd).replace('/', '/\u200b'), order: 0, kind: 'mile',
      title: place ? t('Naissance à {place}', { place: place.split(',')[0] }) : t('Naissance'),
      meta: describeDate(person.birthDate, details.birthDateEnd, details.birthDatePrecision),
      note: extra?.notes || '', sources: extra?.sources || '',
      ...milestoneFields(extra, { type: 'birth' }),
    })
  }

  const unionEnds = new Map()
  for (const union of family.unions || []) {
    const detail = lifeUnions.get(String(union.id)) || {}
    const year = yearOf(detail.startDate) ?? union.startYear
    const endYear = yearOf(detail.endDate) ?? union.endYear ?? null
    const endReason = detail.endReason ?? union.endReason ?? null
    const partnerName = union.partner ? treeNameLabel(union.partner) : t('Conjoint inconnu')
    const place = formatPlace(detail.startPlace || '')
    const extra = sourcesOf('marriage', union.id)
    const childIds = new Set((union.childIds || []).map(String))
    const childYears = (family.children || []).filter((c) => childIds.has(String(c.id))).map((c) => yearOf(c.birthDate) ?? c.birthYear).filter(within)
    const partnerDeath = union.partner ? yearOf(union.partner.deathDate) ?? union.partner.deathYear : null
    const anchor = year ? null : (childYears.length ? Math.min(...childYears) : null) ?? endYear ?? (within(partnerDeath) ? partnerDeath : null)
    const married = union.unionType !== 'union' && Boolean(year || detail.startPlace || extra)
    const period = endYear || (bothAlive(person, union.partner) && !endReason)
      ? unionPeriod({ startYear: year, endYear, endReason, startDatePrecision: detail.startDatePrecision, endDatePrecision: detail.endDatePrecision }, true)
      : ''
    if (endYear && (!endReason || endReason === 'divorce')) unionEnds.set(String(union.id), { date: detail.endDate || String(endYear), precision: detail.endDatePrecision || null })
    out.push({
      key: `union-${union.id}`, year, sortYear: anchor, order: year ? 2 : 1, kind: 'mile',
      title: married ? t('Mariage avec {name}', { name: partnerName }) : t('En couple avec {name}', { name: partnerName }),
      link: union.partner ? linkTo(union.partner, partnerName) : null,
      union: {
        id: union.id, married, startDate: detail.startDate || (year ? String(year) : ''),
        startDatePrecision: detail.startDatePrecision || null, startPlace: detail.startPlace || '',
        endDate: detail.endDate || (endYear ? String(endYear) : ''), endDatePrecision: detail.endDatePrecision || null, endReason,
      },
      meta: year
        ? joinMeta(place, !period && detail.startDatePrecision ? describeDate(detail.startDate, null, detail.startDatePrecision) : '', period, ageAt(birthDate, detail.startDate || year, birthBound))
        : joinMeta(place, period || t('date inconnue')),
      note: extra?.notes || '', sources: extra?.sources || '',
      ...milestoneFields(extra, { type: 'marriage', unionId: union.id }),
    })
    const hasEndEvent = events.some((e) => String(e.unionId) === String(union.id) && ['divorce', 'annulment'].includes(e.type))
    const endedByPartnerDeath = endReason === 'death' && within(partnerDeath) && (!endYear || endYear === partnerDeath)
    if (endYear && !hasEndEvent && !endedByPartnerDeath) {
      const firstName = String(union.partner?.firstName ?? '').trim() || partnerName
      const title = UNION_END_LABELS[endReason] ? `${UNION_END_LABELS[endReason]} (${firstName})` : t('Fin de l’union avec {name}', { name: firstName })
      const endDate = detail.endDate || endYear
      out.push({ key: `union-end-${union.id}`, year: endYear, order: 3, kind: 'minor', title, meta: joinMeta(detail.endDatePrecision ? describeDate(detail.endDate, null, detail.endDatePrecision) : dayMonth(detail.endDate), ageAt(birthDate, endDate, birthBound)) })
    }
    if (union.partner && within(partnerDeath)) {
      out.push({ key: `partner-death-${union.id}`, year: partnerDeath, order: 4, kind: 'fam', title: t('Décès de {name}', { name: shortNameLabel(union.partner) }), link: linkTo(union.partner) })
    }
  }

  for (const event of events) {
    if (['birth', 'death', 'marriage'].includes(event.type)) continue
    const unionEnd = event.type === 'divorce' && event.unionId ? unionEnds.get(String(event.unionId)) : null
    const when = unionEnd ? { date: unionEnd.date, dateEnd: null, datePrecision: unionEnd.precision } : event
    const year = yearOf(when.date)
    let title = eventTitle(event)
    if (event.unionId) {
      const union = (family.unions || []).find((u) => String(u.id) === String(event.unionId))
      if (union?.partner && ['divorce', 'annulment', 'engagement', 'marriage_contract'].includes(event.type)) title = `${title} (${shortNameLabel(union.partner)})`
    }
    out.push({
      key: `event-${event.id}`, year, order: 1, kind: 'minor', title,
      meta: joinMeta(formatPlace(event.place || ''), year ? describeDate(when.date, when.dateEnd, when.datePrecision) : t('date inconnue'), ageAt(birthDate, when.date || year, birthBound)),
      note: event.notes || '', sources: event.sources || '',
      mediaIds: event.mediaIds || [],
      event: event.unionId ? null : event,
    })
  }

  for (const child of family.children || []) {
    const year = yearOf(child.birthDate) ?? child.birthYear
    if (within(year)) out.push({ key: `child-${child.id}`, year, order: 5, kind: 'fam', title: t('Naissance de {name}', { name: shortNameLabel(child) }), link: linkTo(child) })
    const death = yearOf(child.deathDate) ?? child.deathYear
    if (within(death)) out.push({ key: `child-death-${child.id}`, year: death, order: 6, kind: 'fam', title: t('Décès de {name}', { name: shortNameLabel(child) }), link: linkTo(child) })
  }
  for (const sibling of family.siblings || []) {
    const year = yearOf(sibling.birthDate) ?? sibling.birthYear
    if (within(year) && year !== birthYear) out.push({ key: `sibling-${sibling.id}`, year, order: 5, kind: 'fam', title: siblingWord(sibling), link: linkTo(sibling) })
  }
  for (const parent of family.parents || []) {
    const year = yearOf(parent.deathDate) ?? parent.deathYear
    if (within(year)) out.push({ key: `parent-death-${parent.id}`, year, order: 6, kind: 'fam', title: parentWord(parent), link: linkTo(parent) })
  }

  if (deathYear || person.isAlive === false) {
    const place = formatPlace(details.deathPlace || '')
    const extra = sourcesOf('death')
    out.push({
      key: 'death', year: deathYear, yearLabel: qualifiedYear(deathYear, deathPrecision, details.deathDateEnd).replace('/', '/\u200b'), order: 9, kind: 'mile',
      title: place ? t('Décès à {place}', { place: place.split(',')[0] }) : t('Décès'),
      meta: deathYear ? joinMeta(describeDate(person.deathDate, details.deathDateEnd, details.deathDatePrecision), ageAt(birthDate, person.deathDate || deathYear, ageBound(birthPrecision, deathPrecision))) : t('date inconnue'),
      note: extra?.notes || '', sources: extra?.sources || '',
      ...milestoneFields(extra, { type: 'death' }),
    })
  }

  return out
    .map((entry, index) => ({ ...entry, index }))
    .sort((a, b) => (a.year ?? a.sortYear ?? Infinity) - (b.year ?? b.sortYear ?? Infinity) || a.order - b.order || a.index - b.index)
    .map(({ order, index, sortYear, ...entry }) => entry) // eslint-disable-line no-unused-vars
}
