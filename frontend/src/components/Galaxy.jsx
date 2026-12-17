import { memo, useEffect, useImperativeHandle, useRef, useState, useCallback } from 'react'
import { getPersonMedias, getParents, getChildren, getPersonUnions, persons as graphPersons, unions as graphUnions, filiations as graphFiliations } from '../data/mockData'
import { PERSON_R, FLOAT_SPEED, FLOAT_AMPLITUDE, REPULSION_RADIUS, REPULSION_STRENGTH, MAX_ORBIT_MEDIAS, ENTRANCE_NODE_DURATION, ENTRANCE_CAMERA_DURATION, ENTRANCE_CAMERA_FROM_SCALE, ENTRANCE_REDUCED_DURATION, ENTRANCE_LINE_DELAY, ENTRANCE_LINE_DURATION, ENTRANCE_ORBIT_DELAY, ENTRANCE_ORBIT_DURATION, ENTRANCE_ORBIT_STAGGER, INIT_MAX_SCALE } from './galaxy/constants'
import { easeOutCubic } from './galaxy/utils'
import { generateNodeRandomData, coupleBarMeta, restoreLayoutState } from './galaxy/elkLayout'
import { planRedessin, threadReveal } from './galaxy/redessin'
import { computeBlockLayout, subgraphOf } from './galaxy/blockLayout'
import { centredView, closeFamily, familyIndex } from './galaxy/centredView'
import { computeSentiers, revealOf, sentierAlpha, sentiersShownAt } from './galaxy/sentiers'
import { layoutInBackground } from './galaxy/layoutClient'
import { boxesOf } from './galaxy/viewLayout'
import { downloadPlacement, placementSnapshot } from './galaxy/placementExport'
import { hasGhosts, withGhosts } from '../utils/ghosts'

import { findPathBFS } from './galaxy/pathfinding'
import { token } from './galaxy/colors.js'
import { drawBackground, drawCoupleLinks, drawFiliations, drawAnnotations, drawPathHighlight, drawNodes, drawRenvoiPills, nodeRadius, birthdayAnimating, traversingSibships, hitSibship } from './galaxy/renderers'
import { buildSiblingGroups, moveInOrder, pickSlot, rubberBand, springStep, isSettled, buildOrderPayload, filiationsWithOrder } from './galaxy/siblingReorder'
import { annotations as annotationData, updateAnnotation as updateAnnotationInStore } from '../data/mockData'
import { anchorLegacy, layoutCenters, placeAnnotations, readAnchor } from './annotations/anchor'
import { useImageCache } from './galaxy/useImageCache'
import { useGalaxyInteractions } from './galaxy/useGalaxyInteractions'
import './Galaxy.css'
import { ANNOT_STICKER_SIZE } from './annotations/palette.js'

const MIN_SCALE = 0.12
const SENTIER_APPEAR_MS = 500

const SIB_DWELL_MS = 350

function approach(prev, target, k, eps = 1e-3) {
  const next = prev + (target - prev) * k
  return Math.abs(target - next) < eps ? target : next
}
const MAX_SCALE = 3.2
const READABLE_SCALE = 12 / 13
const PHONE_SLIDER_BAND = 64

const TOP_BARS = '.centre-bar, .search-input-wrapper'

function topBarsBottom() {
  let bottom = 0
  for (const el of document.querySelectorAll(TOP_BARS)) {
    const r = el.getBoundingClientRect()
    if (r.height) bottom = Math.max(bottom, r.bottom)
  }
  return bottom
}

function freeArea(width, height, card) {
  const phone = width <= 768
  const top = Math.max(phone ? 58 : 72, topBarsBottom() + 12)
  return {
    left: card && !phone ? card.offsetLeft + card.offsetWidth + 16 : phone ? PHONE_SLIDER_BAND : 24,
    right: width - 24,
    top,
    bottom: card && phone ? Math.max(top + 80, card.offsetTop - 8) : height - 104,
  }
}

function frameOf(nodes, centre, width, height, { card = null, maxScale = MAX_SCALE, minScale = READABLE_SCALE } = {}) {
  const { left, right, top, bottom } = freeArea(width, height, card)
  const x0 = Math.min(...nodes.map((n) => n.x)) - 24, x1 = Math.max(...nodes.map((n) => n.x + n.width)) + 24
  const y0 = Math.min(...nodes.map((n) => n.y)) - 12, y1 = Math.max(...nodes.map((n) => n.y + n.height)) + 40
  const fit = Math.min((right - left) / (x1 - x0), (bottom - top) / (y1 - y0))
  const scale = Math.min(Math.max(maxScale, minScale), Math.max(minScale, fit))
  const hx = (right - left) / 2 / scale, hy = (bottom - top) / 2 / scale
  const px = centre.x + centre.width / 2, py = centre.y + centre.height / 2
  const cx = x1 - x0 <= 2 * hx ? (x0 + x1) / 2 : px
  const cy = y1 - y0 <= 2 * hy ? (y0 + y1) / 2 : Math.min(y1 - hy, Math.max(y0 + hy, py))
  return { scale, x: (left + right) / 2 - cx * scale, y: (top + bottom) / 2 - cy * scale, fits: scale <= fit }
}

const personCard = () => document.querySelector('.person-card')

const REORDER_MOUSE_THRESHOLD = 4
const REORDER_TOUCH_SLOP = 8
const REORDER_LONG_PRESS_MS = 320
const SHIFT_SPRING = { stiffness: 560, dampingRatio: 0.92 }
const DROP_SPRING = { stiffness: 480, dampingRatio: 0.72 }
const centerX = (node) => node.x + node.width / 2
const easeOutQuint = (t) => 1 - (1 - t) ** 5
const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)
const transitionProgress = (tr, time) => (tr.start < 0 ? 0 : Math.min(1, (time - tr.start) / tr.duration))
const prefersReducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

