import { t } from '../../i18n/index.js'
import { getPersonById, getPersonMedias } from '../../data/mockData'
import { cropShape, cropViewport, isLandscapeRect, resolveFrameKind } from '../../utils/portraitCrop.js'
import { MapPin as mapPinIcon, Route as routeIcon, UserRound as userRoundIcon } from '@lucide/icons'
import { silhouetteUrl, tintedSilhouette } from '../../utils/silhouettes.js'
import {
  PERSON_R, UNKNOWN_R, UNION_W, UNION_H, COMPACT_R, COMPACT_SCALE,
  MAX_ORBIT_MEDIAS, ORBIT_MEDIA_SIZE,
  COLORS, NO_PHOTO_ICON_SCALE, NODE_LABEL_Y, NODE_LABEL_LINE,
  LOD_SHADOW_MIN_SCALE, LOD_DETAIL_MIN_SCALE, LOD_LABEL_FADE_IN, LOD_LABEL_FADE_OUT, CULL_MARGIN,
} from './constants'
import { getEntranceProgress, drawPartialBezier } from './utils'
import { fitNickname, wrapSurname } from '../../utils/nickname.js'
import { firstNameLabel, isFirstNameUnknown, shortNameLabel, treeSurname } from '../../utils/personName.js'
import { blurhashCanvas } from '../../utils/blurhash.js'
import { birthdayToday, localDayKey } from '../../utils/birthday.js'
import { lifeSpanLabel } from '../../utils/dateInput.js'
import { token, withAlpha } from './colors.js'

const NICKNAME_MAX_W = 150
const SURNAME_MAX_W = 136
const COMPACT_SURNAME_MAX_W = 84

export function nodeRadius(node) {
  if (node?._type === 'unknown' || node?._data?.slot) return UNKNOWN_R
  if (node?._compact) return COMPACT_R
  return PERSON_R
}

function rectInView(view, minX, minY, maxX, maxY) {
  if (!view) return true
  return maxX >= view.x0 - CULL_MARGIN && minX <= view.x1 + CULL_MARGIN &&
    maxY >= view.y0 - CULL_MARGIN && minY <= view.y1 + CULL_MARGIN
}

function pointInView(view, cx, cy) {
  return rectInView(view, cx, cy, cx, cy)
}

export function drawBackground(ctx, canvas) {
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  const baseGradient = ctx.createLinearGradient(0, 0, 0, canvas.height)
  baseGradient.addColorStop(0, token('bg'))
  baseGradient.addColorStop(0.6, token('bg'))
  baseGradient.addColorStop(1, token('bg'))
  ctx.fillStyle = baseGradient
  ctx.fillRect(0, 0, canvas.width, canvas.height)

  const glowGradient = ctx.createRadialGradient(
    canvas.width * 0.14, canvas.height * 0.08, 50,
    canvas.width * 0.14, canvas.height * 0.08, canvas.width * 0.65
  )
  glowGradient.addColorStop(0, withAlpha('bg', 0.2))
  glowGradient.addColorStop(1, withAlpha('bg', 0))
  ctx.fillStyle = glowGradient
  ctx.fillRect(0, 0, canvas.width, canvas.height)
}

function computeCouplePoints(p1Pos, p2Pos, unionPos, p1R, p2R, nodeRandomData, straight = false) {
  const p1Key = p1Pos._key
  const p2Key = p2Pos._key
  const rd1 = nodeRandomData.get(p1Key)
  const rd2 = nodeRandomData.get(p2Key)

  const isP1Left = p1Pos.cx < p2Pos.cx
  const leftPos = isP1Left ? p1Pos : p2Pos
  const rightPos = isP1Left ? p2Pos : p1Pos
  const leftR = isP1Left ? p1R : p2R
  const rightR = isP1Left ? p2R : p1R
  const rdLeft = isP1Left ? rd1 : rd2
  const rdRight = isP1Left ? rd2 : rd1

  const aL = straight ? 0 : (rdLeft?.anchorAngleOffset || 0)
  const sLx = leftPos.cx + Math.cos(aL) * leftR
  const sLy = leftPos.cy + Math.sin(aL) * leftR

  const aR = Math.PI + (straight ? 0 : (rdRight?.anchorAngleOffset || 0))
  const sRx = rightPos.cx + Math.cos(aR) * rightR
  const sRy = rightPos.cy + Math.sin(aR) * rightR

  const jx = unionPos.cx
  const jy = unionPos.cy

  return { sLx, sLy, sRx, sRy, jx, jy }
}

export const FIL = { color: token('tree-thread'), width: 1.1, dot: token('tree-knot'), dotR: 2.6 }
const GHOST = { color: token('a500'), dash: [5, 4], wash: withAlpha('bg', 0.55), annotationAlpha: 0.45 }
const GHOST_LABELS = { draft: () => t('Brouillon'), sent: () => t('En attente'), pending: () => t('Proposé') }
const BUS_DY = 100
const SIB_R = 24
const SIB_STRAIGHT_DX = SIB_R * 2

const RAIL_STEP = 6
function busY(lift, sy) {
  return sy + BUS_DY - RAIL_STEP * (lift || 0)
}

function traceSibItem(ctx, sx, sy, by, rr, ex, ey) {
  const dx = ex - sx
  ctx.moveTo(sx, sy)
  if (Math.abs(dx) < SIB_STRAIGHT_DX) {
    const h = ey - by
    ctx.lineTo(sx, by)
    ctx.bezierCurveTo(sx, by + h * 0.55, ex, ey - h * 0.45, ex, ey)
    return by - sy + Math.hypot(dx, h) * 1.05
  }
  const dir = Math.sign(dx)
  const k = Math.min(rr, Math.abs(dx) / 2)
  ctx.lineTo(sx, by - k)
  ctx.arcTo(sx, by, sx + dir * k, by, k)
  ctx.lineTo(ex - dir * k, by)
  ctx.arcTo(ex, by, ex, ey, k)
  ctx.lineTo(ex, ey)
  return by - sy + Math.abs(dx) + ey - by - k * 0.86
}

export function traceSibship(ctx, sourceId, sourcePos, items, lift = 0) {
  const sx = sourcePos.cx, sy = sourcePos.cy
  const by = busY(lift, sy)
  const rr = Math.min(SIB_R, by - sy - 2)
  ctx.beginPath()
  for (const { cx: ex, cy: ey } of items) traceSibItem(ctx, sx, sy, by, rr, ex, ey)
  ctx.stroke()
}

function setRevealDash(ctx, length, p, reverse) {
  const gap = length * 2
  ctx.setLineDash([length * p, gap])
  ctx.lineDashOffset = reverse ? length * p + gap - length * (1 - p) : 0
}

function strokeRevealed(ctx, trace, thread, reveal) {
  const baseAlpha = ctx.globalAlpha
  if (thread.old && reveal.faint > 0) {
    ctx.globalAlpha = baseAlpha * reveal.faint
    ctx.strokeStyle = FIL.color
    ctx.beginPath()
    trace()
    ctx.stroke()
  }
  if (thread.p > 0) {
    ctx.globalAlpha = baseAlpha
    ctx.strokeStyle = reveal.colorAt(thread.heat)
    ctx.lineWidth = FIL.width * (1 + 0.45 * thread.heat)
    ctx.beginPath()
    const length = trace()
    if (thread.p < 1) setRevealDash(ctx, length, thread.p, thread.reverse)
    ctx.stroke()
    ctx.setLineDash([])
    ctx.lineDashOffset = 0
    ctx.lineWidth = FIL.width
  }
  ctx.globalAlpha = baseAlpha
}

function revealSibship(ctx, sourceId, sourcePos, items, lift, reveal) {
  const sx = sourcePos.cx, sy = sourcePos.cy
  const by = busY(lift, sy)
  const rr = Math.min(SIB_R, by - sy - 2)
  for (const { cx: ex, cy: ey, id } of items) {
    strokeRevealed(ctx, () => traceSibItem(ctx, sx, sy, by, rr, ex, ey), reveal.thread(sourceId, id), reveal)
  }
}

const JUMP = { rise: 20, step: 12, r: 10 }
function traceJump(ctx, hubPos, hubR, jx, jy, level) {
  const dir = Math.sign(jx - hubPos.cx) || 1
  const off = Math.max(3, hubR * 0.7 - (level - 1) * 7)
  const x0 = hubPos.cx + dir * off
  const y0 = hubPos.cy - Math.sqrt(Math.max(0, hubR * hubR - off * off))
  const top = hubPos.cy - hubR - JUMP.rise - (level - 1) * JUMP.step
  const k = Math.min(JUMP.r, Math.abs(jx - x0) / 2)
  ctx.beginPath()
  ctx.moveTo(x0, y0)
  ctx.lineTo(x0, top + k)
  ctx.arcTo(x0, top, x0 + dir * k, top, k)
  ctx.lineTo(jx - dir * k, top)
  ctx.arcTo(jx, top, jx, top + k, k)
  ctx.lineTo(jx, jy)
  ctx.stroke()
}

