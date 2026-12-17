import { existsSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import type { FastifyInstance } from 'fastify'
import sharp from 'sharp'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

// Lancé seulement avec TEST_DATABASE_URL (base jetable, migrée, en UTF-8) :
//   TEST_DATABASE_URL=postgresql://postgres:postgres@localhost:5432/genealogy_test npx vitest run test/miniature-photo.db.test.ts
const TEST_DB = process.env.TEST_DATABASE_URL

let app: FastifyInstance
let env: { ALLOW_REGISTRATION: boolean; MEDIA_STORAGE_PATH: string }
let ip = 0
const nextIp = () => `10.6.${Math.floor(++ip / 250)}.${ip % 250 + 1}`
const run = Date.now().toString(36)
const mail = (name: string) => `${name}-${run}@exemple.fr`
const storage = mkdtempSync(path.join(tmpdir(), 'pth-miniature-photo-db-'))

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
  return { status: res.statusCode, body, raw: res.rawPayload, headers: res.headers }
}

describe.skipIf(!TEST_DB)("miniatures des photos dessinées par l'arbre, vraie base", () => {
  let token: string
  let treeId: string
  let personId: string
  let photo: Buffer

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
    const account = await call('POST', '/auth/register', undefined, { email: mail('proprio'), password: 'mot-de-passe-solide', firstName: 'Proprio' })
    expect(account.status).toBe(201)
    token = account.body.token
    const tree = await call('POST', '/trees', token, { name: 'Arbre de démo', slug: `miniature-photo-${run}`, visitorPassword: 'partage-demo-1', contributorPassword: 'partage-demo-1' })
    expect(tree.status).toBe(201)
    treeId = tree.body.tree?.id ?? tree.body.id
    const person = await call('POST', `/trees/${treeId}/persons`, token, { firstName: 'Odette', lastName: 'Exemple', isDeceased: true })
    expect(person.status).toBe(201)
    personId = person.body.person?.id ?? person.body.id
    photo = await sharp({ create: { width: 3000, height: 2000, channels: 3, background: '#3e5c7a' } }).jpeg({ quality: 95 }).toBuffer()
  })

  afterAll(async () => {
    await app?.close()
  })

  const graph = async () => (await call('GET', `/trees/${treeId}/graph`, token)).body.graph

  it('un souvenir photo a sa miniature, faite à la première demande, et garde son original', async () => {
    const sent = await call('POST', `/trees/${treeId}/persons/${personId}/media`, token, {
      type: 'photo', fileName: 'photo.jpg', mimeType: 'image/jpeg', sizeBytes: photo.length, dataBase64: photo.toString('base64'),
    })
    expect(sent.status).toBe(201)
    const mediaId = sent.body.media.id as string
    const entry = (await graph()).medias.find((m: { id: string }) => m.id === mediaId)
    expect(entry.urlPath).toBe(`/trees/${treeId}/media/${mediaId}`)
    expect(entry.thumbUrlPath).toBe(`/trees/${treeId}/media/${mediaId}/thumbnail`)

    expect((await call('GET', `/trees/${treeId}/media/${mediaId}/thumbnail`)).status).toBe(401)
    const thumb = await call('GET', `/trees/${treeId}/media/${mediaId}/thumbnail`, token)
    expect(thumb.status).toBe(200)
    expect(thumb.headers['content-type']).toBe('image/jpeg')
    expect((await sharp(Buffer.from(thumb.raw)).metadata()).height).toBe(352)
    const stored = await app.prisma.mediaItem.findUnique({ where: { id: mediaId }, select: { thumbPath: true } })
    expect(stored?.thumbPath).toBe(`${treeId}/${personId}/${mediaId}-miniature.jpg`)

    const original = await call('GET', `/trees/${treeId}/media/${mediaId}`, token)
    expect((await sharp(Buffer.from(original.raw)).metadata()).width).toBe(3000)

    expect((await call('DELETE', `/trees/${treeId}/persons/${personId}/media/${mediaId}`, token)).status).toBe(200)
    expect(existsSync(path.join(storage, stored?.thumbPath as string))).toBe(false)
  })

  it('le portrait a sa miniature à côté de lui, retirée quand il change', async () => {
    const upload = () => call('POST', `/trees/${treeId}/persons/${personId}/avatar`, token, {
      fileName: 'portrait.jpg', mimeType: 'image/jpeg', sizeBytes: photo.length, dataBase64: photo.toString('base64'),
    })
    expect((await upload()).status).toBe(201)
    const person = (await graph()).persons.find((p: { id: string }) => p.id === personId)
    expect(person.avatarThumbUrlPath).toBe(`/trees/${treeId}/persons/${personId}/avatar/thumbnail`)

    expect((await call('GET', person.avatarThumbUrlPath)).status).toBe(401)
    const thumb = await call('GET', person.avatarThumbUrlPath, token)
    expect(thumb.status).toBe(200)
    expect(thumb.headers['content-type']).toBe('image/jpeg')
    expect((await sharp(Buffer.from(thumb.raw)).metadata()).height).toBe(448)
    const { avatarPath } = await app.prisma.person.findUniqueOrThrow({ where: { id: personId }, select: { avatarPath: true } })
    const thumbFile = path.join(storage, (avatarPath as string).replace(/\.[^.]+$/, '-miniature.jpg'))
    expect(existsSync(thumbFile)).toBe(true)

    const original = await call('GET', `/trees/${treeId}/persons/${personId}/avatar`, token)
    expect((await sharp(Buffer.from(original.raw)).metadata()).width).toBe(3000)

    expect((await upload()).status).toBe(201)
    expect(existsSync(thumbFile)).toBe(false)
    expect((await call('DELETE', `/trees/${treeId}/persons/${personId}/avatar`, token)).status).toBe(200)
    expect((await call('GET', person.avatarThumbUrlPath, token)).status).toBe(404)
  })
})
