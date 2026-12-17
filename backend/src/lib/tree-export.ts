import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'

import type { PrismaClient } from '../generated/prisma/client.js'
import { storedFileSize } from './media-files.js'
import type { ZipEntry } from './zip-stream.js'

export type CitedFile = {
  file: string
  format: string
  title: string | null
  source: string | null
  people: string[]
  lifeEventId: string | null
  isPortrait: boolean
}

const MAX_NAME_LENGTH = 60
const LABEL_BY_TYPE: Record<string, string> = {
  photo: 'Photo', video: 'Vidéo', audio: 'Voix', document: 'Document', citation: 'Citation', geojson: 'Tracé', gpx: 'Tracé',
}

export function safeFileName(value: string | null | undefined, fallback: string): string {
  const cleaned = String(value ?? '')
    .normalize('NFC')
    .replace(/[\\/:*?"<>|@\p{Cc}\p{Cf}]/gu, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[. ]+/, '')
  return [...cleaned].slice(0, MAX_NAME_LENGTH).join('').replace(/[. ]+$/, '') || fallback
}

export function uniqueNames() {
  const taken = new Set<string>()
  return (base: string, extension = ''): string => {
    for (let n = 1; ; n += 1) {
      const name = `${base}${n > 1 ? ` (${n})` : ''}${extension}`
      if (taken.has(name.toLowerCase())) continue
      taken.add(name.toLowerCase())
      return name
    }
  }
}

// Photos posées sur l'arbre : le fichier porte l'identifiant cité par l'annotation
function annotationPhotoIds(contents: string[]): Set<string> {
  return new Set(contents.map((content) => content.match(/\/annotation-photos\/([A-Za-z0-9-]+)/)?.[1]).filter((id): id is string => Boolean(id)))
}

export async function collectTreeFiles(prisma: PrismaClient, treeId: string, storageRoot: string) {
  const [tree, persons, media, tags, annotations] = await Promise.all([
    prisma.tree.findUniqueOrThrow({ where: { id: treeId }, select: { imagePath: true } }),
    prisma.person.findMany({ where: { treeId, deletedAt: null }, select: { id: true, firstName: true, lastName: true, avatarPath: true } }),
    prisma.mediaItem.findMany({ where: { treeId, deletedAt: null, status: 'approved' }, orderBy: [{ displayOrder: 'asc' }, { createdAt: 'asc' }] }),
    prisma.mediaPersonTag.findMany({ where: { treeId }, orderBy: { createdAt: 'asc' }, select: { mediaId: true, personId: true } }),
    prisma.annotation.findMany({ where: { treeId, deletedAt: null, type: 'photo' }, select: { content: true } }),
  ])

  const entries: ZipEntry[] = []
  const add = async (storedPath: string, name: string): Promise<boolean> => {
    const absolutePath = path.resolve(storageRoot, storedPath)
    if (!absolutePath.startsWith(storageRoot + path.sep)) return false
    const size = await storedFileSize(absolutePath)
    if (size === null) return false
    entries.push({ name, size, read: () => readFile(absolutePath) })
    return true
  }

  const nameById = new Map(persons.map((person) => [person.id, `${person.firstName} ${person.lastName}`.trim()]))
  const peopleByMedia = new Map<string, string[]>()
  for (const tag of tags) {
    const name = nameById.get(tag.personId)
    if (name) peopleByMedia.set(tag.mediaId, [...(peopleByMedia.get(tag.mediaId) ?? []), name])
  }
  const mediaByPerson = new Map<string, typeof media>()
  for (const item of media) {
    const list = mediaByPerson.get(item.personId)
    if (list) list.push(item)
    else mediaByPerson.set(item.personId, [item])
  }

  const uniqueFolder = uniqueNames()
  const annotationFolder = `medias/${uniqueFolder('Annotations')}`
  const cited = new Map<string, CitedFile[]>()
  for (const person of persons) {
    const items = mediaByPerson.get(person.id) ?? []
    if (!person.avatarPath && items.length === 0) continue
    const folder = `medias/${uniqueFolder(safeFileName(nameById.get(person.id), 'Sans nom'))}`
    const uniqueFile = uniqueNames()
    const files: CitedFile[] = []

    if (person.avatarPath) {
      const extension = path.extname(person.avatarPath)
      const file = `${folder}/${uniqueFile('Portrait', extension)}`
      if (await add(person.avatarPath, file)) {
        files.push({ file, format: extension.slice(1), title: null, source: null, people: [], lifeEventId: null, isPortrait: true })
      }
    }
    for (const item of items) {
      const details = { title: item.caption, source: item.source, people: peopleByMedia.get(item.id) ?? [], lifeEventId: item.lifeEventId, isPortrait: false }
      if (item.mimeType === 'video/youtube') {
        files.push({ file: item.filePath, format: 'url', ...details })
        continue
      }
      const extension = path.extname(item.filePath)
      const label = LABEL_BY_TYPE[item.type] ?? 'Souvenir'
      const file = `${folder}/${uniqueFile(safeFileName(item.type === 'citation' ? null : item.caption, label), extension)}`
      if (await add(item.filePath, file)) files.push({ file, format: extension.slice(1), ...details })
    }
    cited.set(person.id, files)
  }

  if (tree.imagePath) await add(tree.imagePath, `medias/${uniqueFolder('Photo de l’arbre', path.extname(tree.imagePath))}`)

  const photoIds = annotationPhotoIds(annotations.map((annotation) => annotation.content))
  if (photoIds.size > 0) {
    const names = await readdir(path.resolve(storageRoot, treeId, 'annotation-photos')).catch(() => [] as string[])
    for (const name of names) {
      if (photoIds.has(path.parse(name).name)) await add(path.posix.join(treeId, 'annotation-photos', name), `${annotationFolder}/${name}`)
    }
  }

  return { entries, cited }
}
