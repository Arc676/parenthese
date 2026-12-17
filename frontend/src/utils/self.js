import { firstNameLabel } from './personName.js'

export const selfStorageKey = (email, treeId) => `account_self_person_${email || 'visiteur'}_${treeId || 'none'}`

export function readSelfId(storage, { email = '', treeId, isOwner = false }) {
  if (!treeId) return ''
  try {
    let saved = storage.getItem(selfStorageKey(email, treeId)) || ''
    // Compte provisoire gardé (#259) : son choix était rangé sans email, le propriétaire le reprend sous son email
    if (!saved && email && isOwner) {
      const provisionalKey = selfStorageKey('', treeId)
      saved = storage.getItem(provisionalKey) || ''
      if (saved) {
        storage.setItem(selfStorageKey(email, treeId), saved)
        storage.removeItem(provisionalKey)
      }
    }
    return saved
  } catch {
    return ''
  }
}

export function writeSelfId(storage, { email = '', treeId }, personId) {
  if (!treeId) return
  try {
    if (personId != null && personId !== '') storage.setItem(selfStorageKey(email, treeId), String(personId))
    else storage.removeItem(selfStorageKey(email, treeId))
  } catch {
    return
  }
}

export const homeIdOf = ({ selfId, rootPersonId, fallbackId }) => selfId || rootPersonId || fallbackId || null

export function nameWithYear(person, persons = null) {
  if (!person) return ''
  const name = firstNameLabel(person)
  if (person.birthYear == null) return name
  const ambiguous = !persons || persons.some((other) => String(other.id) !== String(person.id) && firstNameLabel(other) === name)
  return ambiguous ? `${name}, ${person.birthYear}` : name
}
