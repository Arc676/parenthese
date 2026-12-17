import type { FastifyInstance } from 'fastify'

import type { Person } from '../generated/prisma/client.js'
import type { Actor } from '../types/auth.js'
import { askRevealedIds } from './family-asks.js'
import { presumedDeceased } from './presumed-deceased.js'

export const FAMILY_VIEWS = ['full', 'discreet'] as const

type LifeFields = Pick<Person, 'birthDate' | 'deathDate' | 'isDeceased'>
type ViewFields = LifeFields & Pick<Person, 'id' | 'familyView'>

export function isLiving(person: LifeFields, now: Date = new Date()): boolean {
  return !person.deathDate && !person.isDeceased && !presumedDeceased(person.birthDate, now)
}

export function isDiscreet(person: ViewFields, livingDiscreet: boolean, now: Date = new Date()): boolean {
  if (!isLiving(person, now)) return false
  return person.familyView === 'discreet' || (person.familyView !== 'full' && livingDiscreet)
}

export function discreetIds(persons: ViewFields[], livingDiscreet: boolean, now: Date = new Date()): Set<string> {
  return new Set(persons.filter((person) => isDiscreet(person, livingDiscreet, now)).map((person) => person.id))
}

export async function treeLivingDiscreet(app: FastifyInstance, treeId: string): Promise<boolean> {
  const settings = await app.prisma.treeSettings.findUnique({ where: { treeId }, select: { livingDiscreet: true } })
  return Boolean(settings?.livingDiscreet)
}

export async function isTreeManager(app: FastifyInstance, userId: string | null, treeId: string): Promise<boolean> {
  if (!userId) return false
  const membership = await app.prisma.treeMembership.findUnique({
    where: { treeId_userId: { treeId, userId } },
    select: { role: true, tree: { select: { deletedAt: true } } },
  })
  return Boolean(membership && !membership.tree.deletedAt && (membership.role === 'owner' || membership.role === 'admin'))
}

export function withoutRevealed(discreet: Set<string>, revealed: Set<string>): Set<string> {
  return new Set([...discreet].filter((id) => !revealed.has(id)))
}

export function actorAskId(actor: Actor): string | null {
  return actor?.kind === 'tree_access' ? actor.askId ?? null : null
}

export async function revealedByAsk(app: FastifyInstance, treeId: string, askId: string | null | undefined): Promise<Set<string>> {
  if (!askId) return new Set()
  const ask = await app.prisma.familyAsk.findFirst({ where: { id: askId, treeId }, select: { recipientPersonId: true, aboutPersonIds: true } })
  return ask ? askRevealedIds(ask) : new Set()
}

export type Reader = { userId: string | null; askId: string | null }

export async function hiddenFromReader(app: FastifyInstance, treeId: string, personId: string, reader: Reader): Promise<boolean> {
  const person = await app.prisma.person.findFirst({
    where: { id: personId, treeId, deletedAt: null },
    select: { id: true, birthDate: true, deathDate: true, isDeceased: true, familyView: true },
  })
  if (!person || !isLiving(person)) return false
  if (!isDiscreet(person, await treeLivingDiscreet(app, treeId))) return false
  if (await isTreeManager(app, reader.userId, treeId)) return false
  return !(await revealedByAsk(app, treeId, reader.askId)).has(personId)
}
