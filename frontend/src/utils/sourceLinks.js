const URL_RE = /https?:\/\/[^\s<>"]+/gi
const TRAILING = /[.,;:!?'"»…\]}]+$/

function trimUrl(raw) {
  let url = raw.replace(TRAILING, '')
  while (url.endsWith(')') && (url.match(/\(/g) || []).length < (url.match(/\)/g) || []).length) {
    url = url.slice(0, -1).replace(TRAILING, '')
  }
  return url
}

function safeHref(url) {
  try {
    const parsed = new URL(url)
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.href : null
  } catch {
    return null
  }
}

export function splitSourceLinks(value) {
  const text = String(value ?? '')
  const parts = []
  let last = 0
  for (const match of text.matchAll(URL_RE)) {
    const url = trimUrl(match[0])
    const href = safeHref(url)
    if (!href) continue
    if (match.index > last) parts.push({ text: text.slice(last, match.index) })
    parts.push({ text: url, href })
    last = match.index + url.length
  }
  if (last < text.length) parts.push({ text: text.slice(last) })
  return parts
}