function strokeCouple(ctx, meta, points, p1Pos, p2Pos, p1R, p2R, progress) {
  const { sLx, sLy, sRx, sRy, jx, jy } = points
  const hubIsLeft = meta._jump > 0 && meta._hub
    ? (meta._hub === meta.p1Key) === (p1Pos.cx < p2Pos.cx)
    : null
  const hubPos = meta._hub === meta.p1Key ? p1Pos : p2Pos
  const hubR = meta._hub === meta.p1Key ? p1R : p2R
  if (hubIsLeft === true) traceJump(ctx, hubPos, hubR, jx, jy, meta._jump)
  else drawPartialBezier(ctx, sLx, sLy, sLx + (jx - sLx) * 0.55, sLy, jx - (jx - sLx) * 0.1, jy, jx, jy, progress)
  if (hubIsLeft === false) traceJump(ctx, hubPos, hubR, jx, jy, meta._jump)
  else drawPartialBezier(ctx, sRx, sRy, sRx + (jx - sRx) * 0.55, sRy, jx - (jx - sRx) * 0.1, jy, jx, jy, progress)
}

export function drawCoupleLinks(ctx, coupleBarMeta, posMap, nodeMap, nodeRandomData, entrance, entranceActive, elapsed, view = null, { alpha = 1, reveal = null } = {}) {
  coupleBarMeta.forEach((meta) => {
    const { elkId, p1Key, p2Key, virtual, ghost, slot } = meta
    const p1Pos = posMap.get(p1Key)
    const p2Pos = posMap.get(p2Key)
    const unionPos = posMap.get(elkId)
    if (!p1Pos || !p2Pos || !unionPos) return
    if (!rectInView(view, Math.min(p1Pos.cx, p2Pos.cx), Math.min(p1Pos.cy, p2Pos.cy), Math.max(p1Pos.cx, p2Pos.cx), Math.max(p1Pos.cy, p2Pos.cy))) return

    const p1Node = nodeMap.get(p1Key)
    const p2Node = nodeMap.get(p2Key)
    const p1R = nodeRadius(p1Node)
    const p2R = nodeRadius(p2Node)

    let coupleProgress = 1
    if (entranceActive) {
      const cs = entrance.coupleSchedule.get(elkId)
      if (cs) {
        coupleProgress = getEntranceProgress(elapsed, cs.startMs, cs.duration)
        if (coupleProgress === 0) return
      }
    }

    const p1PosKeyed = { ...p1Pos, _key: p1Key }
    const p2PosKeyed = { ...p2Pos, _key: p2Key }
    const { sLx, sLy, sRx, sRy, jx, jy } = computeCouplePoints(
      p1PosKeyed, p2PosKeyed, unionPos, p1R, p2R, nodeRandomData, nodeMap.get(elkId)?._compact
    )

    ctx.strokeStyle = ghost && !slot ? GHOST.color : virtual || slot ? COLORS.linkUnknown : FIL.color
    ctx.lineWidth = FIL.width
    ctx.setLineDash(ghost && !slot ? GHOST.dash : virtual || slot ? [4, 4] : [])
    ctx.lineCap = 'round'
    ctx.globalAlpha = coupleProgress * alpha

    if (reveal && !ghost && !virtual && !slot && !meta._jump) {
      const leftKey = p1Pos.cx < p2Pos.cx ? p1Key : p2Key
      const rightKey = leftKey === p1Key ? p2Key : p1Key
      const side = (x, y) => () => {
        ctx.moveTo(x, y)
        ctx.bezierCurveTo(x + (jx - x) * 0.55, y, jx - (jx - x) * 0.1, jy, jx, jy)
        return Math.hypot(jx - x, jy - y) * 1.08
      }
      strokeRevealed(ctx, side(sLx, sLy), reveal.thread(leftKey, elkId), reveal)
      strokeRevealed(ctx, side(sRx, sRy), reveal.thread(rightKey, elkId), reveal)
    } else {
      strokeCouple(ctx, meta, { sLx, sLy, sRx, sRy, jx, jy }, p1Pos, p2Pos, p1R, p2R, coupleProgress)
    }

    ctx.globalAlpha = 1
    ctx.setLineDash([])
  })
}

export const renvoiHitAreas = []
const renvoiPills = []
const RENVOI_FONT = '500 11px "DM Sans", system-ui, sans-serif'
const RENVOI_PARENT_DY = 38
const RENVOI_CHILD_GAP = 13

function drawPillShape(ctx, text, cx, cy, alpha) {
  ctx.save()
  ctx.font = RENVOI_FONT
  const w = measureTextCached(ctx, text, 'renvoi').width + 20
  const h = 20
  ctx.globalAlpha = alpha
  ctx.setLineDash([])
  ctx.fillStyle = token('a50')
  ctx.strokeStyle = token('a300')
  ctx.lineWidth = 0.75
  ctx.beginPath()
  ctx.roundRect(cx - w / 2, cy - h / 2, w, h, h / 2)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = token('a700')
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, cx, cy + 0.5)
  ctx.restore()
  return { w, h }
}

function drawRenvoiPill(ctx, { text, cx, cy, target, alpha }) {
  const { w, h } = drawPillShape(ctx, text, cx, cy, alpha)
  if (alpha > 0.5) renvoiHitAreas.push({ x0: cx - w / 2, y0: cy - h / 2, x1: cx + w / 2, y1: cy + h / 2, ...target })
}

function drawRenvoi(ctx, edge, sourcePos, targetPos, targetNode, childR, view) {
  const scale = view?.scale ?? 1
  const labelAlpha = Math.min(1, Math.max(0, (scale - LOD_LABEL_FADE_OUT) / (LOD_LABEL_FADE_IN - LOD_LABEL_FADE_OUT)))
  const baseAlpha = ctx.globalAlpha

  const childPillY = targetPos.cy - childR - RENVOI_CHILD_GAP
  const parentPillY = sourcePos.cy + RENVOI_PARENT_DY + (edge._renvoiIndex || 0) * 24

  if (labelAlpha <= 0) return
  const firstName = targetNode?._data?.firstName || ''
  const alpha = baseAlpha * labelAlpha
  renvoiPills.push(
    { text: t('Voir les parents'), cx: targetPos.cx, cy: childPillY, target: { targetX: sourcePos.cx, targetY: sourcePos.cy }, alpha },
    { text: firstName ? t('Voir {firstName}', { firstName }) : t('Voir l’enfant'), cx: sourcePos.cx, cy: parentPillY, target: { targetX: targetPos.cx, targetY: targetPos.cy }, alpha },
  )
}

export function drawRenvoiPills(ctx) {
  renvoiPills.forEach(p => drawRenvoiPill(ctx, p))
  renvoiPills.length = 0
}

const TRAVERSE_GREY = token('line-strong')
const TRAVERSE_MARGIN = 24
const TRAVERSE_RAMP = 260
const TRAVERSE_RAMP_PX = 140
const RAMP_STEPS = 10

const rgbaCache = new Map()
function parseColor(style) {
  if (!rgbaCache.has(style)) {
    const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
    c.fillStyle = style
    c.fillRect(0, 0, 1, 1)
    rgbaCache.set(style, [...c.getImageData(0, 0, 1, 1).data])
  }
  return rgbaCache.get(style)
}

function fadeStroke(ctx, zones, lo, hi, ramp) {
  const from = parseColor(ctx.strokeStyle)
  const to = parseColor(TRAVERSE_GREY)
  const alpha = from[3] / 255
  const mix = (k) => `rgba(${[0, 1, 2].map(i => Math.round(from[i] + (to[i] - from[i]) * k)).join(', ')}, ${alpha})`
  const ease = (t) => t * t * (3 - 2 * t)
  const out = ramp * 0.7
  const merged = []
  for (const [l, r] of zones) {
    const last = merged[merged.length - 1]
    if (last && l - out <= last[1] + out) last[1] = Math.max(last[1], r)
    else merged.push([l, r])
  }
  const span = hi - lo
  const at = (x) => Math.min(1, Math.max(0, (x - lo) / span))
  const grad = ctx.createLinearGradient(lo, 0, hi, 0)
  grad.addColorStop(0, mix(0))
  for (const [l, r] of merged) {
    const inside = Math.min(ramp * 0.3, (r - l) / 2)
    for (let i = 0; i <= RAMP_STEPS; i++) {
      const t = i / RAMP_STEPS
      grad.addColorStop(at(l - out + (out + inside) * t), mix(ease(t)))
    }
    for (let i = 0; i <= RAMP_STEPS; i++) {
      const t = i / RAMP_STEPS
      grad.addColorStop(at(r - inside + (out + inside) * t), mix(ease(1 - t)))
    }
  }
  grad.addColorStop(1, mix(0))
  ctx.strokeStyle = grad
}

