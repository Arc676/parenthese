import { z } from 'zod'

export const typedDatePrecisionSchema = z.enum(['about', 'month', 'before', 'after', 'between']).optional().nullable()
export const typedDateEndSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable()
export type TypedPrecisions = {
  birthDatePrecision?: string | null
  birthDateEnd?: string | null
  deathDatePrecision?: string | null
  deathDateEnd?: string | null
}

const sameDay = (a: Date | null | undefined, b: Date | null | undefined) =>
  (a ? a.toISOString().slice(0, 10) : null) === (b ? b.toISOString().slice(0, 10) : null)

const endOf = (precision: string | null | undefined, end: string | null | undefined) =>
  precision === 'between' && end ? new Date(`${end}T00:00:00.000Z`) : null

type PersonDates = { birthDate: Date | null; deathDate: Date | null }
type PrecisionColumns = { birthDatePrecision?: string | null; birthDateEnd?: Date | null; deathDatePrecision?: string | null; deathDateEnd?: Date | null }

export function createdPrecisions(data: TypedPrecisions & { birthDate?: string | null; deathDate?: string | null }) {
  const birthDatePrecision = data.birthDate ? data.birthDatePrecision ?? null : null
  const deathDatePrecision = data.deathDate ? data.deathDatePrecision ?? null : null
  return {
    birthDatePrecision,
    birthDateEnd: endOf(birthDatePrecision, data.birthDateEnd),
    deathDatePrecision,
    deathDateEnd: endOf(deathDatePrecision, data.deathDateEnd),
  }
}

export function personPrecisionResets(current: PersonDates | null, next: Partial<PersonDates>, typed: TypedPrecisions = {}) {
  const out: PrecisionColumns = {}
  const withTyped = () => {
    if (typed.birthDatePrecision !== undefined) {
      out.birthDatePrecision = typed.birthDatePrecision
      out.birthDateEnd = endOf(typed.birthDatePrecision, typed.birthDateEnd)
    }
    if (typed.deathDatePrecision !== undefined) {
      out.deathDatePrecision = typed.deathDatePrecision
      out.deathDateEnd = endOf(typed.deathDatePrecision, typed.deathDateEnd)
    }
    return out
  }
  if (!current) return withTyped()
  if (next.birthDate !== undefined && !sameDay(current.birthDate, next.birthDate)) {
    out.birthDatePrecision = null
    out.birthDateEnd = null
  }
  if (next.deathDate !== undefined && !sameDay(current.deathDate, next.deathDate)) {
    out.deathDatePrecision = null
    out.deathDateEnd = null
  }
  return withTyped()
}

type UnionDates = { startDate: Date | null; endDate: Date | null }

export function unionPrecisionResets(current: UnionDates | null, next: Partial<UnionDates>) {
  const out: { startDatePrecision?: null; endDatePrecision?: null } = {}
  if (!current) return out
  if (next.startDate !== undefined && !sameDay(current.startDate, next.startDate)) out.startDatePrecision = null
  if (next.endDate !== undefined && !sameDay(current.endDate, next.endDate)) out.endDatePrecision = null
  return out
}

export const unionDatePrecisionSchema = z.enum(['about', 'estimated', 'calculated', 'before', 'after']).optional().nullable()

export const unionEndReasonSchema = z.enum(['divorce', 'separation', 'death']).optional().nullable()