const Galaxy = ({ onPersonSelect, onMediaSelect, selectedPersonId, selfPersonId = null, searchHighlightIds = [], graphRevision = 0, annotationHandlers = null, transformReadRef = null, zoomApiRef = null, focusPersonId = null, depth = Infinity, onRecentre = null, assetRevision = 0, reorderEnabled = false, onReorderSiblings = null, fullNames = false, surnameUppercase = false, portraitShape = 'varied', annotationViewRef = null, onAnnotationsAnchored = null, ghosts = null }) => {
  const canvasRef = useRef(null)
  const layoutDataRef = useRef(null)
  const pendingFocusRef = useRef(null)
  const pendingFrameRef = useRef(null)
  const viewGraphRef = useRef(null)
  const indexRef = useRef({ rev: -1, index: null })
  const pendingCentreRef = useRef(null)
  const ghostsRef = useRef(ghosts)
  const fullNamesRef = useRef(fullNames)
  useEffect(() => { fullNamesRef.current = fullNames; needsRedrawRef.current = true }, [fullNames])
  const selfPersonIdRef = useRef(selfPersonId)
  useEffect(() => { selfPersonIdRef.current = selfPersonId; needsRedrawRef.current = true }, [selfPersonId])
  useEffect(() => { needsRedrawRef.current = true }, [surnameUppercase])
  useEffect(() => { needsRedrawRef.current = true }, [portraitShape])
  useEffect(() => { ghostsRef.current = ghosts; needsRedrawRef.current = true }, [ghosts])
  const onAnnotationsAnchoredRef = useRef(onAnnotationsAnchored)
  useEffect(() => { onAnnotationsAnchoredRef.current = onAnnotationsAnchored }, [onAnnotationsAnchored])
  const onRecentreRef = useRef(onRecentre)
  useEffect(() => { onRecentreRef.current = onRecentre }, [onRecentre])
  const anchorRef = useRef(null)
  const sentiersRef = useRef(null)
  const placementRef = useRef(null)
  const hoveredSentierRef = useRef(null)
  const anchorOn = (personId, t = transformRef.current) => {
    const layout = layoutDataRef.current
    const node = layout?.children.find((n) => n._type === 'person' && String(n._data?.id) === String(personId))
      || sentiersRef.current?.nodes.find((n) => String(n._data?.id) === String(personId))
    anchorRef.current = node && t ? { id: String(personId), sx: (node.x + node.width / 2) * t.scale + t.x, sy: (node.y + node.height / 2) * t.scale + t.y, scale: t.scale } : null
  }
  const focusPersonIdRef = useRef(focusPersonId)
  const sentierAt = (clientX, clientY, reach) => {
    const sentiers = sentiersRef.current, canvas = canvasRef.current
    if (!sentiers || !canvas || isDragging.current) return null
    const rect = canvas.getBoundingClientRect(), t = transformRef.current
    const wx = (clientX - rect.left - t.x) / t.scale, wy = (clientY - rect.top - t.y) / t.scale
    const near = (n, r) => Math.hypot(n.x + n.width / 2 - wx, n.y + n.height / 2 - wy) < r
    if (layoutDataRef.current?.children.some((n) => n._type === 'person' && near(n, nodeRadius(n)))) return null
    let best = null, bestD = Math.max(PERSON_R, reach / t.scale)
    for (const n of sentiers.nodes) {
      if ((sentiers.alpha.get(String(n._data.id)) ?? 0) < 0.02) continue
      const d = Math.hypot(n.x + n.width / 2 - wx, n.y + n.height / 2 - wy)
      if (d < bestD) { best = n; bestD = d }
    }
    return best
  }
  const transitionRef = useRef(null)
  const lastViewRef = useRef(null)
  const frameView = (layout, focusId, viewDepth, opts) => {
    const canvas = canvasRef.current
    const persons = layout?.children.filter((n) => n._type === 'person') || []
    const centre = persons.find((n) => String(n._data?.id) === String(focusId))
    if (!canvas || !centre) return null
    const w = canvas.clientWidth || window.innerWidth, h = canvas.clientHeight || window.innerHeight
    if (viewDepth === Infinity && opts.keepScale != null) return frameOf([centre], centre, w, h, { card: opts.card, maxScale: opts.keepScale, minScale: opts.keepScale })
    const whole = frameOf(persons, centre, w, h, viewDepth === Infinity ? { ...opts, minScale: MIN_SCALE } : opts)
    const close = whole.fits || viewDepth === Infinity || !indexRef.current.index ? null : closeFamily(indexRef.current.index, focusId)
    const closeNodes = close ? persons.filter((n) => close.has(String(n._data?.id))) : []
    return closeNodes.length ? frameOf(closeNodes, centre, w, h, opts) : whole
  }
  const [layoutReady, setLayoutReady] = useState(false)
  const viewKey = `${focusPersonId}|${String(depth)}`
  const [reveal, setReveal] = useState({ view: viewKey, ids: [] })
  if (reveal.view !== viewKey) setReveal({ view: viewKey, ids: [] })
  const revealKey = reveal.view === viewKey ? reveal.ids.join(',') : ''
  const shownRef = useRef(null)
  const transformRef = useRef({ x: 0, y: 0, scale: 1 })

  if (transformReadRef) transformReadRef.current = transformRef
  const targetTransformRef = useRef({ x: 0, y: 0, scale: 1 })
  const initialTransformRef = useRef(null)
  const mouseWorldPos = useRef({ x: -9999, y: -9999 })
  const traversingRef = useRef({ layout: null, map: new Map(), nodeMap: new Map() })
  const sibHoverRef = useRef({ id: null, shown: null, f: 0, since: 0 })
  const dprRef = useRef(1)
  const pinchRef = useRef(null) // { dist, center }
  const nodeRandomDataRef = useRef(new Map())
  const hoveredNodeId = useRef(null)
  const hoveredMediaKey = useRef(null)
  const hoverScales = useRef(new Map())
  const mediaHoverState = useRef(new Map())
  const dragLiftProgress = useRef(0)
  const entranceRef = useRef(null)
  const openedTreeRef = useRef(null)
  const selectedPersonIdRef = useRef(null)
  const selectedGlowScales = useRef(new Map())
  const searchGlowScales = useRef(new Map())
  const searchHighlightSetRef = useRef(new Set())
  const immediateRelativesRef = useRef(new Set())
  const pathEdgesRef = useRef([])
  const pathNodesRef = useRef([])
  const pathLabelRef = useRef('')
  const pathProgressRef = useRef(new Map())
  const pathLabelAlpha = useRef(0)
  const pathStartTime = useRef(-1)
  const lastPathInputRef = useRef({ selected: null, hovered: null })
  const hoverLeftAt = useRef(-1)
  const [displayLabel, setDisplayLabel] = useState('')
  const displayLabelRef = useRef('')

  const offsetsRef = useRef(new Map())
  const reorderRef = useRef(null)
  const liftScalesRef = useRef(new Map())
  const groupsCacheRef = useRef({ layout: null, groups: new Map() })
  const lastFrameRef = useRef(0)
  const reorderEnabledRef = useRef(reorderEnabled)
  const onReorderRef = useRef(onReorderSiblings)
  useEffect(() => { reorderEnabledRef.current = reorderEnabled }, [reorderEnabled])
  useEffect(() => { onReorderRef.current = onReorderSiblings }, [onReorderSiblings])

  const needsRedrawRef = useRef(true)
  const lastAnnotationDataRef = useRef(null)
  const markDirty = useCallback(() => { needsRedrawRef.current = true }, [])
  useEffect(() => { needsRedrawRef.current = true })

  const imageCache = useImageCache(`${graphRevision}:${assetRevision}`, markDirty)

  const getAnimatedPos = useCallback((node, time) => {
    let baseCx = node.x + node.width / 2 + (offsetsRef.current.get(node.id)?.x || 0)
    let baseCy = node.y + node.height / 2
    const tr = transitionRef.current
    const shift = tr?.from.get(node.id)
    if (shift) {
      const e = easeInOutCubic(transitionProgress(tr, time))
      baseCx += shift.dx * (1 - e)
      baseCy += shift.dy * (1 - e)
    }
    const rd = nodeRandomDataRef.current.get(node.id)
    if (!rd) return { cx: baseCx, cy: baseCy }

    let cx = baseCx + rd.offsetX
    let cy = baseCy + rd.offsetY

    cx += Math.sin(time * rd.floatSpeedX + rd.floatPhaseX) * rd.floatAmpX
    cy += Math.sin(time * rd.floatSpeedY + rd.floatPhaseY) * rd.floatAmpY

    if ((node._type === 'person' || node._type === 'unknown') && reorderRef.current?.phase !== 'dragging') {
      const mouse = mouseWorldPos.current
      const dx = cx - mouse.x
      const dy = cy - mouse.y
      const dist = Math.sqrt(dx * dx + dy * dy)
      if (dist < REPULSION_RADIUS && dist > 1) {
        const force = (1 - dist / REPULSION_RADIUS) * REPULSION_STRENGTH
        cx += (dx / dist) * force
        cy += (dy / dist) * force
      }
    }

    return { cx, cy }
  }, [])

  const {
    isDragging, isZooming, zoomTimeoutRef, hasDragged,
    handleMouseDown, handleMouseMove, handleMouseUp,
    handleMouseLeave, handleWheel, handleClick,
  } = useGalaxyInteractions({
    canvasRef, transformRef, targetTransformRef,
    layoutDataRef, nodeRandomDataRef, entranceRef,
    hoveredNodeIdRef: hoveredNodeId, hoveredMediaKeyRef: hoveredMediaKey, mouseWorldPosRef: mouseWorldPos,
    getAnimatedPos, onPersonSelect, onMediaSelect,
    annotationHandlers,
    minScale: MIN_SCALE,
    maxScale: MAX_SCALE,
  })

  const getSiblingGroups = useCallback(() => {
    const layout = layoutDataRef.current
    if (groupsCacheRef.current.layout !== layout) groupsCacheRef.current = { layout, groups: buildSiblingGroups(layout) }
    return groupsCacheRef.current.groups
  }, [])

  const canReorderNow = useCallback(() => (
    reorderEnabledRef.current && Boolean(layoutDataRef.current) && Boolean(entranceRef.current?.finished)
  ), [])

  const worldX = useCallback((clientX) => {
    const rect = canvasRef.current?.getBoundingClientRect()
    const t = transformRef.current
    return rect ? (clientX - rect.left - t.x) / t.scale : 0
  }, [])

  const reorderTargetAt = useCallback((clientX, clientY) => {
    if (!canReorderNow()) return null
    const rect = canvasRef.current?.getBoundingClientRect()
    if (!rect) return null
    const t = transformRef.current
    const wx = (clientX - rect.left - t.x) / t.scale
    const wy = (clientY - rect.top - t.y) / t.scale
    const groups = getSiblingGroups()
    const now = performance.now()
    for (const node of layoutDataRef.current.children) {
      if (node._type !== 'person' || !groups.has(node.id)) continue
      const pos = getAnimatedPos(node, now)
      if (Math.hypot(pos.cx - wx, pos.cy - wy) < nodeRadius(node)) return node
    }
    return null
  }, [canReorderNow, getSiblingGroups, getAnimatedPos])

  const layoutForOrder = useCallback((group, order, base) => {
    const view = viewGraphRef.current
    const src = withGhosts(view || { persons: graphPersons, unions: graphUnions, filiations: graphFiliations }, ghostsRef.current, !view)
    const graph = {
      persons: src.persons,
      unions: src.unions,
      filiations: filiationsWithOrder(src.filiations, src.unions, group.source, order),
    }
    const result = computeBlockLayout(graph, focusPersonIdRef.current)
    const baseSource = base.children.find((n) => n.id === group.source)
    const source = result.children.find((n) => n.id === group.source)
    const shift = baseSource && source ? baseSource.x - source.x : 0
    if (shift) result.children.forEach((n) => { n.x += shift })
    return result
  }, [])

  const swapLayout = useCallback((next, frontId = null) => {
    const prev = layoutDataRef.current
    if (!prev || !next) return
    const prevById = new Map(prev.children.map((n) => [n.id, n]))
    const offsets = offsetsRef.current
    const reduce = prefersReducedMotion()
    for (const node of next.children) {
      const old = prevById.get(node.id)
      if (!old) continue
      const current = offsets.get(node.id)
      const delta = old.x + (current?.x || 0) - node.x
      if (reduce && node.id !== frontId) { offsets.delete(node.id); continue }
      if (Math.abs(delta) > 0.01 || current) offsets.set(node.id, { x: delta, v: current?.v || 0, spring: current?.spring || SHIFT_SPRING })
    }
    if (frontId) {
      const i = next.children.findIndex((n) => n.id === frontId)
      if (i >= 0) next.children.push(...next.children.splice(i, 1))
    }
    layoutDataRef.current = next
    needsRedrawRef.current = true
  }, [])

  const commitOrder = useCallback((group, order, base) => {
    const payload = buildOrderPayload(graphFiliations, graphUnions, group.source, order)
    const result = onReorderRef.current?.(payload)
    if (result && typeof result.catch === 'function') {
      result.catch(() => { if (!reorderRef.current) swapLayout(base) })
    }
  }, [swapLayout])

  const reorderWindowListeners = useRef(null)

  const endReorder = useCallback((commit) => {
    const drag = reorderRef.current
    if (reorderWindowListeners.current) {
      window.removeEventListener('mousemove', reorderWindowListeners.current.move)
      window.removeEventListener('mouseup', reorderWindowListeners.current.up)
      reorderWindowListeners.current = null
    }
    if (!drag) return
    clearTimeout(drag.timer)
    reorderRef.current = null
    if (drag.phase !== 'dragging') return
    const offset = offsetsRef.current.get(drag.nodeId)
    if (offset) offsetsRef.current.set(drag.nodeId, { ...offset, v: 0, spring: DROP_SPRING })
    if (canvasRef.current) canvasRef.current.style.cursor = 'grab'
    if (!commit) {
      swapLayout(drag.base, drag.nodeId)
    } else if (drag.index !== drag.originalIndex) {
      commitOrder(drag.group, moveInOrder(drag.group.ids, drag.nodeId, drag.index), drag.base)
    }
    needsRedrawRef.current = true
  }, [swapLayout, commitOrder])

  const updateReorder = useCallback((clientX) => {
    const drag = reorderRef.current
    if (drag?.phase !== 'dragging') return
    const slots = drag.slots
    drag.targetCenter = rubberBand(worldX(clientX) - drag.grab, slots[0], slots[slots.length - 1])
    const index = pickSlot(slots, drag.targetCenter, drag.index)
    if (index !== drag.index) {
      drag.index = index
      if (!drag.layouts.has(index)) drag.layouts.set(index, layoutForOrder(drag.group, moveInOrder(drag.group.ids, drag.nodeId, index), drag.base))
      swapLayout(drag.layouts.get(index), drag.nodeId)
    }
    needsRedrawRef.current = true
  }, [worldX, layoutForOrder, swapLayout])

  const startReorder = useCallback((clientX) => {
    const press = reorderRef.current
    const base = layoutDataRef.current
    const group = press && getSiblingGroups().get(press.nodeId)
    const node = group && base.children.find((n) => n.id === press.nodeId)
    if (!node) { reorderRef.current = null; return }
    clearTimeout(press.timer)
    const byId = new Map(base.children.map((n) => [n.id, n]))
    const index = group.ids.indexOf(press.nodeId)
    const visualCenter = centerX(node) + (offsetsRef.current.get(node.id)?.x || 0)
    reorderRef.current = {
      phase: 'dragging',
      nodeId: press.nodeId,
      group,
      base,
      slots: group.ids.map((id) => centerX(byId.get(id))),
      index,
      originalIndex: index,
      layouts: new Map([[index, base]]),
      grab: worldX(clientX) - visualCenter,
      targetCenter: visualCenter,
      pointer: press.pointer,
    }
    swapLayout(base, press.nodeId)
    isDragging.current = false
    hasDragged.current = true
    hoveredNodeId.current = null
    if (canvasRef.current) canvasRef.current.style.cursor = 'grabbing'
    if (press.pointer === 'touch') navigator.vibrate?.(8)
    if (press.pointer === 'mouse') {
      const move = (e) => updateReorder(e.clientX)
      const up = () => endReorder(true)
      reorderWindowListeners.current = { move, up }
      window.addEventListener('mousemove', move)
      window.addEventListener('mouseup', up)
    }
  }, [getSiblingGroups, worldX, swapLayout, updateReorder, endReorder, isDragging, hasDragged])

  const beginReorderPress = useCallback((clientX, clientY, pointer) => {
    const node = reorderTargetAt(clientX, clientY)
    if (!node) return false
    const press = { phase: 'pressing', nodeId: node.id, pointer, startX: clientX, startY: clientY, lastX: clientX, timer: null }
    if (pointer === 'touch') press.timer = setTimeout(() => { if (reorderRef.current === press) startReorder(press.lastX) }, REORDER_LONG_PRESS_MS)
    reorderRef.current = press
    return true
  }, [reorderTargetAt, startReorder])

  const moveSibling = useCallback((personId, delta) => {
    if (reorderRef.current || !canReorderNow()) return false
    const nodeId = `p-${personId}`
    const group = getSiblingGroups().get(nodeId)
    if (!group) return false
    const index = group.ids.indexOf(nodeId)
    const target = index + delta
    if (target < 0 || target >= group.ids.length) return false
    const base = layoutDataRef.current
    const order = moveInOrder(group.ids, nodeId, target)
    swapLayout(layoutForOrder(group, order, base), nodeId)
    commitOrder(group, order, base)
    return true
  }, [canReorderNow, getSiblingGroups, swapLayout, layoutForOrder, commitOrder])

  const getSiblingPlace = useCallback((personId) => {
    if (!layoutDataRef.current) return null
    const group = getSiblingGroups().get(`p-${personId}`)
    return group ? { index: group.ids.indexOf(`p-${personId}`), count: group.ids.length } : null
  }, [getSiblingGroups])

  useEffect(() => {
    window.parenthesePlacement = () => placementRef.current?.()
    const onKey = (e) => {
      if (e.key === 'Escape' && reorderRef.current?.phase === 'dragging') endReorder(false)
      if (e.altKey && e.shiftKey && e.code === 'KeyP' && placementRef.current) downloadPlacement(placementRef.current())
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      delete window.parenthesePlacement
    }
  }, [endReorder])

  useEffect(() => { if (!reorderEnabled && reorderRef.current) endReorder(false) }, [reorderEnabled, endReorder])

  useImperativeHandle(zoomApiRef, () => ({
    zoomTo: (newScale) => {
      const canvas = canvasRef.current
      if (!canvas) return
      const rect = canvas.getBoundingClientRect()
      const cx = rect.width / 2
      const cy = rect.height / 2
      const base = targetTransformRef.current
      const clamped = Math.min(MAX_SCALE, Math.max(MIN_SCALE, newScale))
      const ratio = clamped / base.scale
      targetTransformRef.current = {
        scale: clamped,
        x: cx - ratio * (cx - base.x),
        y: cy - ratio * (cy - base.y),
      }
    },
    resetZoom: () => {
      if (initialTransformRef.current) {
        targetTransformRef.current = { ...initialTransformRef.current }
      }
    },
    keepPersonInPlace: (personId) => anchorOn(personId),
    willRecentre: (personId) => { anchorOn(personId); pendingCentreRef.current = String(personId) },
    frame: (personId) => {
      if (String(personId) !== String(focusPersonIdRef.current)) { anchorOn(personId); return }
      const target = frameView(layoutDataRef.current, personId, lastViewRef.current?.depth, { maxScale: Math.max(targetTransformRef.current.scale, READABLE_SCALE), keepScale: targetTransformRef.current.scale })
      if (target) targetTransformRef.current = target
    },
    focusPerson: (personId, { ifCovered = false } = {}) => {
      const canvas = canvasRef.current
      const key = `p-${personId}`
      const node = layoutDataRef.current?.children.find(n => n.id === key) ?? sentiersRef.current?.nodes.find(n => n.id === key)
      if (pendingCentreRef.current != null || (!node && onRecentreRef.current)) {
        pendingFocusRef.current = { id: String(personId), ifCovered }
        if (!node && pendingCentreRef.current == null) onRecentreRef.current(String(personId))
        return
      }
      if (!canvas || !node) return
      const rect = canvas.getBoundingClientRect()
      const pos = getAnimatedPos(node, performance.now())
      const phone = rect.width <= 768
      if (ifCovered && !phone && pos.cx * transformRef.current.scale + transformRef.current.x > 440) return
      const scale = targetTransformRef.current.scale
      const fiche = Boolean(document.querySelector('.person-card, .fo-self'))
      const covered = fiche || Boolean(document.querySelector('.fo-ask'))
      const screenX = phone || !fiche ? rect.width / 2 : (408 + rect.width) / 2
      const screenY = phone && covered ? rect.height * 0.22 : rect.height * 0.45
      targetTransformRef.current = { scale, x: screenX - pos.cx * scale, y: screenY - pos.cy * scale }
    },
    focusPersons: (personIds) => {
      const canvas = canvasRef.current
      const wanted = new Set(personIds.map((id) => `p-${id}`))
      const nodes = (layoutDataRef.current?.children || []).filter((n) => wanted.has(n.id))
      if (!canvas || nodes.length < personIds.length) { pendingFrameRef.current = personIds; return }
      pendingFrameRef.current = null
      const rect = canvas.getBoundingClientRect()
      const now = performance.now()
      const centers = nodes.map((n) => getAnimatedPos(n, now))
      const xs = centers.map((p) => p.cx)
      const ys = centers.map((p) => p.cy)
      const margin = 140 // un portrait et son prénom
      const fit = Math.min((rect.width - 32) / (Math.max(...xs) - Math.min(...xs) + margin), (rect.height * 0.6) / (Math.max(...ys) - Math.min(...ys) + margin))
      const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, Math.min(Math.max(targetTransformRef.current.scale, 1), fit)))
      const cx = (Math.min(...xs) + Math.max(...xs)) / 2
      const cy = (Math.min(...ys) + Math.max(...ys)) / 2
      targetTransformRef.current = { scale, x: rect.width / 2 - cx * scale, y: rect.height * 0.42 - cy * scale }
    },
    getScale: () => transformRef.current.scale,
    moveSibling,
    getSiblingPlace,
    MIN_SCALE,
    MAX_SCALE,
  }), [getAnimatedPos, moveSibling, getSiblingPlace])

  const zoomAt = useCallback((factor, center) => {
    const base = targetTransformRef.current
    const newScale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, base.scale * factor))
    const ratio = newScale / base.scale
    isZooming.current = true
    if (zoomTimeoutRef.current) clearTimeout(zoomTimeoutRef.current)
    zoomTimeoutRef.current = setTimeout(() => { isZooming.current = false }, 220)
    targetTransformRef.current = {
      scale: newScale,
      x: center.x - ratio * (center.x - base.x),
      y: center.y - ratio * (center.y - base.y),
    }
  }, [isZooming, targetTransformRef, zoomTimeoutRef])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return undefined
    const resize = () => {
      const cssW = canvas.clientWidth || window.innerWidth
      const cssH = canvas.clientHeight || window.innerHeight
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const w = Math.floor(cssW * dpr), h = Math.floor(cssH * dpr)
      if (canvas.width === w && canvas.height === h && dprRef.current === dpr) return
      dprRef.current = dpr
      canvas.width = w
      canvas.height = h
      needsRedrawRef.current = true
    }
    resize()
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(resize)
    observer?.observe(canvas)
    window.addEventListener('resize', resize)
    return () => {
      observer?.disconnect()
      window.removeEventListener('resize', resize)
    }
  }, [])

  useEffect(() => {
    if (indexRef.current.rev !== graphRevision) indexRef.current = { rev: graphRevision, index: familyIndex({ persons: graphPersons, unions: graphUnions, filiations: graphFiliations }) }
    pendingCentreRef.current = null
    const view = centredView(indexRef.current.index, focusPersonId, depth)
    if (view.personIds && revealKey) for (const id of revealKey.split(',')) view.personIds.add(id)
    const full = { persons: graphPersons, unions: graphUnions, filiations: graphFiliations }
    const viewGraph = view.personIds ? subgraphOf(view.personIds, full) : null
    const graph = hasGhosts(ghosts) ? withGhosts(viewGraph || full, ghosts, !viewGraph) : viewGraph
    const legacy = annotationData.some((a) => !readAnchor(a))
    let cancelled = false
    const run = async () => {
      const departure = legacy && graph ? (await layoutInBackground({ kind: 'layout', graph: full, focus: focusPersonId })).result : null
      let { result, state } = await layoutInBackground({ kind: 'layout', graph: graph || full, focus: focusPersonId })
      if (cancelled) return
      let layoutInput = graph || full
      if (legacy) {
        const anchored = anchorLegacy(annotationData, layoutCenters(departure || result))
        for (const ann of anchored) updateAnnotationInStore(ann.id, { style: ann.style })
        if (anchored.length) onAnnotationsAnchoredRef.current?.(anchored)
      }

      const canvas = canvasRef.current
      if (!canvas) return
      const cssW = canvas.clientWidth || window.innerWidth
      const cssH = canvas.clientHeight || window.innerHeight

      let kept = null
      if (view.personIds && sentiersShownAt(depth)) {
        const familyFrame = frameView(result, focusPersonId, depth, { card: personCard(), maxScale: INIT_MAX_SCALE })
        const free = freeArea(cssW, cssH, null)
        const distance = new Map(), visible = new Set()
        if (familyFrame) for (const n of result.children) {
          if (n._type !== 'person' || !view.personIds.has(String(n._data?.id))) continue
          const id = String(n._data.id)
          const sx = (n.x + n.width / 2) * familyFrame.scale + familyFrame.x, sy = (n.y + n.height / 2) * familyFrame.scale + familyFrame.y
          if (sx > free.left && sx < free.right && sy > free.top && sy < free.bottom) visible.add(id)
          distance.set(id, Math.hypot(sx - (free.left + free.right) / 2, sy - (free.top + free.bottom) / 2))
        }
        const found = computeSentiers(indexRef.current.index, view.personIds, { visible, distance, phone: cssW <= 768 })
        if (found.members.length) {
          const trails = await layoutInBackground({ kind: 'trails', found, shownIds: [...view.personIds], full, focus: focusPersonId, ghosts, base: hasGhosts(ghosts) ? null : boxesOf(result) })
          if (cancelled) return
          if (trails.kept.members.length) ({ kept, input: layoutInput, result, state } = trails)
        }
      }

      const prevCouples = coupleBarMeta
      restoreLayoutState(state)
      focusPersonIdRef.current = focusPersonId
      shownRef.current = view.personIds
      viewGraphRef.current = viewGraph

      let sentier = null
      if (kept) {
        const ghostKey = new Set(kept.members.map((m) => `p-${m.personId}`))
        const byKey = new Map(kept.members.map((m) => [`p-${m.personId}`, m]))
        const mainChild = new Set((result.edges || []).filter((e) => !ghostKey.has(e.targets[0])).map((e) => e.sources[0]))
        const dropUnion = new Set([
          ...coupleBarMeta.filter((e) => (ghostKey.has(e.p1Key) && ghostKey.has(e.p2Key)) || ((ghostKey.has(e.p1Key) || ghostKey.has(e.p2Key)) && !mainChild.has(e.elkId))).map((e) => e.elkId),
          ...result.children.filter((n) => n.id.startsWith('vu-') && ghostKey.has(`p-${n.id.slice(3)}`)).map((n) => n.id),
        ])
        const couples = []
        for (let i = coupleBarMeta.length - 1; i >= 0; i--) if (ghostKey.has(coupleBarMeta[i].p1Key) || ghostKey.has(coupleBarMeta[i].p2Key)) couples.push(...coupleBarMeta.splice(i, 1))
        const ghostEdge = (e) => ghostKey.has(e.targets[0]) || dropUnion.has(e.sources[0])
        const nodes = result.children.filter((n) => ghostKey.has(n.id)).map((n) => ({ ...n, _sentier: byKey.get(n.id) }))
        const unions = result.children.filter((n) => dropUnion.has(n.id))
        const edges = (result.edges || []).filter(ghostEdge)
        result = {
          ...result,
          children: result.children.filter((n) => !ghostKey.has(n.id) && !dropUnion.has(n.id)),
          edges: (result.edges || []).filter((e) => !ghostEdge(e)),
        }
        sentier = { nodes, unions, couples, edges }
      }

      const personNodes = result.children.filter((n) => n._type === 'person')
      let focusNode = focusPersonId != null ? personNodes.find((n) => String(n._data?.id) === String(focusPersonId)) : null
      if (!focusNode && personNodes.length > 0) {
        const cx = personNodes.reduce((sum, n) => sum + n.x + n.width / 2, 0) / personNodes.length
        const cy = personNodes.reduce((sum, n) => sum + n.y + n.height / 2, 0) / personNodes.length
        const candidates = personNodes.some((n) => n._data?.photo) ? personNodes.filter((n) => n._data?.photo) : personNodes
        focusNode = candidates.reduce((best, n) => {
          const d = (n.x + n.width / 2 - cx) ** 2 + (n.y + n.height / 2 - cy) ** 2
          return !best || d < best.d ? { n, d } : best
        }, null)?.n || null
      }
      const starts = []
      if (sentier && focusNode) {
        const fx = focusNode.x + focusNode.width / 2, fy = focusNode.y + focusNode.height / 2
        const near = (n) => Math.hypot(n.x + n.width / 2 - fx, n.y + n.height / 2 - fy)
        for (const n of sentier.nodes.filter((g) => g._sentier.step === 1 && !g._sentier.side).sort((a, b) => near(a) - near(b))) {
          if (starts.length < 2 && !starts.some((g) => g._sentier.trail === n._sentier.trail)) starts.push(n)
        }
      }
      const arrival = focusNode ? frameView(result, focusNode._data?.id, depth, { card: personCard(), maxScale: INIT_MAX_SCALE }) : null
      if (arrival && starts.length) {
        const free = freeArea(cssW, cssH, personCard())
        const at = (n) => ({ x: (n.x + n.width / 2) * arrival.scale + arrival.x, y: (n.y + n.height / 2) * arrival.scale + arrival.y })
        const into = (v, lo, hi) => (v < lo ? lo - v : v > hi ? hi - v : 0)
        for (const g of starts) {
          const p = at(g), f = at(focusNode)
          const dx = into(p.x, free.left + 70, free.right - 70), dy = into(p.y, free.top + 50, free.bottom - 70)
          if (!into(f.x + dx, free.left + 90, free.right - 90) && !into(f.y + dy, free.top + 70, free.bottom - 90)) { arrival.x += dx; arrival.y += dy }
        }
      }
      let { scale, x: offsetX, y: offsetY } = arrival || { scale: 1, x: cssW / 2, y: cssH / 2 }

      const treeId = String(graphPersons[0]?.id ?? '')
      const last = lastViewRef.current
      const held = !anchorRef.current && Boolean(last && last.tree === treeId && last.focus === focusPersonId && last.depth === depth && last.reveal === revealKey)
      if (held) {
        const entering = entranceRef.current?.camera && !entranceRef.current.finished
        anchorOn(selectedPersonIdRef.current ?? focusPersonId, entering ? entranceRef.current.camera.to : targetTransformRef.current)
      }
      const anc = anchorRef.current
      anchorRef.current = null
      const ancNode = anc && personNodes.find((n) => String(n._data?.id) === anc.id)
      if (ancNode) {
        scale = anc.scale
        offsetX = anc.sx - (ancNode.x + ancNode.width / 2) * scale
        offsetY = anc.sy - (ancNode.y + ancNode.height / 2) * scale
      }

      const prevTransform = transformRef.current
      const init = { x: offsetX, y: offsetY, scale }
      initialTransformRef.current = init
      transformRef.current = init
      targetTransformRef.current = init
      const prevLayout = layoutDataRef.current
      const prevRandom = nodeRandomDataRef.current
      nodeRandomDataRef.current = generateNodeRandomData(result.children, result.edges)
      if (prevLayout) for (const n of result.children) if (prevRandom.has(n.id)) nodeRandomDataRef.current.set(n.id, prevRandom.get(n.id))
      lastViewRef.current = { tree: treeId, rev: graphRevision, focus: focusPersonId, depth, reveal: revealKey }
      const moving = Boolean(prevLayout && last && last.tree === treeId && last.rev === graphRevision && (last.focus !== focusPersonId || last.depth !== depth || last.reveal !== revealKey)) && !prefersReducedMotion()
      transitionRef.current = null
      const born = new Set()
      if (moving) {
        const centre = (n) => ({ x: n.x + n.width / 2, y: n.y + n.height / 2 })
        const toNow = (n) => {
          const c = centre(n)
          return { x: (c.x * prevTransform.scale + prevTransform.x - init.x) / init.scale, y: (c.y * prevTransform.scale + prevTransform.y - init.y) / init.scale }
        }
        const oldById = new Map(prevLayout.children.map((n) => [n.id, n]))
        const newIds = new Set(result.children.map((n) => n.id))
        const far = Math.hypot(cssW, cssH) / init.scale
        const from = new Map()
        for (const n of result.children) {
          const o = oldById.get(n.id)
          if (o && ancNode) {
            const p = toNow(o), c = centre(n)
            if (Math.hypot(p.x - c.x, p.y - c.y) < far) { from.set(n.id, { dx: p.x - c.x, dy: p.y - c.y }); continue }
          }
          if (!o || !ancNode) born.add(n.id)
        }
        if (ancNode) {
          const index = indexRef.current.index
          for (const n of result.children) {
            if (!born.has(n.id)) continue
            const pid = n._type === 'person' ? String(n._data?.id) : n._type === 'union' ? String(n._data?.p1Key || '').replace(/^p-/, '') : null
            if (pid == null) continue
            const kin = n._type === 'person' ? [...(index.parents.get(pid) || []), ...(index.children.get(pid) || []), ...(index.partners.get(pid) || [])] : [pid]
            const origin = kin.map((id) => oldById.get(`p-${id}`)).find(Boolean)
            if (!origin) continue
            const p = toNow(origin), c = centre(n)
            from.set(n.id, { dx: p.x - c.x, dy: p.y - c.y })
          }
        }
        const anchor = ancNode || focusNode
        const plan = planRedessin({
          layout: result, couples: coupleBarMeta, prevLayout, prevCouples, born, anchor,
          pace: last.focus === focusPersonId && last.depth === depth ? 2.2 : 1,
          view: { x0: -init.x / init.scale, y0: -init.y / init.scale, x1: (cssW - init.x) / init.scale, y1: (cssH - init.y) / init.scale },
        })
        for (const id of born) from.delete(id)
        const leaving = ancNode ? prevLayout.children.filter((o) => !newIds.has(o.id)).map((o) => {
          const p = toNow(o)
          return { ...o, x: p.x - o.width / 2, y: p.y - o.height / 2, _fold: plan.fold.get(o.id) }
        }) : []
        const leavingIds = new Set(leaving.map((o) => o.id))
        const leavingEdges = (prevLayout.edges || []).filter((e) => !e._renvoi && (leavingIds.has(e.sources[0]) || leavingIds.has(e.targets[0])))
        const leavingCouples = prevCouples.filter((m) => leavingIds.has(m.elkId) || leavingIds.has(m.p1Key) || leavingIds.has(m.p2Key))
        transitionRef.current = { start: -1, duration: plan.glideMs, end: plan.endMs, from, leaving, leavingEdges, leavingCouples, randomData: prevRandom, plan }
      }

      const nodeSchedule = new Map()
      const coupleSchedule = new Map()
      const edgeSchedule = new Map()
      const orbitSchedule = new Map()
      let maxEndMs = 0
      let camera = null
      const firstOpen = treeId !== '' && openedTreeRef.current !== treeId
      if (treeId) openedTreeRef.current = treeId
      const plan = transitionRef.current?.plan
      if (!firstOpen) {
        for (const n of result.children) nodeSchedule.set(n.id, born.has(n.id) ? { startMs: plan?.bornStart.get(n.id) ?? 60, duration: plan?.bornMs ?? 400 } : { startMs: -Infinity, duration: 1 })
      } else if (prefersReducedMotion() || !focusNode) {
        for (const n of result.children) nodeSchedule.set(n.id, { startMs: 0, duration: ENTRANCE_REDUCED_DURATION })
        maxEndMs = ENTRANCE_REDUCED_DURATION
      } else {
        const fx = focusNode.x + focusNode.width / 2, fy = focusNode.y + focusNode.height / 2
        const sx = fx * init.scale + init.x, sy = fy * init.scale + init.y
        const at = (sc) => ({ scale: sc, x: sx - fx * sc, y: sy - fy * sc })
        camera = { from: at(Math.min(MAX_SCALE, Math.max(ENTRANCE_CAMERA_FROM_SCALE, init.scale * 1.6))), to: init, durationMs: ENTRANCE_CAMERA_DURATION }
        camera.last = camera.from
        const entersAt = (n) => {
          const nx = n.x + n.width / 2 - fx, ny = n.y + n.height / 2 - fy
          for (let i = 0; i <= 60; i++) {
            const sc = camera.from.scale + (init.scale - camera.from.scale) * easeOutQuint(i / 60)
            const px = sx + nx * sc, py = sy + ny * sc
            if (px > -40 && px < cssW + 40 && py > -40 && py < cssH + 40) return (i / 60) * camera.durationMs
          }
          return null
        }
        for (const n of result.children) {
          const t = n === focusNode ? 0 : entersAt(n)
          if (t == null) { nodeSchedule.set(n.id, { startMs: -Infinity, duration: 1 }); continue }
          const startMs = t === 0 ? 0 : Math.max(0, t - 120) + Math.random() * 40
          nodeSchedule.set(n.id, { startMs, duration: ENTRANCE_NODE_DURATION })
          maxEndMs = Math.max(maxEndMs, startMs + ENTRANCE_NODE_DURATION)
        }
        transformRef.current = camera.from
        targetTransformRef.current = camera.from
      }

      coupleBarMeta.forEach(({ elkId, p1Key, p2Key }) => {
        const s1 = nodeSchedule.get(p1Key)
        const s2 = nodeSchedule.get(p2Key)
        if (s1 && s2) {
          const startMs = Math.max(s1.startMs, s2.startMs) + ENTRANCE_NODE_DURATION * 0.5 + ENTRANCE_LINE_DELAY * 0.3
          coupleSchedule.set(elkId, { startMs, duration: ENTRANCE_LINE_DURATION })
          maxEndMs = Math.max(maxEndMs, startMs + ENTRANCE_LINE_DURATION)
        }
      })

      if (result.edges) {
        result.edges.forEach(edge => {
          const sourceId = edge.sources[0]
          const sSource = nodeSchedule.get(sourceId)
          if (sSource) {
            const startMs = sSource.startMs + ENTRANCE_LINE_DELAY
            edgeSchedule.set(edge.id, { startMs, duration: ENTRANCE_LINE_DURATION })
            maxEndMs = Math.max(maxEndMs, startMs + ENTRANCE_LINE_DURATION)
          }
        })
      }

      result.children.forEach(node => {
        if (node._type !== 'person') return
        const sNode = nodeSchedule.get(node.id)
        if (!sNode) return
        const pMedias = getPersonMedias(node._data.id)
        const count = Math.min(pMedias.length, MAX_ORBIT_MEDIAS)
        for (let i = 0; i < count; i++) {
          const startMs = sNode.startMs + sNode.duration + ENTRANCE_ORBIT_DELAY + i * ENTRANCE_ORBIT_STAGGER
          orbitSchedule.set(`${node.id}:${i}`, { startMs, duration: ENTRANCE_ORBIT_DURATION })
          maxEndMs = Math.max(maxEndMs, startMs + ENTRANCE_ORBIT_DURATION)
        }
      })

      if (!firstOpen && born.size) {
        const at = (id) => nodeSchedule.get(id)?.startMs ?? -Infinity
        const after = (...ids) => {
          const startMs = Math.max(...ids.map(at))
          return plan?.threads || !Number.isFinite(startMs) ? { startMs: -Infinity, duration: 1 } : { startMs: startMs + 120, duration: 300 }
        }
        for (const { elkId, p1Key, p2Key } of coupleBarMeta) if (coupleSchedule.has(elkId)) coupleSchedule.set(elkId, after(p1Key, p2Key, elkId))
        for (const e of result.edges || []) edgeSchedule.set(e.id, after(e.sources[0], e.targets[0]))
        for (const [k, v] of orbitSchedule) if (Number.isFinite(v.startMs)) orbitSchedule.set(k, { startMs: at(k.slice(0, k.lastIndexOf(':'))) + 260, duration: 300 })
        maxEndMs = (plan?.endMs ?? 600) + 200
      }

      entranceRef.current = {
        camera,
        startTime: -1,
        nodeSchedule, coupleSchedule, edgeSchedule, orbitSchedule,
        totalDurationMs: maxEndMs,
        finished: false,
      }

      sentiersRef.current = null
      hoveredSentierRef.current = null
      if (sentier) {
        const frame = arrival || init
        const { nodes } = sentier
        const randomData = generateNodeRandomData(nodes)
        for (const rd of randomData.values()) rd.orbitSlots = []
        const wait = prefersReducedMotion() ? 0 : firstOpen ? maxEndMs : (plan?.endMs ?? 0)
        sentiersRef.current = { nodes, unions: sentier.unions, couples: sentier.couples, edges: sentier.edges, whole: { children: [...result.children, ...nodes, ...sentier.unions], edges: [...(result.edges || []), ...sentier.edges] }, allCouples: [...coupleBarMeta, ...sentier.couples], randomData, baseScale: frame.scale, showFrom: performance.now() + wait, alpha: new Map() }
      }

      offsetsRef.current = new Map()
      reorderRef.current = null
      layoutDataRef.current = result
      const couplesNow = [...coupleBarMeta]
      placementRef.current = () => placementSnapshot({ input: layoutInput, focusPersonId, depth, result, couples: couplesNow, sentier })
      needsRedrawRef.current = true
      setLayoutReady(true)
      if (ancNode && !held && !(last && last.focus === focusPersonId && last.depth === depth)) {
        if (pendingFocusRef.current?.id === String(focusPersonId)) pendingFocusRef.current = null
        const keep = scale
        requestAnimationFrame(() => {
          const target = frameView(result, focusNode._data?.id, depth, { card: personCard(), maxScale: Math.min(MAX_SCALE, Math.max(keep, READABLE_SCALE)), keepScale: keep })
          if (target) targetTransformRef.current = target
        })
      }
      if (pendingFocusRef.current) {
        const { id, ifCovered } = pendingFocusRef.current
        pendingFocusRef.current = null
        requestAnimationFrame(() => zoomApiRef?.current?.focusPerson?.(id, { ifCovered }))
      }
      if (pendingFrameRef.current) {
        const ids = pendingFrameRef.current
        pendingFrameRef.current = null
        requestAnimationFrame(() => zoomApiRef?.current?.focusPersons?.(ids))
      }
    }
    run().catch((error) => { if (error.name !== 'AbortError') throw error })
    return () => { cancelled = true }
  }, [graphRevision, focusPersonId, depth, ghosts, revealKey])

  useEffect(() => {
    selectedPersonIdRef.current = selectedPersonId
  }, [selectedPersonId])

  const searchHighlightIdsRef = useRef(searchHighlightIds)
  useEffect(() => {
    searchHighlightIdsRef.current = searchHighlightIds
    searchHighlightSetRef.current = new Set(searchHighlightIds.map(id => `p-${id}`))
  }, [searchHighlightIds])

  useEffect(() => {
    const relatives = new Set()
    if (selectedPersonId != null) {
      getParents(selectedPersonId).forEach(p => relatives.add(`p-${p.id}`))
      getChildren(selectedPersonId).forEach(c => relatives.add(`p-${c.id}`))
      getPersonUnions(selectedPersonId).forEach(u => {
        const spouseId = u.partner1Id === selectedPersonId ? u.partner2Id : u.partner1Id
        relatives.add(`p-${spouseId}`)
      })
    }
    immediateRelativesRef.current = relatives
  }, [selectedPersonId])

  useEffect(() => {
    if (!layoutReady) return

    let rafId

    const animate = (timestamp) => {
      let dirty = needsRedrawRef.current || birthdayAnimating()
      needsRedrawRef.current = false

      const entrance = entranceRef.current
      if (entrance && entrance.startTime < 0) entrance.startTime = timestamp
      const transition = transitionRef.current
      if (transition) {
        if (transition.start < 0) transition.start = timestamp
        if (timestamp - transition.start > transition.end) transitionRef.current = null
        dirty = true
      }
      const elapsed = entrance ? timestamp - entrance.startTime : Infinity
      const entranceActive = entrance && !entrance.finished
      if (entranceActive && elapsed > entrance.totalDurationMs + 100) entrance.finished = true
      if (entrance && elapsed < entrance.totalDurationMs + 500) dirty = true

      const cam = entrance?.camera
      if (cam) {
        if (targetTransformRef.current !== cam.last) entrance.camera = null
        else {
          const k = easeOutQuint(Math.min(1, Math.max(0, elapsed / cam.durationMs)))
          const t = {
            scale: cam.from.scale + (cam.to.scale - cam.from.scale) * k,
            x: cam.from.x + (cam.to.x - cam.from.x) * k,
            y: cam.from.y + (cam.to.y - cam.from.y) * k,
          }
          transformRef.current = t
          targetTransformRef.current = t
          cam.last = t
          dirty = true
          if (k >= 1) entrance.camera = null
        }
      }
      const target = targetTransformRef.current
      const prev = transformRef.current
      const easing = isDragging.current ? 0.24 : isZooming.current ? 0.08 : 0.14
      const next = {
        x: approach(prev.x, target.x, easing, 0.05),
        y: approach(prev.y, target.y, easing, 0.05),
        scale: approach(prev.scale, target.scale, easing, 1e-4),
      }
      if (next.x !== prev.x || next.y !== prev.y || next.scale !== prev.scale) dirty = true
      transformRef.current = next

      const dt = lastFrameRef.current ? Math.min(0.034, (timestamp - lastFrameRef.current) / 1000) : 1 / 60
      lastFrameRef.current = timestamp
      const drag = reorderRef.current?.phase === 'dragging' ? reorderRef.current : null
      if (offsetsRef.current.size > 0) {
        for (const [id, state] of offsetsRef.current) {
          if (drag && id === drag.nodeId) continue
          const next = springStep(state, dt, state.spring)
          if (isSettled(next)) offsetsRef.current.delete(id)
          else offsetsRef.current.set(id, { ...next, spring: state.spring })
        }
        dirty = true
      }
      if (drag && layoutDataRef.current) {
        const held = layoutDataRef.current.children.find((n) => n.id === drag.nodeId)
        if (held) offsetsRef.current.set(drag.nodeId, { x: drag.targetCenter - centerX(held), v: 0, spring: DROP_SPRING })
        dirty = true
      }
      for (const [id, value] of liftScalesRef.current) {
        const target = drag && id === drag.nodeId ? 1 : 0
        const next = approach(value, target, 0.28, 0.002)
        if (next === 0 && target === 0) liftScalesRef.current.delete(id)
        else liftScalesRef.current.set(id, next)
        if (next !== value) dirty = true
      }
      if (drag && !liftScalesRef.current.has(drag.nodeId)) { liftScalesRef.current.set(drag.nodeId, 0); dirty = true }

      const layoutData = layoutDataRef.current
      const canvas = canvasRef.current
      if (!layoutData || !canvas) { rafId = requestAnimationFrame(animate); return }
      const { x, y, scale } = transformRef.current

      const hoverEasing = 0.12
      layoutData.children.forEach(node => {
        if (node._type !== 'person') return
        const targetScale = hoveredNodeId.current === node.id ? 1 : 0
        const prevScale = hoverScales.current.get(node.id) || 0
        const newScale = approach(prevScale, targetScale, hoverEasing)
        if (newScale !== prevScale) { dirty = true; hoverScales.current.set(node.id, newScale) }
        const rd = nodeRandomDataRef.current.get(node.id)
        const pMedias = getPersonMedias(node._data.id)
        const orbitSlots = rd?.orbitSlots || []
        const orbitCount = Math.min(pMedias.length, MAX_ORBIT_MEDIAS)
        for (let i = 0; i < orbitCount; i++) {
          const key = `${node.id}:${i}`
          const slot = orbitSlots[i]
          if (!slot) continue
          const isHovered = hoveredMediaKey.current === key
          const prevMh = mediaHoverState.current.get(key) || { scale: 0, dx: 0, dy: 0 }
          const dirX = Math.cos(slot.angle)
          const dirY = Math.sin(slot.angle)
          const targetS = isHovered ? 1 : 0
          const targetDx = isHovered ? dirX * 6 : 0
          const targetDy = isHovered ? dirY * 6 : 0
          const nextMh = {
            scale: approach(prevMh.scale, targetS, hoverEasing),
            dx: approach(prevMh.dx, targetDx, hoverEasing),
            dy: approach(prevMh.dy, targetDy, hoverEasing),
          }
          if (nextMh.scale !== prevMh.scale || nextMh.dx !== prevMh.dx || nextMh.dy !== prevMh.dy) {
            dirty = true
            mediaHoverState.current.set(key, nextMh)
          }
        }
      })

      const dragTarget = annotationHandlers?.isDragging ? 1 : 0
      const prevLift = dragLiftProgress.current
      dragLiftProgress.current = approach(prevLift, dragTarget, 0.15, 0.005)
      if (dragLiftProgress.current !== prevLift) dirty = true
      if (annotationHandlers?.activeTool || annotationHandlers?.isDragging) dirty = true
      if (annotationData !== lastAnnotationDataRef.current) { lastAnnotationDataRef.current = annotationData; dirty = true }

      const selectedElkId = selectedPersonIdRef.current != null ? `p-${selectedPersonIdRef.current}` : null
      const selectionEasing = 0.08
      layoutData.children.forEach(node => {
        if (node._type !== 'person') return
        let targetGlow = 0
        if (selectedElkId) {
          if (node.id === selectedElkId) targetGlow = 1.0
          else if (immediateRelativesRef.current.has(node.id)) targetGlow = 0.6
        }
        const prevGlow = selectedGlowScales.current.get(node.id) || 0
        const nextGlow = approach(prevGlow, targetGlow, selectionEasing)
        if (nextGlow !== prevGlow) { dirty = true; selectedGlowScales.current.set(node.id, nextGlow) }
      })

      const searchEasing = 0.12
      const searchHighlightSet = searchHighlightSetRef.current
      layoutData.children.forEach(node => {
        if (node._type !== 'person') return
        const targetSearchGlow = searchHighlightSet.has(node.id) ? 1.2 : 0
        const prevSearchGlow = searchGlowScales.current.get(node.id) || 0
        const nextSearchGlow = approach(prevSearchGlow, targetSearchGlow, searchEasing)
        if (nextSearchGlow !== prevSearchGlow) { dirty = true; searchGlowScales.current.set(node.id, nextSearchGlow) }
      })

      if (hoveredNodeId.current) hoverLeftAt.current = -1
      else if (hoverLeftAt.current < 0) hoverLeftAt.current = timestamp
      const ghostHovered = !sentiersRef.current ? null : hoveredSentierRef.current?.id ?? sentiersRef.current.nodes.find((n) => n.id === selectedElkId)?.id ?? null
      const currentHovered = ghostHovered || hoveredNodeId.current
        || (timestamp - hoverLeftAt.current < 150 ? lastPathInputRef.current.hovered : null)
      const pathFrom = ghostHovered ? `p-${focusPersonIdRef.current}` : selectedElkId
      const pathInputChanged = lastPathInputRef.current.selected !== pathFrom ||
                                lastPathInputRef.current.hovered !== currentHovered
      if (pathInputChanged) {
        dirty = true
        lastPathInputRef.current = { selected: pathFrom, hovered: currentHovered }
        if (pathFrom && currentHovered && currentHovered !== pathFrom && currentHovered.startsWith('p-')) {
          const result = ghostHovered
            ? findPathBFS(pathFrom, currentHovered, sentiersRef.current.whole, graphPersons, sentiersRef.current.allCouples)
            : findPathBFS(pathFrom, currentHovered, layoutData, graphPersons)
          pathNodesRef.current = result ? result.nodePath : []
          pathEdgesRef.current = result ? result.edgePath : []
          pathLabelRef.current = result ? result.label : ''
          pathStartTime.current = timestamp
        } else {
          pathNodesRef.current = []
          pathEdgesRef.current = []
          pathLabelRef.current = ''
          pathStartTime.current = -1
        }
      }

      const PATH_EDGE_STAGGER = 120
      const PATH_EDGE_DURATION = 300
      const pathElapsed = pathStartTime.current > 0 ? timestamp - pathStartTime.current : -1
      const pathEasing = 0.12

      for (let i = 0; i < pathEdgesRef.current.length; i++) {
        const e = pathEdgesRef.current[i]
        const staggeredTarget = pathElapsed >= 0
          ? easeOutCubic(Math.min(1, Math.max(0, (pathElapsed - i * PATH_EDGE_STAGGER) / PATH_EDGE_DURATION)))
          : 0
        const edgeValue = Math.max(staggeredTarget, pathProgressRef.current.get(e.id) || 0)
        if (pathProgressRef.current.get(e.id) !== edgeValue) { dirty = true; pathProgressRef.current.set(e.id, edgeValue) }
      }
      for (let i = 0; i < pathNodesRef.current.length; i++) {
        const n = pathNodesRef.current[i]
        const edgeIdx = Math.max(0, i - 1)
        const staggeredTarget = pathElapsed >= 0
          ? easeOutCubic(Math.min(1, Math.max(0, (pathElapsed - edgeIdx * PATH_EDGE_STAGGER) / PATH_EDGE_DURATION)))
          : 0
        const nodeValue = Math.max(staggeredTarget, pathProgressRef.current.get(n) || 0)
        if (pathProgressRef.current.get(n) !== nodeValue) { dirty = true; pathProgressRef.current.set(n, nodeValue) }
      }

      if (pathProgressRef.current.size > 0) {
        const activePathEdges = new Set(pathEdgesRef.current.map(e => e.id))
        const activePathNodes = new Set(pathNodesRef.current)
        for (const [key, val] of pathProgressRef.current) {
          if (!activePathEdges.has(key) && !activePathNodes.has(key)) {
            dirty = true
            const next = val + (0 - val) * pathEasing
            if (Math.abs(next) < 0.001) pathProgressRef.current.delete(key)
            else pathProgressRef.current.set(key, next)
          }
        }
      }

      const lastEdgeStart = (pathEdgesRef.current.length - 1) * PATH_EDGE_STAGGER
      const targetLabelAlpha = pathElapsed >= 0 && pathElapsed > lastEdgeStart ? 1 : 0
      const prevLabelAlpha = pathLabelAlpha.current
      pathLabelAlpha.current = approach(prevLabelAlpha, targetLabelAlpha, pathEasing)
      if (pathLabelAlpha.current !== prevLabelAlpha) dirty = true

      const newDisplayLabel = pathLabelAlpha.current > 0.05 ? pathLabelRef.current : ''
      if (newDisplayLabel !== displayLabelRef.current) {
        displayLabelRef.current = newDisplayLabel
        setDisplayLabel(newDisplayLabel)
      }

      const sentiers = sentiersRef.current
      if (sentiers && timestamp < sentiers.showFrom + SENTIER_APPEAR_MS) dirty = true

      const trav = traversingRef.current
      if (trav.layout !== layoutData) {
        trav.layout = layoutData
        trav.map = traversingSibships(layoutData, coupleBarMeta)
        trav.nodeMap = new Map(layoutData.children.map(n => [n.id, n]))
      }
      const sibHover = sibHoverRef.current
      const overSib = hoveredNodeId.current || isDragging.current ? null : hitSibship(mouseWorldPos.current.x, mouseWorldPos.current.y, trav.map, trav.nodeMap, 7 / scale)
      if (overSib !== sibHover.id) {
        sibHover.id = overSib
        sibHover.since = timestamp
        dirty = true
      }
      const dwelt = overSib && timestamp - sibHover.since >= SIB_DWELL_MS
      if (dwelt) sibHover.shown = overSib
      const sibTarget = dwelt ? 1 : 0
      const sibNext = approach(sibHover.f, sibTarget, dwelt ? 0.12 : 0.1)
      if (sibNext !== sibHover.f) { sibHover.f = sibNext; dirty = true }
      if (sibHover.f < 0.002 && !overSib) sibHover.shown = null

      if (!dirty) { rafId = requestAnimationFrame(animate); return }

      const posMap = new Map()
      layoutData.children.forEach(node => {
        posMap.set(node.id, getAnimatedPos(node, timestamp))
      })

      const nodeMap = new Map()
      layoutData.children.forEach(n => nodeMap.set(n.id, n))

      const ctx = canvas.getContext('2d')
      ctx.setTransform(dprRef.current, 0, 0, dprRef.current, 0, 0)
      drawBackground(ctx, canvas)
      ctx.save()
      ctx.translate(x, y)
      ctx.scale(scale, scale)

      const cssW = canvas.width / dprRef.current
      const cssH = canvas.height / dprRef.current
      const view = { x0: -x / scale, y0: -y / scale, x1: (cssW - x) / scale, y1: (cssH - y) / scale, scale }
      const sinceRecentre = transition ? timestamp - transition.start : 0
      let leavingFade = 0
      if (transition?.leaving.length) {
        const e = easeInOutCubic(transitionProgress(transition, timestamp))
        leavingFade = 1 - Math.min(1, e * 1.5)
        for (const n of transition.leaving) {
          const from = { cx: n.x + n.width / 2, cy: n.y + n.height / 2 }
          const to = posMap.get(n._fold) || from
          n._fade = leavingFade
          posMap.set(n.id, { cx: from.cx + (to.cx - from.cx) * e, cy: from.cy + (to.cy - from.cy) * e })
          nodeMap.set(n.id, n)
        }
        if (leavingFade > 0) {
          drawCoupleLinks(ctx, transition.leavingCouples, posMap, nodeMap, transition.randomData, null, false, 0, view, { alpha: leavingFade })
          drawFiliations(ctx, transition.leavingEdges, posMap, nodeMap, transition.randomData, null, false, 0, view, { alpha: leavingFade })
        }
      }
      const reveal = transition ? threadReveal(transition.plan, sinceRecentre) : null
      if (sentiers) {
        const appear = Math.min(1, Math.max(0, (timestamp - sentiers.showFrom) / SENTIER_APPEAR_MS))
        const zoomRatio = scale / sentiers.baseScale
        const hovered = hoveredSentierRef.current
        sentiers.alpha.clear()
        const fadeOf = new Map()
        for (const n of sentiers.nodes) {
          const a = appear * (n === hovered || n.id === selectedElkId ? Math.max(0.9, sentierAlpha(n._sentier, zoomRatio)) : sentierAlpha(n._sentier, zoomRatio))
          n._fade = a
          sentiers.alpha.set(String(n._data.id), a)
          fadeOf.set(n.id, a)
          posMap.set(n.id, { cx: n.x + n.width / 2, cy: n.y + n.height / 2 })
          nodeMap.set(n.id, n)
        }
        for (const u of sentiers.unions) { posMap.set(u.id, { cx: u.x + u.width / 2, cy: u.y + u.height / 2 }); nodeMap.set(u.id, u) }
        const random = { get: (k) => nodeRandomDataRef.current.get(k) ?? sentiers.randomData.get(k) }
        const childFade = new Map()
        for (const e of sentiers.edges) childFade.set(e.sources[0], Math.max(childFade.get(e.sources[0]) ?? 0, fadeOf.get(e.targets[0]) ?? 0))
        for (const meta of sentiers.couples) {
          const a = Math.max(fadeOf.get(meta.p1Key) ?? 0, fadeOf.get(meta.p2Key) ?? 0, childFade.get(meta.elkId) ?? 0)
          fadeOf.set(meta.elkId, a)
          if (a > 0.004) drawCoupleLinks(ctx, [meta], posMap, nodeMap, random, null, false, 0, view, { alpha: a })
        }
        const bySource = new Map()
        for (const e of sentiers.edges) {
          const a = fadeOf.get(e.targets[0]) ?? fadeOf.get(e.sources[0]) ?? 0
          const group = bySource.get(e.sources[0]) || { edges: [], alpha: 0 }
          group.edges.push(e)
          group.alpha = Math.max(group.alpha, a)
          bySource.set(e.sources[0], group)
        }
        for (const { edges, alpha } of bySource.values()) if (alpha > 0.004) drawFiliations(ctx, edges, posMap, nodeMap, random, null, false, 0, view, { alpha })
        drawNodes(ctx, { children: sentiers.nodes.filter((n) => n._fade > 0.004) }, posMap, null, false, 0, {
          nodeRandomData: sentiers.randomData,
          imageCache: imageCache,
          hoverScales: new Map(),
          selectedGlowScales: new Map(),
          searchGlowScales: new Map(),
          mediaHoverState: new Map(),
          view,
          fullNames: fullNamesRef.current,
          still: true,
        })
      }
      drawCoupleLinks(ctx, coupleBarMeta, posMap, nodeMap, nodeRandomDataRef.current, entrance, entranceActive, elapsed, view, { reveal })
      drawFiliations(ctx, layoutData.edges, posMap, nodeMap, nodeRandomDataRef.current, entrance, entranceActive, elapsed, view, { reveal, faded: trav.map })
      drawPathHighlight(ctx, {
        pathEdgesRef: pathEdgesRef.current,
        pathNodesRef: pathNodesRef.current,
        pathLabelAlpha: pathLabelAlpha.current,
        pathProgressRef: pathProgressRef.current,
        selectedElkId: lastPathInputRef.current.selected,
        hoveredNodeId: lastPathInputRef.current.hovered,
        coupleBarMeta: sentiers?.allCouples ?? coupleBarMeta,
        posMap, nodeMap,
        nodeRandomData: sentiers ? { get: (k) => nodeRandomDataRef.current.get(k) ?? sentiers.randomData.get(k) } : nodeRandomDataRef.current,
        layoutData: sentiers?.whole ?? layoutData,
      })
      const nodeOptions = {
        nodeRandomData: nodeRandomDataRef.current,
        imageCache: imageCache,
        hoverScales: hoverScales.current,
        selectedGlowScales: selectedGlowScales.current,
        searchGlowScales: searchGlowScales.current,
        mediaHoverState: mediaHoverState.current,
        entrance, entranceActive, elapsed,
        view,
        liftScales: liftScalesRef.current,
        ghostPatches: ghostsRef.current?.patches || null,
        fullNames: fullNamesRef.current,
        selfId: selfPersonIdRef.current,
        centreId: focusPersonIdRef.current,
      }
      drawNodes(ctx, layoutData, posMap, entrance, entranceActive, elapsed, nodeOptions)
      const shownSib = sibHover.shown && trav.map.get(sibHover.shown)
      if (shownSib && sibHover.f > 0.002) {
        ctx.save()
        ctx.globalAlpha = 0.6 * sibHover.f
        ctx.fillStyle = token('bg')
        ctx.fillRect(view.x0, view.y0, view.x1 - view.x0, view.y1 - view.y0)
        ctx.restore()
        const own = layoutData.edges.filter(e => e.sources[0] === sibHover.shown && !e._renvoi)
        drawFiliations(ctx, own, posMap, nodeMap, nodeRandomDataRef.current, null, false, 0, view, { alpha: sibHover.f, strong: true, keepRenvois: true })
        const couples = coupleBarMeta.filter(m => shownSib.members.has(m.p1Key) && shownSib.members.has(m.p2Key))
        drawCoupleLinks(ctx, couples, posMap, nodeMap, nodeRandomDataRef.current, null, false, 0, view, { alpha: sibHover.f })
        ctx.save()
        ctx.globalAlpha = sibHover.f
        drawNodes(ctx, { children: layoutData.children.filter(n => shownSib.members.has(n.id)) }, posMap, null, false, 0, { ...nodeOptions, entrance: null, entranceActive: false, elapsed: 0 })
        ctx.restore()
      }
      if (transition?.leaving.length && leavingFade > 0) {
        drawNodes(ctx, { children: transition.leaving }, posMap, null, false, 0, {
          nodeRandomData: transition.randomData,
          imageCache: imageCache,
          hoverScales: new Map(),
          selectedGlowScales: new Map(),
          searchGlowScales: new Map(),
          mediaHoverState: new Map(),
          view,
          fullNames: fullNamesRef.current,
          still: true,
        })
      }
      drawRenvoiPills(ctx)
      const annotationCenters = layoutCenters(layoutData, offsetsRef.current)
      const editingId = annotationViewRef?.current?.editingId ?? null
      const anchoredAnnotations = placeAnnotations(annotationData, annotationCenters)
      if (annotationViewRef) annotationViewRef.current = { editingId, centers: annotationCenters, shown: anchoredAnnotations }

      const stickerPreview = annotationHandlers?.activeTool === 'sticker' && annotationHandlers?.selectedSticker
        ? { emoji: annotationHandlers.selectedSticker, x: mouseWorldPos.current.x, y: mouseWorldPos.current.y, fontSize: ANNOT_STICKER_SIZE }
        : null
      const draggingAnnotationId = annotationHandlers?.isDragging ? annotationHandlers.selectedAnnotationId : null
      const entranceAlpha = !entranceActive ? 1 : Math.min(1, Math.max(0, (elapsed - entrance.totalDurationMs) / 300))
      if (entranceAlpha > 0) {
        drawAnnotations(
          ctx,
          [
            ...(editingId ? anchoredAnnotations.filter((a) => a.id !== editingId) : anchoredAnnotations),
            ...placeAnnotations(ghostsRef.current?.annotations || [], annotationCenters),
          ],
          annotationHandlers?.selectedAnnotationId ?? null,
          annotationHandlers?.drawingPathRef?.current ?? null,
          stickerPreview,
          draggingAnnotationId,
          dragLiftProgress.current,
          entranceAlpha,
          imageCache,
        )
      }
      ctx.restore()

      rafId = requestAnimationFrame(animate)
    }

    rafId = requestAnimationFrame(animate)
    return () => {
      cancelAnimationFrame(rafId)
      if (zoomTimeoutRef.current) clearTimeout(zoomTimeoutRef.current)
    }
  }, [layoutReady, getAnimatedPos, isDragging, isZooming, zoomTimeoutRef, imageCache])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const prevent = (e) => e.preventDefault()
    canvas.addEventListener('wheel', prevent, { passive: false })
    return () => canvas.removeEventListener('wheel', prevent)
  }, [])

  return (
    <>
    <canvas
      ref={canvasRef}
      className="galaxy-canvas"
      style={{ touchAction: 'none' }}
      onMouseDown={(e) => {
        if (e.button === 0 && beginReorderPress(e.clientX, e.clientY, 'mouse')) { hasDragged.current = false; return }
        handleMouseDown(e)
      }}
      onMouseMove={(e) => {
        needsRedrawRef.current = true
        const press = reorderRef.current
        if (press?.phase === 'dragging') return
        if (press?.phase === 'pressing' && press.pointer === 'mouse') {
          if (Math.abs(e.clientX - press.startX) > REORDER_MOUSE_THRESHOLD || Math.abs(e.clientY - press.startY) > REORDER_MOUSE_THRESHOLD) {
            startReorder(press.startX)
            updateReorder(e.clientX)
          }
          return
        }
        handleMouseMove(e)
        const sentier = hoveredNodeId.current ? null : sentierAt(e.clientX, e.clientY, 0)
        if (sentier !== hoveredSentierRef.current) hoveredSentierRef.current = sentier
        if (sentier && canvasRef.current) canvasRef.current.style.cursor = 'pointer'
        if (canvasRef.current && hoveredNodeId.current && reorderEnabledRef.current && getSiblingGroups().has(hoveredNodeId.current)) {
          canvasRef.current.style.cursor = 'grab'
        }
      }}
      onMouseUp={(e) => {
        const press = reorderRef.current
        if (press?.phase === 'pressing') reorderRef.current = null
        if (press?.phase === 'dragging') return
        handleMouseUp(e)
      }}
      onMouseLeave={(e) => { needsRedrawRef.current = true; hoveredSentierRef.current = null; if (reorderRef.current?.phase !== 'dragging') handleMouseLeave(e) }}
      onWheel={handleWheel}
      onTouchStart={(e) => {
        if (e.touches.length === 1) {
          const t = e.touches[0]
          beginReorderPress(t.clientX, t.clientY, 'touch')
          handleMouseDown({ clientX: t.clientX, clientY: t.clientY, preventDefault: () => e.preventDefault() })
        } else if (e.touches.length === 2) {
          e.preventDefault()
          if (reorderRef.current) endReorder(false)
          handleMouseUp()
          const [a, b] = e.touches
          const dx = a.clientX - b.clientX
          const dy = a.clientY - b.clientY
          const dist = Math.hypot(dx, dy)
          const center = { x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 }
          pinchRef.current = { dist, center }
        }
      }}
      onTouchMove={(e) => {
        needsRedrawRef.current = true
        if (e.touches.length === 1) {
          const t = e.touches[0]
          const press = reorderRef.current
          if (press?.phase === 'dragging') { updateReorder(t.clientX); return }
          if (press?.phase === 'pressing') {
            press.lastX = t.clientX
            if (Math.hypot(t.clientX - press.startX, t.clientY - press.startY) > REORDER_TOUCH_SLOP) endReorder(false)
          }
          handleMouseMove({ clientX: t.clientX, clientY: t.clientY, preventDefault: () => e.preventDefault() })
        } else if (e.touches.length === 2) {
          e.preventDefault()
          const [a, b] = e.touches
          const dx = a.clientX - b.clientX
          const dy = a.clientY - b.clientY
          const dist = Math.hypot(dx, dy)
          const center = { x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 }
          if (pinchRef.current) {
            const factor = dist / pinchRef.current.dist
            zoomAt(factor, center)
            pinchRef.current = { dist, center }
          } else {
            pinchRef.current = { dist, center }
          }
        }
      }}
      onTouchEnd={(e) => {
        if (reorderRef.current && e.touches.length === 0) {
          const wasDragging = reorderRef.current.phase === 'dragging'
          endReorder(true)
          if (wasDragging) { handleMouseUp(); return }
        }
        pinchRef.current = null
        if (e.touches.length === 1) {
          const t = e.touches[0]
          handleMouseUp()
          handleMouseDown({ clientX: t.clientX, clientY: t.clientY, preventDefault: () => e.preventDefault() })
          hasDragged.current = true
        } else {
          handleMouseUp()
        }
      }}
      onTouchCancel={() => {
        if (reorderRef.current) endReorder(false)
        pinchRef.current = null
        handleMouseUp()
      }}
      onClick={(e) => {
        const sentier = hasDragged.current ? null : sentierAt(e.clientX, e.clientY, 24)
        if (sentier) {
          const id = String(sentier._data.id)
          anchorOn(id)
          pendingFocusRef.current = { id, ifCovered: !window.matchMedia?.('(max-width: 768px)').matches }
          const more = [...revealOf(indexRef.current.index, shownRef.current, id)]
          setReveal((r) => ({ view: viewKey, ids: [...(r.view === viewKey ? r.ids : []), ...more] }))
          onPersonSelect?.({ ...sentier._data, keepCentre: true })
          return
        }
        handleClick(e)
      }}
    />
    {displayLabel && (
      <div className="path-label-overlay">{displayLabel}</div>
    )}
    </>
  )
}

export default memo(Galaxy)
