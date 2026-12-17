import type { FastifyPluginAsync } from 'fastify'
import { z } from 'zod'

import { env } from '../config/env.js'
import { hashPassword } from '../lib/auth.js'
import { mailLocale } from '../lib/mail-templates.js'
import { isMailEnabled, sendMail } from '../lib/mailer.js'
import { isOidcEnabled } from '../lib/oidc.js'
import { createResetLink, usableResetToken } from '../lib/password-reset.js'
import { END_ALL_SESSIONS, SESSION_FIELDS, signUserSession } from '../lib/user-session.js'

const PER_EMAIL_MAX = 3
const PER_EMAIL_WINDOW_MS = 60 * 60 * 1000

const forgotSchema = z.object({
  email: z.string().trim().email().max(320),
  locale: z.string().max(10).optional(),
})

const tokenSchema = z.object({
  token: z.string().min(20).max(200),
})

const resetSchema = tokenSchema.extend({
  password: z.string().min(8).max(128),
})

const recentRequests = new Map<string, number[]>()

function underEmailLimit(email: string): boolean {
  const now = Date.now()
  for (const [key, times] of recentRequests) {
    const kept = times.filter((time) => now - time < PER_EMAIL_WINDOW_MS)
    if (kept.length) recentRequests.set(key, kept)
    else recentRequests.delete(key)
  }
  const times = recentRequests.get(email) ?? []
  if (times.length >= PER_EMAIL_MAX) return false
  recentRequests.set(email, [...times, now])
  return true
}

export function forgetPasswordResetRequests(): void {
  recentRequests.clear()
}

export const passwordResetRoutes: FastifyPluginAsync = async (app) => {
  app.post(
    '/forgot',
    { config: { rateLimit: { max: 10, timeWindow: '15 minutes' } } },
    async (request, reply) => {
      if (!env.PASSWORD_LOGIN) return reply.code(403).send({ error: 'password_login_disabled' })
      if (!isMailEnabled()) return reply.code(403).send({ error: 'mail_disabled' })
      const parsed = forgotSchema.safeParse(request.body)
      if (!parsed.success) return reply.code(400).send({ error: 'invalid_payload', details: parsed.error.flatten() })

      const email = parsed.data.email.toLowerCase()
      const locale = mailLocale(parsed.data.locale)
      if (underEmailLimit(email)) {
        void (async () => {
          const user = await app.prisma.user.findUnique({
            where: { email },
            select: { id: true, firstName: true, passwordHash: true, identities: { select: { id: true }, take: 1 } },
          })
          if (!user) return
          if (!user.passwordHash && user.identities.length && isOidcEnabled()) {
            await sendMail(email, 'password_reset_provider', locale, { name: user.firstName, provider: env.OIDC_PROVIDER_NAME })
            return
          }
          const link = await createResetLink(app.prisma, user.id)
          await sendMail(email, 'password_reset', locale, { name: user.firstName, link })
        })().catch((error: unknown) => request.log.error({ err: error }, 'password reset mail failed'))
      }
      return reply.code(202).send({ ok: true })
    },
  )

  app.post(
    '/check',
    { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } },
    async (request, reply) => {
      const parsed = tokenSchema.safeParse(request.body)
      if (!parsed.success) return reply.code(410).send({ error: 'reset_link_invalid' })
      const found = await app.prisma.passwordResetToken.findFirst({
        where: usableResetToken(parsed.data.token),
        select: { user: { select: { email: true } } },
      })
      if (!found) return reply.code(410).send({ error: 'reset_link_invalid' })
      return reply.send({ email: found.user.email })
    },
  )

  app.post(
    '/reset',
    { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } },
    async (request, reply) => {
      const parsed = resetSchema.safeParse(request.body)
      if (!parsed.success) return reply.code(400).send({ error: 'invalid_payload', details: parsed.error.flatten() })

      const passwordHash = await hashPassword(parsed.data.password)
      const user = await app.prisma.$transaction(async (tx) => {
        const found = await tx.passwordResetToken.findFirst({ where: usableResetToken(parsed.data.token), select: { id: true, userId: true } })
        if (!found) return null
        const claimed = await tx.passwordResetToken.updateMany({ where: { id: found.id, usedAt: null }, data: { usedAt: new Date() } })
        if (claimed.count !== 1) return null
        return tx.user.update({ where: { id: found.userId }, data: { passwordHash, ...END_ALL_SESSIONS }, select: SESSION_FIELDS })
      })
      if (!user) return reply.code(410).send({ error: 'reset_link_invalid' })

      return reply.send({
        token: signUserSession(app, user),
        user: { id: user.id, email: user.email, firstName: user.firstName, hasPassword: true, provisional: false },
      })
    },
  )
}
