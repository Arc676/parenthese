import { createHash, randomBytes } from 'node:crypto'

import type { FastifyInstance } from 'fastify'

import type { FamilyAsk, PrismaClient } from '../generated/prisma/client.js'

export const MAX_ASK_ABOUT = 8
export const MAX_ASK_NAME = 60
export const ASK_TOKEN_PATTERN = /^[A-Za-z0-9_-]{16}$/

export function newAskToken(): { token: string; tokenHash: string } {
  const token = randomBytes(12).toString('base64url')
  return { token, tokenHash: hashAskToken(token) }
}

export function hashAskToken(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

export function askRevealedIds(ask: Pick<FamilyAsk, 'recipientPersonId' | 'aboutPersonIds'>): Set<string> {
  return new Set([ask.recipientPersonId, ...ask.aboutPersonIds].filter((id): id is string => Boolean(id)))
}

export type AskKind = 'photo' | 'faces' | 'memory'

const ASK_KINDS: AskKind[] = ['photo', 'faces', 'memory']

export type AskAnswer = {
  kind: AskKind
  personId: string
  sessionId: string
  status: string
  decision: string | null
  mediaId: string | null
  mediaType: string | null
  text: string | null
  by: string | null
  createdAt: Date
}

export type AskItem = { personId: string; kind: AskKind; mediaId: string | null; answer: AskAnswer | null }

type AnswerChange = { entityType: string; entityId: string | null; action: string; afterJson: unknown; decision: string | null }
type AnswerSession = { id: string; askId: string | null; submittedByLabel: string; status: string; createdAt: Date; changes: AnswerChange[] }

export type AskPerson = { id: string; avatarPath: string | null; medias: Array<{ id: string; type: string; people: Array<{ x: number | null; y: number | null }> }> }

const MEMORY_TYPES = new Set(['audio', 'citation'])
const STORY_TYPES = new Set(['audio', 'citation', 'video'])

const field = (json: unknown, key: string): unknown => (json && typeof json === 'object' ? (json as Record<string, unknown>)[key] : undefined)

export function askAnswers(about: string[], sessions: AnswerSession[], rootAskId: string | null = null): AskAnswer[] {
  const asked = new Set(about)
  const answers: AskAnswer[] = []
  for (const session of [...sessions].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())) {
    const created = new Set(session.changes.filter((change) => change.entityType === 'media' && change.action === 'create').map((change) => change.entityId))
    const by = rootAskId && session.askId !== rootAskId ? session.submittedByLabel : null
    for (const change of session.changes) {
      const base = { sessionId: session.id, status: session.status, decision: change.decision, mediaId: change.entityId, by, createdAt: session.createdAt }
      if (change.entityType === 'media' && change.action === 'create') {
        const personId = String(field(change.afterJson, 'personId') ?? '')
        const type = String(field(change.afterJson, 'type') ?? '')
        if (!asked.has(personId) || (type !== 'photo' && !MEMORY_TYPES.has(type))) continue
        const caption = field(change.afterJson, 'caption')
        answers.push({ ...base, kind: type === 'photo' ? 'photo' : 'memory', personId, mediaType: type, text: type === 'citation' && typeof caption === 'string' ? caption : null })
      } else if (change.entityType === 'media_people' && !created.has(change.entityId)) {
        const personId = String(field(change.afterJson, 'ownerPersonId') ?? '')
        if (asked.has(personId)) answers.push({ ...base, kind: 'faces', personId, mediaType: 'photo', text: null })
      }
    }
  }
  return answers
}

function missingOf(person: AskPerson): Map<AskKind, string | null> {
  const missing = new Map<AskKind, string | null>()
  if (!person.avatarPath) missing.set('photo', null)
  const unnamed = person.medias.find((media) => media.type === 'photo' && media.people.length > 1 && media.people.some((tag) => tag.x == null || tag.y == null))
  if (unnamed) missing.set('faces', unnamed.id)
  if (!person.medias.some((media) => STORY_TYPES.has(media.type))) missing.set('memory', null)
  return missing
}

