import type { FastifyInstance, FastifyPluginAsync, FastifyReply } from 'fastify'
import { randomUUID } from 'node:crypto'
import { Prisma } from '../generated/prisma/client.js'
import { z } from 'zod'

import { env } from '../config/env.js'
import {
  appBaseUrl,
  callbackErrorCode,
  finishAuthorization,
  isOidcEnabled,
  safeReturnTo,
  startAuthorization,
  type OidcIdentity,
  type OidcPending,
} from '../lib/oidc.js'
import { confirmsWithPassword } from '../lib/auth.js'
import { adoptProvisionalAccount } from '../lib/provisional-account.js'
import { createAccountIfAllowed } from '../lib/registration.js'
import { claimInvitationsForVerifiedEmail, hasPendingInvitationForEmail } from '../lib/tree-invitations.js'
import { clearProvisionalCookie, END_ALL_SESSIONS, RECENT_SIGN_IN_MS, SESSION_FIELDS, signUserSession } from '../lib/user-session.js'
import type { OidcClaimJwtPayload } from '../types/auth.js'

// Parcours : /auth/oidc/start pose un cookie signé (state, nonce, vérificateur PKCE) et part chez le fournisseur ;
// /auth/oidc/callback vérifie tout, trouve ou crée le compte, et renvoie vers l'app avec un jeton de passage dans le
// fragment (#oidc=…, jamais envoyé à un serveur ni écrit dans un journal) ; l'app l'échange une seule fois contre
// une session sur /auth/oidc/exchange. Le cookie lie le retour au navigateur qui a commencé la connexion.

const PENDING_COOKIE = 'parenthese_oidc'
const LINK_COOKIE = 'parenthese_oidc_link'
const PENDING_MAX_AGE_S = 10 * 60
const HANDOFF_TTL_S = 60
const CLAIM_TTL_S = 10 * 60

type HandoffPayload = { kind: 'oidc_handoff'; sub: string; jti: string; exp?: number }
type ClaimPayload = OidcClaimJwtPayload & { exp: number }

const usedTokens = new Map<string, number>()
function consumeOnce(jti: string, expSeconds: number): boolean {
  const now = Date.now()
  for (const [key, expiresAt] of usedTokens) {
    if (expiresAt < now) usedTokens.delete(key)
  }
  if (usedTokens.has(jti)) return false
  usedTokens.set(jti, expSeconds * 1000)
  return true
}

function readClaim(app: FastifyInstance, body: unknown): ClaimPayload | null {
  const code = (body as { code?: unknown } | null)?.code
  if (typeof code !== 'string' || code.length > 4096) return null
  try {
    const payload = app.jwt.verify<OidcClaimJwtPayload & { exp?: number }>(code)
    if (payload.kind !== 'oidc_claim' || typeof payload.exp !== 'number' || usedTokens.has(payload.jti)) return null
    return payload as ClaimPayload
  } catch {
    return null
  }
}

async function claimedTree(app: FastifyInstance, userId: string, lastOpenedTreeId: string | null) {
  const reachable = { deletedAt: null, OR: [{ ownerUserId: userId }, { memberships: { some: { userId } } }] }
  const select = { name: true, icon: true, _count: { select: { persons: true } } } as const
  const tree = (lastOpenedTreeId ? await app.prisma.tree.findFirst({ where: { id: lastOpenedTreeId, ...reachable }, select }) : null)
    ?? await app.prisma.tree.findFirst({ where: reachable, orderBy: { updatedAt: 'desc' }, select })
  return tree ? { name: tree.name, icon: tree.icon, people: tree._count.persons } : null
}

const pendingSchema = z.object({
  state: z.string().min(1),
  nonce: z.string().min(1),
  codeVerifier: z.string().min(43),
  returnTo: z.string(),
  linkUserId: z.string().min(1).optional(),
})

// Rattacher une identité du fournisseur à un compte à mot de passe. Le compte connecté demande un ticket (court, à
// usage unique), le départ OIDC le porte, et le retour relie l'identité à ce compte. La personne prouve les deux :
// son mot de passe (session) et son compte chez le fournisseur. C'est le chemin pour passer une instance en
// PASSWORD_LOGIN=false sans enfermer dehors les comptes à mot de passe : le rattachement automatique par email reste
// refusé pour eux (resolveAccount), parce que l'inscription par mot de passe ne vérifie pas l'adresse.
const LINK_TICKET_TTL_S = 120
type LinkTicketPayload = { kind: 'oidc_link'; sub: string; jti: string; exp?: number }

