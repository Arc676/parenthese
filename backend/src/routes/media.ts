import { randomUUID } from 'node:crypto'
import { mkdir, readdir, readFile, stat, statfs, writeFile } from 'node:fs/promises'
import path from 'node:path'

import { Prisma } from '../generated/prisma/client.js'
import type { FastifyPluginAsync, FastifyReply, FastifyRequest } from 'fastify'
import { z } from 'zod'

import { env, MEDIA_UPLOAD_BODY_LIMIT, UPLOAD_BODY_LIMIT } from '../config/env.js'
import {
  applyMediaResponseHeaders,
  extensionForMime,
  IMAGE_MIME_TYPES,
  InvalidMediaError,
  isImmichAvatarPath,
  isMimeAllowedForType,
  removeStoredFile,
  sanitizeImage,
  scrubMp4Location,
  sendFileWithRanges,
  sniffMimeType,
  storedFileSize,
  type BinaryMediaType,
} from '../lib/media-files.js'
import { avatarCropInputSchema, readAvatarCrop, toStoredAvatarCrop } from '../lib/avatar-crop.js'
import { computeBlurhash } from '../lib/blurhash.js'
import { syncPersonMediaOrder } from '../lib/media-order.js'
import { mediaPeopleSchema, normalizeMediaPeople, replaceMediaPeople } from '../lib/media-people.js'
import { resolveTreeMediaDirectory } from '../lib/tree-purge.js'
import { hiddenFromReader, type Reader } from '../lib/family-view.js'
import { canReadTree, canReadTreeWithMediaToken } from '../lib/tree-access.js'
import { sendTreeImage, treeImageOf } from '../lib/tree-visual.js'
import { ensureYoutubeThumbnail } from '../lib/youtube-thumbnail.js'
import { decodeThumbnailBase64, isVideoFileMime, sanitizeVideoThumbnail, storeMediaThumbnail } from '../lib/media-thumbnail.js'
import { ensureAvatarThumbnail, ensureMemoryThumbnail, removeAvatarFiles } from '../lib/photo-thumbnail.js'
import type { MembershipRole } from '../types/auth.js'
import { ContributionRouteError, resolveSubmissionContext, submissionLabel } from './contributions.js'
import { forgetPendingPhoto, reservePendingPhoto, sweepStalePendingPhotos } from '../lib/annotation-changes.js'

const MAX_IMAGE_BYTES = 5 * 1024 * 1024
const HEIC_REFUSED = 'photo_heic_unsupported'
const MAX_FILE_BYTES = 20 * 1024 * 1024

const treeIdParamSchema = z.object({
  id: z.string().min(1),
})

const treePersonParamsSchema = z.object({
  id: z.string().min(1),
  personId: z.string().min(1),
})

const mediaParamsSchema = z.object({
  id: z.string().min(1),
  mediaId: z.string().min(1),
})

const mediaSourceSchema = z.string().max(500).optional().nullable()

const downloadQuerySchema = z.object({
  token: z.string().min(1).optional(),
})

const uploadBinaryMediaSchema = z.object({
  submittedByLabel: z.string().trim().min(1).max(120).optional(),
  // Moment de l'onglet Vie auquel rattacher ce souvenir
  lifeEventId: z.string().min(1).max(64).optional(),
  type: z.enum(['photo', 'video', 'audio', 'document', 'geojson', 'gpx']),
  fileName: z.string().min(1).max(255),
  mimeType: z.string().min(1).max(120),
  sizeBytes: z.number().int().positive().max(MAX_FILE_BYTES),
  dataBase64: z.string().min(1),
  caption: z.string().max(280).optional().nullable(),
  source: mediaSourceSchema,
  // Qui est sur la photo, dit à l'envoi : la famille le dit sur ce qu'elle envoie, encore en attente de relecture
  people: mediaPeopleSchema.optional(),
  // Vidéo : une image prise par le navigateur. Lue à part, sans contrainte ici : une miniature ratée ne fait jamais
  // échouer l'envoi de la vidéo, elle est laissée de côté.
  thumbnailBase64: z.unknown().optional(),
})

const uploadCitationMediaSchema = z.object({
  submittedByLabel: z.string().trim().min(1).max(120).optional(),
  // Moment de l'onglet Vie auquel rattacher ce souvenir
  lifeEventId: z.string().min(1).max(64).optional(),
  type: z.literal('citation'),
  caption: z.string().trim().min(1).max(2000),
  source: mediaSourceSchema,
})

const YOUTUBE_URL_RE = /^https:\/\/(www\.)?(youtube\.com|youtu\.be)\//

const uploadYoutubeVideoSchema = z.object({
  submittedByLabel: z.string().trim().min(1).max(120).optional(),
  // Moment de l'onglet Vie auquel rattacher ce souvenir
  lifeEventId: z.string().min(1).max(64).optional(),
  type: z.literal('video'),
  mimeType: z.literal('video/youtube'),
  youtubeUrl: z.string().max(500).regex(YOUTUBE_URL_RE),
  caption: z.string().max(280).optional().nullable(),
  source: mediaSourceSchema,
})

const videoThumbnailSchema = z.object({
  thumbnailBase64: z.string().min(1),
})

const uploadMediaSchema = z.union([uploadBinaryMediaSchema, uploadCitationMediaSchema, uploadYoutubeVideoSchema])

const uploadAvatarSchema = z.object({
  fileName: z.string().min(1).max(255),
  mimeType: z.string().min(1).max(120),
  sizeBytes: z.number().int().positive().max(MAX_IMAGE_BYTES),
  dataBase64: z.string().min(1),
})

// Photo de l'arbre : le même envoi qu'un portrait, avec le cadrage choisi dans la fenêtre de recadrage
const uploadTreeImageSchema = uploadAvatarSchema.extend({
  crop: avatarCropInputSchema.shape.crop.optional(),
})

const reorderMediaSchema = z.object({
  orderedMediaIds: z.array(z.string().min(1)).min(1),
})

const MAX_CAPTION_LENGTH = 280
const MAX_CITATION_LENGTH = 2000
const updateMediaSchema = z.object({
  caption: z.string().trim().min(1).max(MAX_CITATION_LENGTH),
  lifeEventId: z.string().min(1).max(64).nullable().optional(),
})

function hasAdminRight(role: MembershipRole): boolean {
  return role === 'owner' || role === 'admin'
}

// Racine du stockage des médias : partagée avec les portraits venus d'Immich (routes/immich.ts).
export function getStorageRoot(): string {
  return path.resolve(env.MEDIA_STORAGE_PATH)
}

function stripDataUrlPrefix(value: string): string {
  const index = value.indexOf(',')
  if (value.startsWith('data:') && index >= 0) {
    return value.slice(index + 1)
  }

  return value
}

function normalizeOptionalText(value: string | null | undefined): string | null {
  if (typeof value !== 'string') {
    return null
  }

  const normalized = value.trim()
  return normalized.length > 0 ? normalized : null
}

// Fichier décodé, reconnu à ses octets et nettoyé (photos sans métadonnées, vidéos sans position).
// Le type déclaré par le navigateur n'est plus qu'un indice pour les conteneurs ambigus.
export async function prepareUploadedFile(
  buffer: Buffer,
  type: BinaryMediaType,
  fileName: string,
): Promise<{ buffer: Buffer; mimeType: string; extension: string }> {
  const mimeType = sniffMimeType(buffer, type, fileName)
  // Photo HEIC que le navigateur n'a pas su convertir (Chrome sur Android) : refusée avec son propre code, pour que
  // la famille lise quoi faire plutôt que « le format ne correspond pas »
  if (type === 'photo' && mimeType === 'image/heic') {
    throw new InvalidMediaError(HEIC_REFUSED)
  }
  if (!mimeType || !isMimeAllowedForType(type, mimeType)) {
    throw new InvalidMediaError('invalid_media_mime_type')
  }

  let cleaned = buffer
  if (type === 'photo') {
    cleaned = await sanitizeImage(buffer, mimeType)
  } else if (mimeType === 'video/mp4' || mimeType === 'video/quicktime' || mimeType === 'audio/mp4') {
    cleaned = scrubMp4Location(Buffer.from(buffer))
  }

  return { buffer: cleaned, mimeType, extension: extensionForMime(mimeType) }
}

