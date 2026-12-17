import { useId } from 'react'

/**
 * One choice among a few, all visible at once: a role, a privacy level, a date precision. Built on native radio buttons, so the arrow keys move the choice and Tab leaves the group. For more than five options, or options that need no comparison, use a select.
 *
 * @param {object} props
 * @param {string} props.label What the choice is about, read before the options; always visible.
 * @param {{ value: string, label: string, description?: string, disabled?: boolean }[]} props.options The options, in order; a description is one short line under the label.
 * @param {string} [props.value] The value of the chosen option; none is chosen when it is missing.
 * @param {(value: string) => void} [props.onChange] Called with the value of the option chosen.
 * @param {string} [props.name] The name shared by the radio buttons, for a form; one is made up when it is missing.
 * @param {'list' | 'cards'} [props.variant='list'] A list of rows, or cards with a border for two or three options that each need a description.
 * @param {string} [props.hint] A short help line under the options.
 * @param {string} [props.error] The error, in plain words, saying what to choose. Marks the group invalid.
 * @param {boolean} [props.disabled=false] The whole group can be read but not changed.
 * @param {string} [props.className] Extra classes on the group.
 */
export default function RadioGroup({ label, options, value, onChange, name, variant = 'list', hint, error, disabled = false, className = '' }) {
  const autoId = useId()
  const groupName = name || autoId
  const noteId = `${autoId}-note`
  const note = error || hint
  const classes = ['pz-radio-group', variant === 'cards' && 'pz-radio-group--cards', className].filter(Boolean).join(' ')
  return (
    <fieldset className={classes} role="radiogroup" aria-invalid={error ? true : undefined} aria-describedby={note ? noteId : undefined} disabled={disabled}>
      <legend className="pz-label">{label}</legend>
      <div className="pz-radio-options">
        {options.map((option) => {
          const id = `${autoId}-${option.value}`
          return (
            <label key={option.value} className="pz-radio" htmlFor={id}>
              <input
                id={id}
                type="radio"
                name={groupName}
                value={option.value}
                checked={value === undefined ? undefined : value === option.value}
                disabled={option.disabled}
                onChange={() => onChange?.(option.value)}
                aria-describedby={option.description ? `${id}-description` : undefined}
              />
              <span className="pz-radio-text">
                <span className="pz-radio-label">{option.label}</span>
                {option.description && <span id={`${id}-description`} className="pz-radio-description">{option.description}</span>}
              </span>
            </label>
          )
        })}
      </div>
      {error ? <p id={noteId} className="pz-field-error" role="alert">{error}</p> : hint ? <p id={noteId} className="pz-hint">{hint}</p> : null}
    </fieldset>
  )
}
