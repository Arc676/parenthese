import { useEffect, useState } from 'react'
import './AccountScreens.css'
import PzBusy from './PzBusy.jsx'
import ProviderButton from './ProviderButton.jsx'
import { t } from '../i18n/index.js'
import { deletionDayAfter, formatDay } from '../utils/provisionalDeletion.js'
import { richText, withEmphasis } from '../utils/richText.jsx'
import { PRIVACY_URL } from '../utils/siteLinks.js'

function KeepTreeSheet({
  reason = 'menu',
  lastVisitAt = null,
  deletionAt = null,
  inApp = false,
  loading = false,
  errorMessage = '',
  providerErrorMessage = '',
  passwordLogin = true,
  oidcName = '',
  onOidc,
  onSubmit,
  onLogin,
  onClose,
}) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')

  useEffect(() => {
    const onKey = (event) => { if (event.key === 'Escape' && !loading) onClose?.('escape') }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [loading, onClose])

  const forShare = reason === 'share'
  const blocking = forShare || reason === 'manager'
  const missedDeletion = formatDay(deletionDayAfter(lastVisitAt))
  const deletion = formatDay(deletionAt)
  const title = forShare
    ? t("Pour l'envoyer, <em>gardez votre arbre</em>")
    : reason === 'manager' ? t('Pour inviter, <em>gardez votre arbre</em>') : t('Gardez <em>votre arbre</em>')
  const sub = forShare
    ? t('Il faut un compte pour relire ce que la famille ajoute.')
    : reason === 'manager'
      ? t("Il faut un compte pour gérer l'arbre à plusieurs.")
      : reason === 'return' && missedDeletion
        ? t('Sans compte, votre arbre allait être supprimé le {date}, 30 jours après votre dernière visite.', { date: missedDeletion })
        : inApp
          ? t("Ouvert dans une application, l'arbre ne suivra pas dans votre navigateur. Sans compte, il sera supprimé le {date} si vous ne revenez pas avant.", { date: deletion })
          : t('Sans compte, votre arbre et ses photos seront supprimés le {date} si vous ne revenez pas avant.', { date: deletion })
  const canSubmit = !loading && email.trim().length > 0 && password.length >= 8

  const handleSubmit = (event) => {
    event.preventDefault()
    if (!canSubmit) return
    onSubmit?.(email.trim().toLowerCase(), password)
  }

  return (
    <div className="pz-overlay" role="dialog" aria-modal="true" aria-labelledby="keepTreeTitle" onClick={(event) => { if (event.target === event.currentTarget && !loading) onClose?.('backdrop') }}>
      <form className="pz-modal keep-tree" onSubmit={handleSubmit}>
        <div className="pz-modal-head">
          <h2 id="keepTreeTitle" className="pz-title">{withEmphasis(title)}</h2>
          <p className="pz-sub">{sub}</p>
        </div>

        {onOidc && <ProviderButton name={oidcName} onClick={onOidc} disabled={loading} alone={!passwordLogin} />}
        {providerErrorMessage && <div className="pz-error" role="alert">{providerErrorMessage}</div>}
        {onOidc && passwordLogin && <div className="pz-divider">{t('ou')}</div>}

        {passwordLogin && (
          <div className="pz-auth-form">
            <div className="pz-field">
              <label htmlFor="keepEmail">{t('Email')}</label>
              <input
                id="keepEmail"
                type="email"
                autoComplete="email"
                placeholder={t('camille@exemple.fr')}
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
              />
            </div>
            <div className="pz-field">
              <label htmlFor="keepPassword">{t('Mot de passe')}</label>
              <input
                id="keepPassword"
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                minLength={8}
                required
              />
              <p className="pz-hint">{t('8 caractères minimum.')}</p>
            </div>
          </div>
        )}

        {errorMessage && <div className="pz-error" role="alert">{errorMessage}</div>}

        <p className="pz-small pz-auth-legal">
          {richText(
            t('En créant un compte, vous acceptez {slot}.'),
            <a href={PRIVACY_URL} target="_blank" rel="noopener noreferrer">
              {t('la façon dont Parenthèse traite vos données')}
            </a>,
          )}
        </p>

        <div className="pz-modal-actions keep-tree-actions">
          <button type="button" className="pz-btn pz-btn--ghost" onClick={() => onClose?.('button')} disabled={loading}>
            {blocking ? t('Annuler') : t('Plus tard')}
          </button>
          {passwordLogin && (
            <button type="submit" className="pz-btn pz-btn--primary" disabled={!canSubmit}>
              <PzBusy busy={loading} busyLabel={t('Création du compte')}>
                {forShare ? t('Garder et envoyer') : t('Garder mon arbre')}
              </PzBusy>
            </button>
          )}
        </div>

        {onLogin && (
          <p className="pz-small keep-tree-login">
            {t('Déjà un compte ?')}{' '}
            <button type="button" className="pz-link" onClick={onLogin} disabled={loading}>{t('Se connecter')}</button>
          </p>
        )}
      </form>
    </div>
  )
}

export default KeepTreeSheet