// Octets réellement occupés par le dossier d'un arbre. Le total des médias en base ne voyait ni les portraits,
// ni les photos d'annotation, ni les fichiers restés après une suppression : le quota se contournait.
async function treeDiskUsage(treeId: string): Promise<number> {
  const directory = resolveTreeMediaDirectory(treeId, getStorageRoot())
  if (!directory) return 0
  let total = 0
  const walk = async (dir: string): Promise<void> => {
    let entries
    try {
      entries = await readdir(dir, { withFileTypes: true })
    } catch {
      return
    }
    for (const entry of entries) {
      const entryPath = path.join(dir, entry.name)
      if (entry.isDirectory()) {
        await walk(entryPath)
      } else if (entry.isFile()) {
        try {
          total += (await stat(entryPath)).size
        } catch {
          // effacé entre-temps
        }
      }
    }
  }
  await walk(directory)
  return total
}

export type StorageRefusal = { status: 413 | 507; error: 'storage_quota_exceeded' | 'provisional_quota_exceeded' | 'storage_full' }

// Place disque : celle du serveur d'abord (un disque plein arrête aussi la base), puis celle de l'arbre, plus
// petite pour un arbre provisoire (ouvert sans compte, donc à la portée d'un script), puis la part des envois
// en attente de relecture
export async function storageRefusal(app: FastifyRequest['server'], treeId: string, incomingBytes: number, isPending: boolean): Promise<StorageRefusal | null> {
  const MB = 1024 * 1024
  const disk = await statfs(getStorageRoot()).catch(() => null)
  if (disk && disk.bavail * disk.bsize - incomingBytes < env.MEDIA_MIN_FREE_DISK_MB * MB) {
    return { status: 507, error: 'storage_full' }
  }

  const tree = await app.prisma.tree.findUnique({ where: { id: treeId }, select: { owner: { select: { email: true } } } })
  const provisional = tree?.owner?.email === null
  const quotaMb = provisional ? Math.min(env.MEDIA_QUOTA_PROVISIONAL_MB, env.MEDIA_QUOTA_PER_TREE_MB) : env.MEDIA_QUOTA_PER_TREE_MB
  if ((await treeDiskUsage(treeId)) + incomingBytes > quotaMb * MB) {
    return { status: 413, error: provisional ? 'provisional_quota_exceeded' : 'storage_quota_exceeded' }
  }

  if (!isPending) {
    return null
  }

  const pending = await app.prisma.mediaItem.aggregate({
    where: { treeId, status: 'pending', deletedAt: null },
    _sum: { sizeBytes: true },
  })
  return (pending._sum.sizeBytes ?? 0) + incomingBytes > env.MEDIA_PENDING_QUOTA_PER_TREE_MB * MB
    ? { status: 413, error: 'storage_quota_exceeded' }
    : null
}

// Seules les routes d'envoi acceptent un gros corps (fichier en base64), le reste de l'API est à 1 Mo (app.ts).
// Un souvenir va jusqu'à 20 Mo, soit 26,7 Mo en base64 ; un portrait ou une photo d'annotation reste sous 12 Mo.
const UPLOAD_RATE_LIMIT = { bodyLimit: MEDIA_UPLOAD_BODY_LIMIT, config: { rateLimit: { max: 30, timeWindow: '1 minute' } } }
// Portraits : réservés au propriétaire, mais l'app peut en placer quelques centaines d'un coup (photos
// retrouvées après un import GEDCOM), envoyées une par une. Le quota de stockage de l'arbre s'applique.
const AVATAR_RATE_LIMIT = { bodyLimit: UPLOAD_BODY_LIMIT, config: { rateLimit: { max: 120, timeWindow: '1 minute' } } }
const ANNOTATION_PHOTO_RATE_LIMIT = { bodyLimit: UPLOAD_BODY_LIMIT, config: { rateLimit: { max: 30, timeWindow: '1 minute' } } }

export async function requireAdminMembership(app: FastifyRequest['server'], userId: string, treeId: string) {
  const membership = await app.prisma.treeMembership.findUnique({
    where: {
      treeId_userId: {
        treeId,
        userId,
      },
    },
    include: {
      tree: {
        select: {
          deletedAt: true,
        },
      },
    },
  })

  if (!membership || membership.tree.deletedAt || !hasAdminRight(membership.role)) {
    return null
  }

  return membership
}

// Session (en-tête) ou jeton médias (adresse d'une image). La session du compte n'est plus acceptée
// dans l'adresse : elle finissait dans les journaux, l'historique et les liens copiés.
async function canReadMedia(app: FastifyRequest['server'], treeId: string, request: FastifyRequest, token: string | undefined): Promise<boolean> {
  if (await canReadTree(app, treeId, request.actor)) {
    return true
  }
  return token ? canReadTreeWithMediaToken(app, treeId, token) : false
}

// Compte qui demande un média : celui de la session, sinon celui du jeton médias (lien de partage : aucun)
async function mediaReader(app: FastifyRequest['server'], request: FastifyRequest, token: string | undefined): Promise<Reader> {
  if (request.actor?.kind === 'user') return { userId: request.actor.userId, askId: null }
  if (request.actor?.kind === 'tree_access') return { userId: null, askId: request.actor.askId ?? null }
  if (!token) return { userId: null, askId: null }
  try {
    const payload = await app.jwt.verify<{ kind?: string; userId?: string; askId?: string }>(token)
    if (payload.kind !== 'media') return { userId: null, askId: null }
    return { userId: payload.userId ?? null, askId: payload.askId ?? null }
  } catch {
    return { userId: null, askId: null }
  }
}

async function mediaRequesterUserId(app: FastifyRequest['server'], request: FastifyRequest, token: string | undefined): Promise<string | null> {
  return (await mediaReader(app, request, token)).userId
}

