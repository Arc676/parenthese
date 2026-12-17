import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

const TEST_DB = process.env.TEST_DATABASE_URL

const { oidcMock, mailMock } = vi.hoisted(() => ({
  oidcMock: { startAuthorization: vi.fn(), finishAuthorization: vi.fn() },
  mailMock: { sendMail: vi.fn(), isMailEnabled: vi.fn() },
}))
vi.mock('../src/lib/oidc.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/lib/oidc.js')>()),
  ...oidcMock,
}))
vi.mock('../src/lib/mailer.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/lib/mailer.js')>()),
  ...mailMock,
}))

const ISSUER = 'https://accounts.google.com'
const PASSWORD = 'ancien-mot-de-passe'
let app: FastifyInstance
let prisma: typeof import('../src/lib/prisma.js')['prisma']
let ip = 0
const nextIp = () => `10.9.${Math.floor(++ip / 250)}.${ip % 250 + 1}`
const run = Date.now().toString(36)
const mail = (name: string) => `${name}-${run}@example.test`

async function call(method: string, url: string, token?: string, payload?: unknown) {
  const res = await app.inject({
    method: method as 'GET',
    url,
    payload: payload as Record<string, unknown>,
    headers: token ? { authorization: `Bearer ${token}` } : {},
    remoteAddress: nextIp(),
  })
  return { status: res.statusCode, body: res.body ? res.json() : null }
}

async function register(name: string) {
  const res = await call('POST', '/auth/register', undefined, { email: mail(name), password: PASSWORD, firstName: name })
  expect(res.status).toBe(201)
  return { token: res.body.token as string, userId: res.body.user.id as string, email: mail(name) }
}

const login = (email: string, password: string) => call('POST', '/auth/login', undefined, { email, password })

async function linkFromMail(email: string) {
  await vi.waitFor(() => expect(mailMock.sendMail.mock.calls.some(([to]) => to === email)).toBe(true), { timeout: 5000 })
  const [, template, , vars] = mailMock.sendMail.mock.calls.filter(([to]) => to === email).at(-1)!
  expect(template).toBe('password_reset')
  return String(vars.link).split('#reset=')[1]
}

async function requestLink(email: string) {
  const res = await call('POST', '/auth/password/forgot', undefined, { email, locale: 'fr' })
  expect(res.status).toBe(202)
  return linkFromMail(email)
}

async function googleReturn(subject: string, email: string) {
  const remoteAddress = nextIp()
  oidcMock.finishAuthorization.mockResolvedValue({ issuer: ISSUER, subject, email, emailVerified: true, firstName: 'Google' })
  const start = await app.inject({ method: 'GET', url: '/auth/oidc/start?returnTo=/', remoteAddress })
  const cookie = String(start.headers['set-cookie']).split(';')[0]
  const back = await app.inject({ method: 'GET', url: '/auth/oidc/callback?code=c&state=s', headers: { cookie }, remoteAddress })
  return new URLSearchParams(String(back.headers.location).split('#')[1] ?? '')
}

