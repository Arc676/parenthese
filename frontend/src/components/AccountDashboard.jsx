import { useEffect, useMemo, useState } from 'react'
import { ChevronRight, KeyRound, LogIn, LogOut, Plus, Sparkles, UserPen, X } from 'lucide-react'
import logoUrl from '../assets/parenthese-logo.svg?url'
import './AccountScreens.css'
import PzBusy from './PzBusy.jsx'
import ProviderButton from './ProviderButton.jsx'
import { ClaimAccount, ForgotPassword, NewPassword } from './PasswordRecovery.jsx'
import LanguageSwitch from './navbar/LanguageSwitch'
import { t } from '../i18n/index.js'
import { invalidCredentialsMessage } from '../utils/errorMessages'
import { PRIVACY_URL } from '../utils/siteLinks.js'
import { richText } from '../utils/richText.jsx'
import { visualOf } from '../utils/treeVisual.js'
import TreeMark from './TreeMark.jsx'

const AccountDashboard = ({
  authenticated,
  loading,
  errorMessage,
  providerErrorMessage = '',
  trees,
  activeTreeId,
  defaultMode = 'login',
  canRegister = true,
  passwordLogin = true,
  oidcName = '',
  onOidcLogin,
  mailEnabled = false,
  instanceContact = '',
  recovery = null,
  onResetPassword,
  onConfirmClaim,
  onDeclineClaim,
  onLeaveRecovery,
  onClearError,
  hasPassword = true,
  onLinkOidc,
  oidcLinked = false,
  pendingTreeName = '',
  onLogin,
  onRegister,
  onOpenTree,
  onStartTreeWizard,
  onLogout,
  onDeleteAccount,
  accountFirstName = '',
  onUpdateFirstName,
  onBackToAccess,
  onBackToTree,
  onStartTree,
  onUseDemo,
}) => {
  const [mode, setMode] = useState(defaultMode === 'register' ? 'register' : 'login')
  const [firstName, setFirstName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [deleteModalOpen, setDeleteModalOpen] = useState(false)
  const [deletePassword, setDeletePassword] = useState('')
  const [deleteError, setDeleteError] = useState('')
  const [deleting, setDeleting] = useState(false)
  const [nameModalOpen, setNameModalOpen] = useState(false)
  const [newFirstName, setNewFirstName] = useState('')
  const [nameError, setNameError] = useState('')
  const [savingName, setSavingName] = useState(false)

  const openNameModal = () => {
    setNewFirstName(accountFirstName)
    setNameError('')
    setNameModalOpen(true)
  }

  const closeNameModal = () => {
    if (savingName) return
    setNameModalOpen(false)
  }

  const handleNameSubmit = async (event) => {
    event.preventDefault()
    if (savingName || !newFirstName.trim()) return
    setSavingName(true)
    setNameError('')
    const errorMessage = await onUpdateFirstName(newFirstName.trim())
    setSavingName(false)
    if (errorMessage) {
      setNameError(errorMessage)
      return
    }
    setNameModalOpen(false)
  }

  const openDeleteModal = () => {
    setDeletePassword('')
    setDeleteError('')
    setDeleteModalOpen(true)
  }

  const closeDeleteModal = () => {
    if (deleting) return
    setDeleteModalOpen(false)
    setDeletePassword('')
    setDeleteError('')
  }

  const handleDeleteSubmit = async (event) => {
    event.preventDefault()
    if (deleting || !deletePassword || !onDeleteAccount) return

    setDeleting(true)
    setDeleteError('')
    const errorMessage = await onDeleteAccount(hasPassword ? { password: deletePassword } : { confirmEmail: deletePassword })
    setDeleting(false)

    if (errorMessage) {
      setDeleteError(errorMessage)
      return
    }

    setDeleteModalOpen(false)
    setDeletePassword('')
  }

  useEffect(() => {
    setMode(defaultMode === 'register' ? 'register' : 'login')
  }, [defaultMode])

  const isRegister = mode === 'register' && canRegister

  const openForgot = () => {
    onClearError?.()
    onLeaveRecovery?.()
    setMode('forgot')
  }

  const backToLogin = () => {
    onClearError?.()
    onLeaveRecovery?.()
    setMode('login')
  }

  const canSubmitAuth = useMemo(() => {
    if (loading) return false
    if (!email.trim()) return false
    if (password.length < 8) return false
    if (isRegister && !firstName.trim()) return false
    return true
  }, [email, firstName, isRegister, loading, password.length])

  const handleAuthSubmit = async (event) => {
    event.preventDefault()
    if (!canSubmitAuth) {
      return
    }

    const safeEmail = email.trim().toLowerCase()
    if (isRegister) {
      await onRegister?.(firstName.trim(), safeEmail, password)
      return
    }
    await onLogin(safeEmail, password)
  }

  const closeButton = onBackToTree && (
    <button type="button" className="pz-btn pz-btn--ghost pz-btn--icon pz-screen-close" onClick={onBackToTree} aria-label={t("Revenir à l'arbre")}>
      <X size={20} aria-hidden="true" />
    </button>
  )

  const recoveryCard = recovery?.kind === 'reset' ? (
    <NewPassword
      token={recovery.token}
      mailEnabled={mailEnabled}
      loading={loading}
      errorMessage={errorMessage}
      onSubmit={(newPassword) => onResetPassword?.(recovery.token, newPassword)}
      onForgot={openForgot}
      onBack={backToLogin}
    />
  ) : recovery?.kind === 'claim' ? (
    <ClaimAccount
      code={recovery.code}
      oidcName={oidcName}
      loading={loading}
      errorMessage={errorMessage}
      onConfirm={() => onConfirmClaim?.(recovery.code)}
      onDecline={() => { onDeclineClaim?.(recovery.code); backToLogin() }}
      onBack={backToLogin}
    />
  ) : !authenticated && mode === 'forgot' ? (
    <ForgotPassword
      mailEnabled={mailEnabled}
      contact={instanceContact}
      oidcName={oidcName}
      onOidcLogin={onOidcLogin}
      onBack={backToLogin}
      defaultEmail={email.trim()}
    />
  ) : null

  if (recoveryCard) {
    return (
      <div className="account-dashboard pz-screen">
        <div className="pz-screen-inner">
          <img src={logoUrl} alt="Parenthèse" className="pz-screen-logo" />
          <div className="pz-card pz-screen-card pz-auth">{recoveryCard}</div>
          <LanguageSwitch className="pz-lang--screen" />
        </div>
      </div>
    )
  }

  if (!authenticated) {
    return (
      <div className="account-dashboard pz-screen">
        {closeButton}
        <div className="pz-screen-inner">
          <img src={logoUrl} alt="Parenthèse" className="pz-screen-logo" />

          <div className="pz-card pz-screen-card pz-auth">
            <div className="pz-auth-head">
              <h1 className="pz-title">{isRegister ? richText(t('Créez votre *compte*')) : richText(t('Retrouvez votre *famille*'))}</h1>
            </div>

            {pendingTreeName && (
              <p className="account-pending-tree pz-auth-note">
                {t("Vous reviendrez ensuite sur l'arbre « {name} », rattaché à votre compte.", { name: pendingTreeName })}
              </p>
            )}

            {onOidcLogin && <ProviderButton name={oidcName} onClick={onOidcLogin} disabled={loading} alone={!passwordLogin} />}

            {(providerErrorMessage || (!passwordLogin && errorMessage)) && <div className="account-error pz-error" role="alert">{providerErrorMessage || errorMessage}</div>}

            {onOidcLogin && passwordLogin && <div className="pz-divider">{t('ou')}</div>}

            {passwordLogin && (
              <form className="pz-auth-form" onSubmit={handleAuthSubmit}>
                {isRegister && (
                  <div className="pz-field">
                    <label htmlFor="accountFirstName">{t('Prénom')}</label>
                    <input
                      id="accountFirstName"
                      type="text"
                      autoComplete="given-name"
                      placeholder="Camille"
                      value={firstName}
                      maxLength={100}
                      onChange={(event) => setFirstName(event.target.value)}
                      required
                    />
                  </div>
                )}

                <div className="pz-field">
                  <label htmlFor="accountEmail">{t('Email')}</label>
                  <input
                    id="accountEmail"
                    type="email"
                    autoComplete="email"
                    placeholder={t('camille@exemple.fr')}
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    required
                  />
                </div>

                <div className="pz-field">
                  {isRegister ? (
                    <label htmlFor="accountPassword">{t('Mot de passe')}</label>
                  ) : (
                    <div className="pz-field-head">
                      <label htmlFor="accountPassword">{t('Mot de passe')}</label>
                      <button type="button" className="pz-link" onClick={openForgot} disabled={loading}>{t('Mot de passe oublié ?')}</button>
                    </div>
                  )}
                  <input
                    id="accountPassword"
                    type="password"
                    autoComplete={isRegister ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    minLength={8}
                    required
                  />
                  {isRegister && <p className="pz-hint">{t('8 caractères minimum.')}</p>}
                </div>

                {errorMessage && (
                  <div className="account-error pz-error" role="alert">
                    <span>
                      {errorMessage}
                      {!isRegister && errorMessage === invalidCredentialsMessage() && (
                        <> <button type="button" className="pz-link" onClick={openForgot}>{t('Mot de passe oublié ?')}</button></>
                      )}
                    </span>
                  </div>
                )}

                <button type="submit" className="pz-btn pz-btn--primary pz-btn--block" disabled={!canSubmitAuth}>
                  <PzBusy busy={loading} busyLabel={isRegister ? t('Création du compte') : t('Connexion')}>{isRegister ? t('Créer mon compte') : t('Se connecter')}</PzBusy>
                </button>

                {isRegister && (
                  <p className="pz-small pz-auth-legal">
                    {richText(
                      t('En créant un compte, vous acceptez {slot}.'),
                      <a href={PRIVACY_URL} target="_blank" rel="noopener noreferrer">
                        {t('la façon dont Parenthèse traite vos données')}
                      </a>,
                    )}
                  </p>
                )}
              </form>
            )}

            <div className="pz-divider">{t('ou')}</div>

            <button
              type="button"
              className="pz-btn pz-btn--secondary pz-btn--block account-shared-link"
              onClick={onBackToAccess}
              disabled={loading}
            >
              <KeyRound size={16} aria-hidden="true" />
              {t("J'ai reçu un lien de famille")}
            </button>
          </div>

          {onStartTree && !isRegister ? (
            <p className="pz-auth-switch pz-small">
              {t("Pas encore d'arbre ?")}{' '}
              <button type="button" className="pz-link account-signup-toggle" onClick={onStartTree} disabled={loading}>
                {t('Créer mon arbre')}
              </button>
            </p>
          ) : canRegister && (
            <p className="pz-auth-switch pz-small">
              {isRegister ? t('Déjà inscrit ?') : t('Pas encore de compte ?')}{' '}
              <button
                type="button"
                className="pz-link account-signup-toggle"
                onClick={() => setMode(isRegister ? 'login' : 'register')}
                disabled={loading}
              >
                {isRegister ? t('Se connecter') : t('Créer un compte')}
              </button>
            </p>
          )}

          <LanguageSwitch className="pz-lang--screen" />
        </div>
      </div>
    )
  }

  return (
    <div className="account-dashboard pz-screen">
      {closeButton}
      <div className="pz-screen-inner">
        <img src={logoUrl} alt="Parenthèse" className="pz-screen-logo" />

        <div className="pz-card pz-screen-card">
          <div className="pz-auth-head">
            <h1 className="pz-title">{richText(t('Vos *arbres*'))}</h1>
          </div>

          {errorMessage && <div className="account-error pz-error" role="alert">{errorMessage}</div>}

          <div className="tree-list pz-tree-list">
            {trees.length === 0 ? (
              <div className="tree-empty pz-tree-empty">
                <p className="pz-sub">{t('Aucun arbre pour le moment.')}</p>
              </div>
            ) : (
              trees.map((tree) => {
                const isActive = activeTreeId === tree.id
                return (
                  <button
                    key={tree.id}
                    type="button"
                    className={`tree-item pz-tree-item ${isActive ? 'active' : ''}`}
                    onClick={() => onOpenTree(tree.id)}
                  >
                    <TreeMark base="pz-tree-mono" name={tree.name} {...visualOf(tree)} />
                    <span className="tree-name pz-tree-name">{tree.name}</span>
                    {isActive && <span className="pz-tag pz-tag--accent">{t('Ouvert')}</span>}
                    <ChevronRight size={18} aria-hidden="true" className="pz-tree-chevron" />
                  </button>
                )
              })
            )}
          </div>

          <button type="button" className="pz-btn pz-btn--primary pz-btn--block" onClick={onStartTreeWizard} disabled={loading}>
            <Plus size={17} aria-hidden="true" />
            {t('Créer un nouvel arbre')}
          </button>

          <div className="account-actions pz-account-actions">
            <button type="button" className="pz-btn pz-btn--ghost pz-btn--sm" onClick={onBackToAccess} disabled={loading}>
              <KeyRound size={15} aria-hidden="true" />
              {t('Accès par mot de passe partagé')}
            </button>
            {onUseDemo && (
              <button type="button" className="pz-btn pz-btn--ghost pz-btn--sm" onClick={onUseDemo} disabled={loading}>
                <Sparkles size={15} aria-hidden="true" />
                {t('Essayer la démo')}
              </button>
            )}
            {onUpdateFirstName && (
              <button type="button" className="pz-btn pz-btn--ghost pz-btn--sm account-first-name" onClick={openNameModal} disabled={loading}>
                <UserPen size={15} aria-hidden="true" />
                {t('Changer mon prénom')}
              </button>
            )}
            {onLinkOidc && !oidcLinked && (
              <button type="button" className="pz-btn pz-btn--ghost pz-btn--sm account-oidc-link" onClick={onLinkOidc} disabled={loading}>
                <LogIn size={15} aria-hidden="true" />
                {t('Se connecter aussi avec {name}', { name: oidcName })}
              </button>
            )}
          </div>
          {oidcLinked && oidcName && <p className="account-oidc-linked">{t('Connexion avec {name} reliée à ce compte.', { name: oidcName })}</p>}
        </div>

        <div className="pz-account-foot">
          <button type="button" className="pz-btn pz-btn--ghost pz-btn--sm" onClick={onLogout} disabled={loading}>
            <LogOut size={15} aria-hidden="true" />
            {t('Déconnexion')}
          </button>
          {onDeleteAccount && (
            <button type="button" className="pz-btn pz-btn--danger-ghost pz-btn--sm account-delete-link" onClick={openDeleteModal} disabled={loading}>
              {t('Supprimer mon compte')}
            </button>
          )}
        </div>
      </div>

      {nameModalOpen && (
        <div className="pz-overlay" onClick={closeNameModal}>
          <div
            className="pz-modal account-name-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="accountNameTitle"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="pz-modal-head">
              <p className="pz-eyebrow">{t('Compte')}</p>
              <h3 id="accountNameTitle" className="pz-title">{t('Changer mon prénom')}</h3>
            </div>
            <button type="button" className="pz-btn pz-btn--ghost pz-btn--icon pz-modal-close" onClick={closeNameModal} aria-label={t('Fermer')} disabled={savingName}>
              <X size={18} aria-hidden="true" />
            </button>
            <form className="pz-auth-form" onSubmit={handleNameSubmit}>
              <div className="pz-field">
                <label htmlFor="accountNewFirstName">{t('Prénom')}</label>
                <input
                  id="accountNewFirstName"
                  type="text"
                  autoComplete="given-name"
                  value={newFirstName}
                  maxLength={60}
                  onChange={(event) => setNewFirstName(event.target.value)}
                  disabled={savingName}
                  autoFocus
                  required
                />
              </div>

              {nameError && <div className="account-error pz-error" role="alert">{nameError}</div>}

              <div className="pz-modal-actions">
                <button type="button" className="pz-btn pz-btn--ghost" onClick={closeNameModal} disabled={savingName}>
                  {t('Annuler')}
                </button>
                <button type="submit" className="pz-btn pz-btn--primary" disabled={savingName || !newFirstName.trim()}>
                  <PzBusy busy={savingName} busyLabel={t('Enregistrement en cours')}>{t('Enregistrer')}</PzBusy>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {deleteModalOpen && (
        <div className="pz-overlay" onClick={closeDeleteModal}>
          <div
            className="pz-modal account-delete-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="accountDeleteTitle"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="pz-modal-head">
              <p className="pz-eyebrow">{t('Compte')}</p>
              <h3 id="accountDeleteTitle" className="pz-title">{t('Supprimer mon compte')}</h3>
            </div>
            <button type="button" className="pz-btn pz-btn--ghost pz-btn--icon pz-modal-close" onClick={closeDeleteModal} aria-label={t('Fermer')} disabled={deleting}>
              <X size={18} aria-hidden="true" />
            </button>
            <ul className="pz-delete-list">
              <li>{t('Votre compte et votre adresse email sont effacés.')}</li>
              <li>
                {t('Les arbres que vous avez créés sont supprimés avec toutes leurs personnes et tous leurs médias, pour toute la famille qui y avait accès.')}
              </li>
              <li>{t("Les arbres partagés avec vous restent à leurs propriétaires. Vous n'y aurez simplement plus accès.")}</li>
            </ul>
            {(trees || []).filter((tree) => tree.role === 'owner' && tree.coManagers?.length > 0).map((tree) => (
              <div key={tree.id} className="ts-danger account-comanaged">
                <div className="ts-row-text">
                  <strong>{t('« {name} » sera supprimé pour tout le monde', { name: tree.name })}</strong>
                  <span className="pz-small">
                    {tree.coManagers.length > 1
                      ? t('{names} le gèrent avec vous. Ils n’y auront plus accès, la famille non plus.', { names: tree.coManagers.join(', ') })
                      : t('{name} le gère avec vous. Cette personne n’y aura plus accès, la famille non plus.', { name: tree.coManagers[0] })}
                  </span>
                </div>
              </div>
            ))}

            <form className="pz-auth-form" onSubmit={handleDeleteSubmit}>
              <div className="pz-field">
                <label htmlFor="accountDeletePassword">{hasPassword ? t('Mot de passe actuel') : t('Votre adresse email, pour confirmer')}</label>
                <input
                  id="accountDeletePassword"
                  type={hasPassword ? 'password' : 'email'}
                  autoComplete={hasPassword ? 'current-password' : 'off'}
                  value={deletePassword}
                  onChange={(event) => setDeletePassword(event.target.value)}
                  disabled={deleting}
                  autoFocus
                  required
                />
              </div>

              {deleteError && <div className="account-error pz-error" role="alert">{deleteError}</div>}

              <div className="pz-modal-actions">
                <button type="button" className="pz-btn pz-btn--ghost" onClick={closeDeleteModal} disabled={deleting}>
                  {t('Annuler')}
                </button>
                <button type="submit" className="pz-btn pz-btn--danger" disabled={deleting || !deletePassword}>
                  <PzBusy busy={deleting} busyLabel={t('Suppression en cours')}>{t('Supprimer définitivement')}</PzBusy>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}

export default AccountDashboard
