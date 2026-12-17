import { useEffect, useState } from 'react'
import { ArrowLeft } from 'lucide-react'
import PzBusy from './PzBusy.jsx'
import ProviderButton from './ProviderButton.jsx'
import TreeMark from './TreeMark.jsx'
import { checkPasswordResetLink, previewOidcClaim, requestPasswordReset } from '../api/authApi'
import { locale, t } from '../i18n/index.js'
import { getAccountErrorMessage } from '../utils/errorMessages'
import { richText } from '../utils/richText.jsx'

function BackToLogin({ onBack, disabled }) {
  return (
    <button type="button" className="pz-btn pz-btn--ghost pz-btn--sm pz-auth-back" onClick={onBack} disabled={disabled}>
      <ArrowLeft size={15} aria-hidden="true" />
      {t('Retour à la connexion')}
    </button>
  )
}

export function ForgotPassword({ mailEnabled, contact, oidcName, onOidcLogin, onBack, defaultEmail = '' }) {
  const [email, setEmail] = useState(defaultEmail)
  const [sentTo, setSentTo] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const handleSubmit = async (event) => {
    event.preventDefault()
    const safeEmail = email.trim().toLowerCase()
    if (!safeEmail || busy) return
    setBusy(true)
    setError('')
    try {
      await requestPasswordReset(safeEmail, locale)
      setSentTo(safeEmail)
    } catch (requestError) {
      setError(getAccountErrorMessage(requestError))
    } finally {
      setBusy(false)
    }
  }

  if (sentTo) {
    return (
      <>
        <div className="pz-auth-head">
          <h1 className="pz-title">{richText(t('Regardez vos *mails*'))}</h1>
          <p className="pz-sub">{richText(t('Si un compte existe pour {slot}, un lien valable 30 minutes vient de partir.'), <strong>{sentTo}</strong>)}</p>
        </div>
        <BackToLogin onBack={onBack} />
      </>
    )
  }

  return (
    <>
      <BackToLogin onBack={onBack} disabled={busy} />
      <div className="pz-auth-head">
        <h1 className="pz-title">{richText(t('Mot de passe *oublié*'))}</h1>
      </div>

      {onOidcLogin && <ProviderButton name={oidcName} onClick={onOidcLogin} disabled={busy} />}
      {onOidcLogin && <div className="pz-divider">{t('ou')}</div>}

      {mailEnabled ? (
        <form className="pz-auth-form" onSubmit={handleSubmit}>
          <div className="pz-field">
            <label htmlFor="forgotEmail">{t('Email')}</label>
            <input
              id="forgotEmail"
              type="email"
              autoComplete="email"
              placeholder={t('camille@exemple.fr')}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
          </div>
          {error && <div className="account-error pz-error" role="alert">{error}</div>}
          <button type="submit" className="pz-btn pz-btn--primary pz-btn--block" disabled={busy || !email.trim()}>
            <PzBusy busy={busy} busyLabel={t('Envoi en cours')}>{t('Recevoir un lien')}</PzBusy>
          </button>
        </form>
      ) : (
        <p className="pz-sub">{contact ? t('Demandez un lien à {name}.', { name: contact }) : t('Demandez un lien à la personne qui gère cette instance.')}</p>
      )}
    </>
  )
}