export function traversingSibships(layoutData, couples) {
  const byId = new Map(layoutData.children.map(n => [n.id, n]))
  const cx = (n) => n.x + n.width / 2
  const spouses = new Map()
  const parents = new Map()
  for (const { elkId, p1Key, p2Key } of couples || []) {
    if (!spouses.has(p1Key)) spouses.set(p1Key, new Set())
    if (!spouses.has(p2Key)) spouses.set(p2Key, new Set())
    spouses.get(p1Key).add(p2Key)
    spouses.get(p2Key).add(p1Key)
    parents.set(elkId, [p1Key, p2Key])
  }
  const rows = new Map()
  for (const n of layoutData.children) {
    if (n._type !== 'person' && n._type !== 'unknown') continue
    if (!rows.has(n._generation)) rows.set(n._generation, [])
    rows.get(n._generation).push(n)
  }
  const fams = new Map()
  for (const e of layoutData.edges || []) {
    if (e._renvoi || e._slot || e._ghost) continue
    const u = e.sources[0]
    if (!fams.has(u)) fams.set(u, [])
    fams.get(u).push(e.targets[0])
  }
  const parentOf = new Map()
  for (const [u, kids] of fams) for (const k of kids) parentOf.set(k, u)
  const out = new Map()
  for (const [u, kids] of fams) {
    const un = byId.get(u)
    const ks = kids.map(k => byId.get(k)).filter(Boolean)
    if (!un || !ks.length) continue
    const xs = [cx(un), ...ks.map(cx)]
    const lo = Math.min(...xs), hi = Math.max(...xs)
    const allowed = new Set(kids)
    for (const k of kids) for (const sp of (spouses.get(k) || [])) allowed.add(sp)
    const row = rows.get(ks[0]._generation) || []
    if (!row.some(n => !allowed.has(n.id) && parentOf.has(n.id) && parentOf.get(n.id) !== u && cx(n) > lo && cx(n) < hi)) continue
    const own = parents.get(u) || (u.startsWith('vu-') ? [`p-${u.slice(3)}`] : [])
    const zones = []
    for (const n of row.filter(n => !allowed.has(n.id) && cx(n) > lo && cx(n) < hi).sort((a, b) => a.x - b.x)) {
      const l = n.x - TRAVERSE_MARGIN, r = n.x + n.width + TRAVERSE_MARGIN
      const last = zones[zones.length - 1]
      if (last && l <= last[1] + TRAVERSE_RAMP) last[1] = Math.max(last[1], r)
      else zones.push([l, r])
    }
    out.set(u, { kids, members: new Set([...own, ...kids]), zones })
  }
  return out
}

export function hitSibship(x, y, traversing, nodeMap, tol) {
  const centre = (n) => ({ cx: n.x + n.width / 2, cy: n.y + n.height / 2 })
  for (const [u, f] of traversing) {
    const un = nodeMap.get(u)
    if (!un) continue
    const s = centre(un)
    const by = busY(un._railLift, s.cy)
    const pts = f.kids.map(k => nodeMap.get(k)).filter(Boolean).map(n => ({ cx: centre(n).cx, cy: centre(n).cy - nodeRadius(n) }))
    if (!pts.length) continue
    const lo = Math.min(s.cx, ...pts.map(p => p.cx)), hi = Math.max(s.cx, ...pts.map(p => p.cx))
    if (Math.abs(y - by) < tol && x > lo - tol && x < hi + tol) return u
    if (Math.abs(x - s.cx) < tol && y > s.cy && y < by) return u
    if (pts.some(p => Math.abs(x - p.cx) < tol && y > by && y < p.cy)) return u
  }
  return null
}

export function drawFiliations(ctx, edges, posMap, nodeMap, nodeRandomData, entrance, entranceActive, elapsed, view = null, { alpha = 1, reveal = null, faded = null, strong = false, keepRenvois = false } = {}) {
  if (!keepRenvois) {
    renvoiHitAreas.length = 0
    renvoiPills.length = 0
  }
  if (!edges) return
  const sibships = new Map()

  edges.forEach(edge => {
    const sourceId = edge.sources[0]
    const targetId = edge.targets[0]
    const sourcePos = posMap.get(sourceId)
    const targetPos = posMap.get(targetId)
    if (!sourcePos || !targetPos) return
    if (!rectInView(view, Math.min(sourcePos.cx, targetPos.cx), Math.min(sourcePos.cy, targetPos.cy), Math.max(sourcePos.cx, targetPos.cx), Math.max(sourcePos.cy, targetPos.cy))) return

    let edgeProgress = 1
    if (entranceActive) {
      const es = entrance.edgeSchedule.get(edge.id)
      if (es) {
        edgeProgress = getEntranceProgress(elapsed, es.startMs, es.duration)
        if (edgeProgress === 0) return
      }
    }

    const targetNode = nodeMap.get(targetId)
    const pType = edge._parentageType || 'biologique'
    const childR = nodeRadius(targetNode)
    if (edge._renvoi) {
      ctx.globalAlpha = Math.min(1, edgeProgress * 1.5) * alpha
      drawRenvoi(ctx, edge, sourcePos, targetPos, targetNode, childR, view)
      ctx.globalAlpha = 1
      return
    }
    const slot = Boolean(edge._slot)
    const ghost = !slot && Boolean(edge._ghost || targetNode?._data?.ghost)
    const key = `${sourceId}|${pType}|${slot ? 's' : ghost ? 'g' : ''}`
    if (!sibships.has(key)) sibships.set(key, { sourceId, sourcePos, pType, ghost, slot, items: [], progress: 0 })
    const sib = sibships.get(key)
    sib.items.push({ cx: targetPos.cx, cy: targetPos.cy - childR, id: targetId })
    sib.progress += edgeProgress
  })

  for (const { sourceId, sourcePos, pType, ghost, slot, items, progress } of sibships.values()) {
    if (slot) {
      ctx.setLineDash([3, 3])
      ctx.strokeStyle = COLORS.linkUnknown
    } else if (ghost) {
      ctx.setLineDash(GHOST.dash)
      ctx.strokeStyle = GHOST.color
    } else if (pType === 'inconnu') {
      ctx.setLineDash([3, 3])
      ctx.strokeStyle = COLORS.linkUnknown
    } else {
      ctx.setLineDash([])
      ctx.strokeStyle = FIL.color
    }
    ctx.lineWidth = strong ? Math.max(FIL.width * 2, 2.4 / (view?.scale || 1)) : FIL.width
    if (strong && !slot && !ghost && pType !== 'inconnu') ctx.strokeStyle = withAlpha('a500', 0.9)
    ctx.lineCap = 'round'
    const p = progress / items.length
    ctx.globalAlpha = Math.min(1, p * 1.5) * p * alpha
    const zones = faded?.get(sourceId)?.zones
    if (zones?.length) {
      const xs = [sourcePos.cx, ...items.map(it => it.cx)]
      const ramp = Math.max(TRAVERSE_RAMP, TRAVERSE_RAMP_PX / (view?.scale || 1))
      fadeStroke(ctx, zones, Math.min(...xs) - ramp, Math.max(...xs) + ramp, ramp)
    }
    if (reveal && !slot && !ghost && pType !== 'inconnu') revealSibship(ctx, sourceId, sourcePos, items, nodeMap.get(sourceId)?._railLift, reveal)
    else traceSibship(ctx, sourceId, sourcePos, items, nodeMap.get(sourceId)?._railLift)
    ctx.globalAlpha = 1
    ctx.setLineDash([])
  }
}

