import { useState } from 'react'
import { t } from '../i18n/index.js'
import { capitalized } from '../utils/familyAsk.js'
import { dateEntryToText, dateToInputText, describeEntry, formatDigitsAsDate, parseDateEntry, qualifierOf } from '../utils/dateInput.js'

export default function DateField({ id, value, precision = null, end = null, warning = '', onChange, className = '' }) {
  const [text, setText] = useState(() => dateEntryToText(value, precision, undefined, end))
  const [touched, setTouched] = useState(false)
  const resolved = parseDateEntry(text)
  const invalid = resolved === undefined

  const settle = () => {
    if (invalid) {
      setTouched(true)
      return
    }
    setText(dateEntryToText(resolved.date, resolved.precision, undefined, resolved.end))
  }

  const reading = !invalid && resolved.date && qualifierOf(resolved.precision) !== 'exact'
    ? capitalized(describeEntry(resolved.date, resolved.precision, resolved.end))
    : ''

  return (
    <span className="pz-date">
      <input
        id={id}
        type="text"
        className={className}
        value={text}
        placeholder={t('{exemple} ou après 1945', { exemple: dateToInputText('1928-03-14') })}
        aria-invalid={(touched && invalid) || undefined}
        onChange={(e) => {
          const next = formatDigitsAsDate(e.target.value)
          setText(next)
          const found = parseDateEntry(next)
          if (found === undefined) return
          setTouched(false)
          onChange(found.date, found.precision, found.end ?? null)
        }}
        onBlur={settle}
      />
      {touched && invalid && <span className="pz-date-hint" role="status">{t('Une année (1950), une date ({exemple}), un mois (mars 1950), « vers 1920 », « après 1945 » ou « entre 1900 et 1910 »', { exemple: dateToInputText('1950-03-12') })}</span>}
      {!(touched && invalid) && warning && <span className="pz-date-hint" role="status">{warning}</span>}
      {!(touched && invalid) && !warning && reading && <span className="pz-date-reading" role="status">{reading}</span>}
    </span>
  )
}
