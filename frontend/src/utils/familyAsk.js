import { t, dateLocale, elides, locale } from '../i18n/index.js'
import { shortNameLabel } from './personName.js'
import { presumedDeceased } from './lifeStatus.js'
import { ageInYears } from './age.js'

const ASK_PATH = /^\/arbre\/([^/]+)\/d\/([A-Za-z0-9_-]{16})\/?$/
const STORY_TYPES = new Set(['audio', 'citation', 'video'])

const sameId = (a, b) => String(a) === String(b)

export function isLiving(person, now = new Date()) {
  return Boolean(person?.isAlive) && !presumedDeceased(person.birthDate, now)
}

export function hasUnnamedFace(people) {
  return people.length > 1 && people.some((tag) => tag.x == null || tag.y == null)
}

export function missingOf(person, ownMedias = []) {
  const items = []
  if (!person?.photo) items.push({ kind: 'photo' })
  const unnamed = ownMedias.find((media) => media.type === 'photo' && hasUnnamedFace(media.people || []))
  if (unnamed) items.push({ kind: 'faces', media: unnamed })
  if (!ownMedias.some((media) => STORY_TYPES.has(media.type))) items.push({ kind: 'memory' })
  return items
}

export function closeRelatives(personId, { getParents, getChildren, getPartners }) {
  const seen = new Set([String(personId)])
  const out = []
  const add = (people) => {
    for (const person of people) {
      if (!person || seen.has(String(person.id))) continue
      seen.add(String(person.id))
      out.push(person)
    }
  }
  const parents = getParents(personId)
  add(parents)
  add(parents.flatMap((parent) => getParents(parent.id)))
  add(parents.flatMap((parent) => getChildren(parent.id)))
  add(getPartners(personId))
  add(getChildren(personId))
  return out
}

export function askRelatives(recipientId, askerId, graph, missingFor) {
  const relatives = closeRelatives(recipientId, graph).filter((person) => askerId == null || !sameId(person.id, askerId))
  return rankByMissing(relatives, missingFor)
}

export function rankByMissing(people, missingFor) {
  return people
    .map((person, order) => ({ person, missing: missingFor(person), order }))
    .sort((a, b) => b.missing.length - a.missing.length || a.order - b.order)
    .map(({ person, missing }) => ({ person, missing }))
}

export function askQuestions(questions, getPerson, mediasOf) {
  return questions.flatMap(({ personId, kind, mediaId }) => {
    const person = getPerson(personId)
    const media = mediaId ? mediasOf(personId).find((candidate) => sameId(candidate.id, mediaId)) : null
    return person && (kind !== 'faces' || media) ? [{ person, kind, media }] : []
  })
}

export function askFollow(ask, getPerson) {
  const items = ask.items.flatMap(({ personId, kind, mediaId, answer }) => {
    const person = getPerson(personId)
    return person ? [{ person, kind, media: mediaId ? { id: mediaId } : null, answer }] : []
  })
  const answeredAt = items.map((item) => item.answer?.createdAt).filter(Boolean).sort().at(-1) || null
  return { items, answered: items.filter((item) => item.answer).length, answeredAt }
}

const dayMonth = (date, lang) => new Date(date).toLocaleDateString(lang, { day: 'numeric', month: 'long' })

export function followDates(sentAt, answeredAt, lang = dateLocale) {
  const sent = t('Envoyée le {date}', { date: dayMonth(sentAt, lang) })
  if (!answeredAt) return sent
  const from = new Date(sentAt)
  const to = new Date(answeredAt)
  const sameMonth = from.getFullYear() === to.getFullYear() && from.getMonth() === to.getMonth()
  const date = sameMonth ? to.toLocaleDateString(lang, { day: 'numeric' }) : dayMonth(to, lang)
  return `${sent} · ${t('réponses le {date}', { date })}`
}

const REMINDER_ITEMS = {
  photo: () => t('une photo'),
  faces: () => t('des noms sur une photo'),
  memory: () => t('un souvenir'),
}

export function buildReminder({ name, items, guest = false, link, lang = dateLocale }) {
  if (!name || !items.length) return ''
  const list = new Intl.ListFormat(lang, { type: 'conjunction' })
  const people = [...new Set(items.map((item) => item.person))]
  const what = list.format(people.map((person) => t('{things} de {name}', {
    things: list.format(items.filter((item) => item.person === person).map((item) => REMINDER_ITEMS[item.kind]())),
    name: shortNameLabel(person),
  })))
  const text = guest
    ? t('{name}, petite relance pour l’arbre de ma famille : il me manque encore {what}. Ça prend deux minutes :', { name, what })
    : t('{name}, petite relance pour l’arbre de la famille : il me manque encore {what}. Ça prend deux minutes :', { name, what })
  return link ? `${text}\n${link}` : text
}

const lowerFirst = (text) => text.charAt(0).toLowerCase() + text.slice(1)
const upperFirst = (text) => text.charAt(0).toUpperCase() + text.slice(1)

const AUTHOR_LABELS = {
  photo: () => t('Pas de portrait'),
  faces: () => t('Une photo sans nom'),
  memory: () => t('Aucun souvenir'),
}
const ASK_LABELS = {
  photo: () => t('Sa photo'),
  faces: () => t('Une photo sans nom'),
  memory: () => t('Un souvenir'),
}