export function drawPathHighlight(ctx, {
  pathEdgesRef, pathNodesRef, pathLabelAlpha,
  pathProgressRef, selectedElkId, hoveredNodeId,
  coupleBarMeta, posMap, nodeMap, nodeRandomData, layoutData,
}) {
  if (pathEdgesRef.length === 0 && pathLabelAlpha <= 0.01) return

  const highlightCoupleIds = new Set(
    pathEdgesRef.filter(e => e.type === 'couple').map(e => e.id)
  )
  const highlightFiliationIds = new Set(
    pathEdgesRef.filter(e => e.type === 'filiation').map(e => e.id)
  )

  coupleBarMeta.forEach((meta) => {
    const { elkId, p1Key, p2Key } = meta
    if (!highlightCoupleIds.has(elkId)) return
    const hp = pathProgressRef.get(elkId) || 0
    if (hp < 0.01) return

    const p1Pos = posMap.get(p1Key)
    const p2Pos = posMap.get(p2Key)
    const unionPos = posMap.get(elkId)
    if (!p1Pos || !p2Pos || !unionPos) return

    const p1Node = nodeMap.get(p1Key)
    const p2Node = nodeMap.get(p2Key)
    const p1R = nodeRadius(p1Node)
    const p2R = nodeRadius(p2Node)

    const p1PosKeyed = { ...p1Pos, _key: p1Key }
    const p2PosKeyed = { ...p2Pos, _key: p2Key }
    const { sLx, sLy, sRx, sRy, jx, jy } = computeCouplePoints(
      p1PosKeyed, p2PosKeyed, unionPos, p1R, p2R, nodeRandomData, nodeMap.get(elkId)?._compact
    )

    ctx.strokeStyle = withAlpha('a500', 0.6 + 0.3 * hp)
    ctx.lineWidth = 1.5 + 0.75 * hp
    ctx.setLineDash([])
    ctx.lineCap = 'round'
    ctx.globalAlpha = 1

    strokeCouple(ctx, meta, { sLx, sLy, sRx, sRy, jx, jy }, p1Pos, p2Pos, p1R, p2R, hp)
  })

  if (layoutData.edges) {
    layoutData.edges.forEach(edge => {
      if (!highlightFiliationIds.has(edge.id)) return
      const hp = pathProgressRef.get(edge.id) || 0
      if (hp < 0.01) return

      const sourcePos = posMap.get(edge.sources[0])
      const targetPos = posMap.get(edge.targets[0])
      if (!sourcePos || !targetPos) return

      const targetNode = nodeMap.get(edge.targets[0])
      const childR = nodeRadius(targetNode)
      ctx.strokeStyle = withAlpha('a500', 0.6 + 0.3 * hp)
      ctx.lineWidth = 1.5 + 0.75 * hp
      ctx.setLineDash([])
      ctx.lineCap = 'round'
      ctx.globalAlpha = 1

      ctx.globalAlpha = hp
      traceSibship(ctx, edge.sources[0], sourcePos, [{ cx: targetPos.cx, cy: targetPos.cy - childR }], nodeMap.get(edge.sources[0])?._railLift)
      ctx.globalAlpha = 1
    })
  }

  for (const nodeId of pathNodesRef) {
    if (!nodeId.startsWith('p-')) continue
    if (nodeId === selectedElkId || nodeId === hoveredNodeId) continue
    const hp = pathProgressRef.get(nodeId) || 0
    if (hp < 0.01) continue
    const pos = posMap.get(nodeId)
    if (!pos) continue
    const r = nodeRadius(nodeMap.get(nodeId))
    const pathGlowR = r + 10
    const pathGlow = ctx.createRadialGradient(pos.cx, pos.cy, r * 0.7, pos.cx, pos.cy, pathGlowR)
    pathGlow.addColorStop(0, withAlpha('a500', 0.14 * hp))
    pathGlow.addColorStop(1, withAlpha('a500', 0))
    ctx.fillStyle = pathGlow
    ctx.beginPath()
    ctx.arc(pos.cx, pos.cy, pathGlowR, 0, Math.PI * 2)
    ctx.fill()
  }

  ctx.globalAlpha = 1
  ctx.setLineDash([])
}

const textMetricsCache = new Map()
if (typeof document !== 'undefined' && document.fonts?.ready) {
  document.fonts.ready.then(() => textMetricsCache.clear())
}

function measureTextCached(ctx, text, fontKey) {
  const key = `${fontKey}|${text}`
  let m = textMetricsCache.get(key)
  if (!m) {
    const raw = ctx.measureText(text)
    m = {
      width: raw.width,
      actualBoundingBoxAscent: raw.actualBoundingBoxAscent,
      actualBoundingBoxDescent: raw.actualBoundingBoxDescent,
    }
    textMetricsCache.set(key, m)
  }
  return m
}

