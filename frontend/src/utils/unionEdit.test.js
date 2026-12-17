import { describe, expect, it } from 'vitest'
import { parseDateSpan } from './dateInput.js'
import { endReasonFor, unionUpdate } from './unionEdit.js'

const fr = { allowMonth: false, format: { order: 'dmy', sep: '/' } }
const blank = { startDate: '', startDatePrecision: null, endDate: '', endDatePrecision: null, endReason: null }
const edit = (union, text, extra = {}) => unionUpdate({ union: { ...blank, ...union }, span: parseDateSpan(text, fr), married: true, endReason: union.endReason || '', place: '', ...extra })

describe('enregistrer un couple', () => {
  it('une date illisible ou inversée bloque l’enregistrement', () => {
    expect(edit({}, '2005–2002')).toBeNull()
    expect(edit({}, 'bientôt')).toBeNull()
    expect(edit({}, '2002–2005')).not.toBeNull()
    expect(edit({}, '')).not.toBeNull()
  })

  it('une borne inchangée ne repart pas et garde sa précision d’origine', () => {
    const union = { startDate: '1900-01-01', startDatePrecision: 'before' }
    expect(edit(union, 'avant 1900').payload).not.toHaveProperty('startDate')
    const ended = edit(union, 'avant 1900–1920')
    expect(ended.payload).not.toHaveProperty('startDate')
    expect(ended.payload).not.toHaveProperty('startDatePrecision')
    expect(ended.payload).toMatchObject({ endDate: '1920-01-01', endDatePrecision: null })
    expect(ended.bounds.start).toEqual({ date: '1900-01-01', precision: 'before' })
    const estimated = edit({ startDate: '1998-01-01', startDatePrecision: 'estimated' }, 'vers 1998–2004')
    expect(estimated.payload).not.toHaveProperty('startDatePrecision')
    expect(estimated.bounds.start.precision).toBe('estimated')
  })

  it('une borne changée part avec sa nouvelle précision', () => {
    const changed = edit({ startDate: '1900-01-01', startDatePrecision: 'before', endDate: '1920-01-01' }, 'vers 1901–1920')
    expect(changed.payload).toMatchObject({ startDate: '1901-01-01', startDatePrecision: 'about' })
    expect(changed.payload).not.toHaveProperty('endDate')
    expect(edit({ startDate: '2002-01-01', endDate: '2005-01-01' }, '2002').payload).toMatchObject({ endDate: null, endDatePrecision: null })
  })

  it('une raison sans date de fin reste quand seule la date de début change', () => {
    const changed = edit({ startDate: '2002-01-01', endReason: 'divorce' }, '2003')
    expect(changed.payload).toMatchObject({ startDate: '2003-01-01' })
    expect(changed.payload).not.toHaveProperty('endReason')
    expect(changed.reason).toBe('divorce')
  })

  it('une union n’a pas de divorce, même sans date de fin', () => {
    expect(endReasonFor(false, 'divorce')).toBe('separation')
    expect(endReasonFor(true, 'divorce')).toBe('divorce')
    expect(endReasonFor(false, 'death')).toBe('death')
    const union = edit({ endReason: 'divorce' }, '', { married: false })
    expect(union.payload).toMatchObject({ unionType: 'union', endReason: 'separation' })
  })

  it('une raison choisie sans fin ni raison d’origine ne part pas', () => {
    expect(edit({}, '2002', { endReason: 'divorce' }).payload).not.toHaveProperty('endReason')
    expect(edit({}, '2002–2005', { endReason: 'divorce' }).payload).toMatchObject({ endReason: 'divorce' })
  })
})
