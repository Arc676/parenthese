import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

const TEST_DB = process.env.TEST_DATABASE_URL

let app: FastifyInstance
let env: { ALLOW_REGISTRATION: boolean }
let ip = 0
const nextIp = () => `10.4.${Math.floor(++ip / 250)}.${ip % 250 + 1}`
const run = Date.now().toString(36)

async function call(method: string, url: string, token?: string, payload?: unknown) {
  const res = await app.inject({
    method: method as 'GET',
    url,
    payload: payload as Record<string, unknown>,
    headers: token ? { authorization: `Bearer ${token}` } : {},
    remoteAddress: nextIp(),
  })
  let body: any = null
  try { body = res.body ? res.json() : null } catch { body = res.body }
  return { status: res.statusCode, body }
}

describe.skipIf(!TEST_DB)('fin d’une union (vraie base)', () => {
  let token: string
  let treeId: string
  let camille: string
  let louis: string
  let unionId: string

  beforeAll(async () => {
    process.env.NODE_ENV = 'test'
    process.env.DATABASE_URL = TEST_DB
    process.env.JWT_SECRET = 'test-secret-with-sufficient-length'
    process.env.CORS_ORIGIN = 'http://localhost:5173'
    ;({ env } = await import('../src/config/env.js'))
    const { createApp } = await import('../src/app.js')
    app = createApp()
    env.ALLOW_REGISTRATION = true
    const account = await call('POST', '/auth/register', undefined, { email: `fin-union-${run}@exemple.fr`, password: 'mot-de-passe-solide', firstName: 'Camille' })
    expect(account.status).toBe(201)
    token = account.body.token
    const tree = await call('POST', '/trees', token, { name: 'Unions', slug: `unions-${run}`, visitorPassword: 'partage-unions-1', contributorPassword: 'partage-unions-1' })
    expect(tree.status).toBe(201)
    treeId = tree.body.tree?.id ?? tree.body.id
    camille = (await call('POST', `/trees/${treeId}/persons`, token, { firstName: 'Camille', lastName: 'Durand', sex: 'female' })).body.person.id
    louis = (await call('POST', `/trees/${treeId}/persons`, token, { firstName: 'Louis', lastName: 'Morel', sex: 'male' })).body.person.id
    const union = await call('POST', `/trees/${treeId}/unions`, token, { partner1PersonId: louis, partner2PersonId: camille, unionType: 'mariage', startDate: '2002-01-01' })
    expect(union.status).toBe(201)
    unionId = union.body.union.id
  })

  afterAll(async () => {
    await app?.close()
  })

  const graphUnion = async () => (await call('GET', `/trees/${treeId}/graph`, token)).body.graph.unions.find((u: { id: string }) => u.id === unionId)

  it('enregistre la fin, sa précision et sa raison, et les exporte en DIV', async () => {
    expect((await call('PATCH', `/trees/${treeId}/unions/${unionId}`, token, { endDate: '2005-01-01', endDatePrecision: 'about', endReason: 'divorce' })).status).toBe(200)
    expect(await graphUnion()).toMatchObject({ endDate: '2005-01-01', endDatePrecision: 'about', endReason: 'divorce' })
    const life = await call('GET', `/trees/${treeId}/persons/${camille}/life`, token)
    expect(life.body.unions[0]).toMatchObject({ endDate: '2005-01-01', endDatePrecision: 'about', endReason: 'divorce' })

    const gedcom = String((await call('GET', `/trees/${treeId}/export/gedcom`, token)).body)
    expect(gedcom).toMatch(/1 DIV\r?\n2 DATE ABT 2005/)

    expect((await call('PATCH', `/trees/${treeId}/unions/${unionId}`, token, { endDate: '2006-03-12' })).status).toBe(200)
    expect(await graphUnion()).toMatchObject({ endDate: '2006-03-12', endDatePrecision: null, endReason: 'divorce' })

    expect((await call('PATCH', `/trees/${treeId}/unions/${unionId}`, token, { endReason: 'remariage' })).status).toBe(400)

    expect((await call('PATCH', `/trees/${treeId}/unions/${unionId}`, token, { endDate: null, endReason: null })).status).toBe(200)
    expect(await graphUnion()).toMatchObject({ endDate: null, endDatePrecision: null, endReason: null })
  })

  it('un divorce importé avec ses détails s’exporte en un seul DIV, à la date du couple', async () => {
    const content = [
      '0 HEAD', '1 CHAR UTF-8',
      '0 @I1@ INDI', '1 NAME Jeanne /Bernard/', '1 SEX F', '1 FAMS @F1@',
      '0 @I2@ INDI', '1 NAME Paul /Lefort/', '1 SEX M', '1 FAMS @F1@',
      '0 @F1@ FAM', '1 HUSB @I2@', '1 WIFE @I1@', '1 MARR', '2 DATE 1990', '1 DIV', '2 DATE 1999', '2 PLAC Lyon', '2 NOTE Jugement du tribunal',
      '0 TRLR',
    ].join('\n')
    expect((await call('POST', `/trees/${treeId}/import/gedcom`, token, { content })).status).toBe(200)
    const graph = (await call('GET', `/trees/${treeId}/graph`, token)).body.graph
    const jeanne = graph.persons.find((p: { firstName: string }) => p.firstName === 'Jeanne').id
    const union = graph.unions.find((u: { partner1PersonId: string; partner2PersonId: string }) => [u.partner1PersonId, u.partner2PersonId].includes(jeanne))
    expect(union).toMatchObject({ endDate: '1999-01-01', endReason: 'divorce' })
    expect((await call('PATCH', `/trees/${treeId}/unions/${union.id}`, token, { endDate: '2000-01-01', endDatePrecision: 'about' })).status).toBe(200)
    const gedcom = String((await call('GET', `/trees/${treeId}/export/gedcom`, token)).body)
    const family = gedcom.split(/\r?\n(?=0 )/).find((block) => /^0 @F/.test(block) && block.includes(`@I${jeanne}@`))!
    expect(family.match(/^1 DIV/gm)).toHaveLength(1)
    expect(family).toMatch(/1 DIV\r?\n2 DATE ABT 2000\r?\n2 PLAC Lyon\r?\n2 NOTE Jugement du tribunal/)
  })

  it('une proposition de la famille peut dire la fin d’une union', async () => {
    const unlock = await call('POST', `/trees/${treeId}/access/unlock`, undefined, { password: 'partage-unions-1' })
    expect(unlock.status).toBe(200)
    const sent = await call('POST', `/trees/${treeId}/contributions/sessions`, unlock.body.token, {
      title: 'Proposition de la famille',
      submittedByLabel: 'Cousin Paul',
      changes: [{ entityType: 'union', action: 'update', entityId: unionId, after: { endDate: '2010-01-01', endReason: 'separation' } }],
    })
    expect(sent.status).toBe(201)
    const review = await call('POST', `/trees/${treeId}/contributions/sessions/${sent.body.session.id}/review`, token, { decision: 'approved' })
    expect(review.status).toBe(200)
    expect(await graphUnion()).toMatchObject({ endDate: '2010-01-01', endReason: 'separation' })
  })
  it('la fin d’une union reste cachée à la famille quand un des deux est discret', async () => {
    const end = { endDate: '2010-01-01', endDatePrecision: 'about', endReason: 'separation' }
    expect((await call('PATCH', `/trees/${treeId}/unions/${unionId}`, token, end)).status).toBe(200)
    expect((await call('PATCH', `/trees/${treeId}/persons/${louis}`, token, { deathDate: '2020-01-01' })).status).toBe(200)
    expect((await call('PATCH', `/trees/${treeId}/settings`, token, { livingDiscreet: true })).status).toBe(200)
    const share = (await call('POST', `/trees/${treeId}/access/unlock`, undefined, { password: 'partage-unions-1' })).body.token
    const hidden = { startDate: null, endDate: null, endDatePrecision: null, endReason: null }
    const graph = (await call('GET', `/trees/${treeId}/graph`, share)).body.graph
    expect(graph.unions.find((u: { id: string }) => u.id === unionId)).toMatchObject(hidden)
    const life = await call('GET', `/trees/${treeId}/persons/${louis}/life`, share)
    expect(life.status).toBe(200)
    expect(life.body.unions[0]).toMatchObject(hidden)
    expect(await graphUnion()).toMatchObject(end)
  })
})
