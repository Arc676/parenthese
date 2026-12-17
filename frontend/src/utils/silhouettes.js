import s1 from '../assets/portraits/silhouette-1.webp'
import s2 from '../assets/portraits/silhouette-2.webp'
import s3 from '../assets/portraits/silhouette-3.webp'
import s4 from '../assets/portraits/silhouette-4.webp'
import s5 from '../assets/portraits/silhouette-5.webp'

export const SILHOUETTE_URLS = [s1, s2, s3, s4, s5]

const BY_SEX = {
  female: [0, 1, 3],
  male: [2, 4],
}
const ALL = [0, 1, 2, 3, 4]

function hash(value) {
  const s = String(value ?? '')
  let h = 0
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0
  return Math.abs(h)
}

export function silhouetteUrl(person) {
  const pool = BY_SEX[person?.sex] || ALL
  return SILHOUETTE_URLS[pool[hash(person?.id) % pool.length]]
}

const tinted = new Map()

export function tintedSilhouette(img, color) {
  const key = `${img.src}|${color}`
  let canvas = tinted.get(key)
  if (!canvas) {
    canvas = document.createElement('canvas')
    canvas.width = img.naturalWidth
    canvas.height = img.naturalHeight
    const c = canvas.getContext('2d')
    c.drawImage(img, 0, 0)
    c.globalCompositeOperation = 'source-in'
    c.fillStyle = color
    c.fillRect(0, 0, canvas.width, canvas.height)
    tinted.set(key, canvas)
  }
  return canvas
}
