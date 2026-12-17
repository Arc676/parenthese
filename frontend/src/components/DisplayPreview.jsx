import { useEffect, useMemo, useRef } from 'react'
import { persons, unions, filiations } from '../data/mockData'
import { drawCoupleLinks, drawNodes, traceSibship, FIL } from './galaxy/renderers'
import { PERSON_R } from './galaxy/constants'
import { pickPreviewTrio } from '../utils/previewTrio.js'
import { seenByFamily } from '../utils/familyView.js'

// Scène en unités de l'arbre : l'union au centre, les parents de part et d'autre, l'enfant dessous
const HALF_COUPLE = 76
const CHILD_DY = 146
const TOP = 46
const BOTTOM = 92
const SCALE = 0.76
const MARGIN = 17
const PREVIEW_HEIGHT = Math.round((TOP + CHILD_DY + BOTTOM) * SCALE + MARGIN * 2)

const LINKS = [{ elkId: 'u', p1Key: 'a', p2Key: 'b' }]
const POS = new Map([
  ['a', { cx: -HALF_COUPLE, cy: 0 }],
  ['b', { cx: HALF_COUPLE, cy: 0 }],
  ['u', { cx: 0, cy: 0 }],
  ['c', { cx: 0, cy: CHILD_DY }],
])

// Dessine la scène dans le canevas, à la taille de son cadre
function drawScene(canvas, stage, images, trio, { fullNames }) {
  if (!canvas || !stage) return
  const width = stage.clientWidth
  const height = stage.clientHeight
  if (!width || !height) return
  const dpr = window.devicePixelRatio || 1
  if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
    canvas.width = Math.round(width * dpr)
    canvas.height = Math.round(height * dpr)
  }
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, width, height)
  ctx.translate(width / 2, MARGIN + TOP * SCALE)
  ctx.scale(SCALE, SCALE)

  const nodes = [
    { id: 'a', _type: 'person', _data: trio.left },
    { id: 'b', _type: 'person', _data: trio.right },
    { id: 'u', _type: 'union' },
    { id: 'c', _type: 'person', _data: trio.child },
  ]
  const nodeMap = new Map(nodes.map((node) => [node.id, node]))
  const empty = new Map()
  drawCoupleLinks(ctx, LINKS, POS, nodeMap, empty, null, false, 0)
  ctx.strokeStyle = FIL.color
  ctx.lineWidth = FIL.width
  ctx.lineCap = 'round'
  ctx.setLineDash([])
  const childPos = POS.get('c')
  traceSibship(ctx, 'u', POS.get('u'), [{ cx: childPos.cx, cy: childPos.cy - PERSON_R }])
  drawNodes(ctx, { children: nodes }, POS, null, false, 0, {
    nodeRandomData: empty,
    imageCache: images,
    hoverScales: empty,
    selectedGlowScales: empty,
    searchGlowScales: empty,
    mediaHoverState: empty,
    view: null,
    fullNames,
    still: true,
  })
}

const asFamilySees = (person) => {
  const live = persons.find((candidate) => String(candidate.id) === String(person.id)) || person
  const seen = seenByFamily(live)
  // drawNodes relit la personne par son id : un id à part garde la version voilée
  return seen === live ? live : { ...seen, id: `famille:${live.id}` }
}

// Aperçu des réglages d'affichage : un couple et leur enfant dessinés par le moteur de l'arbre (renderers.js),
// avec les réglages en cours. Dessin immobile, redessiné à chaque changement de réglage.
const DisplayPreview = ({ fullNames, surnameUppercase, portraitShape }) => {
  const stageRef = useRef(null)
  const canvasRef = useRef(null)
  const imagesRef = useRef(new Map())
  const settingsRef = useRef({ fullNames })
  // L'arbre chargé à l'ouverture des paramètres
  const trio = useMemo(() => pickPreviewTrio({ persons, unions, filiations }), [])
  const veil = [trio.left, trio.right, trio.child].map((person) => (asFamilySees(person).discreet ? 1 : 0)).join('')
  const seen = useMemo(() => ({ left: asFamilySees(trio.left), right: asFamilySees(trio.right), child: asFamilySees(trio.child) }), [trio, veil])

  // Les capitales et la forme des portraits sont des réglages de l'arbre, déjà appliqués : relus au dessin
  useEffect(() => {
    settingsRef.current = { fullNames }
    drawScene(canvasRef.current, stageRef.current, imagesRef.current, seen, settingsRef.current)
  }, [seen, fullNames, surnameUppercase, portraitShape])

  useEffect(() => {
    const redraw = () => drawScene(canvasRef.current, stageRef.current, imagesRef.current, seen, settingsRef.current)
    const images = imagesRef.current
    for (const person of [seen.left, seen.right, seen.child]) {
      const url = person.photoThumb || person.photo
      if (!url || images.has(url)) continue
      const img = new Image()
      img.onload = () => { images.set(url, img); redraw() }
      img.src = url
    }
    document.fonts?.ready?.then(redraw)
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(redraw) : null
    if (observer && stageRef.current) observer.observe(stageRef.current)
    return () => observer?.disconnect()
  }, [seen])

  return (
    <div className="ts-preview" aria-hidden="true">
      <div ref={stageRef} className="ts-preview-stage" style={{ height: PREVIEW_HEIGHT }}>
        <canvas ref={canvasRef} />
      </div>
    </div>
  )
}

export default DisplayPreview
