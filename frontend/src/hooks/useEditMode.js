import { useState, useEffect, useCallback, useRef } from 'react'

const DRAFT_EXPIRY_MS = 7 * 24 * 60 * 60 * 1000
const DRAFT_META_KEYS = new Set(['timestamp', 'annotationsData'])

const draftKey = (treeId) => `edit-draft-${treeId}`

export function draftHasChanges(draft) {
  if (!draft || typeof draft !== 'object') return false
  return Object.entries(draft).some(([key, value]) => {
    if (DRAFT_META_KEYS.has(key) || !value || typeof value !== 'object') return false
    return Array.isArray(value) ? value.length > 0 : Object.keys(value).length > 0
  })
}

export function readStoredDraft(treeId, now = Date.now()) {
  if (!treeId) return null
  try {
    const stored = localStorage.getItem(draftKey(treeId))
    if (!stored) return null
    const draft = JSON.parse(stored)
    if (now - (draft?.timestamp || 0) > DRAFT_EXPIRY_MS || !draftHasChanges(draft)) {
      localStorage.removeItem(draftKey(treeId))
      return null
    }
    return draft
  } catch {
    return null
  }
}

export function useEditMode({ treeId, canEdit }) {
  const [isActive, setIsActive] = useState(false)
  const [hasDraft, setHasDraft] = useState(false)
  const [draftTimestamp, setDraftTimestamp] = useState(null)
  const [draftRevision, setDraftRevision] = useState(0)
  const draftDataRef = useRef({})

  useEffect(() => {
    const draft = readStoredDraft(treeId)
    if (!draft) return
    draftDataRef.current = draft
    setHasDraft(true)
    setDraftTimestamp(draft.timestamp || null)
  }, [treeId])

  const saveDraftInternal = () => {
    if (!treeId) return
    try {
      if (!draftHasChanges(draftDataRef.current)) {
        localStorage.removeItem(draftKey(treeId))
        setHasDraft(false)
        setDraftTimestamp(null)
        return
      }
      const now = Date.now()
      localStorage.setItem(draftKey(treeId), JSON.stringify({ ...draftDataRef.current, timestamp: now }))
      setHasDraft(true)
      setDraftTimestamp(now)
    } catch (err) {
      console.error('Failed to save draft:', err)
    }
  }

  useEffect(() => {
    if (!isActive || !treeId) return undefined
    const interval = setInterval(() => saveDraftInternal(), 15000)
    return () => clearInterval(interval)
  }, [isActive, treeId]) // eslint-disable-line react-hooks/exhaustive-deps

  const activate = useCallback(() => {
    if (!canEdit) {
      console.warn('Cannot activate edit mode: user lacks edit permission')
      return
    }
    setIsActive(true)
  }, [canEdit])

  const deactivate = useCallback(() => {
    setIsActive(false)
  }, [])

  const toggle = useCallback(() => {
    if (isActive) {
      deactivate()
      return false
    }
    activate()
    return true
  }, [isActive, activate, deactivate])

  const saveDraft = useCallback(() => {
    saveDraftInternal()
  }, [treeId]) // eslint-disable-line react-hooks/exhaustive-deps

  const updateDraft = useCallback((data) => {
    draftDataRef.current = { ...draftDataRef.current, ...data }
    setHasDraft(true)
    setDraftRevision((r) => r + 1)
  }, [])

  const clearDraft = useCallback(() => {
    if (!treeId) return
    try {
      localStorage.removeItem(draftKey(treeId))
      draftDataRef.current = {}
      setHasDraft(false)
      setDraftTimestamp(null)
      setDraftRevision((r) => r + 1)
    } catch (err) {
      console.error('Failed to clear draft:', err)
    }
  }, [treeId])

  const forgetSent = useCallback((sent) => {
    const rest = draftWithout(draftDataRef.current, sent)
    if (!rest) {
      clearDraft()
      return
    }
    draftDataRef.current = rest
    saveDraftInternal()
    setDraftRevision((r) => r + 1)
  }, [clearDraft]) // eslint-disable-line react-hooks/exhaustive-deps

  const restoreDraft = useCallback(() => ({ ...draftDataRef.current }), [])

  return {
    isActive,
    hasDraft,
    draftRevision,
    draftTimestamp,
    activate,
    deactivate,
    toggle,
    saveDraft,
    updateDraft,
    clearDraft,
    forgetSent,
    restoreDraft,
  }
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)

const ANNOTATION_LISTS = ['addedAnnotations', 'modifiedAnnotations']

export function draftWithout(current, sent) {
  const dataOf = (draft, id) => (draft.annotationsData || []).find((ann) => ann.id === id)
  const keptAnnotations = new Set(ANNOTATION_LISTS.flatMap((key) => (current[key] || [])
    .filter((id) => !(sent[key] || []).includes(id) || !same(dataOf(sent, id), dataOf(current, id)))))
  const rest = {}
  for (const [key, value] of Object.entries(current)) {
    if (key === 'timestamp') continue
    const before = sent[key]
    if (ANNOTATION_LISTS.includes(key) || key === 'annotationsData') {
      const left = value.filter((item) => keptAnnotations.has(key === 'annotationsData' ? item.id : item))
      if (left.length) rest[key] = left
    } else if (Array.isArray(value)) {
      const left = value.filter((item) => !(Array.isArray(before) && before.some((old) => same(old, item))))
      if (left.length) rest[key] = left
    } else if (value && typeof value === 'object') {
      const left = Object.fromEntries(Object.entries(value).filter(([id, item]) => !same(before?.[id], item)))
      if (Object.keys(left).length) rest[key] = left
    } else if (!same(before, value)) {
      rest[key] = value
    }
  }
  return Object.keys(rest).length ? rest : null
}