function drawPersonNode(ctx, node, pos, nodeProgress, {
  nodeRandomData, imageCache, hoverScales, selectedGlowScales, searchGlowScales,
  mediaHoverState, entrance, entranceActive, elapsed, view = null, liftScales = null, fullNames = false, selfId = null, centreId = null,
  still = false,
}) {
  const { cx, cy } = pos
  const person = getPersonById(node._data.id) || node._data
  const rd = nodeRandomData.get(node.id)
  const img = treeImage(imageCache, person.photoThumb || person.photo)
  const silhouette = img ? null : treeImage(imageCache, silhouetteUrl(person))
  const frameType = resolveFrameType(person, img)
  const frameRot = rd?.frameRotation || 0
  const personMedias = getPersonMedias(person.id)

  const scale = view?.scale ?? 1
  const withDetail = scale >= LOD_DETAIL_MIN_SCALE
  const withShadow = scale >= LOD_SHADOW_MIN_SCALE
  const labelAlpha = Math.min(1, Math.max(0, (scale - LOD_LABEL_FADE_OUT) / (LOD_LABEL_FADE_IN - LOD_LABEL_FADE_OUT)))

  const orbitSlots = rd?.orbitSlots || []
  const orbitCount = withDetail ? Math.min(personMedias.length, MAX_ORBIT_MEDIAS) : 0
  for (let i = 0; i < orbitCount; i++) {
    const media = personMedias[i]
    const slot = orbitSlots[i]
    if (!slot) continue

    const mhKey = `${node.id}:${i}`

    let orbitProgress = 1
    if (entranceActive) {
      const os = entrance.orbitSchedule.get(mhKey)
      if (os) {
        orbitProgress = getEntranceProgress(elapsed, os.startMs, os.duration)
        if (orbitProgress === 0) continue
      }
    }

    const mh = mediaHoverState.get(mhKey) || { scale: 0, dx: 0, dy: 0 }
    const mx = cx + Math.cos(slot.angle) * slot.dist + mh.dx
    const my = cy + Math.sin(slot.angle) * slot.dist + mh.dy
    const ms = ORBIT_MEDIA_SIZE
    const orbitEntranceScale = 0.3 + orbitProgress * 0.7
    const mediaScale = orbitEntranceScale * (1 + mh.scale * 0.18)

    ctx.save()
    ctx.globalAlpha = nodeProgress * orbitProgress
    ctx.translate(mx, my)
    ctx.scale(mediaScale, mediaScale)
    ctx.rotate(slot.rot)

    if (withShadow) {
      ctx.shadowColor = withAlpha('ink', 0.18)
      ctx.shadowBlur = 4
      ctx.shadowOffsetY = 1
    }

    const pad = 2
    ctx.fillStyle = token('surface')
    ctx.beginPath()
    ctx.roundRect(-ms - pad, -ms - pad, (ms + pad) * 2, (ms + pad) * 2 + 4, 2)
    ctx.fill()

    ctx.shadowColor = 'transparent'
    ctx.shadowBlur = 0

    drawMediaContent(ctx, media, ms, imageCache)

    ctx.restore()
  }

  const k = node._compact ? COMPACT_SCALE : 1
  const R = PERSON_R * k
  const hs = hoverScales.get(node.id) || 0
  const lift = liftScales?.get(node.id) || 0
  const entranceScale = 0.92 + nodeProgress * 0.08
  const personScale = entranceScale * (1 + Math.max(hs, lift) * 0.1 + lift * 0.05) * k

  const sg = selectedGlowScales.get(node.id) || 0
  if (sg > 0.001) {
    const selGlowR = R + (24 + sg * 14) * k
    const selAlpha = sg * 0.38 * nodeProgress
    const selGlow = ctx.createRadialGradient(cx, cy, R * 0.3, cx, cy, selGlowR)
    selGlow.addColorStop(0, withAlpha('a500', selAlpha))
    selGlow.addColorStop(0.5, withAlpha('a500', selAlpha * 0.45))
    selGlow.addColorStop(1, withAlpha('a500', 0))
    ctx.fillStyle = selGlow
    ctx.beginPath()
    ctx.arc(cx, cy, selGlowR, 0, Math.PI * 2)
    ctx.fill()
  }

  const srch = (searchGlowScales || new Map()).get(node.id) || 0
  if (srch > 0.001) {
    const searchGlowR = R + (28 + srch * 18) * k
    const searchAlpha = srch * 0.55 * nodeProgress
    const searchGlow = ctx.createRadialGradient(cx, cy, R * 0.25, cx, cy, searchGlowR)
    searchGlow.addColorStop(0, withAlpha('a500', searchAlpha))
    searchGlow.addColorStop(0.5, withAlpha('a500', searchAlpha * 0.55))
    searchGlow.addColorStop(1, withAlpha('a500', 0))
    ctx.fillStyle = searchGlow
    ctx.beginPath()
    ctx.arc(cx, cy, searchGlowR, 0, Math.PI * 2)
    ctx.fill()

  }

  if (withDetail) {
    const glowR = R + (12 + hs * 6) * k
    const glowAlpha = (person.isAlive ? 0.15 + hs * 0.1 : 0.08 + hs * 0.06) * nodeProgress
    const glow = ctx.createRadialGradient(cx, cy, R * 0.6, cx, cy, glowR)
    glow.addColorStop(0, withAlpha('a700', glowAlpha))
    glow.addColorStop(1, withAlpha('a700', 0))
    ctx.fillStyle = glow
    ctx.beginPath()
    ctx.arc(cx, cy, glowR, 0, Math.PI * 2)
    ctx.fill()
  }

  ctx.save()
  ctx.globalAlpha = nodeProgress
  ctx.translate(cx, cy)
  ctx.scale(personScale, personScale)
  ctx.rotate(frameRot)

  if (withShadow) {
    const shadowBlur = 10 + hs * 14 + lift * 16
    const shadowY = 3 + hs * 4 + lift * 9
    const shadowAlpha = 0.15 + hs * 0.1 + lift * 0.06
    ctx.shadowColor = withAlpha('ink', shadowAlpha)
    ctx.shadowBlur = shadowBlur
    ctx.shadowOffsetX = 0
    ctx.shadowOffsetY = shadowY
  }

  drawPortrait(ctx, frameType, person, img, person.toVerify && withDetail, centreId != null && String(person.id) === String(centreId), silhouette)
  const birthday = withDetail ? birthdayToday(person, frameNow) : null
  if (birthday) drawBirthdayHat(ctx, frameTopOf(frameType, person, img))
  ctx.restore()
  if (birthday && nodeProgress >= 1 && !still) queueConfetti(node.id, cx, cy, personScale)

  if (labelAlpha <= 0) return
  const labelRot = rd?.labelRotation || 0
  const labelOffsetY = NODE_LABEL_Y * personScale
  ctx.save()
  ctx.globalAlpha = nodeProgress * labelAlpha
  ctx.translate(cx, cy + labelOffsetY)
  ctx.rotate(labelRot)
  if (node._compact) ctx.scale(0.85, 0.85)

  const nameUnknown = isFirstNameUnknown(person)
  const nameLabel = nameUnknown ? firstNameLabel(person) : shortNameLabel(person)
  const wholeName = !nameUnknown && nameLabel !== String(person.firstName).trim()
  ctx.font = `${nameUnknown ? 'italic ' : ''}400 13px "Newsreader", Georgia, serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const familyName = fullNames && withDetail && !wholeName ? treeSurname(person) : ''
  const familyLines = !familyName ? [] : node._compact ? [fitNickname(ctx, familyName, COMPACT_SURNAME_MAX_W)] : wrapSurname(ctx, familyName, SURNAME_MAX_W)
  const isSelf = selfId != null && String(person.id) === String(selfId)
  const familyShift = familyLines.length * 15
  const tag = isSelf ? t('vous') : ''
  const lineShift = familyShift + (tag ? 14 : 0)
  if (nameLabel) {
    if (withDetail) {
      const nameMetrics = measureTextCached(ctx, nameLabel, nameUnknown ? 'name-unknown' : 'name')
      const nameBlockH = Math.max(
        18,
        (nameMetrics.actualBoundingBoxAscent || 7) + (nameMetrics.actualBoundingBoxDescent || 4) + 8,
      ) + lineShift
      const labelGlowY = 6 + lineShift / 2
      const labelW = Math.max(nameMetrics.width, ...familyLines.map((line) => ctx.measureText(line).width))
      const labelGlowRx = Math.max(26, Math.round(labelW * 0.62))
      const labelGlowRy = Math.max(16, Math.round(nameBlockH * 1.15))
      const labelGlow = ctx.createRadialGradient(0, labelGlowY, 0, 0, labelGlowY, labelGlowRx)
      labelGlow.addColorStop(0, withAlpha('bg', 0.98))
      labelGlow.addColorStop(0.38, withAlpha('bg', 0.82))
      labelGlow.addColorStop(0.72, withAlpha('bg', 0.34))
      labelGlow.addColorStop(1, withAlpha('bg', 0))

      ctx.save()
      ctx.fillStyle = labelGlow
      ctx.scale(1, labelGlowRy / labelGlowRx)
      ctx.beginPath()
      ctx.arc(0, labelGlowY * (labelGlowRx / labelGlowRy), labelGlowRx, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    }

    ctx.fillStyle = COLORS.text
    ctx.fillText(nameLabel, 0, 0)
  }
  if (familyLines.length) {
    ctx.font = '400 13px "Newsreader", Georgia, serif'
    ctx.fillStyle = COLORS.text
    familyLines.forEach((line, i) => ctx.fillText(line, 0, 15 * (i + 1)))
  }
  if (tag) {
    ctx.font = '500 11px "DM Sans", system-ui, sans-serif'
    ctx.fillStyle = COLORS.borderAlive
    ctx.fillText(tag, 0, 14 + familyShift)
  }

  const hasNickname = withDetail && Boolean(person.nickname)
  if (hasNickname) {
    ctx.font = 'italic 300 13px "Newsreader", Georgia, serif'
    ctx.fillStyle = COLORS.textLight
    ctx.fillText(fitNickname(ctx, person.nickname, NICKNAME_MAX_W), 0, 15 + lineShift)
  }

  if (withDetail) {
    ctx.font = '400 11px "DM Sans", system-ui, sans-serif'
    ctx.fillStyle = COLORS.textLight
    const years = lifeSpanLabel(person)
    if (birthday) {
      ctx.font = '500 11px "DM Sans", system-ui, sans-serif'
      ctx.fillStyle = BIRTHDAY_TEXT
      ctx.fillText(t('{age} ans aujourd’hui', { age: birthday.age }), 0, (hasNickname ? 31 : NODE_LABEL_LINE) + lineShift)
    } else {
      ctx.fillText(years, 0, (hasNickname ? 31 : NODE_LABEL_LINE) + lineShift)
    }
  }

  ctx.restore()

}

const lucidePathCache = new Map()

function getCachedPath2D(pathData) {
  if (!pathData || typeof Path2D === 'undefined') return null
  if (!lucidePathCache.has(pathData)) {
    lucidePathCache.set(pathData, new Path2D(pathData))
  }
  return lucidePathCache.get(pathData)
}

function num(value, fallback = 0) {
  const n = Number(value)
  return Number.isFinite(n) ? n : fallback
}

function drawLucideIcon(ctx, iconNode, x, y, size, color, lineWidth = 1.9, alpha = 1) {
  if (!Array.isArray(iconNode) || iconNode.length === 0 || size <= 0) return

  const unit = size / 24
  ctx.save()
  ctx.translate(x - size / 2, y - size / 2)
  ctx.scale(unit, unit)
  ctx.globalAlpha *= alpha
  ctx.strokeStyle = color
  ctx.lineWidth = lineWidth / unit
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'

  for (const node of iconNode) {
    const [tag, attrs] = node
    if (!attrs || typeof attrs !== 'object') continue

    if (tag === 'path') {
      const p = getCachedPath2D(attrs.d)
      if (p) ctx.stroke(p)
    } else if (tag === 'circle') {
      const cx = num(attrs.cx, 0)
      const cy = num(attrs.cy, 0)
      const r = num(attrs.r, 0)
      ctx.beginPath()
      ctx.arc(cx, cy, r, 0, Math.PI * 2)
      ctx.stroke()
    }
  }

  ctx.restore()
}

function drawGeoTile(ctx, ms, icon) {
  ctx.fillStyle = token('a50')
  ctx.beginPath()
  ctx.roundRect(-ms, -ms, ms * 2, ms * 2, 1)
  ctx.fill()
  ctx.fillStyle = token('a100')
  ctx.beginPath()
  ctx.arc(0, 0, ms * 0.76, 0, Math.PI * 2)
  ctx.fill()
  const size = ms * 0.84
  drawLucideIcon(ctx, icon.node, 0, 0, size, token('a700'), size / 12)
}

export function drawMediaContent(ctx, media, ms, imageCache) {
  const mImg = media.type === 'photo' && media.url ? (treeImage(imageCache, media.thumbUrl || media.url) || blurhashCanvas(media.blurhash)) : null
  const vImg = media.type === 'video' ? treeImage(imageCache, media.thumbUrl) : null

  if (media.type === 'photo' && mImg) {
    ctx.save()
    ctx.beginPath()
    ctx.roundRect(-ms, -ms, ms * 2, ms * 2, 1)
    ctx.clip()
    drawImageCover(ctx, mImg, -ms, -ms, ms * 2, ms * 2)
    ctx.restore()
  } else if (vImg) {
    ctx.save()
    ctx.beginPath()
    ctx.roundRect(-ms, -ms, ms * 2, ms * 2, 1)
    ctx.clip()
    drawImageCover(ctx, vImg, -ms, -ms, ms * 2, ms * 2)
    ctx.restore()
    ctx.fillStyle = withAlpha('ink', 0.62)
    ctx.beginPath()
    ctx.arc(0, 0, 8.5, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = token('surface')
    ctx.beginPath()
    ctx.moveTo(-3, -5)
    ctx.lineTo(-3, 5)
    ctx.lineTo(5.5, 0)
    ctx.closePath()
    ctx.fill()
  } else if (media.type === 'video') {
    ctx.fillStyle = token('ink-hover')
    ctx.beginPath()
    ctx.roundRect(-ms, -ms, ms * 2, ms * 2, 1)
    ctx.fill()
    ctx.fillStyle = token('surface')
    for (let p = 0; p < 4; p++) {
      const py = -ms + 4 + p * (ms * 2 - 6) / 3
      ctx.fillRect(-ms + 1.5, py, 3, 3)
      ctx.fillRect(ms - 4.5, py, 3, 3)
    }
    const innerPad = 5
    ctx.fillStyle = token('ink')
    ctx.fillRect(-ms + innerPad, -ms + 2, (ms - innerPad) * 2, ms * 2 - 4)
    ctx.fillStyle = withAlpha('surface', 0.7)
    ctx.beginPath()
    ctx.moveTo(-4, -5)
    ctx.lineTo(-4, 5)
    ctx.lineTo(5, 0)
    ctx.closePath()
    ctx.fill()
  } else if (media.type === 'audio') {
    ctx.fillStyle = token('ink')
    ctx.beginPath()
    ctx.arc(0, 0, ms, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = withAlpha('surface', 0.08)
    ctx.lineWidth = 0.5
    for (let r = 5; r < ms; r += 3) {
      ctx.beginPath()
      ctx.arc(0, 0, r, 0, Math.PI * 2)
      ctx.stroke()
    }
    ctx.fillStyle = token('a700')
    ctx.beginPath()
    ctx.arc(0, 0, 6, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = token('ink')
    ctx.beginPath()
    ctx.arc(0, 0, 1.5, 0, Math.PI * 2)
    ctx.fill()
  } else if (media.type === 'document') {
    ctx.fillStyle = token('a50')
    ctx.beginPath()
    ctx.moveTo(-ms, -ms)
    ctx.lineTo(ms - 5, -ms)
    ctx.lineTo(ms, -ms + 5)
    ctx.lineTo(ms, ms)
    ctx.lineTo(-ms, ms)
    ctx.closePath()
    ctx.fill()
    ctx.fillStyle = token('line')
    ctx.beginPath()
    ctx.moveTo(ms - 5, -ms)
    ctx.lineTo(ms - 5, -ms + 5)
    ctx.lineTo(ms, -ms + 5)
    ctx.closePath()
    ctx.fill()
    ctx.fillStyle = withAlpha('ink', 0.15)
    for (let l = 0; l < 5; l++) {
      const ly = -ms + 8 + l * 6
      const lw = l === 4 ? ms * 0.6 : ms * 1.4
      ctx.fillRect(-ms + 4, ly, lw, 1.5)
    }
  } else if (media.type === 'geojson') {
    drawGeoTile(ctx, ms, mapPinIcon)
  } else if (media.type === 'gpx') {
    drawGeoTile(ctx, ms, routeIcon)
  } else if (media.type === 'citation') {
    ctx.fillStyle = token('a100')
    ctx.beginPath()
    ctx.roundRect(-ms, -ms, ms * 2, ms * 2, 1)
    ctx.fill()
    ctx.fillStyle = withAlpha('a700', 0.12)
    ctx.fillRect(-6, -ms, 12, 3)
    ctx.fillStyle = token('a700')
    ctx.font = `400 ${ms * 1.1}px "Newsreader", Georgia, serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('„', 0, -ms * 0.4)
  } else {
    ctx.fillStyle = token('line')
    ctx.beginPath()
    ctx.roundRect(-ms, -ms, ms * 2, ms * 2, 1)
    ctx.fill()
  }
}

