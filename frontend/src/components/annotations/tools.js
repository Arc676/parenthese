import { Image, MousePointer2, Pencil, Star, Type } from 'lucide-react'
import { t } from '../../i18n/index.js'
import { notify } from '../../utils/notify.js'

export const ANNOTATION_TOOLS = [
  { id: 'pointer', label: t('Sélection'), Icon: MousePointer2 },
  { id: 'drawing', label: t('Dessin'), Icon: Pencil },
  { id: 'text', label: t('Texte'), Icon: Type },
  { id: 'sticker', label: t('Sticker'), Icon: Star },
  { id: 'photo', label: t('Photo'), Icon: Image },
]

const announced = new Set()

export function announceTool(label, event) {
  if (event?.nativeEvent?.pointerType === 'mouse' || announced.has(label)) return
  announced.add(label)
  notify(label, { duration: 1500 })
}