export const mediaRoutes: FastifyPluginAsync = async (app) => {
  app.post('/trees/:id/persons/:personId/media', UPLOAD_RATE_LIMIT, async (request, reply) => {
    const actor = request.actor
    if (!actor) {
      return reply.code(401).send({ error: 'authentication_required' })
    }

    const params = treePersonParamsSchema.safeParse(request.params)
    if (!params.success) {
      return reply.code(400).send({ error: 'invalid_params' })
    }

    const payload = uploadMediaSchema.safeParse(request.body)
    if (!payload.success) {
      return reply.code(400).send({ error: 'invalid_payload', details: payload.error.flatten() })
    }

    // Administrateur : le souvenir est visible tout de suite. Famille (lien de partage, membre) :
    // il devient une contribution, visible après relecture sauf si l'arbre applique tout de suite.
    const membership = actor.kind === 'user' ? await requireAdminMembership(app, actor.userId, params.data.id) : null
    let contribution: Awaited<ReturnType<typeof resolveSubmissionContext>> | null = null
    if (!membership) {
      try {
        contribution = await resolveSubmissionContext(app, actor, params.data.id)
      } catch (error) {
        if (error instanceof ContributionRouteError) {
          return reply.code(error.statusCode).send({ error: error.code })
        }
        throw error
      }
    }
    const isPending = contribution?.autoStatus === 'pending'
    const uploaderUserId = actor.kind === 'user' ? actor.userId : null

    const person = await app.prisma.person.findFirst({
      where: {
        id: params.data.personId,
        treeId: params.data.id,
        deletedAt: null,
      },
      select: {
        id: true,
        firstName: true,
        lastName: true,
      },
    })

    if (!person) {
      return reply.code(404).send({ error: 'person_not_found' })
    }

    // Personnes sur la photo : seulement pour une photo, et des personnes de cet arbre
    const people = 'people' in payload.data && payload.data.people ? normalizeMediaPeople(payload.data.people) : []
    if (people.length) {
      if (payload.data.type !== 'photo') {
        return reply.code(400).send({ error: 'people_require_photo' })
      }
      const known = await app.prisma.person.count({ where: { treeId: params.data.id, id: { in: people.map((entry) => entry.personId) }, deletedAt: null } })
      if (known !== people.length) {
        return reply.code(400).send({ error: 'invalid_person_reference' })
      }
    }

    // Rattachement à un moment : un moment de cette personne (ou de son union). La famille ne rattache qu'à
    // un moment qu'elle vient de proposer, encore en attente ; l'administrateur, à un moment visible.
    const lifeEventId = payload.data.lifeEventId ?? null
    let momentSessionId: string | null = null
    if (lifeEventId) {
      const event = await app.prisma.lifeEvent.findFirst({
        where: { id: lifeEventId, treeId: params.data.id, deletedAt: null },
        select: { personId: true, unionId: true, status: true, contributionSessionId: true },
      })
      let ownsEvent = event?.personId === person.id
      if (event && !ownsEvent && event.unionId) {
        const union = await app.prisma.union.findFirst({ where: { id: event.unionId, treeId: params.data.id }, select: { partner1PersonId: true, partner2PersonId: true } })
        ownsEvent = union?.partner1PersonId === person.id || union?.partner2PersonId === person.id
      }
      const statusOk = contribution ? event?.status === 'pending' : event?.status === 'approved'
      if (!event || !ownsEvent || !statusOk) {
        return reply.code(400).send({ error: 'invalid_life_event_reference' })
      }
      if (contribution && event.contributionSessionId) {
        const session = await app.prisma.contributionSession.findFirst({
          where: { id: event.contributionSessionId, treeId: params.data.id, status: 'pending' },
          select: { id: true },
        })
        momentSessionId = session?.id ?? null
      }
    }

    // Fichier reconnu, nettoyé et compté AVANT toute écriture : un envoi refusé ne laisse ni contribution
    // vide en attente ni fichier sur le disque
    let prepared: { buffer: Buffer; mimeType: string; extension: string } | null = null
    let thumbnail: Buffer | null = null
    let uploadFileName = ''
    let uploadCaption: string | null = null
    if (!('youtubeUrl' in payload.data)) {
      if (payload.data.type === 'citation') {
        const citationText = payload.data.caption.trim()
        if (!citationText) {
          return reply.code(400).send({ error: 'citation_text_required' })
        }
        prepared = { buffer: Buffer.from(citationText, 'utf8'), mimeType: 'text/plain', extension: '.txt' }
        uploadFileName = 'citation.txt'
        uploadCaption = citationText
      } else {
        const decoded = Buffer.from(stripDataUrlPrefix(payload.data.dataBase64), 'base64')
        if (!decoded.length) {
          return reply.code(400).send({ error: 'empty_media_file' })
        }
        if (decoded.length !== payload.data.sizeBytes) {
          return reply.code(400).send({ error: 'size_mismatch' })
        }
        if (payload.data.type === 'photo' && decoded.length > MAX_IMAGE_BYTES) {
          return reply.code(400).send({ error: 'image_too_large' })
        }
        try {
          prepared = await prepareUploadedFile(decoded, payload.data.type, payload.data.fileName)
        } catch (error) {
          if (error instanceof InvalidMediaError) {
            return reply.code(400).send({ error: error.message === HEIC_REFUSED ? HEIC_REFUSED : 'invalid_media_mime_type' })
          }
          throw error
        }
        uploadFileName = payload.data.fileName
        uploadCaption = payload.data.caption ?? null
        if (isVideoFileMime(prepared.mimeType)) {
          thumbnail = await sanitizeVideoThumbnail(decodeThumbnailBase64(payload.data.thumbnailBase64))
        }
      }

      const refused = await storageRefusal(app, params.data.id, prepared.buffer.length + (thumbnail?.length ?? 0), isPending)

      if (refused) {

        return reply.code(refused.status).send({ error: refused.error })

      }
    }

    // Une contribution d'une ligne, créée avant le média pour qu'il la référence
    const now = new Date()
    // Fichier d'un moment proposé : il rejoint la relecture du moment au lieu d'en ouvrir une autre
    const contributionSession = contribution && momentSessionId
      ? { id: momentSessionId }
      : contribution
      ? await app.prisma.contributionSession.create({
          data: {
            treeId: params.data.id,
            submittedByUserId: contribution.submittedByUserId,
            submittedByLabel: submissionLabel(contribution, payload.data.submittedByLabel),
            askId: contribution.askId,
            mode: contribution.mode,
            status: contribution.autoStatus,
            title: `Souvenir pour ${person.firstName || person.lastName}`.slice(0, 120),
            reviewedAt: contribution.autoStatus === 'approved' ? now : undefined,
            reviewedBy: contribution.autoStatus === 'approved' ? contribution.submittedByUserId : undefined,
          },
        })
      : null

    const recordContributionChange = async (mediaId: string, after: Record<string, unknown>) => {
      if (!contributionSession || !contribution) {
        return
      }
      await app.prisma.contributionChange.create({
        data: {
          sessionId: contributionSession.id,
          entityType: 'media',
          entityId: mediaId,
          action: 'create',
          afterJson: { personId: params.data.personId, ...after },
          decision: contribution.autoStatus === 'approved' ? 'approved' : undefined,
        },
      })
    }

    const auditActor = contribution
      ? { actorType: contribution.actorType, actorId: contribution.actorId }
      : { actorType: 'user', actorId: uploaderUserId }

    // --- YouTube video (no file upload) ---
    if ('youtubeUrl' in payload.data) {
      const mediaCount = await app.prisma.mediaItem.count({
        where: { treeId: params.data.id, personId: params.data.personId, status: 'approved', deletedAt: null },
      })
      const normalizedSource = normalizeOptionalText(payload.data.source)
      const mediaId = randomUUID()
      const media = await app.prisma.mediaItem.create({
        data: {
          id: mediaId,
          treeId: params.data.id,
          personId: params.data.personId,
          type: 'video',
          mimeType: 'video/youtube',
          filePath: payload.data.youtubeUrl,
          caption: payload.data.caption ?? null,
          source: normalizedSource,
          sizeBytes: 0,
          displayOrder: isPending ? 0 : mediaCount + 1,
          isFeatured: !isPending && mediaCount < 3,
          uploadedBy: uploaderUserId,
          status: isPending ? 'pending' : 'approved',
          contributionSessionId: contributionSession?.id ?? null,
          lifeEventId,
        },
      })
      if (!isPending) {
        await syncPersonMediaOrder(app.prisma, params.data.id, params.data.personId)
      }
      await recordContributionChange(mediaId, { type: 'video', mimeType: 'video/youtube', caption: payload.data.caption ?? null })
      await app.prisma.auditLog.create({
        data: {
          treeId: params.data.id,
          ...auditActor,
          action: 'media_uploaded',
          entityType: 'media_item',
          entityId: mediaId,
          payloadJson: { personId: params.data.personId, type: 'video', youtubeUrl: payload.data.youtubeUrl },
        },
      })
      // Miniature cherchée en fond : l'ajout n'attend pas YouTube, et un échec laisse la bande de film
      void ensureYoutubeThumbnail(app.prisma, getStorageRoot(), media)
      return reply.code(201).send({ media, status: media.status })
    }

    if (!prepared) {
      return reply.code(400).send({ error: 'invalid_payload' })
    }

    const normalizedSource = normalizeOptionalText(payload.data.source)
    const mediaId = randomUUID()
    const relativePath = path.posix.join(params.data.id, params.data.personId, `${mediaId}${prepared.extension}`)
    const storageRoot = getStorageRoot()
    const absolutePath = path.resolve(storageRoot, relativePath)

    if (!absolutePath.startsWith(storageRoot + path.sep)) {
      return reply.code(400).send({ error: 'invalid_media_path' })
    }

    await mkdir(path.dirname(absolutePath), { recursive: true })
    await writeFile(absolutePath, prepared.buffer)

    const mediaCount = await app.prisma.mediaItem.count({
      where: {
        treeId: params.data.id,
        personId: params.data.personId,
        status: 'approved',
        deletedAt: null,
      },
    })

    const media = await app.prisma.mediaItem.create({
      data: {
        id: mediaId,
        treeId: params.data.id,
        personId: params.data.personId,
        type: payload.data.type,
        mimeType: prepared.mimeType,
        filePath: relativePath,
        caption: uploadCaption,
        source: normalizedSource,
        sizeBytes: prepared.buffer.length,
        displayOrder: isPending ? 0 : mediaCount + 1,
        isFeatured: !isPending && mediaCount < 3,
        uploadedBy: uploaderUserId,
        status: isPending ? 'pending' : 'approved',
        contributionSessionId: contributionSession?.id ?? null,
        lifeEventId,
        blurhash: payload.data.type === 'photo' ? await computeBlurhash(prepared.buffer) ?? '' : null,
      },
    })

    if (!isPending) {
      await syncPersonMediaOrder(app.prisma, params.data.id, params.data.personId)
    }

    // Miniature d'une vidéo, prise par le navigateur : un échec d'écriture laisse la vidéo sans, jamais en erreur
    if (thumbnail) {
      const thumbPath = await storeMediaThumbnail(app.prisma, storageRoot, media, thumbnail).catch(() => null)
      if (thumbPath) media.thumbPath = thumbPath
    }

    await recordContributionChange(mediaId, { type: payload.data.type, mimeType: prepared.mimeType, caption: uploadCaption })

    // Personnes sur la photo. Famille : un changement de la même relecture, appliqué après le souvenir
    // (ENTITY_ORDER) ; administrateur, ou arbre qui applique tout de suite : enregistrées maintenant.
    if (people.length) {
      if (!isPending) {
        await replaceMediaPeople(app.prisma, params.data.id, mediaId, people, contribution ? contribution.submittedByUserId : uploaderUserId)
      }
      if (contributionSession && contribution) {
        await app.prisma.contributionChange.create({
          data: {
            sessionId: contributionSession.id,
            entityType: 'media_people',
            entityId: mediaId,
            action: 'update',
            beforeJson: { mediaId, ownerPersonId: params.data.personId, people: [] },
            afterJson: { mediaId, ownerPersonId: params.data.personId, people },
            decision: contribution.autoStatus === 'approved' ? 'approved' : undefined,
          },
        })
      }
    }

    await app.prisma.auditLog.create({
      data: {
        treeId: params.data.id,
        ...auditActor,
        action: 'media_uploaded',
        entityType: 'media_item',
        entityId: mediaId,
        payloadJson: {
          personId: params.data.personId,
          type: payload.data.type,
          fileName: uploadFileName,
          sizeBytes: prepared.buffer.length,
        },
      },
    })

    return reply.code(201).send({ media, status: media.status })
  })

  app.post('/trees/:id/persons/:personId/avatar', AVATAR_RATE_LIMIT, async (request, reply) => {
    if (!request.actor || request.actor.kind !== 'user') {
      return reply.code(401).send({ error: 'authentication_required' })
    }

    const params = treePersonParamsSchema.safeParse(request.params)
    if (!params.success) {
      return reply.code(400).send({ error: 'invalid_params' })
    }

    const payload = uploadAvatarSchema.safeParse(request.body)
    if (!payload.success) {
      return reply.code(400).send({ error: 'invalid_payload', details: payload.error.flatten() })
    }

    const membership = await requireAdminMembership(app, request.actor.userId, params.data.id)
    if (!membership) {
      return reply.code(403).send({ error: 'forbidden' })
    }

    const person = await app.prisma.person.findFirst({
      where: {
        id: params.data.personId,
        treeId: params.data.id,
        deletedAt: null,
      },
      select: {
        id: true,
        avatarPath: true,
        immichPersonId: true,
      },
    })

    if (!person) {
      return reply.code(404).send({ error: 'person_not_found' })
    }

    const fileBuffer = Buffer.from(stripDataUrlPrefix(payload.data.dataBase64), 'base64')

    if (!fileBuffer.length) {
      return reply.code(400).send({ error: 'empty_media_file' })
    }

    if (fileBuffer.length !== payload.data.sizeBytes) {
      return reply.code(400).send({ error: 'size_mismatch' })
    }

    if (fileBuffer.length > MAX_IMAGE_BYTES) {
      return reply.code(400).send({ error: 'image_too_large' })
    }

    let prepared: Awaited<ReturnType<typeof prepareUploadedFile>>
    try {
      prepared = await prepareUploadedFile(fileBuffer, 'photo', payload.data.fileName)
    } catch (error) {
      if (error instanceof InvalidMediaError) {
        return reply.code(400).send({ error: error.message === HEIC_REFUSED ? HEIC_REFUSED : 'invalid_avatar_mime_type' })
      }
      throw error
    }

    const refused = await storageRefusal(app, params.data.id, prepared.buffer.length, false)

    if (refused) {

      return reply.code(refused.status).send({ error: refused.error })

    }

    const relativePath = path.posix.join(
      params.data.id,
      params.data.personId,
      `avatar-${randomUUID()}${prepared.extension}`,
    )
    const storageRoot = getStorageRoot()
    const absolutePath = path.resolve(storageRoot, relativePath)

    if (!absolutePath.startsWith(storageRoot + path.sep)) {
      return reply.code(400).send({ error: 'invalid_media_path' })
    }

    await mkdir(path.dirname(absolutePath), { recursive: true })
    await writeFile(absolutePath, prepared.buffer)

    await app.prisma.person.updateMany({
      where: {
        id: params.data.personId,
        treeId: params.data.id,
        deletedAt: null,
      },
      data: {
        avatarPath: relativePath,
        avatarMimeType: prepared.mimeType,
        // Nouveau portrait : le cadrage de l'ancien ne s'applique pas à celui-ci
        avatarCrop: Prisma.DbNull,
        avatarBlurhash: await computeBlurhash(prepared.buffer) ?? '',
        updatedBy: request.actor.userId,
        // Un portrait déposé à la main remplace aussi le lien Immich : sans cela, l'association
        // survivrait invisible en base (le graphe ne publie que l'origine du portrait) et ne
        // pourrait plus être retirée depuis l'interface.
        ...(person.immichPersonId ? { immichPersonId: null } : {}),
      },
    })

    await removeAvatarFiles(storageRoot, person.avatarPath)

    await app.prisma.auditLog.create({
      data: {
        treeId: params.data.id,
        actorType: 'user',
        actorId: request.actor.userId,
        action: 'person_avatar_updated',
        entityType: 'person',
        entityId: params.data.personId,
        ...(person.immichPersonId ? { payloadJson: { immichLinkRemoved: true } } : {}),
      },
    })

    return reply.code(201).send({ ok: true })
  })

  app.delete('/trees/:id/persons/:personId/avatar', async (request, reply) => {
    if (!request.actor || request.actor.kind !== 'user') {
      return reply.code(401).send({ error: 'authentication_required' })
    }

    const params = treePersonParamsSchema.safeParse(request.params)
    if (!params.success) {
      return reply.code(400).send({ error: 'invalid_params' })
    }

    const membership = await requireAdminMembership(app, request.actor.userId, params.data.id)
    if (!membership) {
      return reply.code(403).send({ error: 'forbidden' })
    }

    const person = await app.prisma.person.findFirst({
      where: { id: params.data.personId, treeId: params.data.id, deletedAt: null },
      select: { avatarPath: true },
    })

    const updated = await app.prisma.person.updateMany({
      where: {
        id: params.data.personId,
        treeId: params.data.id,
        deletedAt: null,
      },
      data: {
        avatarPath: null,
        avatarMimeType: null,
        avatarCrop: Prisma.DbNull,
        avatarBlurhash: null,
        // Retirer le portrait retire aussi le lien Immich : l'association ne survit pas au portrait.
        immichPersonId: null,
        updatedBy: request.actor.userId,
      },
    })

    if (updated.count === 0) {
      return reply.code(404).send({ error: 'person_not_found' })
    }

    await removeAvatarFiles(getStorageRoot(), person?.avatarPath)

    await app.prisma.auditLog.create({
      data: {
        treeId: params.data.id,
        actorType: 'user',
        actorId: request.actor.userId,
        action: 'person_avatar_removed',
        entityType: 'person',
        entityId: params.data.personId,
      },
    })

    return reply.send({ ok: true })
  })

  // Cadrage du portrait : l'original reste en place, seul le cadrage est enregistré. Même droit que changer la photo.
  app.put('/trees/:id/persons/:personId/avatar/crop', async (request, reply) => {
    if (!request.actor || request.actor.kind !== 'user') {
      return reply.code(401).send({ error: 'authentication_required' })
    }

    const params = treePersonParamsSchema.safeParse(request.params)
    if (!params.success) {
      return reply.code(400).send({ error: 'invalid_params' })
    }

    const payload = avatarCropInputSchema.safeParse(request.body)
    if (!payload.success) {
      return reply.code(400).send({ error: 'invalid_payload', details: payload.error.flatten() })
    }

    const membership = await requireAdminMembership(app, request.actor.userId, params.data.id)
    if (!membership) {
      return reply.code(403).send({ error: 'forbidden' })
    }

    const person = await app.prisma.person.findFirst({
      where: { id: params.data.personId, treeId: params.data.id, deletedAt: null },
      select: { avatarPath: true },
    })

    if (!person) {
      return reply.code(404).send({ error: 'person_not_found' })
    }

    if (!person.avatarPath) {
      return reply.code(404).send({ error: 'avatar_not_found' })
    }

    // Hors périmètre pour l'instant : les portraits venus d'Immich ne se recadrent pas
    if (isImmichAvatarPath(person.avatarPath)) {
      return reply.code(409).send({ error: 'avatar_from_immich' })
    }

    const avatarCrop = toStoredAvatarCrop(payload.data.crop)

    await app.prisma.person.updateMany({
      where: { id: params.data.personId, treeId: params.data.id, deletedAt: null },
      data: {
        avatarCrop: avatarCrop ?? Prisma.DbNull,
        updatedBy: request.actor.userId,
      },
    })

    await app.prisma.auditLog.create({
      data: {
        treeId: params.data.id,
        actorType: 'user',
        actorId: request.actor.userId,
        action: 'person_avatar_cropped',
        entityType: 'person',
        entityId: params.data.personId,
      },
    })

    return reply.send({ ok: true, avatarCrop: readAvatarCrop(avatarCrop) })
  })

  app.patch('/trees/:id/persons/:personId/media/reorder', async (request, reply) => {
    if (!request.actor || request.actor.kind !== 'user') {
      return reply.code(401).send({ error: 'authentication_required' })
    }

    const params = treePersonParamsSchema.safeParse(request.params)
    if (!params.success) {
      return reply.code(400).send({ error: 'invalid_params' })
    }

    const payload = reorderMediaSchema.safeParse(request.body)
    if (!payload.success) {
      return reply.code(400).send({ error: 'invalid_payload', details: payload.error.flatten() })
    }

    const membership = await requireAdminMembership(app, request.actor.userId, params.data.id)
    if (!membership) {
      return reply.code(403).send({ error: 'forbidden' })
    }

    const existing = await app.prisma.mediaItem.findMany({
      where: {
        treeId: params.data.id,
        personId: params.data.personId,
        status: 'approved',
        deletedAt: null,
      },
      select: {
        id: true,
      },
    })

    const existingIds = existing.map((item: { id: string }) => item.id)
    const orderedIds = payload.data.orderedMediaIds

    if (existingIds.length !== orderedIds.length) {
      return reply.code(400).send({ error: 'invalid_media_order_payload' })
    }

    const existingSet = new Set(existingIds)
    const orderedSet = new Set(orderedIds)
    if (orderedSet.size !== orderedIds.length || orderedIds.some((id) => !existingSet.has(id))) {
      return reply.code(400).send({ error: 'invalid_media_order_payload' })
    }

    const actorId = request.actor.userId
    await app.prisma.$transaction(async (tx) => {
      for (let index = 0; index < orderedIds.length; index += 1) {
        await tx.mediaItem.updateMany({
          where: {
            id: orderedIds[index],
            treeId: params.data.id,
            personId: params.data.personId,
            deletedAt: null,
          },
          data: {
            displayOrder: index + 1,
          },
        })
      }

      await syncPersonMediaOrder(tx, params.data.id, params.data.personId)

      await tx.auditLog.create({
        data: {
          treeId: params.data.id,
          actorType: 'user',
          actorId,
          action: 'media_reordered',
          entityType: 'media_item',
          entityId: params.data.personId,
          payloadJson: {
            personId: params.data.personId,
            orderedMediaIds: payload.data.orderedMediaIds,
          },
        },
      })
    })

    return reply.send({ ok: true })
  })

  // Modifier un souvenir : titre (caption) et moment de vie. Pour une citation, caption est aussi le texte
  // du fichier citation.txt, réécrit ici pour que la lecture et le téléchargement restent identiques.
  app.patch('/trees/:id/persons/:personId/media/:mediaId', async (request, reply) => {
    if (!request.actor || request.actor.kind !== 'user') {
      return reply.code(401).send({ error: 'authentication_required' })
    }

    const params = z
      .object({
        id: z.string().min(1),
        personId: z.string().min(1),
        mediaId: z.string().min(1),
      })
      .safeParse(request.params)

    if (!params.success) {
      return reply.code(400).send({ error: 'invalid_params' })
    }

    const membership = await requireAdminMembership(app, request.actor.userId, params.data.id)
    if (!membership) {
      return reply.code(403).send({ error: 'forbidden' })
    }

    const payload = updateMediaSchema.safeParse(request.body)
    if (!payload.success) {
      return reply.code(400).send({ error: 'invalid_payload' })
    }

    const existingMedia = await app.prisma.mediaItem.findFirst({
      where: { id: params.data.mediaId, treeId: params.data.id, personId: params.data.personId, deletedAt: null },
      select: { id: true, type: true, filePath: true },
    })
    if (!existingMedia) {
      return reply.code(404).send({ error: 'media_not_found' })
    }

    const isCitation = existingMedia.type === 'citation'
    if (!isCitation && payload.data.caption.length > MAX_CAPTION_LENGTH) {
      return reply.code(400).send({ error: 'caption_too_long' })
    }

    const lifeEventId = payload.data.lifeEventId
    if (lifeEventId) {
      const event = await app.prisma.lifeEvent.findFirst({
        where: { id: lifeEventId, treeId: params.data.id, deletedAt: null },
        select: { personId: true, unionId: true, status: true },
      })
      let ownsEvent = event?.personId === params.data.personId
      if (event && !ownsEvent && event.unionId) {
        const union = await app.prisma.union.findFirst({
          where: { id: event.unionId, treeId: params.data.id },
          select: { partner1PersonId: true, partner2PersonId: true },
        })
        ownsEvent = union?.partner1PersonId === params.data.personId || union?.partner2PersonId === params.data.personId
      }
      if (!event || !ownsEvent || event.status !== 'approved') {
        return reply.code(400).send({ error: 'invalid_life_event_reference' })
      }
    }

    const data: { caption: string; lifeEventId?: string | null; sizeBytes?: number } = {
      caption: payload.data.caption,
    }
    if (lifeEventId !== undefined) data.lifeEventId = lifeEventId

    if (isCitation) {
      const buffer = Buffer.from(payload.data.caption, 'utf8')
      const storageRoot = getStorageRoot()
      const absolutePath = path.resolve(storageRoot, existingMedia.filePath)
      if (!absolutePath.startsWith(storageRoot + path.sep)) {
        return reply.code(400).send({ error: 'invalid_media_path' })
      }
      await writeFile(absolutePath, buffer)
      data.sizeBytes = buffer.length
    }

    await app.prisma.mediaItem.updateMany({
      where: { id: params.data.mediaId, treeId: params.data.id, personId: params.data.personId, deletedAt: null },
      data,
    })

    await app.prisma.auditLog.create({
      data: {
        treeId: params.data.id,
        actorType: 'user',
        actorId: request.actor.userId,
        action: 'media_updated',
        entityType: 'media_item',
        entityId: params.data.mediaId,
        payloadJson: {
          personId: params.data.personId,
          lifeEventChanged: lifeEventId !== undefined,
        },
      },
    })

    return reply.send({
      ok: true,
      media: {
        id: params.data.mediaId,
        caption: payload.data.caption,
        lifeEventId,
      },
    })
  })

  app.delete('/trees/:id/persons/:personId/media/:mediaId', async (request, reply) => {
    if (!request.actor || request.actor.kind !== 'user') {
      return reply.code(401).send({ error: 'authentication_required' })
    }

    const params = z
      .object({
        id: z.string().min(1),
        personId: z.string().min(1),
        mediaId: z.string().min(1),
      })
      .safeParse(request.params)

    if (!params.success) {
      return reply.code(400).send({ error: 'invalid_params' })
    }

    const membership = await requireAdminMembership(app, request.actor.userId, params.data.id)
    if (!membership) {
      return reply.code(403).send({ error: 'forbidden' })
    }

    const existingMedia = await app.prisma.mediaItem.findFirst({
      where: { id: params.data.mediaId, treeId: params.data.id, personId: params.data.personId, deletedAt: null },
      select: { filePath: true, thumbPath: true },
    })

    const updateResult = await app.prisma.mediaItem.updateMany({
      where: {
        id: params.data.mediaId,
        treeId: params.data.id,
        personId: params.data.personId,
        deletedAt: null,
      },
      data: {
        deletedAt: new Date(),
      },
    })

    if (updateResult.count === 0) {
      return reply.code(404).send({ error: 'media_not_found' })
    }

    // Supprimé = effacé du disque (la ligne reste pour le journal), et plus personne n'y est identifié
    await removeStoredFile(getStorageRoot(), existingMedia?.filePath)
    await removeStoredFile(getStorageRoot(), existingMedia?.thumbPath)
    await app.prisma.mediaPersonTag.deleteMany({ where: { treeId: params.data.id, mediaId: params.data.mediaId } })

    await syncPersonMediaOrder(app.prisma, params.data.id, params.data.personId)

    await app.prisma.auditLog.create({
      data: {
        treeId: params.data.id,
        actorType: 'user',
        actorId: request.actor.userId,
        action: 'media_deleted',
        entityType: 'media_item',
        entityId: params.data.mediaId,
        payloadJson: {
          personId: params.data.personId,
        },
      },
    })

    return reply.send({ ok: true })
  })

  async function findReadableAvatar(request: FastifyRequest, reply: FastifyReply) {
    const params = treePersonParamsSchema.safeParse(request.params)
    if (!params.success) {
      reply.code(400).send({ error: 'invalid_params' })
      return null
    }

    const query = downloadQuerySchema.safeParse(request.query)
    if (!query.success) {
      reply.code(400).send({ error: 'invalid_query' })
      return null
    }

    if (!(await canReadMedia(app, params.data.id, request, query.data.token))) {
      reply.code(401).send({ error: 'authentication_required' })
      return null
    }

    if (await hiddenFromReader(app, params.data.id, params.data.personId, await mediaReader(app, request, query.data.token))) {
      reply.code(403).send({ error: 'person_discreet' })
      return null
    }

    const person = await app.prisma.person.findFirst({
      where: {
        id: params.data.personId,
        treeId: params.data.id,
        deletedAt: null,
      },
      select: {
        avatarPath: true,
        avatarMimeType: true,
      },
    })

    if (!person?.avatarPath) {
      reply.code(404).send({ error: 'avatar_not_found' })
      return null
    }

    return { avatarPath: person.avatarPath, avatarMimeType: person.avatarMimeType }
  }

  async function sendStoredImage(reply: FastifyReply, relativePath: string, mimeType: string | null, downloadName: string) {
    const storageRoot = getStorageRoot()
    const absolutePath = path.resolve(storageRoot, relativePath)
    if (!absolutePath.startsWith(storageRoot + path.sep)) {
      return reply.code(400).send({ error: 'invalid_media_path' })
    }

    let fileBuffer: Buffer
    try {
      fileBuffer = await readFile(absolutePath)
    } catch {
      return reply.code(404).send({ error: 'media_file_missing' })
    }

    applyMediaResponseHeaders(reply, mimeType, downloadName)
    return reply.send(fileBuffer)
  }

  app.get('/trees/:id/persons/:personId/avatar', async (request, reply) => {
    const avatar = await findReadableAvatar(request, reply)
    if (!avatar) return reply
    return sendStoredImage(reply, avatar.avatarPath, avatar.avatarMimeType, 'portrait')
  })

  app.get('/trees/:id/persons/:personId/avatar/thumbnail', async (request, reply) => {
    const avatar = await findReadableAvatar(request, reply)
    if (!avatar) return reply
    const thumbPath = await ensureAvatarThumbnail(getStorageRoot(), avatar.avatarPath)
    return thumbPath
      ? sendStoredImage(reply, thumbPath, 'image/jpeg', 'portrait')
      : sendStoredImage(reply, avatar.avatarPath, avatar.avatarMimeType, 'portrait')
  })

  // Photo de l'arbre, à la place de l'icône ou de la lettre. Les gestionnaires seuls, comme les portraits.
  // La photo compte dans la place de l'arbre : elle vit dans son dossier. L'icône est retirée, un seul visuel à la fois.
  app.post('/trees/:id/image', AVATAR_RATE_LIMIT, async (request, reply) => {
    if (!request.actor || request.actor.kind !== 'user') {
      return reply.code(401).send({ error: 'authentication_required' })
    }
    const params = treeIdParamSchema.safeParse(request.params)
    if (!params.success) {
      return reply.code(400).send({ error: 'invalid_params' })
    }
    const payload = uploadTreeImageSchema.safeParse(request.body)
    if (!payload.success) {
      return reply.code(400).send({ error: 'invalid_payload', details: payload.error.flatten() })
    }
    const membership = await requireAdminMembership(app, request.actor.userId, params.data.id)
    if (!membership) {
      return reply.code(403).send({ error: 'forbidden' })
    }

    const fileBuffer = Buffer.from(stripDataUrlPrefix(payload.data.dataBase64), 'base64')
    if (!fileBuffer.length) {
      return reply.code(400).send({ error: 'empty_media_file' })
    }
    if (fileBuffer.length !== payload.data.sizeBytes) {
      return reply.code(400).send({ error: 'size_mismatch' })
    }
    if (fileBuffer.length > MAX_IMAGE_BYTES) {
      return reply.code(400).send({ error: 'image_too_large' })
    }

    let prepared: Awaited<ReturnType<typeof prepareUploadedFile>>
    try {
      prepared = await prepareUploadedFile(fileBuffer, 'photo', payload.data.fileName)
    } catch (error) {
      if (error instanceof InvalidMediaError) {
        return reply.code(400).send({ error: error.message === HEIC_REFUSED ? HEIC_REFUSED : 'invalid_avatar_mime_type' })
      }
      throw error
    }

    const refused = await storageRefusal(app, params.data.id, prepared.buffer.length, false)

    if (refused) {

      return reply.code(refused.status).send({ error: refused.error })

    }

    const previous = await app.prisma.tree.findFirst({
      where: { id: params.data.id, deletedAt: null },
      select: { imagePath: true },
    })
    if (!previous) {
      return reply.code(404).send({ error: 'tree_not_found' })
    }

    const relativePath = path.posix.join(params.data.id, `arbre-${randomUUID()}${prepared.extension}`)
    const storageRoot = getStorageRoot()
    const absolutePath = path.resolve(storageRoot, relativePath)
    if (!absolutePath.startsWith(storageRoot + path.sep)) {
      return reply.code(400).send({ error: 'invalid_media_path' })
    }
    await mkdir(path.dirname(absolutePath), { recursive: true })
    await writeFile(absolutePath, prepared.buffer)

    const crop = payload.data.crop ? toStoredAvatarCrop({ x: payload.data.crop.x, y: payload.data.crop.y, zoom: payload.data.crop.zoom }) : null
    const updated = await app.prisma.tree.update({
      where: { id: params.data.id },
      data: {
        imagePath: relativePath,
        imageMimeType: prepared.mimeType,
        imageCrop: crop ?? Prisma.DbNull,
        imageUpdatedAt: new Date(),
        icon: null,
      },
      select: { id: true, icon: true, imagePath: true, imageCrop: true, imageUpdatedAt: true },
    })

    // L'ancienne photo ne reste pas sur le disque
    await removeStoredFile(storageRoot, previous.imagePath)

    await app.prisma.auditLog.create({
      data: {
        treeId: params.data.id,
        actorType: 'user',
        actorId: request.actor.userId,
        action: 'tree_image_updated',
        entityType: 'tree',
        entityId: params.data.id,
      },
    })

    return reply.code(201).send({ image: treeImageOf(updated) })
  })

  // Recadrer la photo de l'arbre : l'original reste, seul le cadrage change
  app.put('/trees/:id/image/crop', async (request, reply) => {
    if (!request.actor || request.actor.kind !== 'user') {
      return reply.code(401).send({ error: 'authentication_required' })
    }
    const params = treeIdParamSchema.safeParse(request.params)
    if (!params.success) {
      return reply.code(400).send({ error: 'invalid_params' })
    }
    const payload = avatarCropInputSchema.safeParse(request.body)
    if (!payload.success) {
      return reply.code(400).send({ error: 'invalid_payload', details: payload.error.flatten() })
    }
    const membership = await requireAdminMembership(app, request.actor.userId, params.data.id)
    if (!membership) {
      return reply.code(403).send({ error: 'forbidden' })
    }
    const tree = await app.prisma.tree.findFirst({ where: { id: params.data.id, deletedAt: null }, select: { imagePath: true } })
    if (!tree?.imagePath) {
      return reply.code(404).send({ error: 'tree_image_not_found' })
    }
    const crop = payload.data.crop ? toStoredAvatarCrop({ x: payload.data.crop.x, y: payload.data.crop.y, zoom: payload.data.crop.zoom }) : null
    const updated = await app.prisma.tree.update({
      where: { id: params.data.id },
      data: { imageCrop: crop ?? Prisma.DbNull },
      select: { id: true, icon: true, imagePath: true, imageCrop: true, imageUpdatedAt: true },
    })
    return reply.send({ image: treeImageOf(updated) })
  })

  // Lecture de la photo de l'arbre : mêmes droits que les portraits (membre, compte rattaché, jeton médias).
  // La porte de l'arbre, publique, ne la montre jamais.
  app.get('/trees/:id/image', async (request, reply) => {
    const params = treeIdParamSchema.safeParse(request.params)
    if (!params.success) {
      return reply.code(400).send({ error: 'invalid_params' })
    }
    const query = downloadQuerySchema.safeParse(request.query)
    if (!query.success) {
      return reply.code(400).send({ error: 'invalid_query' })
    }
    if (!(await canReadMedia(app, params.data.id, request, query.data.token))) {
      return reply.code(401).send({ error: 'authentication_required' })
    }
    const tree = await app.prisma.tree.findFirst({
      where: { id: params.data.id, deletedAt: null },
      select: { imagePath: true, imageMimeType: true },
    })
    if (!tree) {
      return reply.code(404).send({ error: 'tree_not_found' })
    }
    return sendTreeImage(reply, tree)
  })

  // Souvenir lisible par qui le demande, ou la réponse d'erreur déjà envoyée
  const findReadableMedia = async (request: FastifyRequest, reply: FastifyReply) => {
    const params = mediaParamsSchema.safeParse(request.params)
    if (!params.success) {
      reply.code(400).send({ error: 'invalid_params' })
      return null
    }

    const query = downloadQuerySchema.safeParse(request.query)
    if (!query.success) {
      reply.code(400).send({ error: 'invalid_query' })
      return null
    }

    if (!(await canReadMedia(app, params.data.id, request, query.data.token))) {
      reply.code(401).send({ error: 'authentication_required' })
      return null
    }

    const media = await app.prisma.mediaItem.findFirst({
      where: {
        id: params.data.mediaId,
        treeId: params.data.id,
        deletedAt: null,
      },
      select: {
        id: true,
        treeId: true,
        personId: true,
        filePath: true,
        thumbPath: true,
        mimeType: true,
        status: true,
        uploadedBy: true,
      },
    })

    if (!media) {
      reply.code(404).send({ error: 'media_not_found' })
      return null
    }

    // Un souvenir qui attend la relecture ne se lit que par qui gère l'arbre ou par qui l'a envoyé, pas par toute la
    // famille qui connaîtrait son identifiant. Même réponse qu'un média absent : rien n'indique qu'il existe.
    if (media.status === 'pending') {
      const userId = await mediaRequesterUserId(app, request, query.data.token)
      const allowed = Boolean(userId) && (media.uploadedBy === userId || Boolean(await requireAdminMembership(app, userId as string, params.data.id)))
      if (!allowed) {
        reply.code(404).send({ error: 'media_not_found' })
        return null
      }
    }

    if (await hiddenFromReader(app, params.data.id, media.personId, await mediaReader(app, request, query.data.token))) {
      reply.code(403).send({ error: 'person_discreet' })
      return null
    }

    return media
  }

  async function sendStoredMedia(request: FastifyRequest, reply: FastifyReply, filePath: string, mimeType: string) {
    const storageRoot = getStorageRoot()
    const absolutePath = path.resolve(storageRoot, filePath)
    if (!absolutePath.startsWith(storageRoot + path.sep)) {
      return reply.code(400).send({ error: 'invalid_media_path' })
    }

    const size = await storedFileSize(absolutePath)
    if (size === null) {
      return reply.code(404).send({ error: 'media_file_missing' })
    }

    applyMediaResponseHeaders(reply, mimeType, path.basename(filePath))
    return sendFileWithRanges(request, reply, absolutePath, size)
  }

  app.get('/trees/:id/media/:mediaId', async (request, reply) => {
    const media = await findReadableMedia(request, reply)
    if (!media) return reply

    if (media.mimeType === 'video/youtube') {
      return reply.code(302).redirect(media.filePath)
    }

    return sendStoredMedia(request, reply, media.filePath, media.mimeType)
  })

  app.get('/trees/:id/media/:mediaId/thumbnail', async (request, reply) => {
    const media = await findReadableMedia(request, reply)
    if (!media) return reply
    const isYoutube = media.mimeType === 'video/youtube'
    const isPhoto = (IMAGE_MIME_TYPES as readonly string[]).includes(media.mimeType)
    if (!isYoutube && !isPhoto && !isVideoFileMime(media.mimeType)) {
      return reply.code(404).send({ error: 'thumbnail_not_found' })
    }

    const storageRoot = getStorageRoot()
    const thumbPath = media.thumbPath
      ?? (isYoutube ? await ensureYoutubeThumbnail(app.prisma, storageRoot, media) : null)
      ?? (isPhoto ? await ensureMemoryThumbnail(app.prisma, storageRoot, media) : null)
    const absolutePath = thumbPath ? path.resolve(storageRoot, thumbPath) : null
    const size = absolutePath && absolutePath.startsWith(storageRoot + path.sep) ? await storedFileSize(absolutePath) : null
    if (isPhoto && size === null) {
      return sendStoredMedia(request, reply, media.filePath, media.mimeType)
    }
    if (!absolutePath || size === null) {
      return reply.code(404).send({ error: 'thumbnail_not_found' })
    }

    applyMediaResponseHeaders(reply, 'image/jpeg', path.basename(thumbPath as string))
    return sendFileWithRanges(request, reply, absolutePath, size)
  })

  // Miniature d'un fichier vidéo envoyé avant qu'elles existent : prise par le navigateur de qui gère l'arbre, une
  // fois, quand la vidéo passe sous ses yeux. Réservé au propriétaire et aux co-gestionnaires, et seulement si la
  // vidéo n'en a pas encore.
  app.put('/trees/:id/media/:mediaId/thumbnail', { config: { rateLimit: { max: 60, timeWindow: '1 minute' } } }, async (request, reply) => {
    if (!request.actor || request.actor.kind !== 'user') {
      return reply.code(401).send({ error: 'authentication_required' })
    }
    const params = mediaParamsSchema.safeParse(request.params)
    if (!params.success) {
      return reply.code(400).send({ error: 'invalid_params' })
    }
    if (!(await requireAdminMembership(app, request.actor.userId, params.data.id))) {
      return reply.code(403).send({ error: 'forbidden' })
    }
    const payload = videoThumbnailSchema.safeParse(request.body)
    if (!payload.success) {
      return reply.code(400).send({ error: 'invalid_payload' })
    }

    const media = await app.prisma.mediaItem.findFirst({
      where: { id: params.data.mediaId, treeId: params.data.id, deletedAt: null, status: { not: 'rejected' } },
      select: { id: true, treeId: true, personId: true, mimeType: true, thumbPath: true },
    })
    if (!media || !isVideoFileMime(media.mimeType)) {
      return reply.code(404).send({ error: 'media_not_found' })
    }
    if (media.thumbPath) {
      return reply.code(409).send({ error: 'thumbnail_exists' })
    }

    const thumbnail = await sanitizeVideoThumbnail(decodeThumbnailBase64(payload.data.thumbnailBase64))
    if (!thumbnail) {
      return reply.code(400).send({ error: 'invalid_thumbnail' })
    }
    const refused = await storageRefusal(app, params.data.id, thumbnail.length, false)
    if (refused) {
      return reply.code(refused.status).send({ error: refused.error })
    }
    const thumbPath = await storeMediaThumbnail(app.prisma, getStorageRoot(), media, thumbnail)
    if (!thumbPath) {
      return reply.code(404).send({ error: 'media_not_found' })
    }
    return reply.send({ thumbUrlPath: `/trees/${params.data.id}/media/${media.id}/thumbnail` })
  })

  // ---- Annotation Photos ----
  const MAX_ANNOTATION_PHOTO_BYTES = 3 * 1024 * 1024

  const uploadAnnotationPhotoSchema = z.object({
    fileName: z.string().min(1).max(255),
    mimeType: z.string().min(1).max(120),
    sizeBytes: z.number().int().positive().max(MAX_ANNOTATION_PHOTO_BYTES),
    dataBase64: z.string().min(1),
  })

  const annotationPhotoParamsSchema = z.object({
    id: z.string().min(1),
    photoId: z.string().min(1),
  })

  // Photo posée sur l'arbre. Un gestionnaire la pose tout de suite ; la famille (lien de partage ou membre) la
  // propose : le fichier attend la relecture, noté dans annotation_photo_uploads (lib/annotation-changes.ts).
  app.post('/trees/:id/annotation-photos', ANNOTATION_PHOTO_RATE_LIMIT, async (request, reply) => {
    if (!request.actor) {
      return reply.code(401).send({ error: 'authentication_required' })
    }

    const params = treeIdParamSchema.safeParse(request.params)
    if (!params.success) {
      return reply.code(400).send({ error: 'invalid_params' })
    }

    const payload = uploadAnnotationPhotoSchema.safeParse(request.body)
    if (!payload.success) {
      return reply.code(400).send({ error: 'invalid_payload', details: payload.error.flatten() })
    }

    const isManager = request.actor.kind === 'user' && Boolean(await requireAdminMembership(app, request.actor.userId, params.data.id))
    if (!isManager) {
      try {
        await resolveSubmissionContext(app, request.actor, params.data.id)
      } catch (error) {
        if (error instanceof ContributionRouteError) return reply.code(error.statusCode).send({ error: error.code })
        throw error
      }
      const stale = await sweepStalePendingPhotos(app.prisma, params.data.id)
      await Promise.all(stale.map((filePath) => removeStoredFile(getStorageRoot(), filePath)))
    }

    const fileBuffer = Buffer.from(stripDataUrlPrefix(payload.data.dataBase64), 'base64')

    if (!fileBuffer.length) {
      return reply.code(400).send({ error: 'empty_photo_file' })
    }

    if (fileBuffer.length !== payload.data.sizeBytes) {
      return reply.code(400).send({ error: 'size_mismatch' })
    }

    if (fileBuffer.length > MAX_ANNOTATION_PHOTO_BYTES) {
      return reply.code(400).send({ error: 'photo_too_large' })
    }

    let prepared: Awaited<ReturnType<typeof prepareUploadedFile>>
    try {
      prepared = await prepareUploadedFile(fileBuffer, 'photo', payload.data.fileName)
    } catch (error) {
      if (error instanceof InvalidMediaError) {
        return reply.code(400).send({ error: error.message === HEIC_REFUSED ? HEIC_REFUSED : 'invalid_annotation_photo_mime_type' })
      }
      throw error
    }

    const refused = await storageRefusal(app, params.data.id, prepared.buffer.length, false)

    if (refused) {

      return reply.code(refused.status).send({ error: refused.error })

    }

    const photoId = randomUUID()
    const relativePath = path.posix.join(params.data.id, 'annotation-photos', `${photoId}${prepared.extension}`)
    const storageRoot = getStorageRoot()
    const absolutePath = path.resolve(storageRoot, relativePath)

    if (!absolutePath.startsWith(storageRoot + path.sep)) {
      return reply.code(400).send({ error: 'invalid_photo_path' })
    }

    // Famille : la place est réservée sous un verrou par arbre avant d'écrire, pour tenir le plafond même quand
    // plusieurs envois arrivent ensemble
    if (!isManager && !(await reservePendingPhoto(app.prisma, params.data.id, photoId, relativePath))) {
      return reply.code(429).send({ error: 'too_many_pending_photos' })
    }
    try {
      await mkdir(path.dirname(absolutePath), { recursive: true })
      await writeFile(absolutePath, prepared.buffer)
    } catch (error) {
      if (!isManager) await forgetPendingPhoto(app.prisma, photoId)
      throw error
    }

    return reply.code(201).send({
      photoId,
      photoPath: `/trees/${params.data.id}/annotation-photos/${photoId}`,
    })
  })

  app.get('/trees/:id/annotation-photos/:photoId', async (request, reply) => {
    const params = annotationPhotoParamsSchema.safeParse(request.params)
    if (!params.success) {
      return reply.code(400).send({ error: 'invalid_params' })
    }

    const query = downloadQuerySchema.safeParse(request.query)
    if (!query.success) {
      return reply.code(400).send({ error: 'invalid_query' })
    }

    if (!(await canReadMedia(app, params.data.id, request, query.data.token))) {
      return reply.code(401).send({ error: 'authentication_required' })
    }

    // Find the file: scan for photoId with any extension
    const storageRoot = getStorageRoot()
    const photoDir = path.resolve(storageRoot, params.data.id, 'annotation-photos')
    const photoIdSafe = params.data.photoId.replace(/[^a-zA-Z0-9-]/g, '')
    if (!photoIdSafe) {
      return reply.code(400).send({ error: 'invalid_photo_id' })
    }

    // Try common extensions
    const extensions = ['.jpg', '.jpeg', '.png', '.webp', '.gif']
    let foundPath: string | null = null
    let foundMime = 'image/jpeg'
    const mimeMap: Record<string, string> = {
      '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png',
      '.webp': 'image/webp', '.gif': 'image/gif',
    }

    for (const ext of extensions) {
      const candidate = path.resolve(photoDir, `${photoIdSafe}${ext}`)
      if (!candidate.startsWith(storageRoot + path.sep)) continue
      try {
        await readFile(candidate) // existence check
        foundPath = candidate
        foundMime = mimeMap[ext] || 'image/jpeg'
        break
      } catch { /* not found, try next */ }
    }

    if (!foundPath) {
      return reply.code(404).send({ error: 'photo_not_found' })
    }

    let fileBuffer: Buffer
    try {
      fileBuffer = await readFile(foundPath)
    } catch {
      return reply.code(404).send({ error: 'photo_file_missing' })
    }

    applyMediaResponseHeaders(reply, foundMime, path.basename(foundPath))

    return reply.send(fileBuffer)
  })
}