export function resolveFrameType(person, img) {
  const ratio = img?.naturalWidth && img?.naturalHeight ? img.naturalWidth / img.naturalHeight : 1
  return resolveFrameKind(person.frameType || 'round', ratio, cropShape(person.avatarCrop))
}

export function drawPortrait(ctx, frameType, person, img, withMark, ring = false, silhouette = null) {
  ctx.save()
  drawFrame(ctx, frameType, person, img, ring, silhouette)
  ctx.restore()
  if (withMark) drawToVerifyMark(ctx)
}

const BIRTHDAY_TEXT = token('birthday')
let frameNow = new Date()

const birthdayHat = typeof Image !== 'undefined' ? new Image() : null
if (birthdayHat) birthdayHat.src = '/anniversaire/chapeau.webp'
const BIRTHDAY_HAT_H = 40

function frameTopOf(frameType, person, img) {
  if (frameType === 'polaroid') return PERSON_R + 8
  if (frameType === 'square') return PERSON_R + 7
  if (frameType === 'rect') {
    const ratio = img?.naturalWidth && img?.naturalHeight ? img.naturalWidth / img.naturalHeight : 1
    return (isLandscapeRect(ratio, cropShape(person.avatarCrop)) ? PERSON_R - 8 : PERSON_R + 6) + 3
  }
  return PERSON_R + 3
}

function drawBirthdayHat(ctx, top) {
  if (!birthdayHat?.complete || !birthdayHat.naturalWidth) return
  const h = BIRTHDAY_HAT_H
  const w = h * birthdayHat.naturalWidth / birthdayHat.naturalHeight
  ctx.shadowColor = 'transparent'
  ctx.drawImage(birthdayHat, -w / 2, -top + 6 - h, w, h)
}

const CONFETTI_MS = 1600
const CONFETTI_COUNT = 22
const CONFETTI_COLORS = [token('a500'), token('a700'), token('success'), token('warning-mark')]
const CONFETTI_STORE = 'pz-confettis'
const confettiBursts = new Map() // id → { start, cx, cy, scale }
const confettiQueue = []
let confettiShown = null

const reducedMotion = () => typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)

function shownToday(day) {
  if (confettiShown?.day === day) return confettiShown
  let saved
  try { saved = JSON.parse(window.localStorage.getItem(CONFETTI_STORE) || 'null') } catch { saved = null }
  confettiShown = saved?.day === day && Array.isArray(saved.ids) ? { day, ids: new Set(saved.ids) } : { day, ids: new Set() }
  return confettiShown
}

function queueConfetti(id, cx, cy, scale) {
  const burst = confettiBursts.get(id)
  if (burst) { Object.assign(burst, { cx, cy, scale }); confettiQueue.push(id); return }
  if (reducedMotion()) return
  const shown = shownToday(localDayKey(frameNow))
  if (shown.ids.has(String(id))) return
  shown.ids.add(String(id))
  try { window.localStorage.setItem(CONFETTI_STORE, JSON.stringify({ day: shown.day, ids: [...shown.ids] })) } catch { /* rien à faire */ }
  confettiBursts.set(id, { start: performance.now(), cx, cy, scale })
  confettiQueue.push(id)
}

export function birthdayAnimating() {
  if (birthdayHat && !birthdayHat.complete) return true
  const now = performance.now()
  for (const burst of confettiBursts.values()) if (now - burst.start < CONFETTI_MS) return true
  return false
}

function drawConfettiBursts(ctx) {
  const now = performance.now()
  for (const id of confettiQueue) {
    const burst = confettiBursts.get(id)
    const t = (now - burst.start) / 1000
    if (t * 1000 >= CONFETTI_MS) continue
    const { cx, cy, scale } = burst
    let seed = String(id).split('').reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7)
    const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 }
    const end = CONFETTI_MS / 1000
    const shrink = t > end - 0.35 ? Math.max(0, (end - t) / 0.35) : 1
    ctx.save()
    ctx.shadowColor = 'transparent'
    for (let i = 0; i < CONFETTI_COUNT; i++) {
      const angle = -Math.PI / 2 + (rnd() - 0.5) * 2.4
      const speed = (150 + rnd() * 130) * scale
      const spin = (rnd() - 0.5) * 14
      const color = CONFETTI_COLORS[Math.floor(rnd() * CONFETTI_COLORS.length)]
      const w = 3 + rnd() * 2
      const h = 6 + rnd() * 3
      const x = cx + Math.cos(angle) * speed * t
      const y = cy - PERSON_R * 0.6 * scale + Math.sin(angle) * speed * t + 0.5 * 420 * scale * t * t
      ctx.save()
      ctx.translate(x, y)
      ctx.rotate(spin * t)
      ctx.scale(shrink, shrink * Math.abs(Math.cos(spin * t * 0.7)) + 0.15)
      ctx.fillStyle = color
      ctx.fillRect(-w / 2, -h / 2, w, h)
      ctx.restore()
    }
    ctx.restore()
  }
  confettiQueue.length = 0
}

