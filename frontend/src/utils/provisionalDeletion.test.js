import { describe, expect, it } from 'vitest'
import { deletionDayAfter, formatDay } from './provisionalDeletion.js'

describe('date de suppression d’un arbre sans compte', () => {
  it('30 jours après la visite', () => {
    expect(deletionDayAfter('2026-11-05T10:00:00.000Z').toISOString()).toBe('2026-12-05T10:00:00.000Z')
  })

  it('rien sans visite ou avec une date illisible', () => {
    expect(deletionDayAfter(null)).toBeNull()
    expect(deletionDayAfter('pas une date')).toBeNull()
    expect(formatDay(null)).toBe('')
    expect(formatDay('pas une date')).toBe('')
  })

  it('le jour et le mois ne se séparent pas', () => {
    expect(formatDay('2026-12-05T10:00:00.000Z')).toBe('5 décembre')
  })
})
