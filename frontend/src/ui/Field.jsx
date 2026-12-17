import { useId } from 'react'

/**
 * A text field with its label above, an optional hint below, and the error that replaces the hint when the value is wrong.
 *
 * @param {object} props
 * @param {string} props.label What the field asks for, always visible; a placeholder never replaces it.
 * @param {string} [props.hint] A short help line under the field.
 * @param {string} [props.error] The error, in plain words, saying how to fix it. Marks the field invalid.
 * @param {boolean} [props.multiline=false] A textarea, for notes and stories.
 * @param {boolean} [props.disabled=false] The field can be read but not changed.
 * @param {string} [props.id] The id of the input; one is made up when it is missing.
 * @param {string} [props.className] Extra classes on the wrapper.
 * @param {object} [props.rest] Any other prop (value, onChange, type, name, required, rows…) goes to the input or textarea.
 */
export default function Field({ label, hint, error, multiline = false, disabled = false, id, className = '', ...rest }) {
  const autoId = useId()
  const inputId = id || autoId
  const noteId = `${inputId}-note`
  const note = error || hint
  const Control = multiline ? 'textarea' : 'input'
  return (
    <div className={['pz-field', className].filter(Boolean).join(' ')}>
      <label htmlFor={inputId}>{label}</label>
      <Control id={inputId} disabled={disabled} aria-invalid={error ? true : undefined} aria-describedby={note ? noteId : undefined} {...rest} />
      {error ? <p id={noteId} className="pz-field-error" role="alert">{error}</p> : hint ? <p id={noteId} className="pz-hint">{hint}</p> : null}
    </div>
  )
}
