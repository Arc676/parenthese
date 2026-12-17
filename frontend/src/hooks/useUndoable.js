import { useCallback, useEffect, useRef, useState } from 'react'
import { t } from '../i18n/index.js'
import { notify } from '../utils/notify.js'
import { withShortcut } from '../utils/shortcuts.js'

const UNDO_DELAY_MS = 6000

// Une suppression annulable à la fois : l'écran change tout de suite, la requête part à la fin du délai,
// à la suppression suivante ou à la fermeture de la page (fetch keepalive).
// Une action : { message, commit({ keepalive }), undo(), reapply?() } ; reapply refait le retrait local
// après un rechargement de l'arbre pendant le délai, et renvoie true s'il a changé quelque chose.
export function useUndoable() {
  const pendingRef = useRef(null)
  const [pending, setPending] = useState(false)

  const settle = (action) => {
    pendingRef.current = null
    clearTimeout(action.timer)
    action.dismiss?.()
    setPending(false)
  }

  const commit = useCallback(async (action, options = {}) => {
    if (pendingRef.current !== action) return
    settle(action)
    await action.commit(options)
  }, [])

  const undo = useCallback(async () => {
    const action = pendingRef.current
    if (!action) return
    settle(action)
    await action.undo()
  }, [])

  const start = useCallback((action) => {
    if (pendingRef.current) commit(pendingRef.current)
    action.timer = setTimeout(() => commit(action), UNDO_DELAY_MS)
    action.dismiss = notify(action.message, {
      duration: UNDO_DELAY_MS,
      action: { label: t('Annuler'), title: withShortcut(t('Annuler la modification'), 'cmd', 'z'), onSelect: undo },
    })
    pendingRef.current = action
    setPending(true)
  }, [commit, undo])

  const reapply = useCallback(() => Boolean(pendingRef.current?.reapply?.()), [])

  useEffect(() => {
    const flush = () => {
      if (pendingRef.current) commit(pendingRef.current, { keepalive: true })
    }
    window.addEventListener('pagehide', flush)
    return () => window.removeEventListener('pagehide', flush)
  }, [commit])

  useEffect(() => {
    if (!pending) return undefined
    const onKeyDown = (event) => {
      if (!(event.ctrlKey || event.metaKey) || event.shiftKey || event.key.toLowerCase() !== 'z') return
      if (event.target.closest?.('input, textarea, select, [contenteditable="true"]')) return
      event.preventDefault()
      undo()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [pending, undo])

  return { start, undo, reapply }
}
