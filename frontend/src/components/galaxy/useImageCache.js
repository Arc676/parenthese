import { useEffect, useState } from 'react'

const MAX_IMAGES = 240
const MAX_LOADING = 6
const IN_USE_MS = 1000
const WANTED_MS = 1500

export function createImageCache({
  max = MAX_IMAGES,
  maxLoading = MAX_LOADING,
  onLoad = () => {},
  now = () => performance.now(),
  schedule = (callback) => requestAnimationFrame(callback),
  createImage = () => new Image(),
} = {}) {
  const entries = new Map()
  const loading = new Set()
  const wanted = new Map()
  const failed = new Set()
  let notifyScheduled = false

  const notify = () => {
    if (notifyScheduled) return
    notifyScheduled = true
    schedule(() => {
      notifyScheduled = false
      onLoad()
    })
  }

  const evictOldest = (onlyIdle) => {
    const oldest = entries.keys().next()
    if (oldest.done) return false
    if (onlyIdle && now() - entries.get(oldest.value).usedAt < IN_USE_MS) return false
    entries.delete(oldest.value)
    return true
  }

  const set = (url, img) => {
    entries.delete(url)
    entries.set(url, { img, usedAt: now() })
    while (entries.size > max) evictOldest(false)
  }

  const pump = () => {
    const time = now()
    for (const [url, requestedAt] of [...wanted].reverse()) {
      if (loading.size >= maxLoading) return
      if (time - requestedAt > WANTED_MS) {
        wanted.delete(url)
        continue
      }
      if (entries.size + loading.size >= max && !evictOldest(true)) return
      wanted.delete(url)
      load(url)
    }
  }

  const load = (url) => {
    loading.add(url)
    const img = createImage()
    img.onload = () => {
      Promise.resolve(img.decode?.()).catch(() => {}).then(() => {
        loading.delete(url)
        set(url, img)
        notify()
        pump()
      })
    }
    img.onerror = () => {
      loading.delete(url)
      failed.add(url)
      pump()
    }
    img.src = url
  }

  return {
    get(url) {
      const entry = entries.get(url)
      if (!entry) return undefined
      entries.delete(url)
      entry.usedAt = now()
      entries.set(url, entry)
      return entry.img
    },
    request(url) {
      if (!url || entries.has(url) || loading.has(url) || failed.has(url)) return
      wanted.delete(url)
      wanted.set(url, now())
      if (loading.size < maxLoading) pump()
    },
    forgetFailures() {
      failed.clear()
    },
    get size() {
      return entries.size
    },
    get loadingCount() {
      return loading.size
    },
  }
}

export function useImageCache(revisionKey, onImageLoaded) {
  const [cache] = useState(() => createImageCache({ onLoad: onImageLoaded }))

  useEffect(() => {
    cache.forgetFailures()
  }, [cache, revisionKey])

  return cache
}
