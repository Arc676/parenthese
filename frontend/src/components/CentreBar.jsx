import { useEffect, useId, useRef, useState } from 'react'
import { Check, ChevronDown, Crosshair } from 'lucide-react'
import { locale, t } from '../i18n/index.js'
import { AUTO_DEPTH, DIRECT_LINE } from './galaxy/centredView'
import './CentreBar.css'

const lower = (text) => (locale === 'de' ? text : text.toLowerCase())

function DepthMenu({ depth, total, onDepthChange }) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  const buttonId = useId()
  useEffect(() => {
    if (!open) return undefined
    const close = (event) => { if (!ref.current?.contains(event.target)) setOpen(false) }
    const escape = (event) => { if (event.key === 'Escape') setOpen(false) }
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', escape)
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', escape) }
  }, [open])
  const depths = [
    { value: DIRECT_LINE, title: t('Ascendants et descendants') },
    { value: AUTO_DEPTH, title: t('La famille') },
    { value: Infinity, title: t('Tout l’arbre ({n})', { n: new Intl.NumberFormat(locale).format(total) }) },
  ]
  const current = depths.find((d) => d.value === depth) || depths[1]
  return (
    <div className="centre-depth" ref={ref}>
      <button type="button" id={buttonId} className={`centre-link centre-depth-button${open ? ' is-open' : ''}`} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <span className="centre-depth-prefix">{t('Afficher :')}</span>
        <span className="centre-link-name">{lower(current.title)}</span>
        <ChevronDown size={15} strokeWidth={1.8} aria-hidden="true" />
      </button>
      {open && (
        <div className="centre-depth-menu pz-menu" role="menu" aria-labelledby={buttonId}>
          {depths.map((d) => (
            <button
              key={String(d.value)}
              type="button"
              role="menuitemradio"
              aria-checked={d.value === current.value}
              className={`pz-menu-item${d.value === current.value ? ' is-active' : ''}`}
              onClick={() => { setOpen(false); if (d.value !== current.value) onDepthChange(d.value) }}
            >
              <span className="centre-depth-label">{d.title}</span>
              {d.value === current.value && <Check size={16} strokeWidth={2} aria-hidden="true" />}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

export default function CentreBar({ home, current, depth, total, onDepthChange, lowered = false, onRecentre, onFrame, onLeave }) {
  const backLabel = home.isSelf ? t('Revenir à moi') : t('Revenir au début')
  const go = async (id) => {
    if ((await onLeave()) === false) return
    if (id === (current?.id ?? home.id)) onFrame(id)
    else onRecentre(id)
  }
  return (
    <>
    <nav className={`centre-bar${lowered ? ' centre-bar--lowered' : ''}`} aria-label={t('Au centre de l’arbre')}>
      <div className="centre-fil">
        <button
          type="button"
          className={`centre-link${current ? '' : ' is-current'}`}
          aria-current={current ? undefined : 'page'}
          onClick={() => go(home.id)}
        >
          <span className="centre-link-name">{home.name}</span>
        </button>
        {current && (
          <>
            <span className="centre-sep" aria-hidden="true">›</span>
            <button type="button" className="centre-link is-current" aria-current="page" onClick={() => go(current.id)}>
              <span className="centre-link-name">{current.name}</span>
              {current.label && <span className="centre-link-kin">{current.label}</span>}
            </button>
          </>
        )}
      </div>
      <DepthMenu depth={depth} total={total} onDepthChange={onDepthChange} />
    </nav>
    {current && (
      <button type="button" className="back-to-self" aria-label={backLabel} onClick={() => onRecentre(home.id)}>
        <span className="back-to-self-icon" aria-hidden="true"><Crosshair size={20} strokeWidth={1.8} /></span>
        <span className="back-to-self-label" aria-hidden="true">{backLabel}</span>
      </button>
    )}
    </>
  )
}