export function askItems(about: string[], people: Map<string, AskPerson>, answers: AskAnswer[]): AskItem[] {
  return about.flatMap((personId) => {
    const person = people.get(personId)
    if (!person) return []
    const missing = missingOf(person)
    return ASK_KINDS.flatMap((kind): AskItem[] => {
      const given = answers.filter((answer) => answer.personId === personId && answer.kind === kind)
      if (given.length) return given.map((answer) => ({ personId, kind, mediaId: answer.kind === 'faces' ? answer.mediaId : missing.get(kind) ?? null, answer }))
      return missing.has(kind) ? [{ personId, kind, mediaId: missing.get(kind) ?? null, answer: null }] : []
    })
  })
}

export async function askPeople(app: FastifyInstance, treeId: string, ids: string[]): Promise<Map<string, AskPerson>> {
  const [persons, medias] = await Promise.all([
    app.prisma.person.findMany({ where: { treeId, id: { in: ids }, deletedAt: null }, select: { id: true, avatarPath: true } }),
    app.prisma.mediaItem.findMany({
      where: { treeId, personId: { in: ids }, status: 'approved', deletedAt: null },
      select: { id: true, personId: true, type: true },
      orderBy: [{ displayOrder: 'asc' }, { createdAt: 'asc' }],
    }),
  ])
  const tags = await app.prisma.mediaPersonTag.findMany({ where: { treeId, mediaId: { in: medias.filter((media) => media.type === 'photo').map((media) => media.id) } }, select: { mediaId: true, x: true, y: true } })
  return new Map(persons.map((person) => [person.id, {
    id: person.id,
    avatarPath: person.avatarPath,
    medias: medias.filter((media) => media.personId === person.id).map((media) => ({ id: media.id, type: media.type, people: tags.filter((tag) => tag.mediaId === media.id) })),
  }]))
}

const ANSWER_SESSION_SELECT = {
  id: true,
  askId: true,
  submittedByLabel: true,
  status: true,
  createdAt: true,
  changes: { select: { entityType: true, entityId: true, action: true, afterJson: true, decision: true } },
} as const

export async function askSummary(app: FastifyInstance, ask: Pick<FamilyAsk, 'id' | 'treeId' | 'parentAskId' | 'recipientPersonId' | 'recipientName' | 'askerPersonId' | 'aboutPersonIds'>) {
  const rootAskId = ask.parentAskId ?? ask.id
  const sessions = await app.prisma.contributionSession.findMany({ where: { OR: [{ askId: rootAskId }, { ask: { parentAskId: rootAskId } }] }, select: ANSWER_SESSION_SELECT })
  const items = askItems(ask.aboutPersonIds, await askPeople(app, ask.treeId, ask.aboutPersonIds), askAnswers(ask.aboutPersonIds, sessions))
  return {
    to: ask.recipientPersonId,
    name: ask.recipientName,
    from: ask.askerPersonId,
    about: ask.aboutPersonIds,
    questions: items.filter((item) => !item.answer).map(({ personId, kind, mediaId }) => ({ personId, kind, mediaId })),
  }
}

export const QUIET_ASK_DAYS = 90
const MAX_LISTED_ASKS = 20

export async function listTreeAsks(app: FastifyInstance, treeId: string, now: Date = new Date()) {
  const quietSince = new Date(now.getTime() - QUIET_ASK_DAYS * 86_400_000)
  const asks = await app.prisma.familyAsk.findMany({
    where: {
      treeId,
      parentAskId: null,
      createdByUserId: { not: null },
      OR: [{ sentAt: { gte: quietSince } }, { sessions: { some: {} } }, { forwards: { some: { sessions: { some: {} } } } }],
    },
    select: {
      id: true, recipientPersonId: true, recipientName: true, aboutPersonIds: true, createdAt: true, sentAt: true,
      sessions: { select: ANSWER_SESSION_SELECT },
      forwards: { select: { sessions: { select: ANSWER_SESSION_SELECT } } },
    },
  })
  const people = await askPeople(app, treeId, [...new Set(asks.flatMap((ask) => ask.aboutPersonIds))])
  return asks
    .map((ask) => {
      const answers = askAnswers(ask.aboutPersonIds, [...ask.sessions, ...ask.forwards.flatMap((forward) => forward.sessions)], ask.id)
      const sentAt = ask.sentAt ?? ask.createdAt
      const lastAt = Math.max(sentAt.getTime(), ...answers.map((answer) => answer.createdAt.getTime()))
      return { id: ask.id, to: ask.recipientPersonId, name: ask.recipientName, about: ask.aboutPersonIds, sentAt, items: askItems(ask.aboutPersonIds, people, answers), lastAt }
    })
    .sort((a, b) => b.lastAt - a.lastAt)
    .slice(0, MAX_LISTED_ASKS)
    .map(({ lastAt, ...ask }) => ask)
}

