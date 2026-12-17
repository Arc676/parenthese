export default function SegmentedChoice({ options, value, onChange, className = '', labelledBy, label }) {
  const onKeyDown = (e) => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return
    e.preventDefault()
    const index = options.findIndex((option) => option.value === value)
    const step = e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 1
    const next = options[(index + step + options.length) % options.length]
    onChange(next.value)
    e.currentTarget.parentElement?.querySelector(`[data-value="${String(next.value)}"]`)?.focus()
  }
  return (
    <div className={`pz-tabs ${className}`.trim()} role="radiogroup" aria-labelledby={labelledBy} aria-label={label}>
      {options.map((option) => (
        <button
          key={String(option.value)}
          type="button"
          role="radio"
          data-value={String(option.value)}
          aria-checked={value === option.value}
          tabIndex={value === option.value ? 0 : -1}
          className={`pz-tab ${value === option.value ? 'is-active' : ''}`}
          onClick={() => onChange(option.value)}
          onKeyDown={onKeyDown}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}
