import PzBusy from '../components/PzBusy.jsx'

/**
 * The button of Parenthèse: a pill, as tall as a field so they line up. One primary button per window.
 *
 * @param {object} props
 * @param {'primary' | 'secondary' | 'soft' | 'accent' | 'ghost' | 'danger' | 'danger-ghost'} [props.variant='primary'] What the button weighs: primary for the one action of a window, secondary or ghost beside it, danger for what cannot be undone.
 * @param {'default' | 'small'} [props.size='default'] Small buttons sit in lists and toolbars, never alone at the foot of a window.
 * @param {boolean} [props.block=false] Takes the full width of its container, for the action of a phone sheet.
 * @param {boolean} [props.iconOnly=false] A square button holding only an icon; give it an aria-label.
 * @param {boolean} [props.loading=false] The label gives way to three breathing dots and the button waits; its width does not change.
 * @param {string} [props.loadingLabel] What a screen reader hears while the button waits.
 * @param {boolean} [props.disabled=false] The action is not available yet.
 * @param {'button' | 'submit' | 'reset'} [props.type='button'] The HTML type.
 * @param {import('react').ReactNode} props.children The label, and an icon before it if needed.
 * @param {object} [props.rest] Any other prop (onClick, form, aria-label…) goes to the button element.
 */
export default function Button({ variant = 'primary', size = 'default', block = false, iconOnly = false, loading = false, loadingLabel, disabled = false, type = 'button', className = '', children, ...rest }) {
  const classes = ['pz-btn', `pz-btn--${variant}`, size === 'small' && 'pz-btn--sm', block && 'pz-btn--block', iconOnly && 'pz-btn--icon', className].filter(Boolean).join(' ')
  return (
    <button type={type} className={classes} disabled={disabled || loading} aria-busy={loading || undefined} {...rest}>
      {loading ? <PzBusy busy busyLabel={loadingLabel}>{children}</PzBusy> : children}
    </button>
  )
}
