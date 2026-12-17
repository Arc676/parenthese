import { mkdtemp, readdir, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

import type { FastifyInstance } from 'fastify'
import sharp from 'sharp'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

// Export de l'arbre avec ses médias, puis réimport du zip, sur une vraie base (TEST_DATABASE_URL)
const TEST_DB = process.env.TEST_DATABASE_URL

let app: FastifyInstance
let storage = ''
let ip = 0
const run = Date.now().toString(36)
const SHARE = 'partage-famille-1'

async function call(method: string, url: string, token?: string, payload?: unknown) {
  const res = await app.inject({
    method: method as 'GET',
    url,
    payload: payload as Record<string, unknown>,
    headers: token ? { authorization: `Bearer ${token}` } : {},
    remoteAddress: `10.9.${Math.floor(++ip / 250)}.${ip % 250 + 1}`,
  })
  let body: any = null
  try { body = res.json() } catch { body = res.body }
  return { status: res.statusCode, body, raw: res.rawPayload, headers: res.headers }
}

async function account(name: string) {
  const res = await call('POST', '/auth/register', undefined, { email: `${name}-${run}@exemple.fr`, password: 'mot-de-passe-solide', firstName: name })
  expect(res.status).toBe(201)
  return { token: res.body.token as string, email: `${name}-${run}@exemple.fr` }
}

async function newTree(token: string, name: string) {
  const res = await call('POST', '/trees', token, { name, slug: `${name.toLowerCase().replace(/[^a-z]+/g, '-')}-${run}`, visitorPassword: SHARE, contributorPassword: SHARE })
  expect(res.status).toBe(201)
  return (res.body.tree?.id ?? res.body.id) as string
}

async function person(token: string, treeId: string, firstName: string) {
  const res = await call('POST', `/trees/${treeId}/persons`, token, { firstName, lastName: 'Martin' })
  expect(res.status).toBe(201)
  return res.body.person.id as string
}

const file = (type: string, fileName: string, mimeType: string, data: Buffer, extra = {}) =>
  ({ type, fileName, mimeType, sizeBytes: data.length, dataBase64: data.toString('base64'), ...extra })

async function readZip(raw: Buffer) {
  // @ts-expect-error le lecteur de l'app, en JavaScript
  const { openZip } = await import('../../frontend/src/utils/zipReader.js')
  return openZip(new Blob([new Uint8Array(raw)])) as Promise<{ entries: Array<{ path: string }>; read: (entry: unknown) => Promise<Blob> }>
}

async function download(token: string, treeId: string) {
  const ticket = await call('POST', `/trees/${treeId}/export/zip`, token)
  expect(ticket.status).toBe(200)
  return call('GET', `/trees/${treeId}/export/zip?token=${ticket.body.token}`)
}

describe.skipIf(!TEST_DB)('export avec les médias (vraie base)', () => {
  let owner: { token: string; email: string }
  let photo: Buffer

  beforeAll(async () => {
    storage = await mkdtemp(path.join(os.tmpdir(), 'parenthese-export-'))
    process.env.NODE_ENV = 'test'
    process.env.DATABASE_URL = TEST_DB
    process.env.JWT_SECRET = 'test-secret-with-sufficient-length'
    process.env.CORS_ORIGIN = 'http://localhost:5173'
    process.env.MEDIA_STORAGE_PATH = storage
    process.env.MEDIA_MIN_FREE_DISK_MB = '0'
    const { env } = await import('../src/config/env.js')
    env.ALLOW_REGISTRATION = true
    const { createApp } = await import('../src/app.js')
    app = createApp()
    owner = await account('export')
    photo = await sharp({ create: { width: 40, height: 30, channels: 3, background: '#c65' } }).jpeg().toBuffer()
  })

  afterAll(async () => {
    await app?.close()
    if (storage) await rm(storage, { recursive: true, force: true })
  })

  it('rend les fichiers approuvés et les cite, puis les retrouve au réimport', async () => {
    const treeId = await newTree(owner.token, 'Été Martin')
    const anne = await person(owner.token, treeId, 'Anne')
    const paul = await person(owner.token, treeId, 'Paul')
    const discret = await person(owner.token, treeId, 'Léo')
    const send = (personId: string, payload: unknown, token = owner.token) => call('POST', `/trees/${treeId}/persons/${personId}/media`, token, payload)

    expect((await call('POST', `/trees/${treeId}/persons/${anne}/avatar`, owner.token, { fileName: 'a.jpg', mimeType: 'image/jpeg', sizeBytes: photo.length, dataBase64: photo.toString('base64') })).status).toBeLessThan(300)
    const moment = await call('POST', `/trees/${treeId}/persons/${anne}/life/events`, owner.token, { type: 'baptism', place: 'Caen' })
    expect(moment.status).toBe(201)
    expect((await send(anne, file('photo', 'x.jpg', 'image/jpeg', photo, { caption: 'Noël 1962 / chez Mamie', source: 'Album de Jean', people: [{ personId: paul }] }))).status).toBe(201)
    expect((await send(anne, file('photo', 'y.jpg', 'image/jpeg', photo, { lifeEventId: moment.body.event.id }))).status).toBe(201)
    expect((await send(paul, file('audio', 'v.webm', 'audio/webm', Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.alloc(40, 1)]), { caption: 'La voix de Paul' }))).status).toBe(201)
    expect((await send(paul, file('photo', 'p.jpg', 'image/jpeg', photo, { caption: 'Paul au jardin' }))).status).toBe(201)
    expect((await send(paul, { type: 'citation', caption: 'On mangeait à midi pile.' })).status).toBe(201)
    expect((await send(paul, { type: 'video', mimeType: 'video/youtube', youtubeUrl: 'https://youtu.be/abcdefghijk', caption: 'Film' })).status).toBe(201)
    expect((await send(discret, file('photo', 'l.jpg', 'image/jpeg', photo, { caption: 'Léo' }))).status).toBe(201)

    const unlock = await call('POST', `/trees/${treeId}/access/unlock`, undefined, { password: SHARE })
    const pending = await send(paul, file('photo', 'z.jpg', 'image/jpeg', photo, { caption: 'En attente', submittedByLabel: 'Cousin' }), unlock.body.token)
    expect(pending.body.status).toBe('pending')

    const res = await download(owner.token, treeId)
    expect(res.status).toBe(200)
    expect(Number(res.headers['content-length'])).toBe(res.raw.length)
    const zip = await readZip(res.raw)
    const paths = zip.entries.map((entry) => entry.path)
    expect(paths.sort()).toEqual([
      'medias/Anne Martin/Noël 1962 chez Mamie.jpg',
      'medias/Anne Martin/Photo.jpg',
      'medias/Anne Martin/Portrait.jpg',
      'medias/Léo Martin/Léo.jpg',
      'medias/Paul Martin/Citation.txt',
      'medias/Paul Martin/La voix de Paul.weba',
      'medias/Paul Martin/Paul au jardin.jpg',
      'Été Martin.ged',
    ].sort())

    const gedcom = await (await zip.read(zip.entries.find((entry) => entry.path.endsWith('.ged')))).text()
    expect(gedcom).toContain('1 SOUR Album de Jean\r\n2 OBJE\r\n3 FILE medias/Anne Martin/Noël 1962 chez Mamie.jpg\r\n4 FORM jpg\r\n3 TITL Noël 1962 / chez Mamie\r\n3 NOTE Sur la photo : Paul Martin')
    expect(gedcom).toContain('1 BAPM\r\n2 PLAC Caen\r\n2 OBJE\r\n3 FILE medias/Anne Martin/Photo.jpg')
    expect(gedcom).not.toContain('En attente')

    const copyId = await newTree(owner.token, 'Copie Martin')
    const imported = await call('POST', `/trees/${copyId}/import/gedcom`, owner.token, { content: gedcom })
    expect(imported.status).toBe(200)
    expect(imported.body.software).toBe('parenthese')
    expect(imported.body.photoRefs.map((ref: { file: string }) => ref.file)).toEqual(['medias/Anne Martin/Portrait.jpg'])
    expect(imported.body.mediaRefs.map((ref: { file: string }) => ref.file).sort()).toEqual(paths.filter((p) => p.startsWith('medias/') && !p.endsWith('Portrait.jpg')).sort())
    expect(imported.body.mediaRefs.find((ref: { file: string }) => ref.file.includes('Noël'))).toMatchObject({ caption: 'Noël 1962 / chez Mamie', source: 'Album de Jean' })
    expect(imported.body.webPhotos.count).toBe(0)
  })

  it('laisse de côté un fichier absent du disque', async () => {
    const treeId = await newTree(owner.token, 'Absent')
    const id = await person(owner.token, treeId, 'Zoé')
    await call('POST', `/trees/${treeId}/persons/${id}/media`, owner.token, file('photo', 'x.jpg', 'image/jpeg', photo, { caption: 'Perdue' }))
    for (const name of await readdir(path.join(storage, treeId, id))) await rm(path.join(storage, treeId, id, name), { recursive: true })
    const res = await download(owner.token, treeId)
    expect(res.status).toBe(200)
    expect((await readZip(res.raw)).entries.map((entry) => entry.path)).toEqual(['Absent.ged'])
  })

  it('est réservé à ceux qui gèrent l’arbre, avec un jeton qui n’ouvre que cet export', async () => {
    const treeId = await newTree(owner.token, 'Reserve')
    const other = await newTree(owner.token, 'Autre')
    const url = `/trees/${treeId}/export/zip`
    const unlock = await call('POST', `/trees/${treeId}/access/unlock`, undefined, { password: SHARE })
    const cousin = await account('cousin-export')
    await call('POST', `/trees/${treeId}/access/unlock`, cousin.token, { password: SHARE })

    expect((await call('POST', url)).status).toBe(401)
    expect((await call('POST', url, unlock.body.token)).status).toBe(403)
    expect((await call('POST', url, cousin.token)).status).toBe(403)

    const ticket = (await call('POST', url, owner.token)).body.token as string
    expect((await call('GET', `/trees/${other}/export/zip?token=${ticket}`)).status).toBe(403)
    expect((await call('GET', `${url}?token=${owner.token}`)).status).toBe(403)
    expect((await call('GET', `${url}?token=faux`)).status).toBe(401)
    expect((await call('GET', `/trees/${treeId}/graph`, ticket)).status).toBe(401)
    expect((await call('GET', `/trees/${treeId}/graph?token=${ticket}`)).status).toBe(401)
  })
})
