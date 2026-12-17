import { Lock } from 'lucide-react'
import { t } from '../i18n/index.js'
import { deceasedLabel } from '../utils/lifeStatus.js'
import SegmentedChoice from './SegmentedChoice.jsx'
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
  const note = deceased ? null : privacyNote(name, sex, discreet)
  return (
    <>
      <SegmentedChoice options={options} value={deceased} onChange={onChange} className={className} labelledBy={labelledBy} />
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
