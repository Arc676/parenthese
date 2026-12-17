import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronDown, Globe } from 'lucide-react'
import { LANGUAGES, LOCALES, locale, setLocale, t } from '../../i18n/index.js'

const GAP = 6
const MARGIN = 8

function LanguageSwitch({ className = '' }) {
  const [open, setOpen] = useState(false)
  const [focusIndex, setFocusIndex] = useState(0)
  const [position, setPosition] = useState(null)
  const triggerRef = useRef(null)
  const listRef = useRef(null)
  const menuId = useId()

  const openAt = (index) => {
    setFocusIndex(index)
    setPosition(null)
    setOpen(true)
  }

  const close = (refocus) => {
    setOpen(false)
    if (refocus) triggerRef.current?.focus({ preventScroll: true })
  }

  useLayoutEffect(() => {
    if (!open) return undefined
    const place = () => {
      const trigger = triggerRef.current?.getBoundingClientRect()
      const list = listRef.current?.getBoundingClientRect()
      if (!trigger || !list) return
      const above = trigger.top - GAP - list.height
      const top = above >= MARGIN || trigger.bottom + GAP + list.height > window.innerHeight - MARGIN
        ? Math.max(MARGIN, above)
        : trigger.bottom + GAP
      const left = Math.min(Math.max(MARGIN, trigger.right - list.width), window.innerWidth - list.width - MARGIN)
      setPosition({ top, left })
    }
    place()
    document.addEventListener('scroll', place, true)
    window.addEventListener('resize', place)
    return () => {
      document.removeEventListener('scroll', place, true)
      window.removeEventListener('resize', place)
    }
  }, [open])

  const placed = Boolean(position)
  useEffect(() => {
    if (!open || !placed) return
    listRef.current?.querySelectorAll('[role="menuitemradio"]')[focusIndex]?.focus({ preventScroll: true })
  }, [open, placed, focusIndex])

  useEffect(() => {
    if (!open) return undefined
    const outside = (event) => {
      if (!listRef.current?.contains(event.target) && !triggerRef.current?.contains(event.target)) setOpen(false)
    }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [open])

  const activeIndex = LOCALES.indexOf(locale)

  const onTriggerKeyDown = (event) => {
    if (event.key === 'ArrowDown' || event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      openAt(activeIndex)
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      openAt(LOCALES.length - 1)
    }
  }

  const onListKeyDown = (event) => {
    event.stopPropagation()
    const last = LOCALES.length - 1
    const moves = {
      ArrowDown: focusIndex === last ? 0 : focusIndex + 1,
      ArrowUp: focusIndex === 0 ? last : focusIndex - 1,
      Home: 0,
      End: last,
    }
    if (event.key in moves) {
      event.preventDefault()
      setFocusIndex(moves[event.key])
    } else if (event.key === 'Escape') {
      event.preventDefault()
      close(true)
    } else if (event.key === 'Tab') {
      event.preventDefault()
      close(true)
    }
  }

  const choose = (code) => {
    if (code === locale) close(true)
    else setLocale(code)
  }

  return (
    <div className={`pz-lang ${className}`.trim()} translate="no">
      <button
        ref={triggerRef}
        type="button"
        className={`pz-lang-trigger${open ? ' is-open' : ''}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={t('Langue : {langue}', { langue: LANGUAGES[locale].name })}
        onClick={() => (open ? close(false) : openAt(activeIndex))}
        onKeyDown={onTriggerKeyDown}
      >
        <Globe size={16} strokeWidth={1.8} aria-hidden="true" />
        <span>{locale.toUpperCase()}</span>
        <ChevronDown size={14} strokeWidth={1.8} aria-hidden="true" className="pz-lang-chevron" />
      </button>
      {open && createPortal(
        <div
          ref={listRef}
          id={menuId}
          className="pz-menu pz-lang-menu"
          role="menu"
          aria-label={t('Langue')}
          translate="no"
          style={position ? { top: `${position.top}px`, left: `${position.left}px` } : { visibility: 'hidden' }}
          onKeyDown={onListKeyDown}
          onMouseDown={(event) => event.stopPropagation()}
        >
          {LOCALES.map((code, index) => {
            const isActive = code === locale
            return (
              <button
                key={code}
                type="button"
                role="menuitemradio"
                aria-checked={isActive}
                tabIndex={index === focusIndex ? 0 : -1}
                lang={code}
                className={`pz-menu-item${isActive ? ' is-active' : ''}`}
                onClick={() => choose(code)}
              >
                <span className="pz-lang-name">{LANGUAGES[code].name}</span>
                {isActive && <Check size={16} strokeWidth={2} aria-hidden="true" />}
              </button>
            )
          })}
        </div>,
        document.body,
      )}
    </div>
  )
}

export default LanguageSwitch
