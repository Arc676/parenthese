import { useEffect, useEffectEvent, useId, useRef } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import Button from './Button.jsx'
import { dialogStack, nextFocus } from './dialogStack.js'

const stop = (e) => e.stopPropagation()

/**
 * A window above the page, set apart by the scrim behind it and its 1 px hairline, never by a shadow. On a phone it becomes a sheet docked at the bottom.
 * Escape and a click on the scrim close it; only the window on top answers them. The keyboard stays inside the window, and the focus goes back where it was when the window closes.
 *
 * @param {object} props
 * @param {boolean} props.open Whether the window is shown.
 * @param {() => void} props.onClose Called by the close button, Escape and the scrim.
 * @param {import('react').ReactNode} props.title The title of the window, in Newsreader.
 * @param {import('react').ReactNode} [props.eyebrow] A short line above the title that says where the window comes from.
 * @param {string} [props.description] One or two sentences under the title.
 * @param {import('react').ReactNode} [props.actions] The buttons at the foot, the primary one last.
 * @param {boolean} [props.wide=false] 680 px instead of 520 px, for a window holding a list or a table.
 * @param {boolean} [props.nested=false] Opened from another window: it stacks above it, and Escape or its scrim close it alone.
 * @param {boolean} [props.busy=false] An action is under way: the close button, Escape and the scrim do nothing.
 * @param {() => void} [props.onEscape] Called by Escape instead of onClose, when Escape steps back inside the window first.
 * @param {string} [props.className] Extra classes on the window.
 * @param {string} [props.closeLabel='Fermer'] The accessible name of the close button.
 * @param {import('react').Ref<HTMLElement>} [props.ref] The window element.
 * @param {import('react').ReactNode} [props.children] The body of the window.
 */
export default function Dialog({ open, onClose, title, eyebrow, description, actions, wide = false, nested = false, busy = false, onEscape, className, closeLabel = 'Fermer', ref, children }) {
  const titleId = useId()
  const box = useRef(null)
  const escape = useEffectEvent(() => { if (!busy) (onEscape ?? onClose)?.() })
  useEffect(() => {
    if (!open) return undefined
    const entry = {}
    const previous = document.activeElement
    dialogStack.push(entry)
    if (!box.current?.contains(document.activeElement)) box.current?.focus()
    const onKey = (e) => {
      if (!dialogStack.isTop(entry)) return
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopImmediatePropagation()
        escape()
      }
      if (e.key === 'Tab' && box.current) {
        const target = nextFocus(box.current, document.activeElement, e.shiftKey)
        if (target) { e.preventDefault(); target.focus() }
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => {
      window.removeEventListener('keydown', onKey, true)
      dialogStack.remove(entry)
      if (previous?.isConnected) previous.focus()
    }
  }, [open])
  if (!open) return null
  const setRef = (el) => {
    box.current = el
    if (typeof ref === 'function') ref(el)
    else if (ref) ref.current = el
  }
  return createPortal(
    <div
      className={['pz-overlay', nested && 'pz-overlay--nested'].filter(Boolean).join(' ')}
      onClick={stop}
      onKeyDown={stop}
      onPointerDown={stop}
      onMouseDown={(e) => { e.stopPropagation(); if (e.target === e.currentTarget && !busy) onClose?.() }}
    >
      <div ref={setRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={titleId} className={['pz-modal', wide && 'pz-modal--wide', className].filter(Boolean).join(' ')}>
        <div className="pz-modal-head">
          {eyebrow && <p className="pz-eyebrow">{eyebrow}</p>}
          <h2 id={titleId} className="pz-title">{title}</h2>
          {description && <p className="pz-sub">{description}</p>}
        </div>
        <Button variant="ghost" iconOnly className="pz-modal-close" aria-label={closeLabel} onClick={onClose} disabled={busy}><X size={20} aria-hidden="true" /></Button>
        {children}
        {actions && <div className="pz-modal-actions">{actions}</div>}
      </div>
    </div>,
    document.body,
  )
}
