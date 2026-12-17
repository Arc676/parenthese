import { useState } from 'react'
import { t } from '../i18n/index.js'
import { dateSpanToText, dateToInputText } from '../utils/dateInput.js'

export default function DateSpanField({ id, label, text, span, readback, onChange, inputRef, placeholder, showError = false }) {
  const [touched, setTouched] = useState(false)
  const wrong = span.status === 'invalid' || span.status === 'reversed'
  const shown = (touched || showError) && wrong
  const message = span.status === 'reversed'
    ? t('La fin est avant le début.')
    : t('Je n’ai pas compris cette date. Essayez {year} ou {date}.', { year: '1998', date: dateToInputText('1998-05-12') })
  return (
    <div className="pz-field">
      <label htmlFor={id}>{label}</label>
      <span className="pz-date">
        <input
          id={id}
          ref={inputRef}
          type="text"
          autoComplete="off"
          value={text}
          placeholder={placeholder}
          aria-invalid={shown || undefined}
          aria-describedby={`${id}-read`}
          onChange={(e) => { setTouched(false); onChange(e.target.value) }}
          onBlur={() => {
            if (wrong) setTouched(true)
            else if (span.status === 'ok') onChange(dateSpanToText(span.start, span.end))
          }}
        />
        <span id={`${id}-read`} className={shown ? 'pz-date-hint' : 'pz-hint'} role="status">
          {shown ? message : span.status === 'ok' ? readback : ''}
        </span>
      </span>
    </div>
  )
}