const DRAFT_HOURS = 24

export async function purgeAskDrafts(store: Pick<PrismaClient, 'familyAsk'>, now: Date = new Date()): Promise<number> {
  const { count } = await store.familyAsk.deleteMany({
    where: {
      sentAt: null,
      createdByUserId: { not: null },
      createdAt: { lt: new Date(now.getTime() - DRAFT_HOURS * 3_600_000) },
      sessions: { none: {} },
      forwards: { none: {} },
    },
  })
  return count
}

export async function markAskSent(app: FastifyInstance, treeId: string, askId: string): Promise<boolean> {
  const ask = await app.prisma.familyAsk.findFirst({ where: { id: askId, treeId, createdByUserId: { not: null } }, select: { sentAt: true } })
  if (!ask) return false
  if (!ask.sentAt) await app.prisma.familyAsk.update({ where: { id: askId }, data: { sentAt: new Date() } })
  return true
}

export async function renewAsk(app: FastifyInstance, treeId: string, askId: string): Promise<string | null> {
  const access = await app.prisma.treeAccessPasswords.findUnique({ where: { treeId }, select: { updatedAt: true } })
  const ask = await app.prisma.familyAsk.findFirst({ where: { id: askId, treeId, createdByUserId: { not: null } }, select: { id: true } })
  if (!access || !ask) return null
  const { token, tokenHash } = newAskToken()
  await app.prisma.familyAskToken.create({ data: { askId: ask.id, tokenHash, accessVersion: access.updatedAt } })
  return token
}

type NewAsk = Pick<FamilyAsk, 'treeId' | 'recipientPersonId' | 'recipientName' | 'askerPersonId' | 'aboutPersonIds' | 'createdByUserId'> & Partial<Pick<FamilyAsk, 'parentAskId'>> & { accessVersion: Date }

export async function createAsk(app: FastifyInstance, { accessVersion, ...ask }: NewAsk): Promise<{ id: string; token: string }> {
  const { token, tokenHash } = newAskToken()
  const { id } = await app.prisma.familyAsk.create({ data: { ...ask, tokens: { create: { tokenHash, accessVersion } } }, select: { id: true } })
  return { id, token }
}

export async function actorAsk(app: FastifyInstance, treeId: string, askId: string | null | undefined) {
  if (!askId) return null
  return app.prisma.familyAsk.findFirst({ where: { id: askId, treeId }, select: { id: true, recipientName: true } })
}

export async function findValidAsk(app: FastifyInstance, treeId: string, token: string) {
  if (!ASK_TOKEN_PATTERN.test(token)) return null
  const found = await app.prisma.familyAskToken.findFirst({
    where: { tokenHash: hashAskToken(token), ask: { treeId, tree: { deletedAt: null } } },
    select: { accessVersion: true, ask: true },
  })
  if (!found) return null
  const access = await app.prisma.treeAccessPasswords.findUnique({ where: { treeId }, select: { updatedAt: true } })
  return access && access.updatedAt.getTime() === found.accessVersion.getTime() ? { ...found.ask, accessVersion: found.accessVersion } : null
}

export async function countTreePersons(app: FastifyInstance, treeId: string, ids: string[]): Promise<number> {
  return app.prisma.person.count({ where: { treeId, deletedAt: null, id: { in: ids } } })
}
