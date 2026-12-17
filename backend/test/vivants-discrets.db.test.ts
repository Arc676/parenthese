import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

// Vivants discrets, sur une vraie base (TEST_DATABASE_URL, base jetable migrée) :
//   TEST_DATABASE_URL=postgresql://… npx vitest run test/vivants-discrets.db.test.ts
const TEST_DB = process.env.TEST_DATABASE_URL

let app: FastifyInstance
let env: { ALLOW_REGISTRATION: boolean; MEDIA_STORAGE_PATH: string }
let ip = 0
const nextIp = () => `10.9.${Math.floor(++ip / 250)}.${ip % 250 + 1}`
const run = Date.now().toString(36)
const PIXEL = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
const storage = mkdtempSync(path.join(tmpdir(), 'pth-discrets-'))
const SHARE = 'partage-discret-1'

async function call(method: string, url: string, token?: string, payload?: unknown) {
  const res = await app.inject({
    method: method as 'GET',
    url,
    payload: payload as Record<string, unknown>,
    headers: token ? { authorization: `Bearer ${token}` } : {},
    remoteAddress: nextIp(),
  })
  let body = null
  try { body = res.body ? res.json() : null } catch { body = null }
  return { status: res.statusCode, body, raw: res.body }
}

async function account(name: string) {
  const res = await call('POST', '/auth/register', undefined, { email: `${name}-${run}@exemple.fr`, password: 'mot-de-passe-solide', firstName: name })
  expect(res.status).toBe(201)
  return res.body.token as string
}

async function makeTree(owner: string, slug: string) {
  const tree = await call('POST', '/trees', owner, { name: 'Arbre', slug: `${slug}-${run}`, visitorPassword: SHARE, contributorPassword: SHARE })
  expect(tree.status).toBe(201)
  return tree.body.tree.id as string
}

async function addPerson(owner: string, treeId: string, fields: Record<string, unknown>) {
  const res = await call('POST', `/trees/${treeId}/persons`, owner, fields)
  expect(res.status).toBe(201)
  return (res.body.person?.id ?? res.body.id) as string
}

const pixel = { fileName: 'p.png', mimeType: 'image/png', sizeBytes: Buffer.from(PIXEL, 'base64').length, dataBase64: PIXEL }

