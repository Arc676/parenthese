import { afterEach, describe, expect, it, vi } from 'vitest'

const posthog = vi.hoisted(() => ({
  init: vi.fn(),
  register: vi.fn(),
  capture: vi.fn(),
  identify: vi.fn(),
  reset: vi.fn(),
}))
vi.mock('posthog-js', () => ({ default: posthog }))

function fakePage(href, { referrer = '' } = {}) {
  const writes = []
  const url = new URL(href)
  const location = { href: url.href, search: url.search, pathname: url.pathname, hash: url.hash }
  const history = {
    state: null,
    replaceState: (_state, _title, next) => {
      const replaced = new URL(next, url.origin)
      Object.assign(location, { href: replaced.href, search: replaced.search, pathname: replaced.pathname, hash: replaced.hash })
    },
  }
  vi.stubGlobal('window', { location, history })
  vi.stubGlobal('navigator', { userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0' })
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: (k) => writes.push(k) })
  vi.stubGlobal('sessionStorage', { getItem: () => null, setItem: (k) => writes.push(k) })
  vi.stubGlobal('document', { referrer, get cookie() { return '' }, set cookie(v) { writes.push(v) } })
  return { writes, location }
}

async function loadWithKey() {
  vi.stubEnv('VITE_POSTHOG_KEY', 'phc_test')
  const analytics = await import('./analytics')
  analytics.initAppAnalytics()
  await vi.waitFor(() => expect(posthog.init).toHaveBeenCalled())
  return analytics
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  vi.resetModules()
  Object.values(posthog).forEach((fn) => fn.mockReset())
})

describe('identifiant de visite reçu dans le lien', () => {
  it('reprend l’identifiant de visite, puis l’efface de l’adresse, sans rien écrire sur l’appareil', async () => {
    const { writes, location } = fakePage('https://app.parenthese.io/?account=register&source=landing&ph=0193a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b&phs=0193a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5c&ref=google#cle=abc')
    await loadWithKey()
    const config = posthog.init.mock.calls[0][1]
    expect(config.persistence).toBe('memory')
    expect(config.bootstrap).toEqual({ distinctID: '0193a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b', sessionID: '0193a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5c' })
    expect(location.search).toBe('?account=register&source=landing')
    expect(location.hash).toBe('#cle=abc')
    expect(writes).toEqual([])
    expect(posthog.register).toHaveBeenCalledWith(expect.objectContaining({ bridged: true, source: 'landing', arrival_ref: 'google', in_app: false }))
  })

  it('refuse un identifiant mal formé et garde un nouvel identifiant', async () => {
    fakePage('https://app.parenthese.io/?ph=<script>&ref=n-importe-quoi')
    await loadWithKey()
    expect(posthog.init.mock.calls[0][1].bootstrap).toBeUndefined()
    expect(posthog.register).toHaveBeenCalledWith(expect.objectContaining({ bridged: false, arrival_ref: 'aucun' }))
  })

  it('ramène un référent externe à une liste fermée', async () => {
    const { refFromDomain } = await import('./analytics')
    expect(refFromDomain('www.google.fr')).toBe('google')
    expect(refFromDomain('l.facebook.com')).toBe('facebook')
    expect(refFromDomain('chatgpt.com')).toBe('chatgpt')
    expect(refFromDomain('parenthese.io')).toBe('')
    expect(refFromDomain('blog-de-la-famille-dupont.fr')).toBe('autre')
  })
})

