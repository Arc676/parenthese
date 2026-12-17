import { describe, expect, it } from 'vitest'
import { isLiving } from './familyAsk.js'
import { discreetCount, livingPeople, seenByFamily, veiledFor } from './familyView.js'

const now = new Date(2026, 11, 4)
const people = [
  { id: '1', firstName: 'Thomas', lastName: 'Dupont', isAlive: true, birthDate: '1962-01-01', discreet: true },
  { id: '2', firstName: 'Claire', lastName: 'Dupont', isAlive: true, birthDate: '1955-01-01', discreet: false },
  { id: '3', firstName: 'Robert', lastName: 'Dupont', isAlive: false, birthDate: '1920-01-01', discreet: false },
  { id: '4', firstName: 'Jean', lastName: 'Dupont', isAlive: true, birthDate: '1890-01-01', discreet: false },
  { id: '5', firstName: 'Anne', lastName: 'Martin', isAlive: true, birthDate: null, discreet: true },
]

describe('vivants discrets, côté fiche et liste', () => {
  it('vivant : en vie et pas né il y a plus de 110 ans, comme le serveur', () => {
    expect(people.map((p) => isLiving(p, now))).toEqual([true, true, false, false, true])
  })

  it('la liste des vivants, par nom, et le compte des discrets', () => {
    expect(livingPeople(people, now).map((p) => p.firstName)).toEqual(['Anne', 'Claire', 'Thomas'])
    expect(discreetCount(people, now)).toBe(2)
  })

  it('seule la famille voit la fiche voilée, les gestionnaires voient tout', () => {
    expect(veiledFor(people[0], false)).toBe(true)
    expect(veiledFor(people[0], true)).toBe(false)
    expect(veiledFor(people[1], false)).toBe(false)
  })

  it('l’aperçu « Ce que la famille voit » ne garde d’un discret que son prénom, comme la vue de la famille', () => {
    const veiled = seenByFamily({ ...people[0], photo: '/p.jpg', birthYear: 1962, frameType: 'round' })
    expect(veiled).toEqual({ id: '1', firstName: 'Thomas', lastName: '', sex: undefined, frameType: 'round', isAlive: true, discreet: true })
    expect(seenByFamily(people[1])).toBe(people[1])
  })

})
