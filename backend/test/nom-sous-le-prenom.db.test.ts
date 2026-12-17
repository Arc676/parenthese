import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

// Nom sous le prénom, réglage de l'arbre, sur une vraie base (TEST_DATABASE_URL, base jetable migrée) :
//   TEST_DATABASE_URL=postgresql://… npx vitest run test/nom-sous-le-prenom.db.test.ts
const TEST_DB = process.env.TEST_DATABASE_URL

let app: FastifyInstance
let env: { ALLOW_REGISTRATION: boolean }
let ip = 0
const nextIp = () => `10.8.${Math.floor(++ip / 250)}.${ip % 250 + 1}`
const run = Date.now().toString(36)
const SHARE = 'partage-noms-1'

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

describe.skipIf(!TEST_DB)('nom sous le prénom, vraie base', () => {
  let owner: string
  let share: string
  let treeId: string

  beforeAll(async () => {
    process.env.NODE_ENV = 'test'
    process.env.DATABASE_URL = TEST_DB
    process.env.JWT_SECRET = 'test-secret-with-sufficient-length'
    process.env.CORS_ORIGIN = 'http://localhost:5173'
    ;({ env } = await import('../src/config/env.js'))
    const { createApp } = await import('../src/app.js')
    app = createApp()
    env.ALLOW_REGISTRATION = true

    const registered = await call('POST', '/auth/register', undefined, { email: `noms-${run}@exemple.fr`, password: 'mot-de-passe-solide', firstName: 'Auteure' })
    owner = registered.body.token
    const tree = await call('POST', '/trees', owner, { name: 'Arbre', slug: `noms-${run}`, visitorPassword: SHARE, contributorPassword: SHARE })
    treeId = tree.body.tree.id
    share = (await call('POST', `/trees/${treeId}/access/unlock`, undefined, { password: SHARE })).body.token
  })

  afterAll(async () => {
    await app?.close()
  })

  const shown = async (token: string) => (await call('GET', `/trees/${treeId}/graph`, token)).body.display.surnameShown

  it('un nouvel arbre affiche le nom, pour l auteur comme pour la famille', async () => {
    expect(await shown(owner)).toBe(true)
    expect(await shown(share)).toBe(true)
  })

  it('l auteur l éteint une fois, la famille ne le voit plus', async () => {
    expect((await call('PATCH', `/trees/${treeId}/settings`, owner, { surnameShown: false })).status).toBe(200)
    expect(await shown(share)).toBe(false)
    expect(await shown(owner)).toBe(false)
  })

  it('la famille ne peut pas changer le réglage', async () => {
    expect((await call('PATCH', `/trees/${treeId}/settings`, share, { surnameShown: true })).status).toBeGreaterThanOrEqual(400)
    expect(await shown(share)).toBe(false)
  })
})
