export function createDialogStack(getBody) {
  const open = []
  let overflow = ''
  return {
    push(entry) {
      if (!open.length) {
        const body = getBody()
        overflow = body.style.overflow
        body.style.overflow = 'hidden'
      }
      open.push(entry)
    },
    remove(entry) {
      const i = open.indexOf(entry)
      if (i < 0) return
      open.splice(i, 1)
      if (!open.length) getBody().style.overflow = overflow
    },
    isTop: (entry) => open.at(-1) === entry,
    get size() { return open.length },
  }
}

export const dialogStack = createDialogStack(() => document.body)

const FOCUSABLE = 'a[href], button:not(:disabled), input:not(:disabled):not([type="hidden"]), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])'

export function nextFocus(container, active, backwards) {
  const items = [...container.querySelectorAll(FOCUSABLE)].filter((el) => el.getClientRects().length)
  if (!items.length) return container
  const first = items[0]
  const last = items.at(-1)
  if (backwards && (active === first || active === container || !container.contains(active))) return last
  if (!backwards && (active === last || !container.contains(active))) return first
  return null
}
