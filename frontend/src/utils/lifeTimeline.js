// Frise de vie d'une personne (onglet Vie de la fiche).
//
// Trois sources, rangées par date : la naissance, les unions et le décès, qui servent de grands repères ;
// les événements importés ou saisis (baptême, métiers, service militaire…) ; et la famille proche que
// l'arbre connaît déjà (naissance des enfants et des frères et sœurs, décès des parents, du conjoint, d'un
// enfant), limitée aux années où la personne a vécu. Une fiche sans aucun événement a donc déjà une frise.

import { t, dateLocale } from '../i18n/index.js'
import { fullNameLabel, shortNameLabel } from './personName.js'
import { formatPlace } from './place.js'
import { ageInYears } from './age.js'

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

// Types dont la description dit déjà ce que c'est (« Instituteur », « École normale »)
export const DESCRIBED_TYPES = ['occupation', 'education', 'graduation', 'degree', 'title']

// Titre d'un événement : son libellé s'il en a un, sinon le nom du type, complété de la description
export function eventTitle(event) {
  if (DESCRIBED_TYPES.includes(event.type) && event.description) return event.description
  const base = event.label || (event.type === 'custom' ? '' : EVENT_LABELS[event.type]) || t('Événement')
  return event.description ? `${base}, ${event.description}` : base
}

const yearOf = (value) => {
  const match = String(value ?? '').match(/^(\d{4})/)
  return match ? Number(match[1]) : null
}


// « 12 mars » pour une date complète, rien pour une année seule (stockée au 1er janvier)
function dayMonth(value) {
  const match = String(value ?? '').match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (!match || (match[2] === '01' && match[3] === '01')) return ''
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])))
  return date.toLocaleDateString(dateLocale, { day: 'numeric', month: 'long', timeZone: 'UTC' })
}

// La date telle qu'on la dit : « vers 1879 », « entre 1914 et 1918 », « jusqu'en 1981 »
export function describeDate(date, end, precision) {
  const year = yearOf(date)
  const endYear = yearOf(end)
  if (!year) return ''
  switch (precision) {
    // « mars 1950 » tapé dans la fiche : le mois seul, l'année est déjà dans la colonne
    case 'month': {
      const month = String(date).match(/^\d{4}-(\d{2})/)
      return month ? new Date(Date.UTC(year, Number(month[1]) - 1, 1)).toLocaleDateString(dateLocale, { month: 'long', timeZone: 'UTC' }) : ''
    }
    case 'about':
    case 'estimated':
    case 'calculated':
      return t('vers {year}', { year })
    case 'before': return t('avant {year}', { year })
    case 'after': return t('après {year}', { year })
    case 'between': return endYear ? t('entre {year} et {end}', { year, end: endYear }) : t('après {year}', { year })
    case 'from': return endYear ? t('jusqu’en {end}', { end: endYear }) : t('depuis {year}', { year })
    case 'to': return t('jusqu’en {year}', { year })
    default: return dayMonth(date)
  }
}

// Âge à une date, au jour près quand les deux dates sont complètes (#198), sinon à l'année
const ageAt = (birth, end) => {
  const age = ageInYears(birth, end || null)
  return age > 0 ? t('{age} ans', { age }) : ''
}
const joinMeta = (...parts) => parts.filter(Boolean).join(' · ')

// Le prénom d'un proche, cliquable dans la frise : il ouvre sa fiche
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

/**
 * @param person   personne de la fiche (birthDate, deathDate, birthPlace, birthYear, deathYear)
 * @param family   { parents, children, siblings, unions: [{ id, partner, startYear, endYear, unionType, childIds }] }
 * @param life     réponse de GET /trees/:id/persons/:personId/life, ou null tant qu'elle n'est pas là
 * @returns entrées triées { key, year, kind: 'mile' | 'minor' | 'fam', title, meta, note, sources, mediaIds,
 *          event (moment modifiable), milestone ({ type, unionId } d'une naissance, d'un mariage, d'un décès) }
 */
// Naissance, mariage, décès : leur ligne (sources, note, souvenirs) quand elle existe, et de quoi la créer sinon
const milestoneFields = (row, milestone) => ({ mediaIds: row?.mediaIds || [], event: row || null, milestone })

