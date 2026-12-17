import { useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { currentNotification, runNotificationAction, subscribeNotifications } from '../utils/notify.js'
import './Toaster.css'

const BOTTOM_UI = '.contextual-navbar, .nav-add-hint, .navbar-annot-panel, .navm-sheet, .person-card, .add-person-panel'
const GAP = 12

function floorUnder(region) {
  const column = region.getBoundingClientRect()
  const height = window.innerHeight
  let floor = height
  for (const el of document.querySelectorAll(BOTTOM_UI)) {
    const r = el.getBoundingClientRect()
    if (!r.height || r.right <= column.left || r.left >= column.right || r.bottom < height * 0.6 || r.top < height * 0.4) continue
    floor = Math.min(floor, r.top)
  }
  return height - floor + GAP
}

export default function Toaster() {
  const toast = useSyncExternalStore(subscribeNotifications, currentNotification, currentNotification)
  const regionRef = useRef(null)
  const [bottom, setBottom] = useState(null)

  useLayoutEffect(() => {
    if (toast && regionRef.current) setBottom(floorUnder(regionRef.current))
  }, [toast])

  return (
    <div ref={regionRef} className="pz-toast-region" role="status" aria-live="polite" style={bottom != null ? { bottom } : undefined}>
      {toast && (
        <div key={toast.id} className={`pz-toast${toast.action ? ' pz-toast--action' : ''}`}>
          <span className="pz-toast-text">{toast.message}</span>
          {toast.action && (
            <button type="button" className="pz-toast-btn" onClick={runNotificationAction} title={toast.action.title}>
              {toast.action.label}
            </button>
          )}
        </div>
      )}
    </div>
  )
}
