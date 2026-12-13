import { useEffect, useState } from 'react'
import { Copy, EyeOff, KeyRound, Send, X } from 'lucide-react'
import './SettingsPanels.css'
import './LivingDialog.css'
import PzBusy from './PzBusy.jsx'
import { notify } from '../utils/notify.js'
import { t } from '../i18n/index.js'
import { buildInviteText } from '../utils/inviteText.js'
import { buildShareLink } from '../utils/shareKey.js'
import { copyText, shareText } from '../utils/copyText.js'
import { toOpaqueTreeId, trackAppEvent } from '../utils/analytics.js'
import { withEmphasis } from '../utils/richText.jsx'
import { Button, Field } from '../ui'

const InviteDialog = ({
  visible,
  treeId,
  shareUrl,
  knownPassword = '',
  saving,
  error,
  message,
  seasonal = false,
  onClose,
  onRotatePassword,
  onRememberPassword,
  onWhoSees,
  livingPrivacy = null,
  livingCount = 0,
  discreetCount = 0,
  onChooseLiving,
  onAnswerLiving,
}) => {
  const [answering, setAnswering] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [passwordMode, setPasswordMode] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [localError, setLocalError] = useState('')
  const [manualCopy, setManualCopy] = useState('')

  useEffect(() => {
    if (!visible) return undefined
    const onKeyDown = (e) => { if (e.key === 'Escape') onClose?.() }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [visible, onClose])

  useEffect(() => {
    if (!visible) return
    setPasswordMode('')
    setNewPassword('')
    setLocalError('')
    setManualCopy('')
  }, [knownPassword, visible])

  if (!visible) return null

  const shareLink = buildShareLink(shareUrl, knownPassword)
  const inviteText = knownPassword && shareUrl ? buildInviteText(shareLink, { seasonal }) : ''

  const handleSend = async (text) => {
    if (await shareText(text)) {
      setManualCopy('')
      notify(t('Message copié'))
    } else {
      setManualCopy(text)
    }
  }

  const handleCopy = async (value, label, what) => {
    if (await copyText(value)) {
      setManualCopy('')
      notify(label)
      trackAppEvent('share_copied', { what, tree_id: toOpaqueTreeId(treeId) })
    } else {
      setManualCopy(value)
    }
  }

  const closeForm = () => { setPasswordMode(''); setNewPassword(''); setLocalError('') }

  const handleSavePassword = async (e) => {
    e.preventDefault()
    setLocalError('')
    const password = newPassword.trim()
    if (passwordMode === 'remember') {
      if (!password) return
      if ((await onRememberPassword?.({ password }))?.ok) closeForm()
      return
    }
    if (password.length < 8) { setLocalError(t('Minimum 8 caractères.')); return }
    if ((await onRotatePassword?.({ password }))?.ok) closeForm()
  }

  return (
    <div className="pz-overlay contrib-overlay" onClick={() => onClose?.()}>
      <div
        className="pz-modal contrib-card invite-card"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="inviteTitle"
      >
        <div className="pz-modal-head">
          <h1 id="inviteTitle" className="pz-title">{withEmphasis(t("Partager <em>l'arbre</em>"))}</h1>
        </div>
        <Button variant="ghost" iconOnly className="pz-modal-close" onClick={onClose} aria-label={t('Fermer')}>
          <X size={18} strokeWidth={2} />
        </Button>

        <section className="contrib-block" aria-labelledby="invite-link-title">
          <h2 id="invite-link-title" className="contrib-block-title">{t("Le lien de l'arbre")}</h2>
          <div className="contrib-share-row">
            <span className="pz-sub contrib-share-value">{shareUrl ? shareUrl.replace(/^https?:\/\//, '') : t('Lien indisponible')}</span>
            {knownPassword ? (
              <Button variant="secondary" size="small" disabled={!shareLink} onClick={() => handleCopy(shareLink, t('Lien copié'), 'link')}><Copy size={15} strokeWidth={2} aria-hidden="true" />{t('Copier')}</Button>
            ) : (
              <Button variant="secondary" size="small" disabled={saving || passwordMode === 'remember'} onClick={() => setPasswordMode('remember')}><KeyRound size={15} strokeWidth={2} aria-hidden="true" />{t('Saisir le mot de passe')}</Button>
            )}
          </div>
          {passwordMode ? (
            <form className="pz-field contrib-share-edit" onSubmit={handleSavePassword}>
              <label htmlFor="invite-password">{passwordMode === 'remember' ? t('Mot de passe actuel') : t('Nouveau mot de passe')}</label>
              <input id="invite-password" type="text" value={newPassword} placeholder={passwordMode === 'remember' ? t('Celui déjà donné à la famille') : t('8 caractères minimum')} autoFocus autoComplete="off" onChange={(e) => setNewPassword(e.target.value)} />
              <div className="contrib-share-actions">
                <Button variant="ghost" size="small" onClick={closeForm}>{t('Annuler')}</Button>
                <Button type="submit" size="small" disabled={saving}><PzBusy busy={saving} busyLabel={t('Enregistrement en cours')}>{passwordMode === 'remember' ? t('Vérifier') : t('Enregistrer')}</PzBusy></Button>
              </div>
            </form>
          ) : (
            <div className="contrib-share-row">
              <span className="contrib-share-text">
                <span className="pz-label">{t('Mot de passe')}</span>
                <button type="button" className={`pz-sub contrib-share-secret${knownPassword && !showPassword ? ' is-hidden' : ''}`} onClick={() => setShowPassword((v) => !v)} disabled={!knownPassword} title={showPassword ? t('Cliquer pour masquer') : t('Cliquer pour révéler')}>{knownPassword || t('Pas encore enregistré')}</button>
              </span>
              {knownPassword && <Button variant="secondary" size="small" onClick={() => handleCopy(knownPassword, t('Mot de passe copié'), 'password')}>{t('Copier')}</Button>}
              <Button variant="secondary" size="small" disabled={saving} onClick={() => setPasswordMode('change')}>{t('Changer')}</Button>
            </div>
          )}
          {(passwordMode === 'remember' || !knownPassword) && (
            <p className="pz-small">
              {passwordMode === 'remember'
                ? t("Déjà donné à la famille ? Saisissez-le ici. Il est vérifié puis gardé, rien ne change pour ceux qui ont déjà ouvert l'arbre.")
                : t("Le lien ouvrira l'arbre sans rien taper.")}
            </p>
          )}
          {(localError || error) && <div className="pz-error" role="alert">{localError || error}</div>}
          {message && <div className="pz-success" role="status">{message}</div>}
          {inviteText && (
            <div className="contrib-send">
              <Button block onClick={() => handleSend(inviteText)}><Send size={17} strokeWidth={2} aria-hidden="true" />{t('Envoyer le lien')}</Button>
            </div>
          )}
        </section>

        {livingPrivacy && livingCount > 0 && (livingPrivacy.proposed ? (
          <div className="lvd-reminder">
            <span className="lvd-reminder-text pz-small">
              <EyeOff size={16} strokeWidth={2} aria-hidden="true" />
              {discreetCount === 0 ? t('Les vivants sont montrés en entier') : discreetCount === 1 ? t('1 vivant discret') : t('{n} vivants discrets', { n: discreetCount })}
            </span>
            <button type="button" className="pz-link wsd-note-link" onClick={onChooseLiving}>{t('Choisir')}</button>
          </div>
        ) : (
          <div className="lvd-ask" role="group" aria-labelledby="invite-living-title">
            <p id="invite-living-title" className="wsd-head">{t('Les personnes en vie')}</p>
            <p className="pz-small">{t('Jusqu’ici, la famille voit toute leur fiche. Rendues discrètes, elles n’ont pour la famille que leur prénom et leur place, et vous choisissez qui montrer en entier.')}</p>
            <div className="lvd-ask-actions">
              <Button size="small" disabled={answering} onClick={async () => { setAnswering(true); try { await onAnswerLiving?.(true) } finally { setAnswering(false) } }}>{t('Les rendre discrètes')}</Button>
              <Button variant="ghost" size="small" disabled={answering} onClick={async () => { setAnswering(true); try { await onAnswerLiving?.(false) } finally { setAnswering(false) } }}>{t('Garder toute leur fiche')}</Button>
            </div>
          </div>
        ))}

        {onWhoSees && (
          <p className="pz-small">
            <button type="button" className="pz-link wsd-note-link" onClick={onWhoSees}>{t('Qui voit l’arbre ?')}</button>
          </p>
        )}

        {manualCopy && (
          <Field multiline className="contrib-manual-copy" label={t('Copiez-le à la main')} id="invite-manual-copy" readOnly rows={manualCopy.includes('\n') ? 6 : 2} value={manualCopy} onFocus={(e) => e.target.select()} autoFocus />
        )}
      </div>
    </div>
  )
}

export default InviteDialog
