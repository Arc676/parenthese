import { useRef } from 'react'

/**
 * Tabs in a track, the chosen one in white. The arrow keys move between tabs. Pair each tab with an element of role tabpanel whose id is `${id}-panel` and which is labelled by `${id}-tab`.
 *
 * @param {object} props
 * @param {{ id: string, label: string, count?: number, disabled?: boolean }[]} props.tabs The tabs, in order; count is shown after the label.
 * @param {string} props.value The id of the chosen tab.
 * @param {(id: string) => void} props.onChange Called with the id of the tab chosen.
 * @param {string} props.label What the tabs switch between, for screen readers.
 * @param {string} [props.className] Extra classes on the track.
 */
export default function Tabs({ tabs, value, onChange, label, className = '' }) {
  const refs = useRef({})
  const enabled = tabs.filter((t) => !t.disabled)
  const move = (step) => {
    const i = enabled.findIndex((t) => t.id === value)
    const next = enabled[(i + step + enabled.length) % enabled.length]
    onChange?.(next.id)
    refs.current[next.id]?.focus()
  }
  const onKeyDown = (e) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); move(1) }
    if (e.key === 'ArrowLeft') { e.preventDefault(); move(-1) }
  }
  return (
    <div role="tablist" aria-label={label} className={['pz-tabs', className].filter(Boolean).join(' ')} onKeyDown={onKeyDown}>
      {tabs.map((t) => (
        <button
          key={t.id}
          ref={(el) => { refs.current[t.id] = el }}
          type="button"
          role="tab"
          id={`${t.id}-tab`}
          aria-selected={t.id === value}
          aria-controls={`${t.id}-panel`}
          tabIndex={t.id === value ? 0 : -1}
          disabled={t.disabled}
          className="pz-tab"
          onClick={() => onChange?.(t.id)}
        >
          {t.label}{t.count != null && ` · ${t.count}`}
        </button>
      ))}
    </div>
  )
}
