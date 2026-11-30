import { useState } from 'react'
import { X } from 'lucide-react'
import './ProvisionalNotice.css'
import { t } from '../i18n/index.js'
import { deletionDayAfter, formatDay } from '../utils/provisionalDeletion.js'

function ProvisionalNotice({ lateVisitAt = null, onKeep, onDismiss }) {
  const [now] = useState(() => Date.now())
  const next = formatDay(deletionDayAfter(now))
  const missed = formatDay(deletionDayAfter(lateVisitAt))
  const text = missed
    ? t('Cet arbre allait être supprimé le {date}. Sans compte, il le sera le {next} si vous ne revenez pas avant.', { date: missed, next })
    : t('Sans compte, cet arbre sera supprimé le {date} si vous ne revenez pas avant.', { date: next })

  return (
    <div className={`provisional-notice${missed ? ' provisional-notice--urgent' : ''}`} role="status">
      <p className="provisional-notice-text">{text}</p>
      <button type="button" className="provisional-notice-keep" onClick={onKeep}>{t('Garder mon arbre')}</button>
      <button type="button" className="provisional-notice-close" onClick={onDismiss} aria-label={t('Fermer')}>
        <X size={16} strokeWidth={2} />
      </button>
    </div>
  )
}

export default ProvisionalNotice
