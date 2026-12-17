import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { releaseDeletedAnnotationPhotos } from '../src/lib/annotation-changes.js'

const photo = (id: string) => ({ content: JSON.stringify({ photoPath: `/trees/t1/annotation-photos/${id}`, w: 10, h: 10 }) })

function db({ deleted, live, pending = [] }: { deleted: Array<{ content: string }>; live: Array<{ content: string }>; pending?: unknown[] }) {
  return {
    annotation: { findMany: vi.fn(async (args: { where: { deletedAt?: null } }) => (args.where.deletedAt === null ? live : deleted)) },
    contributionChange: { findMany: vi.fn(async () => pending.map((afterJson) => ({ afterJson }))) },
  } as never
}

describe('photo d’une annotation supprimée', () => {
  let root: string
  beforeEach(async () => {
    root = await mkdtemp(path.join(tmpdir(), 'annotations-'))
    await mkdir(path.join(root, 't1', 'annotation-photos'), { recursive: true })
    for (const name of ['p-seule.jpg', 'p-partagee.webp', 'p-attente.png']) await writeFile(path.join(root, 't1', 'annotation-photos', name), 'x')
  })
  afterEach(async () => rm(root, { recursive: true, force: true }))

  it('rend le fichier d’une photo que plus rien ne cite', async () => {
    const files = await releaseDeletedAnnotationPhotos(db({ deleted: [photo('p-seule')], live: [] }), root, 't1', ['a1'])
    expect(files).toEqual(['t1/annotation-photos/p-seule.jpg'])
  })

  it('garde une photo encore posée ailleurs ou citée par une proposition en attente', async () => {
    const files = await releaseDeletedAnnotationPhotos(
      db({ deleted: [photo('p-partagee'), photo('p-attente')], live: [photo('p-partagee')], pending: [photo('p-attente')] }),
      root, 't1', ['a1', 'a2'],
    )
    expect(files).toEqual([])
  })

  it('ne touche à rien sans annotation photo', async () => {
    expect(await releaseDeletedAnnotationPhotos(db({ deleted: [], live: [] }), root, 't1', ['a1'])).toEqual([])
    expect(await releaseDeletedAnnotationPhotos(db({ deleted: [], live: [] }), root, 't1', [])).toEqual([])
  })
})
