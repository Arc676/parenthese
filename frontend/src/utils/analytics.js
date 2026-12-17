import { isInAppBrowser } from './inAppBrowser.js'

let ph = null
let initStarted = false
let enabled = false
const queuedEvents = []
const MAX_QUEUED_EVENTS = 100
const commonProps = {}

function flushQueue() {
  if (!ph) return
  while (queuedEvents.length > 0) {
    const next = queuedEvents.shift()
    if (next.type === 'identify') ph.identify(next.distinctId, next.properties, next.setOnce)
    else if (next.type === 'reset') ph.reset()
    else if (next.type === 'register') ph.register(next.properties)
    else if (next.type === 'capture') ph.capture(next.eventName, next.properties)
  }
}

function enqueue(entry) {
  if (!enabled || queuedEvents.length >= MAX_QUEUED_EVENTS) return
  queuedEvents.push(entry)
}

// L'adresse d'un arbre (/arbre/<slug>) vaut clé d'accès en lecture, celle d'une invitation (/invitation/<jeton>)
// fait co-gestionnaire : elles ne quittent jamais le navigateur.
const TREE_PATH_RE = /\/arbre\/[^/?#\s]+/g
const TREE_PATH_ENCODED_RE = /%2Farbre%2F(?:(?!%2F|%3F|%23)[^&#\s])+/gi
const INVITATION_PATH_RE = /\/invitation\/[^/?#\s]+/g
const INVITATION_PATH_ENCODED_RE = /%2Finvitation%2F(?:(?!%2F|%3F|%23)[^&#\s])+/gi

export function scrubSecretPaths(value) {
  if (typeof value === 'string') {
    return value
      .replace(TREE_PATH_RE, '/arbre/:slug')
      .replace(TREE_PATH_ENCODED_RE, '%2Farbre%2F%3Aslug')
      .replace(INVITATION_PATH_RE, '/invitation/:token')
      .replace(INVITATION_PATH_ENCODED_RE, '%2Finvitation%2F%3Atoken')
  }
  if (Array.isArray(value)) return value.map(scrubSecretPaths)
  if (value && typeof value === 'object' && !(value instanceof Date)) {
    const out = {}
    for (const [k, v] of Object.entries(value)) out[k] = scrubSecretPaths(v)
    return out
  }
  return value
}

export function scrubAnalyticsEvent(event) {
  if (!event) return event
  const next = { ...event }
  if (next.properties) next.properties = scrubSecretPaths(next.properties)
  if (next.$set) next.$set = scrubSecretPaths(next.$set)
  if (next.$set_once) next.$set_once = scrubSecretPaths(next.$set_once)
  return next
}

const BRIDGE_PARAMS = ['ph', 'phs', 'ref']
const BRIDGE_ID_RE = /^[A-Za-z0-9-]{8,64}$/
const KNOWN_REFS = ['google', 'bing', 'duckduckgo', 'qwant', 'ecosia', 'yahoo', 'facebook', 'instagram', 'messenger', 'linkedin', 'reddit', 'youtube', 'tiktok', 'github', 'chatgpt', 'perplexity', 'autre']

let arrivalSource = ''
let bridge = null

function cleanSource(value) {
  return String(value || '').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 40)
}

export function refFromDomain(domain) {
  const host = String(domain || '').toLowerCase().replace(/^www\./, '')
  if (!host) return ''
  if (/(^|\.)parenthese\.io$/.test(host)) return ''
  if (/^(chat\.openai\.com|chatgpt\.com)$/.test(host)) return 'chatgpt'
  if (host === 'l.facebook.com' || host === 'lm.facebook.com' || host === 'm.facebook.com') return 'facebook'
  if (host === 'l.instagram.com') return 'instagram'
  const match = KNOWN_REFS.find((name) => new RegExp(`(^|\\.)${name}\\.[a-z.]+$`).test(host))
  return match || 'autre'
}

export function readBridge() {
  if (bridge) return bridge
  bridge = { distinctId: '', sessionId: '', ref: '' }
  try {
    const url = new URL(window.location.href)
    const params = url.searchParams
    const distinctId = params.get('ph') || ''
    const sessionId = params.get('phs') || ''
    const ref = cleanSource(params.get('ref'))
    if (BRIDGE_ID_RE.test(distinctId)) bridge.distinctId = distinctId
    if (BRIDGE_ID_RE.test(sessionId)) bridge.sessionId = sessionId
    if (KNOWN_REFS.includes(ref)) bridge.ref = ref
    if (!bridge.ref) {
      const external = document.referrer ? new URL(document.referrer).hostname : ''
      bridge.ref = refFromDomain(external)
    }
    if (BRIDGE_PARAMS.some((name) => params.has(name))) {
      BRIDGE_PARAMS.forEach((name) => params.delete(name))
      window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`)
    }
  } catch {
    return bridge
  }
  return bridge
}

export function rememberSource(fallback = '') {
  if (arrivalSource) return
  try {
    const clean = cleanSource(new URLSearchParams(window.location.search).get('source') || fallback)
    if (clean && clean !== 'direct') {
      arrivalSource = clean
      if (initStarted) setCommonProps({ source: clean })
    }
  } catch {
    arrivalSource = ''
  }
}

export function getSource() {
  return arrivalSource || 'direct'
}

export function getArrivalRef() {
  return readBridge().ref || ''
}

export function getAppVersion() {
  return import.meta.env.VITE_APP_VERSION || 'dev'
}

export function initAppAnalytics() {
  if (initStarted) return
  initStarted = true
  const { distinctId, sessionId } = readBridge()
  rememberSource()

  const key = import.meta.env.VITE_POSTHOG_KEY
  if (!key) return

  enabled = true
  Object.assign(commonProps, { app_version: getAppVersion(), in_app: isInAppBrowser(), bridged: Boolean(distinctId), source: getSource(), arrival_ref: getArrivalRef() || 'aucun' })
  const bootstrap = distinctId ? { distinctID: distinctId, ...(sessionId ? { sessionID: sessionId } : {}) } : undefined
  import('posthog-js')
    .then(({ default: posthog }) => {
      posthog.init(key, {
        api_host: import.meta.env.VITE_POSTHOG_HOST || 'https://us.i.posthog.com',
        persistence: 'memory',
        ...(bootstrap ? { bootstrap } : {}),
        defaults: '2026-01-30',
        person_profiles: 'identified_only',
        autocapture: false,
        capture_pageview: false,
        disable_session_recording: true,
        // /flags recevrait les propriétés de personne ($initial_current_url), que before_send ne voit pas
        advanced_disable_flags: true,
        // Le texte des éléments et des erreurs (des noms de la famille) échapperait à before_send
        capture_dead_clicks: false,
        capture_heatmaps: false,
        capture_exceptions: false,
        capture_performance: false,
        rageclick: false,
        disable_surveys: true,
        disable_product_tours: true,
        disable_web_experiments: true,
        disable_external_dependency_loading: true,
        before_send: scrubAnalyticsEvent,
      })
      posthog.register({ ...commonProps })
      ph = posthog
      flushQueue()
    })
    .catch(() => {
      enabled = false
      queuedEvents.length = 0
    })
}

export function setCommonProps(properties) {
  const changed = Object.entries(properties).some(([key, value]) => commonProps[key] !== value)
  if (!changed) return
  Object.assign(commonProps, properties)
  if (ph) ph.register(properties)
  else enqueue({ type: 'register', properties })
}

function fnv1aHash(input) {
  let hash = 0x811c9dc5
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  return (hash >>> 0).toString(16)
}

export function toOpaqueTreeId(treeId) {
  if (!treeId) return ''
  return fnv1aHash(String(treeId))
}

export function toTreeKind({ accessMode, provisional = false } = {}) {
  const mode = String(accessMode || '').toLowerCase()
  if (mode === 'demo') return 'demo'
  if (mode === 'share') return 'shared'
  if (mode === 'member') return provisional ? 'provisional' : 'account'
  return 'none'
}

// Un même mot de passe ouvre en lecture et en contribution : le rôle du jeton ne distingue plus la famille
export function toJourneyRole({ accessMode, role, authenticated = false } = {}) {
  const mode = String(accessMode || '').toLowerCase()
  const tokenRole = String(role || '').trim().toLowerCase()
  if (mode === 'demo') return 'demo'
  if (mode === 'share') {
    if (tokenRole === 'visitor') return 'visitor'
    return authenticated ? 'family_account' : 'family'
  }
  if (mode === 'member') {
    if (tokenRole === 'owner') return 'owner'
    if (tokenRole === 'admin') return 'manager'
    return 'member'
  }
  return 'none'
}

export function toInteractionMediaType(rawType) {
  const type = String(rawType || '').trim().toLowerCase()
  if (type === 'photo') return 'photo'
  if (type === 'video') return 'video'
  return 'text'
}

export function toErrorCode(error) {
  const raw = error?.payload?.error || error?.code || (error?.status ? `http_${error.status}` : '')
  const code = String(raw || '').toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 40)
  return code || 'unknown'
}

// leaving : la page se ferme, l'évènement part tout de suite par sendBeacon au lieu d'attendre le prochain envoi groupé
export function trackAppEvent(eventName, properties = {}, { leaving = false } = {}) {
  if (!eventName) return
  if (ph) {
    if (leaving) ph.capture(eventName, properties, { send_instantly: true, transport: 'sendBeacon' })
    else ph.capture(eventName, properties)
    return
  }
  enqueue({ type: 'capture', eventName, properties })
}

export function identifyUser(distinctId) {
  const normalizedDistinctId = String(distinctId || '').trim()
  if (!normalizedDistinctId) return
  const setOnce = { first_source: getSource(), first_ref: getArrivalRef() || 'aucun', first_bridged: Boolean(readBridge().distinctId) }
  if (ph) {
    ph.identify(normalizedDistinctId, {}, setOnce)
    return
  }
  enqueue({ type: 'identify', distinctId: normalizedDistinctId, properties: {}, setOnce })
}

// Un arbre provisoire qui rejoint un compte déjà identifié : posthog-js ne fusionne pas deux personnes identifiées
export function mergeIdentity(previousDistinctId, nextDistinctId) {
  const previous = String(previousDistinctId || '').trim()
  const next = String(nextDistinctId || '').trim()
  if (!previous || !next || previous === next) return
  identifyUser(next)
  trackAppEvent('$merge_dangerously', { alias: previous })
}

export function resetUser() {
  if (ph) {
    ph.reset()
    ph.register({ ...commonProps })
    return
  }
  enqueue({ type: 'reset' })
  enqueue({ type: 'register', properties: { ...commonProps } })
}
