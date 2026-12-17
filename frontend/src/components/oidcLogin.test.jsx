import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import AccountDashboard from './AccountDashboard.jsx'
import { InvitationDoors } from './InvitationScreen.jsx'
import KeepTreeSheet from './KeepTreeSheet.jsx'
import { getAccountDeletionErrorMessage, getAccountErrorMessage } from '../utils/errorMessages.js'

// Connexion par un fournisseur OIDC (#115) : bouton du fournisseur, formulaire à mot de passe gardé ou retiré
const noop = () => {}
const render = (props) => renderToStaticMarkup(
  <AccountDashboard authenticated={false} trees={[]} onLogin={noop} onRegister={noop} onBackToAccess={noop} {...props} />,
).replaceAll('&#x27;', "'")

describe('écran de connexion avec un fournisseur OIDC', () => {
  it('sans fournisseur, rien ne change', () => {
    const html = render({})
    expect(html).not.toContain('Continuer avec')
    expect(html).toContain('id="accountPassword"')
  })

  it('fournisseur et mot de passe : le bouton du fournisseur, puis le formulaire', () => {
    const html = render({ onOidcLogin: noop, oidcName: 'Authentik' })
    expect(html).toContain('Continuer avec Authentik')
    expect(html).toContain('id="accountPassword"')
    expect(html.indexOf('Continuer avec Authentik')).toBeLessThan(html.indexOf('id="accountEmail"'))
  })

  it('mot de passe désactivé : le bouton du fournisseur seul, ni formulaire ni création de compte', () => {
    const html = render({ onOidcLogin: noop, oidcName: 'Authentik', passwordLogin: false, canRegister: false, defaultMode: 'register' })
    expect(html).toContain('Continuer avec Authentik')
    expect(html).not.toContain('id="accountEmail"')
    expect(html).not.toContain('id="accountPassword"')
    expect(html).not.toContain('Créer un compte')
    expect(html).toContain("J'ai reçu un lien de famille")
  })

  it('mot de passe désactivé : le refus du fournisseur reste visible', () => {
    const html = render({ onOidcLogin: noop, oidcName: 'Authentik', passwordLogin: false, errorMessage: "La connexion n'a pas abouti. Réessayez." })
    expect(html).toContain("La connexion n'a pas abouti. Réessayez.")
  })

  it('fournisseur et mot de passe : le refus du fournisseur sous son bouton, pas au-dessus du formulaire', () => {
    const html = render({ onOidcLogin: noop, oidcName: 'Authentik', providerErrorMessage: 'Authentik ne reconnaît pas Parenthèse.' })
    const error = html.indexOf('Authentik ne reconnaît pas Parenthèse.')
    expect(error).toBeGreaterThan(html.indexOf('Continuer avec Authentik'))
    expect(error).toBeLessThan(html.indexOf('id="accountEmail"'))
    expect(html.split('role="alert"')).toHaveLength(2)
  })

  it('le refus nomme le fournisseur et l’étape', () => {
    expect(getAccountErrorMessage({ payload: { error: 'oidc_client_rejected' } }, 'GitLab')).toMatch(/^GitLab ne reconnaît pas Parenthèse/)
    expect(getAccountErrorMessage({ payload: { error: 'oidc_denied' } }, 'GitLab')).toMatch(/^GitLab a refusé la connexion/)
    expect(getAccountErrorMessage({ payload: { error: 'oidc_client_rejected' } }, 'GitLab')).not.toMatch(/adresse de retour/)
  })

  it('« Gardez votre arbre » : le refus du fournisseur sous son bouton, celui du mot de passe sous le formulaire', () => {
    const html = renderToStaticMarkup(
      <KeepTreeSheet onSubmit={noop} onClose={noop} onOidc={noop} oidcName="GitLab" providerErrorMessage="GitLab ne répond pas." errorMessage="Mot de passe trop court." />,
    )
    const provider = html.indexOf('GitLab ne répond pas.')
    expect(provider).toBeGreaterThan(html.indexOf('Continuer avec GitLab'))
    expect(provider).toBeLessThan(html.indexOf('id="keepEmail"'))
    expect(html.indexOf('Mot de passe trop court.')).toBeGreaterThan(html.indexOf('id="keepPassword"'))
  })

  it('« Gardez votre arbre » sans erreur du fournisseur : une seule alerte', () => {
    const html = renderToStaticMarkup(<KeepTreeSheet onSubmit={noop} onClose={noop} onOidc={noop} oidcName="GitLab" errorMessage="Mot de passe trop court." />)
    expect(html.split('role="alert"')).toHaveLength(2)
  })

  const invitation = { oidc: { name: 'GitLab' }, passwordLogin: true }

  it('invitation : le refus du fournisseur sous son bouton', () => {
    const html = renderToStaticMarkup(<InvitationDoors invitation={invitation} onOidcLogin={noop} onChoose={noop} providerErrorMessage="GitLab ne répond pas." />)
    const error = html.indexOf('GitLab ne répond pas.')
    expect(error).toBeGreaterThan(html.indexOf('Continuer avec GitLab'))
    expect(error).toBeLessThan(html.indexOf('compte Parenthèse'))
  })

  it('invitation : ouvrir un formulaire vide l’erreur du fournisseur', () => {
    const buttons = []
    const collect = (node) => {
      if (Array.isArray(node)) return node.forEach(collect)
      if (!node || typeof node !== 'object') return
      if (node.type === 'button') buttons.push(node)
      collect(node.props?.children)
    }
    for (const next of ['login', 'register']) {
      const cleared = []
      const chosen = []
      buttons.length = 0
      collect(InvitationDoors({ invitation, onOidcLogin: noop, providerErrorMessage: 'GitLab ne répond pas.', onClearProviderError: () => cleared.push(true), onChoose: (mode) => chosen.push(mode) }))
      buttons[next === 'login' ? 0 : 1].props.onClick()
      expect(cleared).toHaveLength(1)
      expect(chosen).toEqual([next])
    }
  })

  it('suppression d’un compte sans mot de passe : email différent, ou connexion trop ancienne', () => {
    expect(getAccountDeletionErrorMessage({ status: 403, payload: { error: 'invalid_password' } }, { confirmEmail: 'x@example.com' }))
      .toBe("Cette adresse n'est pas celle du compte.")
    expect(getAccountDeletionErrorMessage({ status: 403, payload: { error: 'recent_sign_in_required' } }, { confirmEmail: 'x@example.com' }))
      .toMatch(/reconnectez-vous/)
    expect(getAccountDeletionErrorMessage({ status: 403 }, { password: 'x' })).toBe('Mot de passe incorrect.')
  })

  it('une adresse déjà reliée à un autre compte du fournisseur : le message le nomme', () => {
    expect(getAccountErrorMessage({ payload: { error: 'oidc_email_taken' } }, 'Google')).toBe('Cette adresse a déjà un compte, relié à un autre compte Google.')
  })

  it('un mauvais mot de passe le dit sans parler de session', () => {
    expect(getAccountErrorMessage({ status: 401, payload: { error: 'invalid_credentials' } })).toBe('Email ou mot de passe incorrect.')
  })

  it('chaque refus au retour du fournisseur a sa phrase', () => {
    for (const code of ['oidc_failed', 'oidc_unavailable', 'oidc_denied', 'oidc_client_rejected', 'oidc_email_unverified', 'oidc_email_taken', 'oidc_email_missing', 'password_login_disabled', 'invalid_handoff']) {
      const message = getAccountErrorMessage({ payload: { error: code } })
      expect(message).not.toBe("Erreur backend. Vérifiez que l'API et la base sont lancées.")
    }
  })
})