describe.skipIf(!TEST_DB)('mot de passe oublié, vraie base', () => {
  beforeAll(async () => {
    process.env.NODE_ENV = 'test'
    process.env.DATABASE_URL = TEST_DB
    process.env.JWT_SECRET = 'test-secret-with-sufficient-length'
    process.env.CORS_ORIGIN = 'http://localhost:5173'
    process.env.PUBLIC_APP_URL = 'https://arbre.example.test'
    process.env.OIDC_ISSUER = ISSUER
    process.env.OIDC_CLIENT_ID = 'parenthese'
    process.env.OIDC_CLIENT_SECRET = 'secret'
    process.env.OIDC_REDIRECT_URI = 'https://arbre.example.test/api/auth/oidc/callback'
    process.env.OIDC_PROVIDER_NAME = 'Google'
    const { env } = await import('../src/config/env.js')
    env.ALLOW_REGISTRATION = true
    ;({ prisma } = await import('../src/lib/prisma.js'))
    const { createApp } = await import('../src/app.js')
    app = createApp()
  })

  beforeEach(() => {
    mailMock.sendMail.mockReset().mockResolvedValue(undefined)
    mailMock.isMailEnabled.mockReset().mockReturnValue(true)
    oidcMock.startAuthorization.mockImplementation(async (returnTo: string) => ({
      url: new URL(`${ISSUER}/o/oauth2/v2/auth?state=s`),
      pending: { state: 's', nonce: 'n', codeVerifier: 'v'.repeat(43), returnTo },
    }))
  })

  afterAll(async () => {
    await app?.close()
  })

  describe('le lien par mail', () => {
    it('même réponse que le compte existe ou non, un mail seulement pour le compte', async () => {
      const { email } = await register('connu')
      const known = await call('POST', '/auth/password/forgot', undefined, { email, locale: 'fr' })
      const unknown = await call('POST', '/auth/password/forgot', undefined, { email: mail('inconnu'), locale: 'fr' })
      expect(unknown.status).toBe(known.status)
      expect(unknown.body).toEqual(known.body)
      expect(known).toEqual({ status: 202, body: { ok: true } })
      await linkFromMail(email)
      await new Promise((resolve) => setTimeout(resolve, 200))
      expect(mailMock.sendMail.mock.calls.map(([to]) => to)).toEqual([email])
    })

    it('le lien donne un nouveau mot de passe, coupe toutes les sessions et en ouvre une', async () => {
      const { email, token: first } = await register('oubli')
      const second = (await login(email, PASSWORD)).body.token as string
      const link = await requestLink(email)
      const row = await prisma.passwordResetToken.findFirst({ where: { user: { email } } })
      expect(row?.tokenHash).not.toBe(link)
      expect(row?.tokenHash).toHaveLength(64)

      expect(await call('POST', '/auth/password/check', undefined, { token: link })).toEqual({ status: 200, body: { email } })
      const reset = await call('POST', '/auth/password/reset', undefined, { token: link, password: 'nouveau-mot-de-passe' })
      expect(reset.status).toBe(200)
      expect(reset.body.user).toMatchObject({ email, hasPassword: true })

      expect((await call('GET', '/auth/me', first)).status).toBe(401)
      expect((await call('GET', '/auth/me', second)).status).toBe(401)
      expect((await call('GET', '/auth/me', reset.body.token)).status).toBe(200)
      expect((await login(email, PASSWORD)).status).toBe(401)
      expect((await login(email, 'nouveau-mot-de-passe')).status).toBe(200)
    })

    it('un lien déjà servi ne marche plus', async () => {
      const { email } = await register('deuxfois')
      const link = await requestLink(email)
      expect((await call('POST', '/auth/password/reset', undefined, { token: link, password: 'nouveau-mot-de-passe' })).status).toBe(200)
      expect(await call('POST', '/auth/password/reset', undefined, { token: link, password: 'encore-un-autre' })).toEqual({ status: 410, body: { error: 'reset_link_invalid' } })
      expect((await call('POST', '/auth/password/check', undefined, { token: link })).status).toBe(410)
      expect((await login(email, 'nouveau-mot-de-passe')).status).toBe(200)
    })

    it('un lien expiré ne marche plus et ne touche à rien', async () => {
      const { email, token } = await register('expire')
      const link = await requestLink(email)
      await prisma.passwordResetToken.updateMany({ where: { user: { email } }, data: { expiresAt: new Date(Date.now() - 1000) } })
      expect((await call('POST', '/auth/password/check', undefined, { token: link })).status).toBe(410)
      expect((await call('POST', '/auth/password/reset', undefined, { token: link, password: 'nouveau-mot-de-passe' })).status).toBe(410)
      expect((await login(email, PASSWORD)).status).toBe(200)
      expect((await call('GET', '/auth/me', token)).status).toBe(200)
    })

    it('une nouvelle demande annule le lien précédent', async () => {
      const { email } = await register('annule')
      const first = await requestLink(email)
      mailMock.sendMail.mockClear()
      const second = await requestLink(email)
      expect(second).not.toBe(first)
      expect((await call('POST', '/auth/password/check', undefined, { token: first })).status).toBe(410)
      expect((await call('POST', '/auth/password/check', undefined, { token: second })).status).toBe(200)
    })

    it('trois demandes par heure et par adresse, la quatrième répond pareil sans mail', async () => {
      const { email } = await register('limite')
      for (let i = 0; i < 4; i++) {
        expect((await call('POST', '/auth/password/forgot', undefined, { email })).status).toBe(202)
      }
      await vi.waitFor(() => expect(mailMock.sendMail).toHaveBeenCalledTimes(3), { timeout: 5000 })
      await new Promise((resolve) => setTimeout(resolve, 200))
      expect(mailMock.sendMail).toHaveBeenCalledTimes(3)
    })

    it('un compte né de Google reçoit un mail sans lien', async () => {
      const email = mail('nee-google')
      expect((await googleReturn(`g-nee-${run}`, email)).get('oidc')).toBeTruthy()
      await call('POST', '/auth/password/forgot', undefined, { email, locale: 'de' })
      await vi.waitFor(() => expect(mailMock.sendMail).toHaveBeenCalledWith(email, 'password_reset_provider', 'de', { name: 'Google', provider: 'Google' }), { timeout: 5000 })
      expect(await prisma.passwordResetToken.count({ where: { user: { email } } })).toBe(0)
    })

    it('instance sans mails : la demande est refusée et les options le disent', async () => {
      mailMock.isMailEnabled.mockReturnValue(false)
      expect((await call('POST', '/auth/password/forgot', undefined, { email: mail('sansmail') })).body).toEqual({ error: 'mail_disabled' })
      expect((await call('GET', '/auth/options')).body).toMatchObject({ mail: false, contact: null })
    })

    it("le lien de l'administrateur est du même genre", async () => {
      const { email, userId } = await register('admin')
      const { createResetLink } = await import('../src/lib/password-reset.js')
      const link = await createResetLink(prisma, userId)
      expect(link).toMatch(/^https:\/\/arbre\.example\.test\/#reset=[A-Za-z0-9_-]{43}$/)
      expect((await call('POST', '/auth/password/check', undefined, { token: link.split('#reset=')[1] })).body).toEqual({ email })
    })
  })

  describe('Google fait la preuve', () => {
    it("« Oui » : Google remplace le mot de passe, les autres sessions sont coupées, l'arbre est montré avant", async () => {
      const { email, token: first, userId } = await register('jeanne')
      const second = (await login(email, PASSWORD)).body.token as string
      const tree = await call('POST', '/trees', first, { name: 'Famille Martin', slug: `famille-martin-${run}`, visitorPassword: 'partage-demo-1', contributorPassword: 'partage-demo-1' })
      expect((await call('POST', `/trees/${tree.body.tree.id}/persons`, first, { firstName: 'Jeanne', lastName: 'Martin' })).status).toBe(201)

      const fragment = await googleReturn(`g-jeanne-${run}`, email)
      const code = fragment.get('oidc_claim')
      expect(code).toBeTruthy()
      expect(fragment.get('oidc')).toBeNull()
      expect(await prisma.userIdentity.count({ where: { userId } })).toBe(0)

      const preview = await call('POST', '/auth/oidc/claim/preview', undefined, { code })
      expect(preview.body).toEqual({ email, tree: { name: 'Famille Martin', icon: null, people: 1 } })

      const confirmed = await call('POST', '/auth/oidc/claim', undefined, { code })
      expect(confirmed.status).toBe(200)
      expect(confirmed.body.user).toMatchObject({ id: userId, hasPassword: false, oidcLinked: true })
      expect((await prisma.user.findUnique({ where: { id: userId }, select: { passwordHash: true } }))?.passwordHash).toBeNull()
      expect((await call('GET', '/auth/me', first)).status).toBe(401)
      expect((await call('GET', '/auth/me', second)).status).toBe(401)
      expect((await call('GET', '/auth/me', confirmed.body.token)).body.user).toMatchObject({ id: userId, oidcLinked: true, hasPassword: false })
      expect((await login(email, PASSWORD)).status).toBe(401)

      const again = await googleReturn(`g-jeanne-${run}`, email)
      expect(again.get('oidc')).toBeTruthy()
      expect(again.get('oidc_claim')).toBeNull()
    })

    it('la confirmation ne sert qu’une fois', async () => {
      const { email } = await register('rejeu')
      const code = (await googleReturn(`g-rejeu-${run}`, email)).get('oidc_claim')
      expect((await call('POST', '/auth/oidc/claim', undefined, { code })).status).toBe(200)
      expect(await call('POST', '/auth/oidc/claim', undefined, { code })).toEqual({ status: 401, body: { error: 'invalid_handoff' } })
      expect((await call('POST', '/auth/oidc/claim/preview', undefined, { code })).status).toBe(401)
    })

    it('« Je ne reconnais pas ce compte » ne touche à rien, et la question ne revient pas avec ce jeton', async () => {
      const { email, token, userId } = await register('inconnu-g')
      const code = (await googleReturn(`g-intrus-${run}`, email)).get('oidc_claim')
      expect((await call('POST', '/auth/oidc/claim/decline', undefined, { code })).status).toBe(200)
      expect((await call('POST', '/auth/oidc/claim', undefined, { code })).status).toBe(401)
      expect(await prisma.userIdentity.count({ where: { userId } })).toBe(0)
      expect((await login(email, PASSWORD)).status).toBe(200)
      expect((await call('GET', '/auth/me', token)).status).toBe(200)
    })

    it("refuse un jeton expiré, d'une autre sorte, ou pour une adresse qui a changé", async () => {
      const { email, userId } = await register('perime')
      const expired = app.jwt.sign({ kind: 'oidc_claim', sub: userId, jti: `perime-${run}`, issuer: ISSUER, subject: `g-perime-${run}`, email, exp: Math.floor(Date.now() / 1000) - 5 })
      expect((await call('POST', '/auth/oidc/claim', undefined, { code: expired })).status).toBe(401)
      const handoff = app.jwt.sign({ kind: 'oidc_handoff', sub: userId, jti: `passage-${run}` }, { expiresIn: '60s' })
      expect((await call('POST', '/auth/oidc/claim', undefined, { code: handoff })).status).toBe(401)

      const code = (await googleReturn(`g-perime-${run}`, email)).get('oidc_claim')
      await prisma.user.update({ where: { id: userId }, data: { email: mail('perime-change') } })
      expect((await call('POST', '/auth/oidc/claim', undefined, { code })).status).toBe(401)
      expect(await prisma.userIdentity.count({ where: { userId } })).toBe(0)
    })
  })
})
