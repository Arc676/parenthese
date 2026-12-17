import { describe, expect, it } from 'vitest'

import { createdPrecisions, personPrecisionResets, typedDatePrecisionSchema, unionPrecisionResets } from '../src/lib/date-precision'

const d = (iso: string) => new Date(`${iso}T00:00:00.000Z`)

describe('précision d’une date corrigée à la main', () => {
  const current = { birthDate: d('1879-01-01'), deathDate: d('1950-05-02') }

  it('une date changée perd sa précision, une date renvoyée telle quelle la garde', () => {
    expect(personPrecisionResets(current, { birthDate: d('1880-03-12'), deathDate: d('1950-05-02') }))
      .toEqual({ birthDatePrecision: null, birthDateEnd: null })
    expect(personPrecisionResets(current, { birthDate: d('1879-01-01') })).toEqual({})
    expect(personPrecisionResets(current, { deathDate: null })).toEqual({ deathDatePrecision: null, deathDateEnd: null })
    expect(personPrecisionResets(current, {})).toEqual({})
  })

  it('mariage', () => {
    const union = { startDate: d('1905-01-01'), endDate: null }
    expect(unionPrecisionResets(union, { startDate: d('1906-01-01') })).toEqual({ startDatePrecision: null })
    expect(unionPrecisionResets(union, { startDate: d('1905-01-01') })).toEqual({})
    expect(unionPrecisionResets(union, {})).toEqual({})
  })

  it('fin d’union', () => {
    const union = { startDate: d('2002-01-01'), endDate: d('2005-01-01') }
    expect(unionPrecisionResets(union, { endDate: d('2006-01-01') })).toEqual({ endDatePrecision: null })
    expect(unionPrecisionResets(union, { endDate: null })).toEqual({ endDatePrecision: null })
    expect(unionPrecisionResets(union, { endDate: d('2005-01-01') })).toEqual({})
  })
})

describe('précision tapée dans la fiche (« vers 1920 », « mars 1950 »)', () => {
  const current = { birthDate: d('1879-01-01'), deathDate: null }

  it('remplace la précision d’avant, et la fin d’une période lue dans un GEDCOM', () => {
    expect(personPrecisionResets(current, { birthDate: d('1920-01-01') }, { birthDatePrecision: 'about' }))
      .toEqual({ birthDatePrecision: 'about', birthDateEnd: null })
    expect(personPrecisionResets(current, { birthDate: d('1950-03-01') }, { birthDatePrecision: 'month' }))
      .toEqual({ birthDatePrecision: 'month', birthDateEnd: null })
  })

  it('une date redevenue exacte efface la précision, sans précision tapée rien ne change', () => {
    expect(personPrecisionResets(current, { birthDate: d('1879-01-01') }, { birthDatePrecision: null }))
      .toEqual({ birthDatePrecision: null, birthDateEnd: null })
    expect(personPrecisionResets(current, { birthDate: d('1879-01-01') }, {})).toEqual({})
    expect(personPrecisionResets(null, {}, { deathDatePrecision: 'about' })).toEqual({ deathDatePrecision: 'about', deathDateEnd: null })
  })
})

describe('vers, avant, après, entre tapés dans la fiche (choix 03)', () => {
  const current = { birthDate: d('1879-01-01'), deathDate: null }

  it('accepte avant, après, entre, et refuse ce que la fiche ne sait pas dire', () => {
    for (const value of ['about', 'month', 'before', 'after', 'between', null]) expect(typedDatePrecisionSchema.safeParse(value).success).toBe(true)
    for (const value of ['estimated', 'from', 'exact']) expect(typedDatePrecisionSchema.safeParse(value).success).toBe(false)
  })

  it('« entre » écrit la fin de la période, les autres la vident', () => {
    expect(personPrecisionResets(current, { birthDate: d('1900-01-01') }, { birthDatePrecision: 'between', birthDateEnd: '1910-01-01' }))
      .toEqual({ birthDatePrecision: 'between', birthDateEnd: d('1910-01-01') })
    expect(personPrecisionResets(current, { deathDate: d('1945-07-14') }, { deathDatePrecision: 'after', deathDateEnd: '1950-01-01' }))
      .toEqual({ deathDatePrecision: 'after', deathDateEnd: null })
  })

  it('à la création, la précision et la fin suivent la date', () => {
    expect(createdPrecisions({ birthDate: '1900-01-01', birthDatePrecision: 'between', birthDateEnd: '1910-01-01', deathDate: '1945-01-01', deathDatePrecision: 'after' }))
      .toEqual({ birthDatePrecision: 'between', birthDateEnd: d('1910-01-01'), deathDatePrecision: 'after', deathDateEnd: null })
    expect(createdPrecisions({ birthDatePrecision: 'between', birthDateEnd: '1910-01-01' }))
      .toEqual({ birthDatePrecision: null, birthDateEnd: null, deathDatePrecision: null, deathDateEnd: null })
  })
})
