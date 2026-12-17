export async function copyText(text) {
  const value = String(text ?? '')
  if (!value) return false
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(value)
      return true
    } catch {
      return copyWithSelection(value)
    }
  }
  return copyWithSelection(value)
}

function copyWithSelection(value) {
  if (typeof document === 'undefined') return false
  const area = document.createElement('textarea')
  area.value = value
  area.setAttribute('readonly', '')
  area.style.position = 'fixed'
  area.style.top = '0'
  area.style.left = '0'
  area.style.opacity = '0'
  document.body.appendChild(area)
  area.select()
  let copied
  try {
    copied = document.execCommand('copy')
  } catch {
    copied = false
  }
  area.remove()
  return copied
}

export async function shareText(text) {
  const copied = copyText(text)
  if (typeof navigator.share === 'function') {
    try { await navigator.share({ text }) } catch { return copied }
  }
  return copied
}
