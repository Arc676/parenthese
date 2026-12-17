import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import path from 'node:path'

import sharp from 'sharp'

import type { PrismaClient } from '../generated/prisma/client.js'
import { removeStoredFile, storedFileSize } from './media-files.js'
import { storeMediaThumbnail } from './media-thumbnail.js'

// Petit côté : cadre max dans l'arbre (portrait 56 px, souvenir 44 px) x zoom 3,2 x devicePixelRatio 2 x survol, plus une marge
export const PORTRAIT_THUMBNAIL_SIDE = 448
export const MEMORY_THUMBNAIL_SIDE = 352
const RETRY_AFTER_MS = 60 * 60 * 1000
const MAX_PARALLEL = 3

const inFlight = new Map<string, Promise<string | null>>()
const failedAt = new Map<string, number>()

export function forgetPhotoThumbnailFailures(): void {
  failedAt.clear()
}

export async function renderPhotoThumbnail(buffer: Buffer, shortSide: number): Promise<Buffer | null> {
  try {
    return await sharp(buffer, { limitInputPixels: 50_000_000, failOn: 'error' })
      .rotate()
      .resize({ width: shortSide, height: shortSide, fit: 'outside', withoutEnlargement: true })
      .flatten({ background: '#ffffff' })
      .jpeg({ quality: 78, mozjpeg: true })
      .toBuffer()
  } catch {
    return null
  }
}

function once(key: string, task: () => Promise<string | null>): Promise<string | null> {
  const running = inFlight.get(key)
  if (running) return running
  const failed = failedAt.get(key)
  if (failed !== undefined && Date.now() - failed < RETRY_AFTER_MS) return Promise.resolve(null)
  if (inFlight.size >= MAX_PARALLEL) return Promise.resolve(null)
  const promise = task()
    .catch(() => null)
    .then((result) => {
      if (result) failedAt.delete(key)
      else failedAt.set(key, Date.now())
      return result
    })
    .finally(() => inFlight.delete(key))
  inFlight.set(key, promise)
  return promise
}

function insideStorage(storageRoot: string, relativePath: string): string | null {
  const absolutePath = path.resolve(storageRoot, relativePath)
  return absolutePath.startsWith(storageRoot + path.sep) ? absolutePath : null
}

async function readStored(storageRoot: string, relativePath: string): Promise<Buffer | null> {
  const absolutePath = insideStorage(storageRoot, relativePath)
  return absolutePath ? readFile(absolutePath).catch(() => null) : null
}

type PhotoMedia = { id: string; treeId: string; personId: string; filePath: string }

export function ensureMemoryThumbnail(prisma: PrismaClient, storageRoot: string, media: PhotoMedia): Promise<string | null> {
  return once(`media:${media.id}`, async () => {
    const original = await readStored(storageRoot, media.filePath)
    const thumbnail = original ? await renderPhotoThumbnail(original, MEMORY_THUMBNAIL_SIDE) : null
    return thumbnail ? storeMediaThumbnail(prisma, storageRoot, media, thumbnail) : null
  })
}

export function avatarThumbnailPath(avatarPath: string): string {
  return path.posix.join(path.posix.dirname(avatarPath), `${path.posix.parse(avatarPath).name}-miniature.jpg`)
}

export function ensureAvatarThumbnail(storageRoot: string, avatarPath: string): Promise<string | null> {
  const relativePath = avatarThumbnailPath(avatarPath)
  const absolutePath = insideStorage(storageRoot, relativePath)
  if (!absolutePath) return Promise.resolve(null)
  return once(`avatar:${avatarPath}`, async () => {
    if ((await storedFileSize(absolutePath)) !== null) return relativePath
    const original = await readStored(storageRoot, avatarPath)
    const thumbnail = original ? await renderPhotoThumbnail(original, PORTRAIT_THUMBNAIL_SIDE) : null
    if (!thumbnail) return null
    await mkdir(path.dirname(absolutePath), { recursive: true })
    const temporary = `${absolutePath}.${process.pid}.tmp`
    await writeFile(temporary, thumbnail)
    await rename(temporary, absolutePath)
    return relativePath
  })
}

export async function removeAvatarFiles(storageRoot: string, avatarPath: string | null | undefined): Promise<void> {
  if (!avatarPath) return
  await removeStoredFile(storageRoot, avatarPath)
  await removeStoredFile(storageRoot, avatarThumbnailPath(avatarPath))
}
