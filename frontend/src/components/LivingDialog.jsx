import { useState } from 'react'
import { Eye } from 'lucide-react'
import { t } from '../i18n/index.js'
import { livingPeople } from '../utils/familyView.js'
import { treeNameLabel } from '../utils/personName.js'
import { withEmphasis } from '../utils/richText.jsx'
import NoPhotoPortrait from './NoPhotoPortrait.jsx'
import PersonName from './PersonName.jsx'
import PortraitThumb from './PortraitThumb.jsx'
import './LivingDialog.css'
import { Button, Dialog } from '../ui'

export default function LivingDialog({ visible, people, onToggle, onPreview, onClose }) {
  const [busyId, setBusyId] = useState(null)

  if (!visible) return null
  const living = livingPeople(people)

  const toggle = async (person) => {
    setBusyId(person.id)
    try {
      await onToggle(person, person.discreet)
    } finally {
      setBusyId(null)
    }
  }

  return (
    <Dialog
      open
      nested
      onClose={onClose}
      className="lvd-card"
      closeLabel={t('Fermer')}
      eyebrow={t('Les personnes en vie')}
      title={withEmphasis(t('Qui la famille voit <em>en entier</em> ?'))}
      description={t('Une personne discrète n’a, pour la famille, que son prénom et sa place.')}
    >
      {living.length === 0 ? (
        <p className="pz-small">{t('Personne en vie dans l’arbre pour l’instant.')}</p>
      ) : (
        <ul className="lvd-list">
          {living.map((person) => {
            const shown = !person.discreet
            return (
              <li key={person.id} className={`lvd-row${shown ? ' is-shown' : ''}`}>
                <span className="lvd-avatar" aria-hidden="true">
                  {person.photo ? <PortraitThumb src={person.photo} crop={person.avatarCrop} /> : <NoPhotoPortrait person={person} />}
                </span>
                <span className="lvd-text">
                  <span className="lvd-name"><PersonName person={person} tree /></span>
                  <span className="pz-small">{[person.birthYear, shown ? t('toute sa fiche') : t('prénom seulement')].filter(Boolean).join(' · ')}</span>
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={shown}
                  aria-label={t('Montré en entier : {name}', { name: treeNameLabel(person) })}
                  className="lvd-switch"
                  disabled={busyId === person.id}
                  onClick={() => toggle(person)}
                >
                  <span className="lvd-knob" />
                </button>
              </li>
            )
          })}
        </ul>
      )}
      <Button variant="secondary" block onClick={onPreview}>
        <Eye size={17} strokeWidth={2} aria-hidden="true" />
        {t('Voir l’arbre comme la famille')}
      </Button>
    </Dialog>
  )
}
