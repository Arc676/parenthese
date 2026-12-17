import { keepUnchangedBounds } from './dateInput.js'

export const endReasonFor = (married, reason) => (!married && reason === 'divorce' ? 'separation' : reason)

const storedBound = (date, precision) => (date ? { date, precision: precision || null } : null)

export function unionUpdate({ union, span, married, endReason, place }) {
  const bounds = keepUnchangedBounds(span, storedBound(union.startDate, union.startDatePrecision), storedBound(union.endDate, union.endDatePrecision))
  if (!bounds) return null
  const reasonShown = Boolean(bounds.end) || Boolean(union.endReason)
  const reason = reasonShown ? endReasonFor(married, endReason) || null : null
  const payload = { unionType: married ? 'mariage' : 'union', startPlace: String(place ?? '').trim() || null }
  if (bounds.startChanged) Object.assign(payload, { startDate: bounds.start?.date || null, startDatePrecision: bounds.start?.precision || null })
  if (bounds.endChanged) Object.assign(payload, { endDate: bounds.end?.date || null, endDatePrecision: bounds.end?.precision || null })
  if (reason !== (union.endReason || null)) payload.endReason = reason
  const yearOf = (bound) => (bound?.date ? Number(String(bound.date).slice(0, 4)) : null)
  return { payload, bounds, reason, startYear: yearOf(bounds.start), endYear: yearOf(bounds.end) }
}