export function buildLifeTimeline(person, family = {}, life = null) {
  const details = life?.person || {}
  const lifeUnions = new Map((life?.unions || []).map((u) => [String(u.id), u]))
  const events = life?.events || []
  const birthYear = yearOf(person.birthDate) ?? person.birthYear ?? null
  const birthDate = person.birthDate || birthYear
  const deathYear = yearOf(person.deathDate) ?? person.deathYear ?? null
  // Décès saisi avant la naissance (une erreur de saisie, signalée sous le champ) : la frise garde la période
  // entre les deux dates au lieu de se vider de toute la famille
  const [firstYear, lastYear] = birthYear && deathYear && deathYear < birthYear
    ? [deathYear, birthYear]
    : [birthYear, deathYear ?? new Date().getFullYear()]
  const within = (year) => year && (!firstYear || year >= firstYear) && year <= lastYear
  const sourcesOf = (type, unionId = null) => events.find((e) => e.type === type && (unionId ? String(e.unionId) === String(unionId) : !e.unionId))
  const out = []

  if (birthYear) {
    const place = formatPlace(person.birthPlace || '')
    const extra = sourcesOf('birth')
    out.push({
      key: 'birth', year: birthYear, order: 0, kind: 'mile',
      title: place ? t('Naissance à {place}', { place: place.split(',')[0] }) : t('Naissance'),
      meta: describeDate(person.birthDate, details.birthDateEnd, details.birthDatePrecision),
      note: extra?.notes || '', sources: extra?.sources || '',
      ...milestoneFields(extra, { type: 'birth' }),
    })
  }

  for (const union of family.unions || []) {
    const detail = lifeUnions.get(String(union.id)) || {}
    const year = yearOf(detail.startDate) ?? union.startYear
    const partnerName = union.partner ? fullNameLabel(union.partner) : t('Conjoint inconnu')
    const place = formatPlace(detail.startPlace || '')
    const extra = sourcesOf('marriage', union.id)
    // Union sans date : à sa place logique, juste avant le premier enfant du couple, sinon avant la fin de
    // l'union ou le décès du conjoint. Aucune année n'est inventée, la colonne reste vide.
    const childIds = new Set((union.childIds || []).map(String))
    const childYears = (family.children || []).filter((c) => childIds.has(String(c.id))).map((c) => yearOf(c.birthDate) ?? c.birthYear).filter(within)
    const partnerDeath = union.partner ? yearOf(union.partner.deathDate) ?? union.partner.deathYear : null
    const anchor = year ? null : (childYears.length ? Math.min(...childYears) : null) ?? union.endYear ?? (within(partnerDeath) ? partnerDeath : null)
    // Un couple naît « mariage » par défaut dès qu'un enfant a deux parents : « Mariage » seulement quand c'est
    // dit (une date, un lieu, des documents de mariage), sinon « En couple avec », qui vaut pour toutes les familles
    const married = union.unionType !== 'union' && Boolean(year || detail.startPlace || extra)
    out.push({
      key: `union-${union.id}`, year, sortYear: anchor, order: year ? 2 : 1, kind: 'mile',
      title: married ? t('Mariage avec {name}', { name: partnerName }) : t('En couple avec {name}', { name: partnerName }),
      link: union.partner ? linkTo(union.partner, partnerName) : null,
      union: {
        id: union.id, married, startDate: detail.startDate || (year ? String(year) : ''),
        startDatePrecision: detail.startDatePrecision || null, startPlace: detail.startPlace || '',
      },
      meta: year
        ? joinMeta(place, detail.startDatePrecision ? describeDate(detail.startDate, null, detail.startDatePrecision) : '', ageAt(birthDate, detail.startDate || year))
        : joinMeta(place, t('date inconnue')),
      note: extra?.notes || '', sources: extra?.sources || '',
      ...milestoneFields(extra, { type: 'marriage', unionId: union.id }),
    })
    const hasEndEvent = events.some((e) => String(e.unionId) === String(union.id) && ['divorce', 'annulment'].includes(e.type))
    if (union.endYear && !hasEndEvent) {
      out.push({ key: `union-end-${union.id}`, year: union.endYear, order: 3, kind: 'minor', title: t('Fin de l’union avec {name}', { name: String(union.partner?.firstName ?? '').trim() || partnerName }), meta: ageAt(birthDate, union.endYear) })
    }
    if (union.partner && within(yearOf(union.partner.deathDate) ?? union.partner.deathYear)) {
      const year2 = yearOf(union.partner.deathDate) ?? union.partner.deathYear
      out.push({ key: `partner-death-${union.id}`, year: year2, order: 4, kind: 'fam', title: t('Décès de {name}', { name: shortNameLabel(union.partner) }), link: linkTo(union.partner) })
    }
  }

  for (const event of events) {
    if (['birth', 'death', 'marriage'].includes(event.type)) continue
    const year = yearOf(event.date)
    let title = eventTitle(event)
    if (event.unionId) {
      const union = (family.unions || []).find((u) => String(u.id) === String(event.unionId))
      if (union?.partner && ['divorce', 'annulment', 'engagement', 'marriage_contract'].includes(event.type)) title = `${title} (${shortNameLabel(union.partner)})`
    }
    out.push({
      key: `event-${event.id}`, year, order: 1, kind: 'minor', title,
      meta: joinMeta(formatPlace(event.place || ''), year ? describeDate(event.date, event.dateEnd, event.datePrecision) : t('date inconnue'), ageAt(birthDate, event.date || year)),
      note: event.notes || '', sources: event.sources || '',
      mediaIds: event.mediaIds || [],
      // Seuls les moments propres à la personne se modifient depuis l'onglet (pas ceux d'une union)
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
      key: 'death', year: deathYear, order: 9, kind: 'mile',
      title: place ? t('Décès à {place}', { place: place.split(',')[0] }) : t('Décès'),
      meta: deathYear ? joinMeta(describeDate(person.deathDate, details.deathDateEnd, details.deathDatePrecision), ageAt(birthDate, person.deathDate || deathYear)) : t('date inconnue'),
      note: extra?.notes || '', sources: extra?.sources || '',
      ...milestoneFields(extra, { type: 'death' }),
    })
  }

  // Une union sans date se range à sa place logique (sortYear) ; le reste sans date va en bas, dans l'ordre d'arrivée
  return out
    .map((entry, index) => ({ ...entry, index }))
    .sort((a, b) => (a.year ?? a.sortYear ?? Infinity) - (b.year ?? b.sortYear ?? Infinity) || a.order - b.order || a.index - b.index)
    .map(({ order, index, sortYear, ...entry }) => entry) // eslint-disable-line no-unused-vars
}
