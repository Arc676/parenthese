import { t } from '../i18n/index.js'
import { eventTitle } from './lifeTimeline.js'

function plural(count, one, many) {
  return count > 1 ? t(many, { n: count }) : t(one, { n: count })
}

// Ce que contient une proposition, en une ligne : « 1 personne, 2 liens, 1 photo sur l'arbre »
export function summarizeChanges(changes = []) {
  const count = { person: 0, update: 0, link: 0, annotation: 0, other: 0 }
  for (const change of changes) {
    if (change.entityType === 'person' && change.action === 'create') count.person += 1
    else if (change.entityType === 'person') count.update += 1
    else if (change.entityType === 'union' || change.entityType === 'parent_child_link') count.link += 1
    else if (change.entityType === 'annotation') count.annotation += 1
    else count.other += 1
  }
  return [
    count.person && plural(count.person, '{n} personne', '{n} personnes'),
    count.update && plural(count.update, '{n} fiche modifiée', '{n} fiches modifiées'),
    count.link && plural(count.link, '{n} lien', '{n} liens'),
    count.annotation && plural(count.annotation, "{n} ajout sur l'arbre", "{n} ajouts sur l'arbre"),
    count.other && plural(count.other, '{n} autre changement', '{n} autres changements'),
  ].filter(Boolean).join(', ')
}

export const MEDIA_TYPE_LABELS = {
  photo: t('Photo'),
  video: t('Vidéo'),
  audio: t('Voix'),
  document: t('Document'),
  citation: t('Citation'),
  geojson: t('Carte'),
  gpx: t('Trajet'),
}

export function momentLabel(data = {}) {
  return eventTitle({ type: data.type, label: data.title && data.title !== data.type ? data.title : null })
}

export function momentWhen(data = {}) {
  const year = String(data.date || '').slice(0, 4)
  const end = String(data.dateEnd || '').slice(0, 4)
  if (year && end) return data.datePrecision === 'between' ? t('entre {year} et {end}', { year, end }) : t('de {year} à {end}', { year, end })
  if (year && data.datePrecision === 'about') return t('vers {year}', { year })
  return year
}

// Le serveur titre en français ce qu'il crée lui-même ; le titre écrit par le navigateur de la famille ne s'affiche pas
const SERVER_TITLES = [
  [/^Souvenir pour (.+)$/, (name) => t('Souvenir pour {name}', { name })],
  [/^Moment pour (.+)$/, (name) => t('Moment pour {name}', { name })],
  [/^Personnes sur un souvenir$/, () => t('Personnes sur un souvenir')],
]

export function proposalTitle(title) {
  const text = String(title ?? '').trim()
  for (const [pattern, compose] of SERVER_TITLES) {
    const match = text.match(pattern)
    if (match) return compose(match[1])
  }
  return ''
}