export function NewPassword({ token, mailEnabled, loading, errorMessage, onSubmit, onForgot, onBack }) {
  const [status, setStatus] = useState('checking')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')

  useEffect(() => {
    let active = true
    checkPasswordResetLink(token)
      .then((result) => {
        if (!active) return
        setEmail(result?.email || '')
        setStatus('ready')
      })
      .catch(() => { if (active) setStatus('invalid') })
    return () => { active = false }
  }, [token])

  if (status === 'invalid') {
    return (
      <>
        <div className="pz-auth-head">
          <h1 className="pz-title">{richText(t('Ce lien ne marche *plus*'))}</h1>
          <p className="pz-sub">{t('Il a déjà servi ou il a expiré.')}</p>
        </div>
        {mailEnabled ? (
          <button type="button" className="pz-btn pz-btn--primary pz-btn--block" onClick={onForgot}>{t('Recevoir un nouveau lien')}</button>
        ) : (
          <BackToLogin onBack={onBack} />
        )}
      </>
    )
  }

  const canSubmit = status === 'ready' && !loading && password.length >= 8
  const handleSubmit = (event) => {
    event.preventDefault()
    if (canSubmit) onSubmit(password)
  }

  return (
    <>
      <div className="pz-auth-head">
        <h1 className="pz-title">{richText(t('Un nouveau *mot de passe*'))}</h1>
        {email && <p className="pz-sub">{email}</p>}
      </div>
      <form className="pz-auth-form" onSubmit={handleSubmit}>
        <input type="email" name="username" autoComplete="username" value={email} readOnly hidden />
        <div className="pz-field">
          <label htmlFor="newPassword">{t('Nouveau mot de passe')}</label>
          <input
            id="newPassword"
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            minLength={8}
            maxLength={128}
            disabled={status !== 'ready'}
            autoFocus
            required
          />
          <p className="pz-hint">{t('8 caractères minimum.')}</p>
        </div>
        {errorMessage && <div className="account-error pz-error" role="alert">{errorMessage}</div>}
        <button type="submit" className="pz-btn pz-btn--primary pz-btn--block" disabled={!canSubmit}>
          <PzBusy busy={loading} busyLabel={t('Enregistrement en cours')}>{t('Enregistrer et ouvrir mon arbre')}</PzBusy>
        </button>
      </form>
    </>
  )
}

export function ClaimAccount({ code, oidcName, loading, errorMessage, onConfirm, onDecline, onBack }) {
  const [preview, setPreview] = useState(null)

  useEffect(() => {
    let active = true
    previewOidcClaim(code)
      .then((result) => { if (active) setPreview(result) })
      .catch(() => { if (active) setPreview('invalid') })
    return () => { active = false }
  }, [code])

  if (preview === 'invalid') {
    return (
      <>
        <div className="pz-auth-head">
          <h1 className="pz-title">{richText(t('Cette connexion a *expiré*'))}</h1>
        </div>
        <BackToLogin onBack={onBack} />
      </>
    )
  }

  const tree = preview?.tree
  return (
    <>
      <div className="pz-auth-head">
        <h1 className="pz-title">{richText(t("C'est bien *votre compte* ?"))}</h1>
        {preview && <p className="pz-sub">{richText(t('Un compte avec mot de passe existe déjà pour {slot}.'), <strong>{preview.email}</strong>)}</p>}
      </div>

      {tree && (
        <div className="pz-tree-item account-claim-tree">
          <TreeMark base="pz-tree-mono" name={tree.name} icon={tree.icon} />
          <span className="account-claim-tree-text">
            <span className="pz-tree-name">{tree.name}</span>
            <span className="pz-small">{tree.people === 1 ? t('1 personne') : t('{n} personnes', { n: tree.people })}</span>
          </span>
        </div>
      )}

      <p className="pz-auth-note">{t('{name} remplace votre mot de passe, vos autres appareils sont déconnectés.', { name: oidcName })}</p>

      {errorMessage && <div className="account-error pz-error" role="alert">{errorMessage}</div>}

      <button type="button" className="pz-btn pz-btn--primary pz-btn--block" onClick={onConfirm} disabled={!preview || loading}>
        <PzBusy busy={loading} busyLabel={t('Connexion')}>{t("Oui, c'est mon compte")}</PzBusy>
      </button>
      <button type="button" className="pz-btn pz-btn--ghost pz-btn--sm pz-auth-center" onClick={onDecline} disabled={loading}>
        {t('Je ne reconnais pas ce compte')}
      </button>
    </>
  )
}
