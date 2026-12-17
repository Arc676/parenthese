import { Readable } from 'node:stream'

import type { FastifyPluginAsync } from 'fastify'
import { z } from 'zod'

import { collectTreeFiles, safeFileName } from '../lib/tree-export.js'
import { zipSize, zipStream } from '../lib/zip-stream.js'
import type { ExportJwtPayload } from '../types/auth.js'
import { gedcomContent } from './gedcom.js'
import { getStorageRoot, requireAdminMembership } from './media.js'

const paramsSchema = z.object({ id: z.string().min(1) })
const querySchema = z.object({ token: z.string().min(1) })

const TICKET_TTL = '60s'
const EXPORT_RATE_LIMIT = { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }

export const exportRoutes: FastifyPluginAsync = async (app) => {
  // Le navigateur télécharge le zip lui-même, sans le garder en mémoire : il ne peut pas envoyer d'en-tête,
  // l'adresse porte donc un jeton d'une minute qui n'ouvre que cet export
  app.post('/trees/:id/export/zip', EXPORT_RATE_LIMIT, async (request, reply) => {
    const params = paramsSchema.safeParse(request.params)
    if (!params.success) return reply.code(400).send({ error: 'invalid_tree_id' })
    const actor = request.actor
    if (!actor) return reply.code(401).send({ error: 'authentication_required' })
    const treeId = params.data.id
    if (actor.kind !== 'user' || !(await requireAdminMembership(app, actor.userId, treeId))) {
      return reply.code(403).send({ error: 'forbidden' })
    }
    const payload: ExportJwtPayload = { kind: 'export', sub: `export:${treeId}`, treeId, userId: actor.userId }
    return reply.send({ token: app.jwt.sign(payload, { expiresIn: TICKET_TTL }) })
  })

  app.get('/trees/:id/export/zip', EXPORT_RATE_LIMIT, async (request, reply) => {
    const params = paramsSchema.safeParse(request.params)
    const query = querySchema.safeParse(request.query)
    if (!params.success || !query.success) return reply.code(400).send({ error: 'invalid_params' })
    const treeId = params.data.id

    let payload: Partial<ExportJwtPayload>
    try {
      payload = app.jwt.verify<ExportJwtPayload>(query.data.token)
    } catch {
      return reply.code(401).send({ error: 'authentication_required' })
    }
    if (payload.kind !== 'export' || payload.treeId !== treeId || !payload.userId || !(await requireAdminMembership(app, payload.userId, treeId))) {
      return reply.code(403).send({ error: 'forbidden' })
    }

    const tree = await app.prisma.tree.findUniqueOrThrow({ where: { id: treeId }, select: { name: true } })
    const { entries, cited } = await collectTreeFiles(app.prisma, treeId, getStorageRoot())
    const gedcom = Buffer.from(await gedcomContent(app.prisma, treeId, cited), 'utf8')
    const name = safeFileName(tree.name, 'arbre')
    const files = [{ name: `${name}.ged`, size: gedcom.length, read: async () => gedcom }, ...entries]

    reply.header('Content-Type', 'application/zip')
    reply.header('Content-Length', String(zipSize(files)))
    reply.header('Content-Disposition', `attachment; filename="${name.replace(/[^A-Za-z0-9_-]/g, '_')}.zip"; filename*=UTF-8''${encodeURIComponent(name).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)}.zip`)
    reply.header('Cache-Control', 'private, no-store')
    // nginx garderait jusqu'à 1 Go du zip sur le disque du serveur
    reply.header('X-Accel-Buffering', 'no')
    return reply.send(Readable.from(zipStream(files), { objectMode: false }))
  })
}
