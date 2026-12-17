import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import sharp from 'sharp'
import { beforeEach, describe, expect, it } from 'vitest'

import {
  avatarThumbnailPath,
  ensureAvatarThumbnail,
  forgetPhotoThumbnailFailures,
  MEMORY_THUMBNAIL_SIDE,
  PORTRAIT_THUMBNAIL_SIDE,
  removeAvatarFiles,
  renderPhotoThumbnail,
} from '../src/lib/photo-thumbnail.js'

const image = (width: number, height: number, format: 'png' | 'jpeg' | 'webp' = 'jpeg') =>
  sharp({ create: { width, height, channels: 3, background: '#5c7a3e' } })[format]().toBuffer()

describe('renderPhotoThumbnail', () => {
  it('réduit le petit côté à la taille demandée, en JPEG, proportions gardées', async () => {
    const out = await renderPhotoThumbnail(await image(4000, 3000), PORTRAIT_THUMBNAIL_SIDE)
    const meta = await sharp(out as Buffer).metadata()
    expect(meta.format).toBe('jpeg')
    expect(meta.height).toBe(PORTRAIT_THUMBNAIL_SIDE)
    expect(meta.width).toBe(Math.round(PORTRAIT_THUMBNAIL_SIDE * 4 / 3))
  })

  it('pareil pour une photo en hauteur', async () => {
    const meta = await sharp((await renderPhotoThumbnail(await image(1500, 3000, 'webp'), MEMORY_THUMBNAIL_SIDE)) as Buffer).metadata()
    expect(meta.width).toBe(MEMORY_THUMBNAIL_SIDE)
    expect(meta.height).toBe(MEMORY_THUMBNAIL_SIDE * 2)
  })

  it("n'agrandit pas une petite image", async () => {
    const meta = await sharp((await renderPhotoThumbnail(await image(200, 120, 'png'), MEMORY_THUMBNAIL_SIDE)) as Buffer).metadata()
    expect([meta.width, meta.height]).toEqual([200, 120])
  })

  it("renvoie null pour ce qui n'est pas une image", async () => {
    expect(await renderPhotoThumbnail(Buffer.from('pas une image'), MEMORY_THUMBNAIL_SIDE)).toBeNull()
  })
})

describe('miniature du portrait', () => {
  let storage: string
  const avatarPath = 't-1/p-1/avatar-0001.png'

  beforeEach(() => {
    storage = mkdtempSync(path.join(tmpdir(), 'pth-miniature-portrait-'))
    forgetPhotoThumbnailFailures()
  })

  it('est rangée à côté du portrait, à un nom tiré du sien', () => {
    expect(avatarThumbnailPath(avatarPath)).toBe('t-1/p-1/avatar-0001-miniature.jpg')
  })

  it('est faite à la première demande, gardée sur le disque, puis retirée avec le portrait', async () => {
    mkdirSync(path.join(storage, 't-1/p-1'), { recursive: true })
    writeFileSync(path.join(storage, avatarPath), await image(2400, 2400, 'png'))

    const first = await ensureAvatarThumbnail(storage, avatarPath)
    expect(first).toBe(avatarThumbnailPath(avatarPath))
    const absolute = path.join(storage, first as string)
    expect((await sharp(absolute).metadata()).width).toBe(PORTRAIT_THUMBNAIL_SIDE)

    const [a, b] = await Promise.all([ensureAvatarThumbnail(storage, avatarPath), ensureAvatarThumbnail(storage, avatarPath)])
    expect([a, b]).toEqual([first, first])

    await removeAvatarFiles(storage, avatarPath)
    expect(existsSync(absolute)).toBe(false)
    expect(existsSync(path.join(storage, avatarPath))).toBe(false)
  })

  it('en fait trois à la fois au plus, et sert le portrait entier au-delà sans le compter comme un échec', async () => {
    mkdirSync(path.join(storage, 't-1/p-1'), { recursive: true })
    const paths = ['a', 'b', 'c', 'd'].map((n) => `t-1/p-1/avatar-${n}.png`)
    for (const p of paths) writeFileSync(path.join(storage, p), await image(1200, 1200, 'png'))

    const results = await Promise.all(paths.map((p) => ensureAvatarThumbnail(storage, p)))
    expect(results.filter(Boolean)).toHaveLength(3)
    expect(results[3]).toBeNull()
    expect(await ensureAvatarThumbnail(storage, paths[3])).toBe(avatarThumbnailPath(paths[3]))
  })

  it("renvoie null si le portrait manque ou s'il sort du stockage", async () => {
    expect(await ensureAvatarThumbnail(storage, avatarPath)).toBeNull()
    expect(await ensureAvatarThumbnail(storage, '../../ailleurs/avatar.png')).toBeNull()
  })
})
