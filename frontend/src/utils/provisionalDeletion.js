import { dateLocale } from '../i18n/index.js'

export const PROVISIONAL_DAYS = 30
const DAY_MS = 24 * 60 * 60 * 1000

export function deletionDayAfter(visit) {
  const time = visit ? new Date(visit).getTime() : NaN
  return Number.isNaN(time) ? null : new Date(time + PROVISIONAL_DAYS * DAY_MS)
}

export function formatDay(value) {
  const date = value ? new Date(value) : null
  if (!date || Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat(dateLocale, { day: 'numeric', month: 'long' }).format(date).replaceAll(' ', ' ')
}
