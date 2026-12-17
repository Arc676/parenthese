import { t } from '../i18n/index.js'

export const NOTIFY_DURATION = 4500

let current = null
let seq = 0
let timer = null
const listeners = new Set()

const emit = () => { for (const listener of listeners) listener() }

export function dismissNotification(id) {
  if (!current || (id != null && current.id !== id)) return
  clearTimeout(timer)
  current = null
  emit()
}

export function notify(message, { duration = NOTIFY_DURATION, action = null } = {}) {
  clearTimeout(timer)
  const id = ++seq
  current = { id, message, action }
  if (Number.isFinite(duration)) timer = setTimeout(() => dismissNotification(id), duration)
  emit()
  return () => dismissNotification(id)
}

export const sentText = () => t('Merci, c’est envoyé')

export function notifySent() {
  return notify(sentText())
}

export function runNotificationAction() {
  const action = current?.action
  dismissNotification()
  action?.onSelect?.()
}

export const currentNotification = () => current

export function subscribeNotifications(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