describe.skipIf(!TEST_DB)('vivants discrets, vraie base', () => {
  let owner: string
  let reader: string
  let share: string
  let treeId: string
  let sophie: string
  let robert: string
  let sophieMedia: string
  let robertMedia: string

  beforeAll(async () => {
    process.env.NODE_ENV = 'test'
    process.env.DATABASE_URL = TEST_DB
    process.env.JWT_SECRET = 'test-secret-with-sufficient-length'
    process.env.CORS_ORIGIN = 'http://localhost:5173'
    process.env.MEDIA_STORAGE_PATH = storage
    ;({ env } = await import('../src/config/env.js'))
    const { createApp } = await import('../src/app.js')
    app = createApp()
    env.ALLOW_REGISTRATION = true
    env.MEDIA_STORAGE_PATH = storage

    owner = await account('auteure')
    treeId = await makeTree(owner, 'discrets')
    expect((await call('PATCH', `/trees/${treeId}/settings`, owner, { livingDiscreet: true })).status).toBe(200)
    sophie = await addPerson(owner, treeId, { firstName: 'Sophie', lastName: 'Dupont', birthDate: '1960-05-01', birthPlace: 'Brive', profession: 'Architecte', notes: 'Cabinet à Bordeaux' })
    robert = await addPerson(owner, treeId, { firstName: 'Robert', lastName: 'Dupont', birthDate: '1920-01-01', deathDate: '1995-01-01' })
    expect((await call('POST', `/trees/${treeId}/persons/${sophie}/avatar`, owner, pixel)).status).toBe(201)
    sophieMedia = (await call('POST', `/trees/${treeId}/persons/${sophie}/media`, owner, { type: 'photo', ...pixel })).body.media.id
    robertMedia = (await call('POST', `/trees/${treeId}/persons/${robert}/media`, owner, { type: 'photo', ...pixel })).body.media.id
    expect((await call('PUT', `/trees/${treeId}/media/${robertMedia}/people`, owner, { people: [{ personId: sophie }, { personId: robert }] })).status).toBe(200)

    reader = await account('cousin')
    expect((await call('POST', `/trees/${treeId}/access/unlock`, reader, { password: SHARE })).status).toBe(200)
    share = (await call('POST', `/trees/${treeId}/access/unlock`, undefined, { password: SHARE })).body.token
  })

  afterAll(async () => {
    await app?.close()
  })

  const graph = async (token: string, query = '') => (await call('GET', `/trees/${treeId}/graph${query}`, token)).body
  const mediaToken = async (token: string) => (await graph(token)).mediaToken as string

  it('un arbre rendu discret : la famille ne reçoit que le prénom et la place', async () => {
    for (const token of [share, reader]) {
      const body = await graph(token)
      const person = body.graph.persons.find((p: { id: string }) => p.id === sophie)
      expect(person).toMatchObject({ firstName: 'Sophie', lastName: '', birthDate: null, birthPlace: null, profession: null, notes: null, avatarUrlPath: null, discreet: true })
      expect(JSON.stringify(body.graph)).not.toMatch(/Architecte|Bordeaux|Brive|1960|Dupont.*Sophie|${sophieMedia}/)
      expect(body.graph.medias.map((m: { id: string }) => m.id)).toEqual([robertMedia])
      expect(body.graph.medias[0].people.map((p: { personId: string }) => p.personId)).toEqual([robert])
      expect(body.livingPrivacy).toBeNull()
    }
  })

  it('les gestionnaires reçoivent tout, et « comme la famille » passe par le même filtre', async () => {
    const full = await graph(owner)
    expect(full.graph.persons.find((p: { id: string }) => p.id === sophie)).toMatchObject({ lastName: 'Dupont', profession: 'Architecte', discreet: true })
    expect(full.graph.medias).toHaveLength(2)
    expect(full.livingPrivacy).toEqual({ discreetByDefault: true, proposed: true })

    const asFamily = await graph(owner, '?as=family')
    expect(asFamily.graph).toEqual((await graph(share)).graph)
  })

  it('portrait, souvenir et frise d’une personne discrète sont refusés à la famille, même par l’adresse directe', async () => {
    const familyMedia = await mediaToken(share)
    const readerMedia = await mediaToken(reader)
    const ownerMedia = await mediaToken(owner)
    for (const token of [familyMedia, readerMedia]) {
      expect((await call('GET', `/trees/${treeId}/media/${sophieMedia}?token=${token}`)).status).toBe(403)
      expect((await call('GET', `/trees/${treeId}/persons/${sophie}/avatar?token=${token}`)).status).toBe(403)
      expect((await call('GET', `/trees/${treeId}/media/${robertMedia}?token=${token}`)).status).toBe(200)
    }
    expect((await call('GET', `/trees/${treeId}/media/${sophieMedia}`, share)).status).toBe(403)
    expect((await call('GET', `/trees/${treeId}/persons/${sophie}/life`, share)).status).toBe(403)
    expect((await call('GET', `/trees/${treeId}/persons/${sophie}/life`, reader)).status).toBe(403)

    expect((await call('GET', `/trees/${treeId}/media/${sophieMedia}?token=${ownerMedia}`)).status).toBe(200)
    expect((await call('GET', `/trees/${treeId}/persons/${sophie}/avatar?token=${ownerMedia}`)).status).toBe(200)
    expect((await call('GET', `/trees/${treeId}/persons/${sophie}/life`, owner)).status).toBe(200)
  })

  it('les propositions de la famille ne renvoient rien de masqué et n’effacent pas une personne qu’elle ne voit pas', async () => {
    const tagged = await call('PUT', `/trees/${treeId}/media/${robertMedia}/people`, share, { people: [{ personId: robert, x: 0.2, y: 0.3 }] })
    expect(tagged.status).toBe(200)
    expect(tagged.body.people.map((p: { personId: string }) => p.personId)).toEqual([robert])
    expect((await call('PUT', `/trees/${treeId}/media/${sophieMedia}/people`, share, { people: [] })).status).toBe(404)

    const proposed = await call('POST', `/trees/${treeId}/contributions/sessions`, share, {
      title: 'Correction', changes: [{ entityType: 'person', action: 'update', entityId: sophie, before: {}, after: { firstName: 'Sophie' } }],
    })
    expect(proposed.status).toBe(201)
    expect(proposed.raw).not.toMatch(/Architecte|Bordeaux|Brive|1960/)

    const pending = (await call('GET', `/trees/${treeId}/contributions/sessions`, owner)).body.sessions
    const tagSession = pending.find((s: { title: string }) => s.title === 'Personnes sur un souvenir')
    expect((await call('POST', `/trees/${treeId}/contributions/sessions/${tagSession.id}/review`, owner, { decision: 'approved' })).status).toBe(200)
    const tags = (await graph(owner)).graph.medias.find((m: { id: string }) => m.id === robertMedia).people.map((p: { personId: string }) => p.personId)
    expect(tags.sort()).toEqual([robert, sophie].sort())
  })

  it('« Montré en entier » sur la fiche rend tout à la famille', async () => {
    expect((await call('PATCH', `/trees/${treeId}/persons/${sophie}`, owner, { familyView: 'full' })).status).toBe(200)
    const person = (await graph(share)).graph.persons.find((p: { id: string }) => p.id === sophie)
    expect(person).toMatchObject({ lastName: 'Dupont', profession: 'Architecte', discreet: false })
    expect((await call('GET', `/trees/${treeId}/media/${sophieMedia}?token=${await mediaToken(share)}`)).status).toBe(200)
    expect((await call('PATCH', `/trees/${treeId}/persons/${sophie}`, owner, { familyView: 'discreet' })).status).toBe(200)
    expect((await graph(share)).graph.persons.find((p: { id: string }) => p.id === sophie).discreet).toBe(true)
  })

  it('un arbre d’avant le réglage ne change pas, et le réglage lui est proposé une fois', async () => {
    const oldTree = await makeTree(owner, 'ancien')
    const claire = await addPerson(owner, oldTree, { firstName: 'Claire', lastName: 'Martin', birthDate: '1955-02-02', profession: 'Infirmière' })
    await app.prisma.treeSettings.update({ where: { treeId: oldTree }, data: { livingDiscreet: false } })
    const oldShare = (await call('POST', `/trees/${oldTree}/access/unlock`, undefined, { password: SHARE })).body.token

    const seen = (await call('GET', `/trees/${oldTree}/graph`, oldShare)).body.graph.persons.find((p: { id: string }) => p.id === claire)
    expect(seen).toMatchObject({ lastName: 'Martin', profession: 'Infirmière', discreet: false })
    expect((await call('GET', `/trees/${oldTree}/graph`, owner)).body.livingPrivacy).toEqual({ discreetByDefault: false, proposed: false })

    expect((await call('PATCH', `/trees/${oldTree}/settings`, owner, { livingDiscreet: false })).status).toBe(200)
    expect((await call('GET', `/trees/${oldTree}/graph`, owner)).body.livingPrivacy).toEqual({ discreetByDefault: false, proposed: true })
    expect((await call('GET', `/trees/${oldTree}/graph`, oldShare)).body.graph.persons[0].discreet).toBe(false)

    expect((await call('PATCH', `/trees/${oldTree}/settings`, oldShare, { livingDiscreet: true })).status).toBe(401)
  })

  it('un nouvel arbre montre ses vivants en entier, et la question reste à poser', async () => {
    const fresh = await makeTree(owner, 'ouvert')
    const person = await addPerson(owner, fresh, { firstName: 'Claire', lastName: 'Martin', birthDate: '1985-02-03' })
    expect((await call('GET', `/trees/${fresh}/graph`, owner)).body.livingPrivacy).toEqual({ discreetByDefault: false, proposed: false })
    const freshShare = (await call('POST', `/trees/${fresh}/access/unlock`, undefined, { password: SHARE })).body.token
    const persons = (await call('GET', `/trees/${fresh}/graph`, freshShare)).body.graph.persons
    expect(persons.find((p: { id: string }) => p.id === person)).toMatchObject({ lastName: 'Martin', discreet: false })
  })

  it('un import GEDCOM suit le réglage de l’arbre : ouvert, ses vivants restent en entier', async () => {
    const oldTree = await makeTree(owner, 'import')
    const content = ['0 HEAD', '0 @I1@ INDI', '1 NAME Lucie /Bernard/', '1 BIRT', '2 DATE 1990', '1 OCCU Pilote',
      '0 @I2@ INDI', '1 NAME Henri /Bernard/', '1 BIRT', '2 DATE 1890', '0 TRLR'].join('\n')
    expect((await call('POST', `/trees/${oldTree}/import/gedcom`, owner, { content })).status).toBe(200)
    const oldShare = (await call('POST', `/trees/${oldTree}/access/unlock`, undefined, { password: SHARE })).body.token
    const persons = (await call('GET', `/trees/${oldTree}/graph`, oldShare)).body.graph.persons
    expect(persons.find((p: { firstName: string }) => p.firstName === 'Lucie')).toMatchObject({ lastName: 'Bernard', profession: 'Pilote', discreet: false })
    expect(persons.find((p: { firstName: string }) => p.firstName === 'Henri')).toMatchObject({ lastName: 'Bernard', discreet: false })
  })
})