type LinkResult = { userId: string } | { error: 'oidc_identity_taken' | 'oidc_failed' }

async function linkIdentity(app: FastifyInstance, userId: string, identity: OidcIdentity): Promise<LinkResult> {
  const user = await app.prisma.user.findUnique({ where: { id: userId }, select: { id: true } })
  if (!user) return { error: 'oidc_failed' }
  const linked = await app.prisma.userIdentity.findUnique({
    where: { issuer_subject: { issuer: identity.issuer, subject: identity.subject } },
    select: { userId: true },
  })
  // Déjà reliée à ce compte : rien à faire. Reliée à un autre : jamais déplacée d'un compte à l'autre
  if (linked) return linked.userId === userId ? { userId } : { error: 'oidc_identity_taken' }
  await app.prisma.userIdentity.create({ data: { userId, issuer: identity.issuer, subject: identity.subject } })
  return { userId }
}

const exchangeSchema = z.object({
  code: z.string().min(1).max(4096),
})

type AccountResult = { userId: string } | { claimUserId: string } | { error: 'registration_closed' | 'oidc_email_missing' | 'oidc_email_unverified' | 'oidc_email_taken' }

async function resolveAccount(app: FastifyInstance, identity: OidcIdentity, provisionalUserId?: string): Promise<AccountResult> {
  const found = await findAccount(app, identity)
  if (found && provisionalUserId && 'userId' in found) {
    await adoptProvisionalAccount(app.prisma, provisionalUserId, found.userId)
  }
  if (found) return found

  if (provisionalUserId) {
    const provisional = await app.prisma.user.findUnique({ where: { id: provisionalUserId }, select: { email: true, firstName: true } })
    if (!provisional || provisional.email !== null) return { error: 'oidc_email_taken' }
    await app.prisma.user.update({
      where: { id: provisionalUserId },
      data: {
        email: identity.email as string,
        firstName: provisional.firstName ?? identity.firstName,
        identities: { create: { issuer: identity.issuer, subject: identity.subject } },
      },
    })
    return { userId: provisionalUserId }
  }

  const created = await createAccountIfAllowed(app.prisma, (tx) => tx.user.create({
    data: {
      email: identity.email as string,
      firstName: identity.firstName,
      passwordHash: null,
      identities: { create: { issuer: identity.issuer, subject: identity.subject } },
    },
    select: { id: true },
  }), { invited: identity.emailVerified && await hasPendingInvitationForEmail(app.prisma, identity.email as string) })
  return created ? { userId: created.id } : { error: 'registration_closed' }
}

async function findAccount(app: FastifyInstance, identity: OidcIdentity): Promise<AccountResult | null> {
  const linked = await app.prisma.userIdentity.findUnique({
    where: { issuer_subject: { issuer: identity.issuer, subject: identity.subject } },
    select: { userId: true },
  })
  if (linked) return { userId: linked.userId }

  if (!identity.email) return { error: 'oidc_email_missing' }
  if (env.OIDC_REQUIRE_VERIFIED_EMAIL && !identity.emailVerified) return { error: 'oidc_email_unverified' }

  const existing = await app.prisma.user.findUnique({
    where: { email: identity.email },
    select: { id: true, passwordHash: true, identities: { select: { id: true }, take: 1 } },
  })
  if (existing) {
    if (!identity.emailVerified) return { error: 'oidc_email_unverified' }
    if (existing.identities?.length) return { error: 'oidc_email_taken' }
    // L'inscription par mot de passe ne vérifie pas l'adresse : le compte a pu être créé par un tiers, la personne confirme
    if (existing.passwordHash) return { claimUserId: existing.id }

    await app.prisma.userIdentity.create({
      data: { userId: existing.id, issuer: identity.issuer, subject: identity.subject },
    })
    return { userId: existing.id }
  }

  return null
}

function redirectToApp(reply: FastifyReply, returnTo: string, fragment: string) {
  reply.clearCookie(PENDING_COOKIE, { path: '/' })
  return reply.redirect(`${appBaseUrl()}${returnTo}#${fragment}`, 302)
}