function drawToVerifyMark(ctx) {
  const r = 9
  const x = PERSON_R * 0.92, y = -PERSON_R * 0.92
  ctx.shadowColor = 'transparent'
  ctx.fillStyle = token('surface')
  ctx.beginPath()
  ctx.arc(x, y, r + 1.5, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = token('a500')
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = token('surface')
  ctx.font = '600 12px "DM Sans", system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('?', x, y + 0.5)
}

function drawFrame(ctx, frameType, person, img, ring = false, silhouette = null) {
  if (frameType === 'polaroid') {
    const pw = PERSON_R + 4
    const ph = PERSON_R + 4
    const padSide = 4
    const padBottom = 10
    ctx.fillStyle = token('surface')
    ctx.beginPath()
    ctx.roundRect(-pw - padSide, -ph - padSide, (pw + padSide) * 2, (ph + padSide) + ph + padBottom, 3)
    ctx.fill()
    ctx.shadowColor = 'transparent'
    ctx.shadowBlur = 0
    strokeEdge(ctx, ring, withAlpha('ink', 0.08), 0.5)
    ctx.beginPath()
    ctx.roundRect(-pw, -ph, pw * 2, ph * 2, 2)
    ctx.clip()
    drawPersonImage(ctx, img, person, -pw, -ph, pw * 2, ph * 2, silhouette)
  } else if (frameType === 'square') {
    const s = PERSON_R + 4
    const pad = 3
    ctx.fillStyle = token('surface')
    ctx.beginPath()
    ctx.roundRect(-s - pad, -s - pad, (s + pad) * 2, (s + pad) * 2, 4)
    ctx.fill()
    ctx.shadowColor = 'transparent'
    ctx.shadowBlur = 0
    strokeEdge(ctx, ring, withAlpha('ink', 0.08), 0.5)
    ctx.beginPath()
    ctx.roundRect(-s, -s, s * 2, s * 2, 2)
    ctx.clip()
    drawPersonImage(ctx, img, person, -s, -s, s * 2, s * 2, silhouette)
  } else if (frameType === 'rect') {
    const ratio = img?.naturalWidth && img?.naturalHeight
      ? img.naturalWidth / img.naturalHeight
      : 1
    const isLandscape = isLandscapeRect(ratio, cropShape(person.avatarCrop))
    const rw = isLandscape ? PERSON_R + 12 : PERSON_R + 2
    const rh = isLandscape ? PERSON_R - 8 : PERSON_R + 6
    const pad = 3
    ctx.fillStyle = token('surface')
    ctx.beginPath()
    ctx.roundRect(-rw - pad, -rh - pad, (rw + pad) * 2, (rh + pad) * 2, 5)
    ctx.fill()
    ctx.shadowColor = 'transparent'
    ctx.shadowBlur = 0
    strokeEdge(ctx, ring, withAlpha('ink', 0.08), 0.5)
    ctx.beginPath()
    ctx.roundRect(-rw, -rh, rw * 2, rh * 2, 3)
    ctx.clip()
    drawPersonImage(ctx, img, person, -rw, -rh, rw * 2, rh * 2, silhouette)
  } else {
    ctx.fillStyle = token('surface')
    ctx.beginPath()
    ctx.arc(0, 0, PERSON_R + 3, 0, Math.PI * 2)
    ctx.fill()
    ctx.shadowColor = 'transparent'
    ctx.shadowBlur = 0
    ctx.setLineDash([])
    strokeEdge(ctx, ring, person.isAlive ? COLORS.borderAlive : COLORS.borderDead, 1)
    ctx.beginPath()
    ctx.arc(0, 0, PERSON_R, 0, Math.PI * 2)
    ctx.clip()
    drawPersonImage(ctx, img, person, -PERSON_R, -PERSON_R, PERSON_R * 2, PERSON_R * 2, silhouette)
  }
}

function strokeEdge(ctx, ring, color, width) {
  ctx.strokeStyle = ring ? FIL.dot : color
  ctx.lineWidth = ring ? 2.5 : width
  ctx.stroke()
}

function drawPersonImage(ctx, img, person, x, y, w, h, silhouette = null) {
  const placeholder = !img && person.photo ? blurhashCanvas(person.avatarBlurhash) : null
  if (img || placeholder) {
    drawImageCover(ctx, img || placeholder, x, y, w, h, person.avatarCrop)
    if (!person.isAlive) {
      ctx.fillStyle = withAlpha('line', 0.25)
      ctx.fillRect(x, y, w, h)
    }
  } else {
    ctx.fillStyle = person.isAlive ? COLORS.nodeAlive : COLORS.nodeDead
    ctx.fillRect(x, y, w, h)
    if (silhouette) {
      drawImageCover(ctx, tintedSilhouette(silhouette, COLORS.noPhotoIcon), x, y, w, h)
    } else {
      const iconSize = Math.min(w, h) * NO_PHOTO_ICON_SCALE
      drawLucideIcon(ctx, userRoundIcon.node, x + w / 2, y + h / 2, iconSize, COLORS.noPhotoIcon, iconSize / 12)
    }
  }
}

function treeImage(imageCache, url) {
  if (!url) return null
  const img = imageCache.get(url)
  if (img) return img
  imageCache.request?.(url)
  return null
}

function drawImageCover(ctx, img, x, y, w, h, crop = null) {
  const sourceW = img.naturalWidth || img.width
  const sourceH = img.naturalHeight || img.height

  if (!sourceW || !sourceH || !w || !h) {
    return
  }

  const { sx, sy, sw, sh } = cropViewport(sourceW, sourceH, w / h, crop)
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h)
}

export function drawNodes(ctx, layoutData, posMap, entrance, entranceActive, elapsed, renderState) {
  const view = renderState.view || null
  frameNow = new Date()
  layoutData.children.forEach(node => {
    const pos = posMap.get(node.id)
    if (!pos) return
    const { cx, cy } = pos
    if (!pointInView(view, cx, cy)) return

    let nodeProgress = node._fade ?? 1
    if (entranceActive && node._fade == null) {
      const ns = entrance.nodeSchedule.get(node.id)
      if (ns) {
        nodeProgress = getEntranceProgress(elapsed, ns.startMs, ns.duration)
        if (nodeProgress === 0) return
      }
    }

    if (node._type === 'person' && node._data?.slot) {
      drawSlotNode(ctx, node, pos, nodeProgress)
    } else if (node._type === 'person') {
      drawPersonNode(ctx, node, pos, nodeProgress, renderState)
      if (node._data?.ghost) drawGhostMark(ctx, node, pos, nodeProgress, view)
      else if (renderState.ghostPatches?.has(String(node._data?.id))) drawPatchMark(ctx, node, pos, nodeProgress, renderState.ghostPatches.get(String(node._data.id)))
    } else if (node._type === 'union') {
      ctx.globalAlpha = nodeProgress
      ctx.fillStyle = FIL.dot
      ctx.beginPath()
      ctx.arc(cx, cy, FIL.dotR * nodeProgress, 0, Math.PI * 2)
      ctx.fill()
      ctx.globalAlpha = 1
    } else if (node._type === 'unknown') {
      drawUnknownMark(ctx, cx, cy, nodeProgress, t('Inconnu'))
    }
  })
  drawConfettiBursts(ctx)
}

const SLOT_LABELS = {
  1: { father: () => t('Père'), mother: () => t('Mère'), parent: () => t('Parent') },
  2: { father: () => t('Grand-père'), mother: () => t('Grand-mère'), parent: () => t('Grand-parent') },
}
function drawUnknownMark(ctx, cx, cy, progress, label) {
  const unknownScale = 0.92 + progress * 0.08
  ctx.save()
  ctx.globalAlpha = progress
  ctx.translate(cx, cy)
  ctx.scale(unknownScale, unknownScale)

  ctx.fillStyle = COLORS.placeholderFill
  ctx.beginPath()
  ctx.arc(0, 0, UNKNOWN_R, 0, Math.PI * 2)
  ctx.fill()

  ctx.strokeStyle = COLORS.placeholderBorder
  ctx.lineWidth = 1.5
  ctx.setLineDash([4, 3])
  ctx.stroke()
  ctx.setLineDash([])

  ctx.fillStyle = COLORS.placeholder
  ctx.font = '400 16px "DM Sans", system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('?', 0, 0)

  ctx.font = '400 italic 10px "Newsreader", Georgia, serif'
  ctx.textBaseline = 'top'
  ctx.fillText(label, 0, UNKNOWN_R + 4)
  ctx.restore()
}
function drawSlotNode(ctx, node, pos, progress) {
  const { generation = 1, role = 'parent' } = node._data.slot
  const label = (SLOT_LABELS[generation] || SLOT_LABELS[1])[role] || SLOT_LABELS[1].parent
  drawUnknownMark(ctx, pos.cx, pos.cy, progress, label())
}

