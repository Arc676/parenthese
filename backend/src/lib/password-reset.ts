import { createHash, randomBytes } from 'node:crypto'

import type { PrismaClient } from '../generated/prisma/client.js'
import { publicAppUrl } from './mailer.js'

export const RESET_LINK_TTL_MS = 30 * 60 * 1000

type ResetStore = Pick<PrismaClient, 'passwordResetToken' | '$transaction'>

export function hashResetToken(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

export async function createResetLink(store: ResetStore, userId: string): Promise<string> {
  const token = randomBytes(32).toString('base64url')
  const now = new Date()
  await store.$transaction([
    store.passwordResetToken.updateMany({ where: { userId, usedAt: null }, data: { usedAt: now } }),
    store.passwordResetToken.create({ data: { userId, tokenHash: hashResetToken(token), expiresAt: new Date(now.getTime() + RESET_LINK_TTL_MS) } }),
  ])
  return `${publicAppUrl()}/#reset=${token}`
}

export function usableResetToken(token: string) {
  return { tokenHash: hashResetToken(token), usedAt: null, expiresAt: { gt: new Date() } }
}
