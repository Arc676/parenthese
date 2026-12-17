import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

const TEST_DB = process.env.TEST_DATABASE_URL

let app: FastifyInstance
let env: { ALLOW_REGISTRATION: boolean; MEDIA_STORAGE_PATH: string }
let ip = 0
const nextIp = () => `10.12.${Math.floor(++ip / 250)}.${ip % 250 + 1}`
const run = Date.now().toString(36)
const PIXEL = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
const storage = mkdtempSync(path.join(tmpdir(), 'pth-demandes-'))
const SHARE = 'partage-demande-1'
const pixel = { fileName: 'p.png', mimeType: 'image/png', sizeBytes: Buffer.from(PIXEL, 'base64').length, dataBase64: PIXEL }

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

describe.skipIf(!TEST_DB)('demander à la famille, vraie base', () => {
  let owner: string
  let treeId: string
  let camille: string
  let thomas: string
  let robert: string
  let lea: string
  let askToken: string

  const addPerson = async (fields: Record<string, unknown>) => {
    const res = await call('POST', `/trees/${treeId}/persons`, owner, fields)
    expect(res.status).toBe(201)
    return (res.body.person?.id ?? res.body.id) as string
  }
  const personIn = (graph: { persons: Array<{ id: string }> }, id: string) => graph.persons.find((p) => p.id === id)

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

    owner = await account('camille')
    const tree = await call('POST', '/trees', owner, { name: 'Arbre', slug: `demandes-${run}`, visitorPassword: SHARE, contributorPassword: SHARE })
    expect(tree.status).toBe(201)
    treeId = tree.body.tree.id
    expect((await call('PATCH', `/trees/${treeId}/settings`, owner, { livingDiscreet: true })).status).toBe(200)
    camille = await addPerson({ firstName: 'Camille', lastName: 'Martin', birthDate: '1990-03-01' })
    thomas = await addPerson({ firstName: 'Thomas', lastName: 'Martin', birthDate: '1988-07-01', profession: 'Menuisier' })
    robert = await addPerson({ firstName: 'Robert', lastName: 'Martin', birthDate: '1955-01-01', birthPlace: 'Tulle' })
    lea = await addPerson({ firstName: 'Léa', lastName: 'Martin', birthDate: '2015-01-01', birthPlace: 'Brive' })
    for (const id of [thomas, lea]) expect((await call('POST', `/trees/${treeId}/persons/${id}/avatar`, owner, pixel)).status).toBe(201)
  })

  afterAll(async () => {
    await app?.close()
  })

  it('le gestionnaire crée la demande et reçoit un jeton court, sans mot de passe', async () => {
    const created = await call('POST', `/trees/${treeId}/asks`, owner, { to: thomas, about: [robert], from: camille })
    expect(created.status).toBe(201)
    askToken = created.body.token
    expect(askToken).toMatch(/^[A-Za-z0-9_-]{16}$/)
    expect(created.body.id).toEqual(expect.any(String))
    expect(created.raw).not.toContain(SHARE)
  })

  it('refuse une demande hors gestionnaire ou sur une personne d’un autre arbre', async () => {
    const share = (await call('POST', `/trees/${treeId}/access/unlock`, undefined, { password: SHARE })).body.token
    expect((await call('POST', `/trees/${treeId}/asks`, share, { to: thomas, about: [robert] })).status).toBe(401)
    const cousin = await account('cousin')
    expect((await call('POST', `/trees/${treeId}/asks`, cousin, { to: thomas, about: [robert] })).status).toBe(403)
    expect((await call('POST', `/trees/${treeId}/asks`, owner, { to: thomas, about: ['inconnu'] })).status).toBe(400)
  })

  it('le jeton ouvre l’arbre comme le lien de partage et dit la demande', async () => {
    const opened = await call('POST', `/trees/${treeId}/access/ask`, undefined, { token: askToken })
    expect(opened.status).toBe(200)
    expect(opened.body).toMatchObject({ treeId, role: 'contributor', ask: { to: thomas, name: null, from: camille, about: [robert] } })
    expect((await call('GET', `/trees/${treeId}/graph`, opened.body.token)).status).toBe(200)
  })

  it('un jeton inconnu, mal formé ou d’un autre arbre n’ouvre rien', async () => {
    expect((await call('POST', `/trees/${treeId}/access/ask`, undefined, { token: 'AAAAAAAAAAAAAAAA' })).status).toBe(404)
    expect((await call('POST', `/trees/${treeId}/access/ask`, undefined, { token: '../x' })).status).toBe(404)
    const other = await call('POST', '/trees', owner, { name: 'Autre', slug: `autre-${run}`, visitorPassword: SHARE, contributorPassword: SHARE })
    expect((await call('POST', `/trees/${other.body.tree.id}/access/ask`, undefined, { token: askToken })).status).toBe(404)
  })

  it('le destinataire et les personnes visées se voient en entier, les autres vivants discrets restent masqués', async () => {
    const asked = (await call('POST', `/trees/${treeId}/access/ask`, undefined, { token: askToken })).body.token
    const share = (await call('POST', `/trees/${treeId}/access/unlock`, undefined, { password: SHARE })).body.token

    const graph = (await call('GET', `/trees/${treeId}/graph`, asked)).body
    expect(personIn(graph.graph, thomas)).toMatchObject({ lastName: 'Martin', profession: 'Menuisier', discreet: false })
    expect(personIn(graph.graph, robert)).toMatchObject({ lastName: 'Martin', birthPlace: 'Tulle', discreet: false })
    expect(personIn(graph.graph, lea)).toMatchObject({ lastName: '', birthPlace: null, discreet: true })
    expect(personIn(graph.graph, camille)).toMatchObject({ lastName: '', discreet: true })

    const plain = (await call('GET', `/trees/${treeId}/graph`, share)).body
    expect(personIn(plain.graph, thomas)).toMatchObject({ lastName: '', discreet: true })

    expect((await call('GET', `/trees/${treeId}/persons/${thomas}/life`, asked)).status).toBe(200)
    expect((await call('GET', `/trees/${treeId}/persons/${lea}/life`, asked)).status).toBe(403)
    expect((await call('GET', `/trees/${treeId}/persons/${thomas}/life`, share)).status).toBe(403)

    expect((await call('GET', `/trees/${treeId}/persons/${thomas}/avatar?token=${graph.mediaToken}`)).status).toBe(200)
    expect((await call('GET', `/trees/${treeId}/persons/${lea}/avatar?token=${graph.mediaToken}`)).status).toBe(403)
    expect((await call('GET', `/trees/${treeId}/persons/${thomas}/avatar?token=${plain.mediaToken}`)).status).toBe(403)
  })

  it('un compte qui ouvre le lien est rattaché comme par le mot de passe', async () => {
    const proche = await account('thomas')
    expect((await call('POST', `/trees/${treeId}/access/ask`, proche, { token: askToken })).status).toBe(200)
    const trees = (await call('GET', '/trees', proche)).body
    expect(JSON.stringify(trees)).toContain(treeId)
  })

  it('faire suivre : seulement sur les personnes de la demande, sans destinataire', async () => {
    expect((await call('POST', `/trees/${treeId}/asks/forward`, undefined, { token: askToken, about: [lea] })).status).toBe(403)
    const forwarded = await call('POST', `/trees/${treeId}/asks/forward`, undefined, { token: askToken, about: [robert] })
    expect(forwarded.status).toBe(201)
    const opened = await call('POST', `/trees/${treeId}/access/ask`, undefined, { token: forwarded.body.token })
    expect(opened.body.ask).toEqual({ to: null, name: null, from: camille, about: [robert], questions: [{ personId: robert, kind: 'photo', mediaId: null }, { personId: robert, kind: 'memory', mediaId: null }] })
    const graph = (await call('GET', `/trees/${treeId}/graph`, opened.body.token)).body
    expect(personIn(graph.graph, robert)).toMatchObject({ lastName: 'Martin' })
    expect(personIn(graph.graph, thomas)).toMatchObject({ lastName: '' })
  })

  it('quelqu’un hors de l’arbre : demande sans destinataire, avec son prénom, sur les personnes visées seulement', async () => {
    expect((await call('POST', `/trees/${treeId}/asks`, owner, { about: [robert] })).status).toBe(400)
    expect((await call('POST', `/trees/${treeId}/asks`, owner, { to: thomas, name: 'Paul', about: [robert] })).status).toBe(400)
    expect((await call('POST', `/trees/${treeId}/asks`, owner, { name: '  ', about: [robert] })).status).toBe(400)
    const created = await call('POST', `/trees/${treeId}/asks`, owner, { name: ' Paul ', about: [robert, lea], from: camille })
    expect(created.status).toBe(201)

    const opened = await call('POST', `/trees/${treeId}/access/ask`, undefined, { token: created.body.token })
    expect(opened.status).toBe(200)
    expect(opened.body.ask).toEqual({ to: null, name: 'Paul', from: camille, about: [robert, lea], questions: [{ personId: robert, kind: 'photo', mediaId: null }, { personId: robert, kind: 'memory', mediaId: null }, { personId: lea, kind: 'memory', mediaId: null }] })

    const graph = (await call('GET', `/trees/${treeId}/graph`, opened.body.token)).body
    expect(personIn(graph.graph, robert)).toMatchObject({ lastName: 'Martin', birthPlace: 'Tulle', discreet: false })
    expect(personIn(graph.graph, lea)).toMatchObject({ lastName: 'Martin', discreet: false })
    expect(personIn(graph.graph, thomas)).toMatchObject({ lastName: '', discreet: true })
    expect(personIn(graph.graph, camille)).toMatchObject({ lastName: '', discreet: true })
    expect((await call('GET', `/trees/${treeId}/persons/${thomas}/life`, opened.body.token)).status).toBe(403)
  })

  it('les réponses de l’ami arrivent en propositions signées de son prénom', async () => {
    const created = await call('POST', `/trees/${treeId}/asks`, owner, { name: 'Paul', about: [robert], from: camille })
    const friend = (await call('POST', `/trees/${treeId}/access/ask`, undefined, { token: created.body.token })).body.token
    const share = (await call('POST', `/trees/${treeId}/access/unlock`, undefined, { password: SHARE })).body.token

    const memory = await call('POST', `/trees/${treeId}/persons/${robert}/media`, friend, { type: 'citation', caption: 'Il sifflait en rabotant.', submittedByLabel: 'Quelqu’un d’autre' })
    expect(memory.status).toBe(201)
    const photo = await call('POST', `/trees/${treeId}/persons/${robert}/media`, friend, { type: 'photo', ...pixel })
    expect(photo.status).toBe(201)
    const plain = await call('POST', `/trees/${treeId}/persons/${robert}/media`, share, { type: 'citation', caption: 'Sans prénom.', submittedByLabel: 'Martine' })
    expect(plain.status).toBe(201)

    const sessions = await app.prisma.contributionSession.findMany({ where: { treeId, status: 'pending' }, orderBy: { createdAt: 'asc' }, select: { submittedByLabel: true } })
    const labels = sessions.map((session) => session.submittedByLabel)
    expect(labels.slice(-3)).toEqual(['Paul', 'Paul', 'Martine'])
  })

  it('les réponses restent rattachées à la demande, et le suivi les liste au gestionnaire', async () => {
    const created = await call('POST', `/trees/${treeId}/asks`, owner, { to: thomas, about: [robert, lea], from: camille })
    const proche = (await call('POST', `/trees/${treeId}/access/ask`, undefined, { token: created.body.token })).body.token
    const share = (await call('POST', `/trees/${treeId}/access/unlock`, undefined, { password: SHARE })).body.token

    const photo = await call('POST', `/trees/${treeId}/persons/${robert}/media`, proche, { type: 'photo', ...pixel, people: [{ personId: robert }] })
    expect(photo.status).toBe(201)
    expect((await call('POST', `/trees/${treeId}/persons/${lea}/media`, proche, { type: 'citation', caption: 'Elle chantait faux.' })).status).toBe(201)
    expect((await call('POST', `/trees/${treeId}/persons/${thomas}/media`, proche, { type: 'citation', caption: 'Hors demande.' })).status).toBe(201)
    expect((await call('POST', `/trees/${treeId}/persons/${robert}/media`, share, { type: 'citation', caption: 'Par le lien de partage.' })).status).toBe(201)

    const sessions = await app.prisma.contributionSession.findMany({ where: { treeId }, select: { askId: true, submittedByLabel: true }, orderBy: { createdAt: 'desc' }, take: 4 })
    const askId = created.body.id
    expect(sessions.map((session) => session.askId)).toEqual([null, askId, askId, askId])

    const draft = await call('POST', `/trees/${treeId}/asks`, owner, { to: thomas, about: [robert], from: camille })
    expect((await call('POST', `/trees/${treeId}/asks/${draft.body.id}/sent`, share)).status).toBe(401)
    expect((await call('POST', `/trees/${treeId}/asks/inconnue/sent`, owner)).status).toBe(404)
    expect((await call('GET', `/trees/${treeId}/asks`, owner)).body.asks.map((entry: { id: string }) => entry.id)).not.toContain(draft.body.id)
    expect((await call('POST', `/trees/${treeId}/asks/${draft.body.id}/sent`, owner)).status).toBe(204)
    const sentAt = (await app.prisma.familyAsk.findUniqueOrThrow({ where: { id: draft.body.id } })).sentAt
    expect(sentAt).toBeInstanceOf(Date)
    expect((await call('POST', `/trees/${treeId}/asks/${draft.body.id}/sent`, owner)).status).toBe(204)
    expect((await app.prisma.familyAsk.findUniqueOrThrow({ where: { id: draft.body.id } })).sentAt).toEqual(sentAt)

    expect((await call('GET', `/trees/${treeId}/asks`, share)).status).toBe(401)
    expect((await call('GET', `/trees/${treeId}/asks`, await account('voisin'))).status).toBe(403)
    const listed = await call('GET', `/trees/${treeId}/asks`, owner)
    expect(listed.status).toBe(200)
    const ask = listed.body.asks.find((entry: { id: string }) => entry.id === askId)
    expect(listed.body.asks.map((entry: { id: string }) => entry.id).slice(0, 2)).toEqual([draft.body.id, askId])
    expect(ask).toMatchObject({ to: thomas, name: null, about: [robert, lea] })
    expect(ask.items).toEqual([
      { personId: robert, kind: 'photo', mediaId: null, answer: expect.objectContaining({ status: 'pending', mediaId: photo.body.media.id, mediaType: 'photo', by: null }) },
      { personId: robert, kind: 'memory', mediaId: null, answer: null },
      { personId: lea, kind: 'memory', mediaId: null, answer: expect.objectContaining({ status: 'pending', mediaType: 'citation', text: 'Elle chantait faux.' }) },
    ])
    expect(listed.raw).not.toContain('tokenHash')

    const reopened = await call('POST', `/trees/${treeId}/access/ask`, undefined, { token: created.body.token })
    expect(reopened.body.ask.questions).toEqual([{ personId: robert, kind: 'memory', mediaId: null }])

    const photoSession = ask.items[0].answer.sessionId
    expect((await call('POST', `/trees/${treeId}/contributions/sessions/${photoSession}/review`, owner, { decision: 'approved' })).status).toBe(200)
    const after = (await call('GET', `/trees/${treeId}/asks`, owner)).body.asks.find((entry: { id: string }) => entry.id === askId)
    expect(after.items[0]).toMatchObject({ kind: 'photo', answer: { status: 'approved', decision: 'approved' } })
  })

  it('relancer : un lien de plus pour la même demande, l’ancien marche encore, les réponses des deux s’y rattachent', async () => {
    const created = await call('POST', `/trees/${treeId}/asks`, owner, { to: thomas, about: [robert], from: camille })
    const before = (await call('POST', `/trees/${treeId}/access/ask`, undefined, { token: created.body.token })).body.token
    const askId = created.body.id
    await call('POST', `/trees/${treeId}/asks/${askId}/sent`, owner)

    const share = (await call('POST', `/trees/${treeId}/access/unlock`, undefined, { password: SHARE })).body.token
    expect((await call('POST', `/trees/${treeId}/asks/${askId}/renew`, share)).status).toBe(401)
    expect((await call('POST', `/trees/${treeId}/asks/${askId}/renew`, await account('intrus'))).status).toBe(403)
    expect((await call('POST', `/trees/${treeId}/asks/inconnue/renew`, owner)).status).toBe(404)

    const renewed = await call('POST', `/trees/${treeId}/asks/${askId}/renew`, owner)
    expect(renewed.status).toBe(200)
    expect(renewed.body.token).toMatch(/^[A-Za-z0-9_-]{16}$/)
    expect(renewed.body.token).not.toBe(created.body.token)

    const again = await call('POST', `/trees/${treeId}/asks/${askId}/renew`, owner)
    const old = await call('POST', `/trees/${treeId}/access/ask`, undefined, { token: created.body.token })
    expect(old.status).toBe(200)
    const opened = await call('POST', `/trees/${treeId}/access/ask`, undefined, { token: renewed.body.token })
    expect(opened.status).toBe(200)
    expect(opened.body.ask).toMatchObject({ to: thomas, about: [robert] })
    expect((await call('POST', `/trees/${treeId}/access/ask`, undefined, { token: again.body.token })).status).toBe(200)

    expect((await call('GET', `/trees/${treeId}/graph`, before)).status).toBe(200)
    expect((await call('POST', `/trees/${treeId}/persons/${robert}/media`, opened.body.token, { type: 'citation', caption: 'Après la relance.' })).status).toBe(201)
    expect((await call('POST', `/trees/${treeId}/persons/${robert}/media`, old.body.token, { type: 'photo', ...pixel })).status).toBe(201)
    const ask = (await call('GET', `/trees/${treeId}/asks`, owner)).body.asks.find((entry: { id: string }) => entry.id === askId)
    expect(ask.items).toEqual([
      expect.objectContaining({ kind: 'photo', personId: robert, answer: expect.objectContaining({ kind: 'photo' }) }),
      expect.objectContaining({ kind: 'memory', personId: robert, answer: expect.objectContaining({ text: 'Après la relance.' }) }),
    ])
    expect(await app.prisma.familyAskToken.count({ where: { askId } })).toBe(3)
  })

  it('je sais qui en a une : les réponses du lien suivi comptent dans la demande d’origine, signées du prénom', async () => {
    const created = await call('POST', `/trees/${treeId}/asks`, owner, { to: thomas, about: [robert, lea], from: camille })
    await call('POST', `/trees/${treeId}/asks/${created.body.id}/sent`, owner)
    const forwarded = await call('POST', `/trees/${treeId}/asks/forward`, undefined, { token: created.body.token, about: [robert] })
    const again = await call('POST', `/trees/${treeId}/asks/forward`, undefined, { token: forwarded.body.token, about: [robert] })
    expect(again.status).toBe(201)
    const odile = (await call('POST', `/trees/${treeId}/access/ask`, undefined, { token: forwarded.body.token })).body.token
    const marc = (await call('POST', `/trees/${treeId}/access/ask`, undefined, { token: again.body.token })).body.token

    expect((await call('POST', `/trees/${treeId}/persons/${robert}/media`, odile, { type: 'photo', ...pixel, people: [{ personId: robert }], submittedByLabel: 'Odile' })).status).toBe(201)
    expect((await call('POST', `/trees/${treeId}/persons/${robert}/media`, marc, { type: 'citation', caption: 'Il sifflait.', submittedByLabel: 'Marc' })).status).toBe(201)

    const listed = (await call('GET', `/trees/${treeId}/asks`, owner)).body.asks
    const forwardIds = (await app.prisma.familyAsk.findMany({ where: { parentAskId: created.body.id }, select: { id: true } })).map((ask) => ask.id)
    expect(forwardIds).toHaveLength(2)
    expect(listed.map((entry: { id: string }) => entry.id)).not.toEqual(expect.arrayContaining([forwardIds[0]]))
    const ask = listed.find((entry: { id: string }) => entry.id === created.body.id)
    expect(ask.items.filter((item: { answer: unknown }) => item.answer)).toEqual([
      expect.objectContaining({ personId: robert, kind: 'photo', answer: expect.objectContaining({ by: 'Odile', status: 'pending' }) }),
      expect.objectContaining({ personId: robert, kind: 'memory', answer: expect.objectContaining({ by: 'Marc', text: 'Il sifflait.' }) }),
    ])

    const reopened = await call('POST', `/trees/${treeId}/access/ask`, undefined, { token: created.body.token })
    expect(reopened.body.ask.questions).toEqual([{ personId: lea, kind: 'memory', mediaId: null }])
  })

  it('le proche et le suivi ont la même liste de questions, même quand la photo montre un vivant discret', async () => {
    const martine = await addPerson({ firstName: 'Martine', lastName: 'Roux', birthDate: '1957-09-21' })
    const bernard = await addPerson({ firstName: 'Bernard', lastName: 'Roux', birthDate: '1955-02-01' })
    expect((await call('POST', `/trees/${treeId}/persons/${martine}/avatar`, owner, pixel)).status).toBe(201)
    const group = await call('POST', `/trees/${treeId}/persons/${martine}/media`, owner, { type: 'photo', ...pixel, people: [{ personId: martine }, { personId: bernard }] })
    expect(group.status).toBe(201)

    const created = await call('POST', `/trees/${treeId}/asks`, owner, { to: thomas, about: [martine], from: camille })
    await call('POST', `/trees/${treeId}/asks/${created.body.id}/sent`, owner)
    const opened = await call('POST', `/trees/${treeId}/access/ask`, undefined, { token: created.body.token })
    const graph = (await call('GET', `/trees/${treeId}/graph`, opened.body.token)).body.graph
    expect(graph.medias.find((media: { id: string }) => media.id === group.body.media.id).people).toHaveLength(1)

    const follow = (await call('GET', `/trees/${treeId}/asks`, owner)).body.asks.find((entry: { id: string }) => entry.id === created.body.id)
    const open = follow.items.filter((item: { answer: unknown }) => !item.answer).map(({ personId, kind, mediaId }: { personId: string; kind: string; mediaId: string | null }) => ({ personId, kind, mediaId }))
    expect(open).toEqual([{ personId: martine, kind: 'faces', mediaId: group.body.media.id }, { personId: martine, kind: 'memory', mediaId: null }])
    expect(opened.body.ask.questions).toEqual(open)
  })

  it('un brouillon de plus de 24 h est effacé et son lien n’ouvre plus rien ; une demande envoyée reste', async () => {
    const { purgeAskDrafts } = await import('../src/lib/family-asks.js')
    const old = new Date(Date.now() - 25 * 3_600_000)
    const draft = await call('POST', `/trees/${treeId}/asks`, owner, { to: thomas, about: [robert], from: camille })
    const sent = await call('POST', `/trees/${treeId}/asks`, owner, { to: thomas, about: [robert], from: camille })
    const fresh = await call('POST', `/trees/${treeId}/asks`, owner, { to: thomas, about: [robert], from: camille })
    await call('POST', `/trees/${treeId}/asks/${sent.body.id}/sent`, owner)
    await app.prisma.familyAsk.updateMany({ where: { id: { in: [draft.body.id, sent.body.id] } }, data: { createdAt: old } })
    await app.prisma.familyAsk.update({ where: { id: sent.body.id }, data: { sentAt: old } })
    expect((await call('POST', `/trees/${treeId}/access/ask`, undefined, { token: draft.body.token })).status).toBe(200)

    expect(await purgeAskDrafts(app.prisma)).toBeGreaterThanOrEqual(1)
    const left = (await app.prisma.familyAsk.findMany({ where: { id: { in: [draft.body.id, sent.body.id, fresh.body.id] } }, select: { id: true } })).map((ask) => ask.id)
    expect(left.sort()).toEqual([sent.body.id, fresh.body.id].sort())
    expect((await call('POST', `/trees/${treeId}/access/ask`, undefined, { token: draft.body.token })).status).toBe(404)
    expect((await call('POST', `/trees/${treeId}/access/ask`, undefined, { token: sent.body.token })).status).toBe(200)
  })

  it('changer le mot de passe éteint tous les liens de demande, comme le lien de partage ; une relance après rouvre seulement son lien', async () => {
    const askId = (await app.prisma.familyAskToken.findUniqueOrThrow({ where: { tokenHash: (await import('../src/lib/family-asks.js')).hashAskToken(askToken) } })).askId
    const renewed = (await call('POST', `/trees/${treeId}/asks/${askId}/renew`, owner)).body.token
    const asked = (await call('POST', `/trees/${treeId}/access/ask`, undefined, { token: askToken })).body.token
    expect((await call('PATCH', `/trees/${treeId}/access/passwords`, owner, { password: 'nouveau-partage-2' })).status).toBe(200)
    expect((await call('POST', `/trees/${treeId}/access/ask`, undefined, { token: askToken })).status).toBe(404)
    expect((await call('POST', `/trees/${treeId}/access/ask`, undefined, { token: renewed })).status).toBe(404)
    expect((await call('GET', `/trees/${treeId}/graph`, asked)).status).toBe(401)

    const after = (await call('POST', `/trees/${treeId}/asks/${askId}/renew`, owner)).body.token
    const reopened = await call('POST', `/trees/${treeId}/access/ask`, undefined, { token: after })
    expect(reopened.status).toBe(200)
    expect((await call('GET', `/trees/${treeId}/graph`, reopened.body.token)).status).toBe(200)
    expect((await call('POST', `/trees/${treeId}/access/ask`, undefined, { token: askToken })).status).toBe(404)
  })
})
