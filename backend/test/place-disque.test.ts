import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

vi.mock('../src/lib/prisma.js', () => ({ prisma: {} }))

let root: string

async function loadRefusal(minFreeMb: string) {
  vi.resetModules()
  process.env.NODE_ENV = 'test'
  process.env.JWT_SECRET = 'test-secret-with-sufficient-length'
  process.env.DATABASE_URL = 'postgresql://x:x@localhost:5432/x'
  process.env.MEDIA_STORAGE_PATH = root
  process.env.MEDIA_QUOTA_PROVISIONAL_MB = '1'
  process.env.MEDIA_MIN_FREE_DISK_MB = minFreeMb
  return (await import('../src/routes/media.js')).storageRefusal
}

const appWithOwner = (email: string | null) => ({
  prisma: {
    tree: { findUnique: vi.fn().mockResolvedValue({ owner: { email } }) },
    mediaItem: { aggregate: vi.fn().mockResolvedValue({ _sum: { sizeBytes: 0 } }) },
  },
}) as never

describe('place disque avant un envoi', () => {
  beforeAll(async () => {
    root = await mkdtemp(path.join(tmpdir(), 'stockage-'))
    await mkdir(path.join(root, 'tree-1'), { recursive: true })
    await writeFile(path.join(root, 'tree-1', 'photo.jpg'), Buffer.alloc(900 * 1024))
  })
  afterAll(async () => rm(root, { recursive: true, force: true }))

  it('un arbre provisoire a un quota réduit, un arbre gardé garde le sien', async () => {
    const storageRefusal = await loadRefusal('0')
    expect(await storageRefusal(appWithOwner(null), 'tree-1', 200 * 1024, false)).toEqual({ status: 413, error: 'provisional_quota_exceeded' })
    expect(await storageRefusal(appWithOwner('anais@example.com'), 'tree-1', 200 * 1024, false)).toBeNull()
  })

  it('refuse tout envoi quand le disque du serveur est presque plein', async () => {
    const storageRefusal = await loadRefusal(String(1024 * 1024 * 1024))
    expect(await storageRefusal(appWithOwner('anais@example.com'), 'tree-1', 10, false)).toEqual({ status: 507, error: 'storage_full' })
  })
})
