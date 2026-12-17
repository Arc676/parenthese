import { Prisma, type PrismaClient } from '../generated/prisma/client.js'
import { avatarThumbnailPath } from './photo-thumbnail.js'

type Db = PrismaClient | Prisma.TransactionClient

// Suppression d'une personne ou d'une union, avec tout ce qui en dépend. Un seul chemin pour la route du
// propriétaire et pour une contribution approuvée : la voie contribution ne marquait que la personne, et ses
// photos, unions et liens restaient servis à toute la famille.
//
// Les fichiers ne sont pas effacés ici (on est souvent dans une transaction qui peut encore échouer) : la
// fonction renvoie leurs chemins, à passer à removeStoredFile une fois la transaction validée. Les garder sur
// le disque laissait aussi contourner le quota, qui ne compte que les médias non supprimés.

export type DeletionResult = {
  unions: number
  links: number
  medias: number
  filePaths: string[]
}

export async function softDeletePersonCascade(
  db: Db,
  treeId: string,
  personId: string,
  actorUserId: string | null,
  now = new Date(),
): Promise<DeletionResult | null> {
  const person = await db.person.findFirst({
    where: { id: personId, treeId, deletedAt: null },
    select: { avatarPath: true },
  })
  if (!person) return null

  await db.person.updateMany({
    where: { id: personId, treeId, deletedAt: null },
    data: { deletedAt: now, updatedBy: actorUserId, avatarPath: null, avatarMimeType: null, avatarCrop: Prisma.DbNull, avatarBlurhash: null, immichPersonId: null },
  })

  const unions = await db.union.findMany({
    where: {
      treeId,
      deletedAt: null,
      OR: [{ partner1PersonId: personId }, { partner2PersonId: personId }],
    },
    select: { id: true },
  })
  const unionIds = unions.map((union) => union.id)

  const medias = await db.mediaItem.findMany({
    where: { treeId, personId, deletedAt: null },
    select: { id: true, filePath: true, thumbPath: true },
  })

  // Identifications : la personne disparaît des photos des autres, et ses souvenirs n'ont plus personne
  await db.mediaPersonTag.deleteMany({
    where: {
      treeId,
      OR: [{ personId }, ...(medias.length > 0 ? [{ mediaId: { in: medias.map((media) => media.id) } }] : [])],
    },
  })

  // Liens de la personne seulement. Ceux de l'autre parent passaient par l'union supprimée : ils restent,
  // détachés de l'union (supprimer la mère retirait aussi le père à tous ses enfants).
  const deletedLinks = await db.parentChildLink.updateMany({
    where: {
      treeId,
      deletedAt: null,
      OR: [{ parentPersonId: personId }, { childPersonId: personId }],
    },
    data: { deletedAt: now },
  })
  if (unionIds.length > 0) {
    await db.parentChildLink.updateMany({
      where: { treeId, deletedAt: null, viaUnionId: { in: unionIds } },
      data: { viaUnionId: null },
    })
  }

  const [deletedUnions, deletedMedia] = await Promise.all([
    db.union.updateMany({
      where: { treeId, id: { in: unionIds }, deletedAt: null },
      data: { deletedAt: now },
    }),
    db.mediaItem.updateMany({
      where: { treeId, personId, deletedAt: null },
      data: { deletedAt: now },
    }),
    // Événements de vie de la personne et de ses unions
    db.lifeEvent.updateMany({
      where: {
        treeId,
        deletedAt: null,
        OR: [{ personId }, ...(unionIds.length > 0 ? [{ unionId: { in: unionIds } }] : [])],
      },
      data: { deletedAt: now },
    }),
  ])

  // Racine de l'arbre supprimée : le graphe repart sans racine plutôt que sur une personne effacée
  await db.tree.updateMany({
    where: { id: treeId, rootPersonId: personId },
    data: { rootPersonId: null },
  })

  const filePaths = [
    person.avatarPath,
    person.avatarPath ? avatarThumbnailPath(person.avatarPath) : null,
    ...medias.flatMap((media) => [media.filePath, media.thumbPath]),
  ].filter((value): value is string => Boolean(value) && !/^https?:\/\//.test(value as string))

  return {
    unions: deletedUnions.count,
    links: deletedLinks.count,
    medias: deletedMedia.count,
    filePaths,
  }
}

export async function softDeleteUnionCascade(
  db: Db,
  treeId: string,
  unionId: string,
  now = new Date(),
): Promise<{ links: number } | null> {
  const deletedUnion = await db.union.updateMany({
    where: { id: unionId, treeId, deletedAt: null },
    data: { deletedAt: now },
  })
  if (deletedUnion.count === 0) return null

  const deletedLinks = await db.parentChildLink.updateMany({
    where: { treeId, viaUnionId: unionId, deletedAt: null },
    data: { deletedAt: now },
  })

  return { links: deletedLinks.count }
}

const DELETED_KEPT_MS = 30 * 24 * 60 * 60 * 1000

// Une personne supprimée reste une ligne (des liens, unions et propositions anciennes la citent par son id), mais
// passé 30 jours ce qu'elle disait d'elle est vidé, comme celui de ses évènements et unions supprimés
export async function scrubDeletedEntities(db: PrismaClient, now = new Date()): Promise<{ persons: number; lifeEvents: number; unions: number }> {
  const deletedAt = { lt: new Date(now.getTime() - DELETED_KEPT_MS) }
  const persons = await db.person.updateMany({
    where: {
      deletedAt,
      OR: [
        { firstName: { not: '' } }, { lastName: { not: '' } }, { birthName: { not: null } }, { nickname: { not: null } },
        { birthDate: { not: null } }, { deathDate: { not: null } }, { birthPlace: { not: null } }, { deathPlace: { not: null } },
        { profession: { not: null } }, { region: { not: null } }, { nationality: { not: null } }, { notes: { not: null } },
      ],
    },
    data: {
      firstName: '', lastName: '', birthName: null, nickname: null, birthDate: null, birthDateEnd: null, birthDatePrecision: null,
      deathDate: null, deathDateEnd: null, deathDatePrecision: null, birthPlace: null, deathPlace: null, profession: null,
      region: null, nationality: null, notes: null, sex: null,
    },
  })
  const lifeEvents = await db.lifeEvent.updateMany({
    where: {
      deletedAt,
      OR: [
        { label: { not: null } }, { date: { not: null } }, { dateText: { not: null } }, { place: { not: null } },
        { description: { not: null } }, { notes: { not: null } }, { sources: { not: null } },
      ],
    },
    data: { label: null, date: null, dateEnd: null, datePrecision: null, dateText: null, place: null, description: null, notes: null, sources: null },
  })
  const unions = await db.union.updateMany({
    where: { deletedAt, OR: [{ startDate: { not: null } }, { endDate: { not: null } }, { endReason: { not: null } }, { startPlace: { not: null } }] },
    data: { startDate: null, endDate: null, startDatePrecision: null, endDatePrecision: null, endReason: null, startPlace: null },
  })
  return { persons: persons.count, lifeEvents: lifeEvents.count, unions: unions.count }
}