export const oidcRoutes: FastifyPluginAsync = async (app) => {
  if (!isOidcEnabled()) return

  const secureCookie = new URL(env.OIDC_REDIRECT_URI).protocol === 'https:'

  app.get(
    '/start',
    { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } },
    async (request, reply) => {
      const query = (request.query as Record<string, unknown> | undefined) ?? {}
      // Ticket de rattachement : vérifié et consommé ici, le compte voyage dans le cookie signé
      let linkUserId: string | undefined
      if (query.link !== undefined) {
        const signed = request.cookies[LINK_COOKIE] ? request.unsignCookie(request.cookies[LINK_COOKIE]) : null
        reply.clearCookie(LINK_COOKIE, { path: '/' })
        let ticket: LinkTicketPayload | null = null
        try { ticket = signed?.valid && signed.value ? app.jwt.verify<LinkTicketPayload>(signed.value) : null } catch { ticket = null }
        if (!ticket || ticket.kind !== 'oidc_link' || typeof ticket.exp !== 'number' || !consumeOnce(ticket.jti, ticket.exp)) {
          return redirectToApp(reply, '/', 'oidc_error=oidc_link_expired')
        }
        linkUserId = ticket.sub
      }
      const returnTo = linkUserId ? '/' : safeReturnTo(query.returnTo)
      let start: Awaited<ReturnType<typeof startAuthorization>>
      try {
        start = await startAuthorization(returnTo)
      } catch (error) {
        request.log.error({ err: error }, 'OIDC discovery failed')
        return redirectToApp(reply, returnTo, 'oidc_error=oidc_unavailable')
      }

      reply.setCookie(PENDING_COOKIE, JSON.stringify(linkUserId ? { ...start.pending, linkUserId } : start.pending), {
        path: '/',
        httpOnly: true,
        sameSite: 'lax', // envoyé au retour du fournisseur, qui est une navigation de premier niveau
        secure: secureCookie,
        signed: true,
        maxAge: PENDING_MAX_AGE_S,
      })
      return reply.redirect(start.url.href, 302)
    },
  )

  app.get(
    '/callback',
    { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } },
    async (request, reply) => {
      const raw = request.cookies[PENDING_COOKIE]
      const unsigned = raw ? request.unsignCookie(raw) : null
      let pending: OidcPending | null = null
      if (unsigned?.valid && unsigned.value) {
        try {
          const parsed = pendingSchema.safeParse(JSON.parse(unsigned.value))
          pending = parsed.success ? parsed.data : null
        } catch {
          pending = null
        }
      }
      if (!pending) {
        return redirectToApp(reply, '/', 'oidc_error=oidc_failed')
      }

      const returnTo = safeReturnTo(pending.returnTo)
      const query = request.url.includes('?') ? request.url.slice(request.url.indexOf('?')) : ''

      let identity: OidcIdentity
      try {
        identity = await finishAuthorization(query, pending)
      } catch (error) {
        request.log.warn({ err: error }, 'OIDC callback rejected')
        return redirectToApp(reply, returnTo, `oidc_error=${await callbackErrorCode(error)}`)
      }

      const linkUserId = pending.linkUserId
      const provisional = linkUserId
        ? (await app.prisma.user.findUnique({ where: { id: linkUserId }, select: { email: true } }))?.email === null
        : false
      const settle = () => !linkUserId
        ? resolveAccount(app, identity)
        : provisional ? resolveAccount(app, identity, linkUserId) : linkIdentity(app, linkUserId, identity)

      let result: AccountResult | LinkResult
      try {
        result = await settle()
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
          result = await settle()
        } else {
          throw error
        }
      }
      if ('error' in result) {
        return redirectToApp(reply, returnTo, `oidc_error=${result.error}`)
      }
      if ('claimUserId' in result) {
        const claim = app.jwt.sign(
          {
            kind: 'oidc_claim',
            sub: result.claimUserId,
            jti: randomUUID(),
            issuer: identity.issuer,
            subject: identity.subject,
            email: identity.email as string,
            ...(provisional && linkUserId ? { adopt: linkUserId } : {}),
          },
          { expiresIn: `${CLAIM_TTL_S}s` },
        )
        return redirectToApp(reply, returnTo, `oidc_claim=${encodeURIComponent(claim)}`)
      }
      if (identity.email && identity.emailVerified) {
        await claimInvitationsForVerifiedEmail(app.prisma, result.userId, identity.email)
      }

      if (provisional) clearProvisionalCookie(request, reply)

      const handoff = app.jwt.sign(
        { kind: 'oidc_handoff', sub: result.userId, jti: randomUUID() },
        { expiresIn: `${HANDOFF_TTL_S}s` },
      )
      return redirectToApp(reply, returnTo, `oidc=${encodeURIComponent(handoff)}`)
    },
  )

  // Le ticket reste dans le navigateur qui l'a demandé : un lien /start?link envoyé à quelqu'un d'autre ne relie rien
  app.post(
    '/link',
    { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } },
    async (request, reply) => {
      if (!request.actor || request.actor.kind !== 'user') {
        return reply.code(401).send({ error: 'authentication_required' })
      }
      const account = await app.prisma.user.findUnique({ where: { id: request.actor.userId }, select: { email: true } })
      if (account?.email) {
        const { iat } = await request.jwtVerify<{ iat?: number }>()
        if (typeof iat !== 'number' || Date.now() - iat * 1000 > RECENT_SIGN_IN_MS) {
          return reply.code(403).send({ error: 'recent_sign_in_required' })
        }
      }
      const ticket = app.jwt.sign(
        { kind: 'oidc_link', sub: request.actor.userId, jti: randomUUID() },
        { expiresIn: `${LINK_TICKET_TTL_S}s` },
      )
      reply.setCookie(LINK_COOKIE, ticket, {
        path: '/',
        httpOnly: true,
        sameSite: 'lax',
        secure: secureCookie,
        signed: true,
        maxAge: LINK_TICKET_TTL_S,
      })
      return reply.send({ ok: true })
    },
  )

  app.post(
    '/exchange',
    { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } },
    async (request, reply) => {
      const parsed = exchangeSchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.code(400).send({ error: 'invalid_payload' })
      }

      let payload: HandoffPayload
      try {
        payload = app.jwt.verify<HandoffPayload>(parsed.data.code)
      } catch {
        return reply.code(401).send({ error: 'invalid_handoff' })
      }
      if (payload.kind !== 'oidc_handoff' || typeof payload.exp !== 'number' || !consumeOnce(payload.jti, payload.exp)) {
        return reply.code(401).send({ error: 'invalid_handoff' })
      }

      const user = await app.prisma.user.findUnique({
        where: { id: payload.sub },
        select: { ...SESSION_FIELDS, passwordHash: true },
      })
      if (!user) {
        return reply.code(401).send({ error: 'invalid_handoff' })
      }

      return reply.send({
        token: signUserSession(app, user),
        user: { id: user.id, email: user.email, firstName: user.firstName, hasPassword: confirmsWithPassword(user.passwordHash) },
      })
    },
  )

  app.post(
    '/claim/preview',
    { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } },
    async (request, reply) => {
      const claim = readClaim(app, request.body)
      if (!claim) return reply.code(401).send({ error: 'invalid_handoff' })
      const user = await app.prisma.user.findUnique({ where: { id: claim.sub }, select: { email: true, lastOpenedTreeId: true } })
      if (!user || user.email !== claim.email) return reply.code(401).send({ error: 'invalid_handoff' })
      return reply.send({ email: user.email, tree: await claimedTree(app, claim.sub, user.lastOpenedTreeId) })
    },
  )

  app.post(
    '/claim',
    { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } },
    async (request, reply) => {
      const claim = readClaim(app, request.body)
      if (!claim || !consumeOnce(claim.jti, claim.exp)) return reply.code(401).send({ error: 'invalid_handoff' })

      let result: { error: 'invalid_handoff' | 'oidc_email_taken' | 'oidc_identity_taken' } | { id: string; email: string | null; firstName: string | null; sessionVersion: number }
      try {
        result = await app.prisma.$transaction(async (tx) => {
          const current = await tx.user.findUnique({ where: { id: claim.sub }, select: { email: true, identities: { select: { id: true }, take: 1 } } })
          if (!current || current.email !== claim.email) return { error: 'invalid_handoff' as const }
          if (current.identities.length) return { error: 'oidc_email_taken' as const }
          await tx.userIdentity.create({ data: { userId: claim.sub, issuer: claim.issuer, subject: claim.subject } })
          return tx.user.update({ where: { id: claim.sub }, data: { passwordHash: null, ...END_ALL_SESSIONS }, select: SESSION_FIELDS })
        })
      } catch (error) {
        if (!(error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002')) throw error
        result = { error: 'oidc_identity_taken' }
      }
      if ('error' in result) return reply.code(result.error === 'invalid_handoff' ? 401 : 409).send({ error: result.error })

      if (claim.adopt) {
        await adoptProvisionalAccount(app.prisma, claim.adopt, result.id)
        clearProvisionalCookie(request, reply)
      }
      await claimInvitationsForVerifiedEmail(app.prisma, result.id, claim.email)

      return reply.send({
        token: signUserSession(app, result),
        user: { id: result.id, email: result.email, firstName: result.firstName, hasPassword: false, oidcLinked: true, provisional: false },
      })
    },
  )

  app.post(
    '/claim/decline',
    { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } },
    async (request, reply) => {
      const claim = readClaim(app, request.body)
      if (claim) consumeOnce(claim.jti, claim.exp)
      return reply.send({ ok: true })
    },
  )
}
