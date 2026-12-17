import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import KeepTreeSheet from './KeepTreeSheet.jsx'
import ProvisionalNotice from './ProvisionalNotice.jsx'
import TreeCreationWizard from './TreeCreationWizard.jsx'

const noop = () => {}
const clean = (html) => html.replaceAll('&#x27;', "'").replaceAll('&quot;', '"')
const sheet = (props) => clean(renderToStaticMarkup(<KeepTreeSheet onSubmit={noop} onClose={noop} {...props} />))

describe('« Commencez par vous », seul écran avant l’arbre', () => {
  const html = clean(renderToStaticMarkup(<TreeCreationWizard visible loading={false} onClose={noop} onSubmit={noop} />))

  it('ne demande plus le nom de la famille, sans barres d’étape', () => {
    expect(html).toContain('Commencez <em>par vous</em>')
    expect(html).not.toContain('votre famille')
    expect(html).not.toContain('tw-steps')
    expect(html).toContain("J'ai déjà un arbre")
    expect(html).toContain('Créer mon arbre')
  })
})

describe('« Gardez votre arbre »', () => {
  beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date('2026-11-30T10:00:00.000Z')) })
  afterEach(() => { vi.useRealTimers() })

  it('à la cinquième personne : email et mot de passe, « Plus tard », et la date de suppression', () => {
    const html = sheet({ reason: 'fifth', deletionAt: '2026-12-30T10:00:00.000Z' })
    expect(html).toContain('Gardez <em>votre arbre</em>')
    expect(html).toContain('seront supprimés le 30 décembre si vous ne revenez pas avant')
    expect(html).toContain('id="keepEmail"')
    expect(html).toContain('Plus tard')
    expect(html).toContain('Garder mon arbre')
    expect(html).not.toContain('Prénom')
  })

  it('pour envoyer l’arbre : le compte est demandé, « Annuler » au lieu de « Plus tard »', () => {
    const html = sheet({ reason: 'share' })
    expect(html).toContain("Pour l'envoyer, <em>gardez votre arbre</em>")
    expect(html).toContain('Annuler')
    expect(html).toContain('Garder et envoyer')
    expect(html).not.toContain('Plus tard')
  })

  it('dans le navigateur d’une appli : l’arbre ne suivra pas dans le navigateur', () => {
    const html = sheet({ reason: 'fifth', inApp: true, deletionAt: '2026-12-30T10:00:00.000Z' })
    expect(html).toContain('ne suivra pas dans votre navigateur')
    expect(html).toContain('supprimé le 30 décembre')
    expect(html).toContain('Plus tard')
  })

  it('retour après plus de 23 jours : la suppression qui allait venir', () => {
    const html = sheet({ reason: 'return', lastVisitAt: '2026-11-05T10:00:00.000Z' })
    expect(html).toContain('allait être supprimé le 5 décembre, 30 jours après votre dernière visite')
    expect(html).toContain('Plus tard')
  })

  it('pour inviter un co-gérant : le compte est demandé, « Annuler »', () => {
    const html = sheet({ reason: 'manager' })
    expect(html).toContain('Pour inviter, <em>gardez votre arbre</em>')
    expect(html).toContain('Garder mon arbre')
    expect(html).toContain('Annuler')
    expect(html).not.toContain('Plus tard')
  })

  it('avec Google : le bouton au-dessus du formulaire, son « G », puis « ou »', () => {
    const html = sheet({ reason: 'menu', oidcName: 'Google', onOidc: noop, onLogin: noop })
    expect(html).toContain('Continuer avec Google')
    expect(html).toContain('pz-provider-mark')
    expect(html.indexOf('Continuer avec Google')).toBeLessThan(html.indexOf('id="keepEmail"'))
    expect(html).toMatch(/Déjà un compte/)
  })

  it('un autre fournisseur garde son nom, sans le « G »', () => {
    const html = sheet({ oidcName: 'Pocket ID', onOidc: noop })
    expect(html).toContain('Continuer avec Pocket ID')
    expect(html).not.toContain('pz-provider-mark')
  })
})

describe('Le rappel d’un arbre sans compte', () => {
  const notice = (props) => clean(renderToStaticMarkup(<ProvisionalNotice onKeep={noop} onDismiss={noop} {...props} />))

  it('dit la date de suppression, avec « Garder mon arbre » et de quoi le fermer', () => {
    const html = notice({ deletionAt: '2026-12-30T10:00:00.000Z' })
    expect(html).toContain('Sans compte, cet arbre sera supprimé le 30 décembre si vous ne revenez pas avant.')
    expect(html).toContain('Garder mon arbre')
    expect(html).toContain('aria-label="Fermer"')
    expect(html).not.toContain('provisional-notice--urgent')
  })

  it('au retour à moins de 7 jours de la suppression : en alerte, avec la date manquée et la nouvelle', () => {
    const html = notice({ deletionAt: '2026-12-30T10:00:00.000Z', lateVisitAt: '2026-11-05T10:00:00.000Z' })
    expect(html).toContain('provisional-notice--urgent')
    expect(html).toContain('Cet arbre allait être supprimé le 5 décembre. Sans compte, il le sera le 30 décembre')
  })
})
