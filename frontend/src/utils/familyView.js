import { isLiving } from './familyAsk.js'
import { fullNameLabel } from './personName.js'

export function livingPeople(people, now = new Date()) {
  return people
    .filter((person) => isLiving(person, now))
    .sort((a, b) => fullNameLabel(a).localeCompare(fullNameLabel(b)))
}

export function discreetCount(people, now = new Date()) {
  return people.filter((person) => person.discreet && isLiving(person, now)).length
}

export function veiledFor(person, isAdmin) {
  return Boolean(person?.discreet) && !isAdmin
}

export function seenByFamily(person) {
  if (!person?.discreet) return person
  return { id: person.id, firstName: person.firstName, lastName: '', sex: person.sex, frameType: person.frameType, isAlive: true, discreet: true }
}

