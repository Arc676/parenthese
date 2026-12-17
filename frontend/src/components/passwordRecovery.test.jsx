import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import AccountDashboard from './AccountDashboard.jsx'
import { ForgotPassword } from './PasswordRecovery.jsx'

const noop = () => {}
const text = (element) => renderToStaticMarkup(element).replaceAll('&#x27;', "'")
const login = { authenticated: false, trees: [], onLogin: noop, onRegister: noop, onBackToAccess: noop }

describe('mot de passe oublié', () => {
  it('le lien est près du champ, et rappelé dans l’erreur d’identifiants seulement', () => {
    const plain = text(<AccountDashboard {...login} />)
    expect(plain.match(/Mot de passe oublié/g)).toHaveLength(1)
    const wrong = text(<AccountDashboard {...login} errorMessage="Email ou mot de passe incorrect." />)
    expect(wrong.match(/Mot de passe oublié/g)).toHaveLength(2)
    const other = text(<AccountDashboard {...login} errorMessage="Trop de tentatives. Réessayez dans une minute." />)
    expect(other.match(/Mot de passe oublié/g)).toHaveLength(1)
    expect(text(<AccountDashboard {...login} defaultMode="register" />)).not.toContain('Mot de passe oublié')
  })

  it('instance avec mails : l’adresse ; sans mails : à qui demander ; Google proposé quand l’instance l’a', () => {
    const mail = text(<ForgotPassword mailEnabled onBack={noop} />)
    expect(mail).toContain('Recevoir un lien')
    expect(mail).not.toContain('Continuer avec')
    const named = text(<ForgotPassword mailEnabled={false} contact="Paul Durand" onBack={noop} />)
    expect(named).toContain('Demandez un lien à Paul Durand.')
    expect(named).not.toContain('Recevoir un lien')
    expect(text(<ForgotPassword mailEnabled={false} onBack={noop} />)).toContain('Demandez un lien à la personne qui gère cette instance.')
    expect(text(<ForgotPassword mailEnabled oidcName="Google" onOidcLogin={noop} onBack={noop} />)).toContain('Continuer avec Google')
  })

  it('un lien du mail ou une confirmation Google ouvrent leur écran, même connecté', () => {
    expect(text(<AccountDashboard {...login} authenticated recovery={{ kind: 'reset', token: 'x'.repeat(43) }} />)).toContain('Nouveau mot de passe')
    expect(text(<AccountDashboard {...login} oidcName="Google" recovery={{ kind: 'claim', code: 'c' }} />)).toContain('Je ne reconnais pas ce compte')
  })
})