function joinMissing(items, labels) {
  return items.map((item, index) => (index ? lowerFirst(labels[item.kind]()) : labels[item.kind]())).join(' · ')
}

export function missingLine(items) {
  return items.length ? joinMissing(items, AUTHOR_LABELS) : t('Bien renseigné')
}

export function askLine(items) {
  return joinMissing(items, ASK_LABELS)
}

export const kinWord = (label) => (locale === 'de' ? label : label.toLowerCase())

export function yourKin(label) {
  return label ? t('votre {kin}', { kin: kinWord(label) }) : ''
}

export function theirKin(label, sex) {
  if (!label) return ''
  const kin = kinWord(label)
  return sex === 'female' && !elides(kin) ? t('sa {kin}', { kin }) : t('son {kin}', { kin })
}

export function myKin(label, sex) {
  if (!label) return ''
  const kin = kinWord(label)
  return sex === 'female' && !elides(kin) ? t('ma {kin}', { kin }) : t('mon {kin}', { kin })
}

const WORKING_AGE = 16

const dayOf = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`

export function tooYoungForWork(person, now = new Date()) {
  const age = ageInYears(person?.birthDate || person?.birthYear, person?.deathDate || person?.deathYear || dayOf(now))
  return age != null && age < WORKING_AGE
}

export function memoryHint(person, now = new Date()) {
  return tooYoungForWork(person, now) ? t('Des idées : sa voix, une habitude') : t('Des idées : son métier, sa voix, une habitude')
}

export function capitalized(text) {
  return text ? upperFirst(text) : ''
}

export function areParents(people, recipientId, getParents) {
  if (people.length < 2 || recipientId == null) return false
  const parents = getParents(recipientId)
  return people.every((person) => parents.some((parent) => sameId(parent.id, person.id)))
}

function namesOf(people, lang) {
  return new Intl.ListFormat(lang, { type: 'conjunction' }).format(people.map((person) => shortNameLabel(person)))
}

export function buildAskMessage({ recipient, about, parents = false, link, lang = dateLocale }) {
  if (!recipient || !about.length) return ''
  const values = { name: shortNameLabel(recipient), names: namesOf(about, lang) }
  const text = parents
    ? t('{name}, je complète l’arbre de la famille et j’ai quelques questions pour toi sur tes parents, {names}. Ça prend deux minutes :', values)
    : t('{name}, je complète l’arbre de la famille et j’ai quelques questions pour toi sur {names}. Ça prend deux minutes :', values)
  return link ? `${text}\n${link}` : text
}

function namesWithKin(people, kinOf, lang) {
  return new Intl.ListFormat(lang, { type: 'conjunction' }).format(people.map((person) => {
    const kin = myKin(kinOf(person), person.sex)
    return kin ? t('{kin} {name}', { kin, name: shortNameLabel(person) }) : shortNameLabel(person)
  }))
}

export function buildGuestAskMessage({ name, about, kinOf = () => '', parents = false, link, lang = dateLocale }) {
  if (!name || !about.length) return ''
  const text = parents
    ? t('{name}, je complète l’arbre de ma famille et j’ai quelques questions pour toi sur mes parents, {names}. Ça prend deux minutes :', { name, names: namesOf(about, lang) })
    : t('{name}, je complète l’arbre de ma famille et j’ai quelques questions pour toi sur {names}. Ça prend deux minutes :', { name, names: namesWithKin(about, kinOf, lang) })
  return link ? `${text}\n${link}` : text
}

export function askTitle({ askerName = '', about, parents = false, lang = dateLocale }) {
  const name = askerName || t('La famille')
  return parents
    ? t('{name} cherche des infos sur <em>vos parents</em>', { name })
    : t('{name} cherche des infos sur <em>{names}</em>', { name, names: namesOf(about, lang) })
}

export function buildForwardMessage({ askerName = '', person, link }) {
  const values = { name: askerName || t('La famille'), person: shortNameLabel(person) }
  return `${t('{name} cherche une photo de {person} pour l’arbre de la famille. Tu en aurais une ?', values)}\n${link}`
}

export function askLink(treeUrl, token) {
  return treeUrl && token ? `${treeUrl.replace(/\/+$/, '')}/d/${token}` : ''
}

export function readAskToken(location = typeof window !== 'undefined' ? window.location : null) {
  const match = location?.pathname?.match(ASK_PATH)
  if (!match) return ''
  window.history.replaceState(window.history.state, '', `/arbre/${match[1]}${location.search}${location.hash}`)
  return match[2]
}

export function namedFaces(existing, named) {
  const out = (existing || []).map((tag) => ({ ...tag }))
  for (const tag of named) {
    const known = out.find((other) => sameId(other.personId, tag.personId))
    if (known) Object.assign(known, { x: tag.x, y: tag.y })
    else out.push({ personId: String(tag.personId), x: tag.x, y: tag.y })
  }
  return out
}

export function makesPortraitOnAccept(change, sessionChanges, persons) {
  if (change?.entityType !== 'media' || change.afterJson?.type !== 'photo') return false
  const personId = String(change.afterJson?.personId ?? '')
  const person = (persons || []).find((candidate) => String(candidate.id) === personId)
  if (!person || person.photo) return false
  const tags = (sessionChanges || []).find((other) => other.entityType === 'media_people' && other.entityId === change.entityId)?.afterJson?.people
  return Array.isArray(tags) && tags.length === 1 && String(tags[0]?.personId) === personId
}