describe('propriétés communes et identité', () => {
  it('pose la version de l’app et le type d’arbre sur chaque évènement', async () => {
    fakePage('https://app.parenthese.io/')
    const analytics = await loadWithKey()
    expect(posthog.register).toHaveBeenCalledWith(expect.objectContaining({ app_version: expect.any(String) }))
    analytics.setCommonProps({ tree_kind: 'provisional', role: 'owner' })
    expect(posthog.register).toHaveBeenLastCalledWith({ tree_kind: 'provisional', role: 'owner' })
    posthog.register.mockClear()
    analytics.setCommonProps({ tree_kind: 'provisional', role: 'owner' })
    expect(posthog.register).not.toHaveBeenCalled()
  })

  it('garde la première source sur la personne, côté serveur', async () => {
    fakePage('https://app.parenthese.io/?source=ketella')
    const analytics = await loadWithKey()
    analytics.identifyUser('user-1')
    expect(posthog.identify).toHaveBeenCalledWith('user-1', {}, { first_source: 'ketella', first_ref: 'aucun', first_bridged: false })
  })

  it('rattache l’arbre provisoire au compte retrouvé, sans rien fusionner quand c’est le même', async () => {
    fakePage('https://app.parenthese.io/')
    const analytics = await loadWithKey()
    analytics.mergeIdentity('provisoire-1', 'compte-2')
    expect(posthog.identify).toHaveBeenCalledWith('compte-2', {}, expect.any(Object))
    expect(posthog.capture).toHaveBeenCalledWith('$merge_dangerously', { alias: 'provisoire-1' })
    posthog.capture.mockClear()
    analytics.mergeIdentity('compte-2', 'compte-2')
    expect(posthog.capture).not.toHaveBeenCalled()
  })

  it('remet les propriétés communes après une déconnexion', async () => {
    fakePage('https://app.parenthese.io/')
    const analytics = await loadWithKey()
    analytics.setCommonProps({ tree_kind: 'account' })
    analytics.resetUser()
    expect(posthog.reset).toHaveBeenCalled()
    expect(posthog.register).toHaveBeenLastCalledWith(expect.objectContaining({ tree_kind: 'account', app_version: expect.any(String) }))
  })

  it('envoie tout de suite, par beacon, un évènement parti quand la page se ferme', async () => {
    fakePage('https://app.parenthese.io/')
    const analytics = await loadWithKey()
    analytics.trackAppEvent('tree_time_spent', { seconds: 42 }, { leaving: true })
    expect(posthog.capture).toHaveBeenLastCalledWith('tree_time_spent', { seconds: 42 }, { send_instantly: true, transport: 'sendBeacon' })
    analytics.trackAppEvent('tree_viewed', { via: 'key' })
    expect(posthog.capture).toHaveBeenLastCalledWith('tree_viewed', { via: 'key' })
  })

  it('garde les évènements partis avant le chargement de PostHog', async () => {
    fakePage('https://app.parenthese.io/')
    vi.stubEnv('VITE_POSTHOG_KEY', 'phc_test')
    const analytics = await import('./analytics')
    analytics.initAppAnalytics()
    analytics.trackAppEvent('keep_prompt_shown', { reason: 'fifth', persons: '1-9' })
    await vi.waitFor(() => expect(posthog.capture).toHaveBeenCalledWith('keep_prompt_shown', { reason: 'fifth', persons: '1-9' }))
  })
})

describe('valeurs des évènements', () => {
  it('distingue la famille, le gestionnaire et la démo', async () => {
    const { toJourneyRole } = await import('./analytics')
    expect(toJourneyRole({ accessMode: 'share', role: 'contributor' })).toBe('family')
    expect(toJourneyRole({ accessMode: 'share', role: 'contributor', authenticated: true })).toBe('family_account')
    expect(toJourneyRole({ accessMode: 'share', role: 'visitor' })).toBe('visitor')
    expect(toJourneyRole({ accessMode: 'member', role: 'owner' })).toBe('owner')
    expect(toJourneyRole({ accessMode: 'member', role: 'admin' })).toBe('manager')
    expect(toJourneyRole({ accessMode: 'demo', role: 'visitor' })).toBe('demo')
    expect(toJourneyRole({})).toBe('none')
  })

  it('dit le type d’arbre ouvert', async () => {
    const { toTreeKind } = await import('./analytics')
    expect(toTreeKind({ accessMode: 'member', provisional: true })).toBe('provisional')
    expect(toTreeKind({ accessMode: 'member' })).toBe('account')
    expect(toTreeKind({ accessMode: 'share' })).toBe('shared')
    expect(toTreeKind({ accessMode: 'demo' })).toBe('demo')
    expect(toTreeKind({})).toBe('none')
  })

  it('réduit une erreur à un code court, jamais à son message', async () => {
    const { toErrorCode } = await import('./analytics')
    expect(toErrorCode({ payload: { error: 'email_taken' }, message: 'Cet email est déjà pris par Jean Dupont' })).toBe('email_taken')
    expect(toErrorCode({ status: 429 })).toBe('http_429')
    expect(toErrorCode(new Error('Jean Dupont'))).toBe('unknown')
  })
})