function drawGhostMark(ctx, node, pos, progress, view) {
  const r = nodeRadius(node)
  ctx.save()
  ctx.globalAlpha = progress
  ctx.fillStyle = GHOST.wash
  ctx.beginPath()
  ctx.arc(pos.cx, pos.cy, r + 1, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = GHOST.color
  ctx.lineWidth = 1.6
  ctx.setLineDash(GHOST.dash)
  ctx.beginPath()
  ctx.arc(pos.cx, pos.cy, r + 5, 0, Math.PI * 2)
  ctx.stroke()
  ctx.setLineDash([])
  if ((view?.scale ?? 1) >= 0.35) drawGhostTag(ctx, (GHOST_LABELS[node._data.ghost.source] || GHOST_LABELS.pending)(), pos.cx, pos.cy - r - 14)
  ctx.restore()
}

function drawPatchMark(ctx, node, pos, progress, patches) {
  const r = nodeRadius(node)
  const angle = -Math.PI / 4
  const x = pos.cx + Math.cos(angle) * (r + 2)
  const y = pos.cy + Math.sin(angle) * (r + 2)
  ctx.save()
  ctx.globalAlpha = progress
  ctx.fillStyle = token('bg')
  ctx.beginPath()
  ctx.arc(x, y, 8, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = GHOST.color
  ctx.beginPath()
  ctx.arc(x, y, 5.5, 0, Math.PI * 2)
  ctx.fill()
  if (patches.some((patch) => patch.deleted)) {
    ctx.strokeStyle = token('bg')
    ctx.lineWidth = 1.6
    ctx.beginPath()
    ctx.moveTo(x - 2.6, y)
    ctx.lineTo(x + 2.6, y)
    ctx.stroke()
  }
  ctx.restore()
}

const ADD_BADGE = { dist: PERSON_R + 6, ring: 11, disc: 9, plus: 4, plusWidth: 1.7 }
export const FIRST_PORTRAIT_HALF = Math.ceil(Math.max(
  PERSON_R + 4 + 3, // cadre carré de drawFrame : côté intérieur PERSON_R + 4, bord blanc 3
  ADD_BADGE.dist * Math.SQRT1_2 + ADD_BADGE.ring,
)) + 1

export function drawFirstPortrait(ctx) {
  drawPortrait(ctx, 'square', { isAlive: true }, null, false)
  const angle = -Math.PI / 4
  const x = Math.cos(angle) * ADD_BADGE.dist
  const y = Math.sin(angle) * ADD_BADGE.dist
  ctx.save()
  ctx.fillStyle = token('bg')
  ctx.beginPath()
  ctx.arc(x, y, ADD_BADGE.ring, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = GHOST.color
  ctx.beginPath()
  ctx.arc(x, y, ADD_BADGE.disc, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = token('surface')
  ctx.lineWidth = ADD_BADGE.plusWidth
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(x - ADD_BADGE.plus, y)
  ctx.lineTo(x + ADD_BADGE.plus, y)
  ctx.moveTo(x, y - ADD_BADGE.plus)
  ctx.lineTo(x, y + ADD_BADGE.plus)
  ctx.stroke()
  ctx.restore()
}

function drawGhostTag(ctx, text, cx, cy) {
  ctx.font = '500 10px "DM Sans", system-ui, sans-serif'
  const w = ctx.measureText(text).width + 12
  const h = 16
  ctx.fillStyle = token('bg')
  ctx.strokeStyle = GHOST.color
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.roundRect(cx - w / 2, cy - h / 2, w, h, h / 2)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = GHOST.color
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, cx, cy + 0.5)
}


function drawDrawingAnnotation(ctx, ann) {
  let paths
  try {
    const parsed = typeof ann.content === 'string' ? JSON.parse(ann.content) : ann.content
    paths = parsed.paths || []
  } catch {
    return
  }

  for (const path of paths) {
    if (!path.points || path.points.length < 2) continue
    ctx.save()
    ctx.strokeStyle = path.color || ann.style?.color || token('a700')
    ctx.lineWidth = path.width || ann.style?.brushWidth || 3
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.globalAlpha *= ann.style?.opacity ?? 1

    ctx.beginPath()
    ctx.moveTo(path.points[0].x, path.points[0].y)
    for (let i = 1; i < path.points.length; i++) {
      ctx.lineTo(path.points[i].x, path.points[i].y)
    }
    ctx.stroke()
    ctx.restore()
  }
}

function drawStickerAnnotation(ctx, ann) {
  const size = ann.style?.fontSize || 40
  ctx.save()
  ctx.globalAlpha *= ann.style?.opacity ?? 1
  ctx.font = `${size}px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(ann.content, 0, 0)
  ctx.restore()
}

function drawTextAnnotation(ctx, ann) {
  const fontSize = ann.style?.fontSize || 18
  const color = ann.style?.color || token('ink')
  const stabilo = ann.style?.stabilo || false

  ctx.save()
  ctx.globalAlpha *= ann.style?.opacity ?? 1
  ctx.font = `400 ${fontSize}px "Newsreader", Georgia, serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'

  if (stabilo) {
    const metrics = ctx.measureText(ann.content)
    const padX = 6
    const padY = 4
    ctx.fillStyle = withAlpha('a100', 0.7)
    ctx.fillRect(
      -metrics.width / 2 - padX,
      -fontSize / 2 - padY,
      metrics.width + padX * 2,
      fontSize + padY * 2
    )
  }

  ctx.fillStyle = color
  ctx.fillText(ann.content, 0, 0)
  ctx.restore()
}


function drawPhotoAnnotation(ctx, ann, imageCache) {
  if (!imageCache) return
  let parsed
  try {
    parsed = typeof ann.content === 'string' ? JSON.parse(ann.content) : (ann.content || {})
  } catch { return }

  const { url, w: natW, h: natH } = parsed
  if (!url) return

  const size = ann.style?.size || 150
  const aspect = (natW && natH) ? natW / natH : 1
  const drawW = aspect >= 1 ? size : size * aspect
  const drawH = aspect >= 1 ? size / aspect : size

  const img = treeImage(imageCache, url)
  if (!img) {
    ctx.save()
    ctx.fillStyle = withAlpha('a500', 0.25)
    ctx.strokeStyle = withAlpha('a700', 0.4)
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.roundRect(-drawW / 2, -drawH / 2, drawW, drawH, 6)
    ctx.fill()
    ctx.stroke()
    ctx.restore()
    return
  }

  ctx.save()
  const r = 6
  ctx.beginPath()
  ctx.roundRect(-drawW / 2, -drawH / 2, drawW, drawH, r)
  ctx.clip()
  ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH)
  ctx.restore()
}

function drawSelectionBorder(ctx, ann) {
  let w = 40
  let h = 40

  if (ann.type === 'text') {
    const fontSize = ann.style?.fontSize || 18
    ctx.font = `400 ${fontSize}px "Newsreader", Georgia, serif`
    const metrics = ctx.measureText(ann.content)
    w = metrics.width + 16
    h = fontSize + 12
  } else if (ann.type === 'sticker') {
    const size = ann.style?.fontSize || 40
    w = size + 12
    h = size + 12
  } else if (ann.type === 'photo') {
    const size = ann.style?.size || 150
    let aspect = 1
    try {
      const parsed = typeof ann.content === 'string' ? JSON.parse(ann.content) : ann.content
      if (parsed.w && parsed.h) aspect = parsed.w / parsed.h
    } catch { /* ignore */ }
    w = (aspect >= 1 ? size : size * aspect) + 10
    h = (aspect >= 1 ? size / aspect : size) + 10
  } else if (ann.type === 'drawing') {
    return
  }

  ctx.save()
  ctx.strokeStyle = token('a700')
  ctx.lineWidth = 1.5
  ctx.setLineDash([5, 3])
  ctx.strokeRect(-w / 2, -h / 2, w, h)
  ctx.setLineDash([])
  ctx.restore()
}

export function drawAnnotations(
  ctx,
  annotationList,
  selectedAnnotationId,
  activeDrawingPath,
  stickerPreview,
  draggingAnnotationId,
  dragLiftProgress = 0,
  entranceAlpha = 1,
  imageCache = null,
) {
  if (entranceAlpha <= 0) return
  if (!annotationList || annotationList.length === 0) {
    if (activeDrawingPath) {
      drawActiveDrawingPath(ctx, activeDrawingPath)
    }
    if (stickerPreview) {
      drawStickerPreview(ctx, stickerPreview)
    }
    return
  }

  const sorted = [...annotationList].sort((a, b) => (a.zIndex || 0) - (b.zIndex || 0))

  for (const ann of sorted) {
    const isBeingDragged = ann.id === draggingAnnotationId
    const lift = isBeingDragged ? dragLiftProgress : 0

    ctx.save()
    ctx.globalAlpha *= entranceAlpha * (ann.ghost ? GHOST.annotationAlpha : 1)
    ctx.translate(ann.x, ann.y)

    if (lift > 0) {
      ctx.translate(0, -4 * lift)
      const s = 1 + 0.15 * lift
      ctx.scale(s, s)
      ctx.shadowColor = withAlpha('ink', 0.4 * lift)
      ctx.shadowBlur = 28 * lift
      ctx.shadowOffsetX = 0
      ctx.shadowOffsetY = 12 * lift
    }

    if (ann.style?.rotation) ctx.rotate(ann.style.rotation)

    switch (ann.type) {
      case 'drawing':
        drawDrawingAnnotation(ctx, ann)
        break
      case 'sticker':
        drawStickerAnnotation(ctx, ann)
        break
      case 'text':
        drawTextAnnotation(ctx, ann)
        break
      case 'photo':
        drawPhotoAnnotation(ctx, ann, imageCache)
        break
    }

    if (lift > 0) {
      ctx.shadowColor = 'transparent'
      ctx.shadowBlur = 0
      ctx.shadowOffsetX = 0
      ctx.shadowOffsetY = 0
    }

    if (ann.id === selectedAnnotationId) {
      drawSelectionBorder(ctx, ann)
    }

    ctx.restore()
  }

  if (activeDrawingPath) {
    ctx.save()
    ctx.globalAlpha *= entranceAlpha
    drawActiveDrawingPath(ctx, activeDrawingPath)
    ctx.restore()
  }

  if (stickerPreview) {
    ctx.save()
    ctx.globalAlpha *= entranceAlpha
    drawStickerPreview(ctx, stickerPreview)
    ctx.restore()
  }
}

function drawStickerPreview(ctx, preview) {
  if (!preview.emoji || preview.x < -9000) return
  const size = preview.fontSize || 40
  ctx.save()
  ctx.globalAlpha = 0.5
  ctx.font = `${size}px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(preview.emoji, preview.x, preview.y)
  ctx.restore()
}

function drawActiveDrawingPath(ctx, pathData) {
  if (!pathData.points || pathData.points.length < 2) return
  ctx.save()
  ctx.strokeStyle = pathData.color || token('a700')
  ctx.lineWidth = pathData.width || 3
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'

  ctx.beginPath()
  ctx.moveTo(pathData.points[0].x, pathData.points[0].y)
  for (let i = 1; i < pathData.points.length; i++) {
    ctx.lineTo(pathData.points[i].x, pathData.points[i].y)
  }
  ctx.stroke()
  ctx.restore()
}
