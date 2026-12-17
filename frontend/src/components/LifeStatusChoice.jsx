import { Lock } from 'lucide-react'
import { t } from '../i18n/index.js'
import { deceasedLabel } from '../utils/lifeStatus.js'
import './WhoSeesDialog.css'

function privacyNote(name, sex, discreet) {
  if (discreet) {
    return name
      ? t('Avec le lien de l’arbre, la famille ne verra que le prénom de {name} et sa place. Aucun moteur de recherche ne peut trouver sa fiche.', { name })
      : t('Avec le lien de l’arbre, la famille ne verra que son prénom et sa place. Aucun moteur de recherche ne peut trouver sa fiche.')
  }
  if (!name) return null
  if (sex === 'female') return t('Seules les personnes qui ont le lien de l’arbre verront {name}. Aucun moteur de recherche ne peut la trouver.', { name })
  if (sex === 'male') return t('Seules les personnes qui ont le lien de l’arbre verront {name}. Aucun moteur de recherche ne peut le trouver.', { name })
  return t('Seules les personnes qui ont le lien de l’arbre verront {name}. Aucun moteur de recherche ne peut trouver sa fiche.', { name })
}

export default function LifeStatusChoice({ deceased, sex, name = '', onChange, onWhoSees, className = '', labelledBy, discreet = false }) {
  const options = [
    { value: false, label: t('En vie') },
    { value: true, label: deceasedLabel(sex) },
  ]
  const onKeyDown = (e) => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return
    e.preventDefault()
    onChange(!deceased)
    const next = e.currentTarget.parentElement?.querySelector(`[data-value="${String(!deceased)}"]`)
    next?.focus()
  }
  const note = deceased ? null : privacyNote(name, sex, discreet)
  return (
    <>
      <div className={`pz-tabs ${className}`.trim()} role="radiogroup" aria-labelledby={labelledBy}>
        {options.map(({ value, label }) => (
          <button
            key={String(value)}
            type="button"
            role="radio"
            data-value={String(value)}
            aria-checked={deceased === value}
            tabIndex={Boolean(deceased) === value ? 0 : -1}
            className={`pz-tab ${deceased === value ? 'is-active' : ''}`}
            onClick={() => onChange(value)}
            onKeyDown={onKeyDown}
          >
            {label}
          </button>
        ))}
      </div>
      {!deceased && (note || onWhoSees) && (
        <p className="pz-small wsd-note">
          <Lock size={14} strokeWidth={2} aria-hidden="true" className="wsd-note-ic" />
          <span>
            {note}
            {onWhoSees && (
              <>
                {note && ' '}
                <button type="button" className="pz-link wsd-note-link" onClick={onWhoSees}>{t('Qui voit l’arbre ?')}</button>
              </>
            )}
          </span>
        </p>
      )}
    </>
  )
}
