import { describe, expect, it } from 'vitest'
import { buildLifeTimeline, unionPeriod } from './lifeTimeline.js'

describe('période d’une union', () => {
  it('s’écrit « 2002–2005 », « depuis 2018 » tant que le couple dure, l’année seule sinon', () => {
    expect(unionPeriod({ startYear: 2002, endYear: 2005 })).toBe('2002–2005')
    expect(unionPeriod({ startYear: 2018 }, true)).toBe('depuis 2018')
    expect(unionPeriod({ startYear: 2018 }, false)).toBe('2018')
    expect(unionPeriod({ startYear: 2018, endReason: 'separation' }, true)).toBe('2018')
    expect(unionPeriod({ endYear: 2005 })).toBe('jusqu’en 2005')
    expect(unionPeriod({ startYear: 2005, endYear: 2005 })).toBe('2005')
    expect(unionPeriod({})).toBe('')
  })

  const camille = { id: 1, firstName: 'Camille', birthYear: 1975 }
  const louis = { id: 2, firstName: 'Louis', lastName: 'Morel', birthYear: 1974 }
  const entriesOf = (union, life = null, person = camille) => buildLifeTimeline(person, { unions: [{ id: 'u1', partner: louis, unionType: 'mariage', ...union }] }, life)
  const byKey = (entries, key) => entries.find((e) => e.key === key)

  it('dans la frise : la période sous le couple, la fin titrée par sa raison', () => {
    const entries = entriesOf({ startYear: 2002, endYear: 2005 }, { unions: [{ id: 'u1', startDate: '2002-01-01', endDate: '2005-06-14', endReason: 'divorce' }] })
    expect(byKey(entries, 'union-u1').meta).toBe('2002–2005 · 27 ans')
    expect(byKey(entries, 'union-u1').union).toMatchObject({ endDate: '2005-06-14', endReason: 'divorce' })
    expect(byKey(entries, 'union-end-u1')).toMatchObject({ year: 2005, title: 'Divorce (Louis)', meta: '14 juin · 30 ans' })
    const separated = entriesOf({ startYear: 2002 }, { unions: [{ id: 'u1', startDate: '2002-01-01', endDate: '2005-01-01', endDatePrecision: 'about', endReason: 'separation' }] })
    expect(byKey(separated, 'union-end-u1')).toMatchObject({ title: 'Séparation (Louis)', meta: 'vers 2005 · 30 ans' })
  })

  it('« depuis » seulement quand les deux sont en vie et que rien ne dit la fin', () => {
    expect(byKey(entriesOf({ startYear: 2018 }), 'union-u1').meta).toBe('depuis 2018 · 43 ans')
    expect(byKey(entriesOf({ startYear: 2018, endReason: 'divorce' }), 'union-u1').meta).toBe('43 ans')
    expect(byKey(entriesOf({ startYear: 2018 }, null, { ...camille, deathYear: 2020 }), 'union-u1').meta).toBe('43 ans')
  })

  it('un veuvage ne double pas le décès du conjoint', () => {
    const widowed = entriesOf({ startYear: 2002, endYear: 2015, endReason: 'death', partner: { ...louis, deathYear: 2015 } })
    expect(byKey(widowed, 'union-end-u1')).toBeUndefined()
    expect(byKey(widowed, 'partner-death-u1')).toMatchObject({ year: 2015 })
  })

  it('la période porte la précision, sans la répéter à côté', () => {
    expect(unionPeriod({ startYear: 1998, endYear: 2004, startDatePrecision: 'about' })).toBe('vers 1998–2004')
    expect(unionPeriod({ startYear: 1998, endYear: 2004, endDatePrecision: 'estimated' })).toBe('1998–vers 2004')
    expect(unionPeriod({ startYear: 2018, startDatePrecision: 'about' }, true)).toBe('depuis environ 2018')
    expect(unionPeriod({ startYear: 1900, startDatePrecision: 'before' }, true)).toBe('avant 1900')
    expect(unionPeriod({ endYear: 2005, endDatePrecision: 'about' })).toBe('fin vers 2005')
    const rough = entriesOf({ startYear: 1998, endYear: 2004 }, { unions: [{ id: 'u1', startDate: '1998-01-01', startDatePrecision: 'about', endDate: '2004-01-01' }] })
    expect(byKey(rough, 'union-u1').meta).toBe('vers 1998–2004 · 23 ans')
    const ongoing = entriesOf({ startYear: 2018 }, { unions: [{ id: 'u1', startDate: '2018-01-01', startDatePrecision: 'about' }] })
    expect(byKey(ongoing, 'union-u1').meta).toBe('depuis environ 2018 · 43 ans')
  })

  it('un divorce raconté par un événement prend la date de fin du couple', () => {
    const life = {
      unions: [{ id: 'u1', startDate: '2002-01-01', endDate: '2005-06-14', endReason: 'divorce' }],
      events: [{ id: 'e1', type: 'divorce', unionId: 'u1', date: '2004-01-01', place: 'Lyon', notes: 'Jugement du tribunal' }],
    }
    const entries = entriesOf({ startYear: 2002, endYear: 2005 }, life)
    expect(byKey(entries, 'event-e1')).toMatchObject({ year: 2005, meta: 'Lyon · 14 juin · 30 ans', note: 'Jugement du tribunal' })
    expect(byKey(entries, 'union-end-u1')).toBeUndefined()
  })
})
