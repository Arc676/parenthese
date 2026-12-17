import { treeNameLabel } from '../utils/personName.js'
import { useEffect, useState } from 'react'
import { buildMediaUrl } from '../utils/mediaToken.js'
import { API_BASE_URL } from '../api/client'
import { persons as treePersons } from '../data/mockData'
import { Check, ChevronDown, RefreshCw, X } from 'lucide-react'
import './SettingsPanels.css'
import PzBusy from './PzBusy.jsx'
import { t, dateLocale } from '../i18n/index.js'
import { sexLabel } from '../utils/personSex.js'
import { MEDIA_TYPE_LABELS, momentLabel, momentWhen, proposalTitle } from '../utils/proposalSummary.js'
import { makesPortraitOnAccept } from '../utils/familyAsk.js'
import Skeleton from './Skeleton.jsx'
import SourceText from './SourceText.jsx'
import { Badge, Button } from '../ui'
import { ANNOT_INK } from './annotations/palette.js'

function formatAction(action) {
  if (action === 'create') return t('Création')
  if (action === 'update') return t('Modification')
  if (action === 'delete') return t('Suppression')
  if (action === 'reorder') return t('Réorganisation')
  return t('Changement')
}

function formatEntityType(entityType) {
  if (entityType === 'person') return t('personne')
  if (entityType === 'union') return t('union')
  if (entityType === 'parent_child_link') return t('lien parent-enfant')
  if (entityType === 'annotation') return t('annotation')
  if (entityType === 'media') return t('souvenir')
  if (entityType === 'life_event') return t('moment')
  if (entityType === 'media_people') return t('personnes sur un souvenir')
  return t('élément')
}

function getMediaPreview(change, treeId) {
  const data = (change.afterJson && typeof change.afterJson === 'object') ? change.afterJson : {}
  const label = MEDIA_TYPE_LABELS[data.type] || t('Souvenir')
  const caption = typeof data.caption === 'string' ? data.caption : ''
  const isYoutube = data.mimeType === 'video/youtube'
  const url = change.entityId && treeId && !isYoutube
    ? buildMediaUrl(`/trees/${encodeURIComponent(treeId)}/media/${encodeURIComponent(change.entityId)}`, API_BASE_URL)
    : null
  return { type: data.type, label, caption, url, isYoutube, personId: data.personId || null }
}

function getMediaPeoplePreview(change, treeId) {
  const after = (change.afterJson && typeof change.afterJson === 'object') ? change.afterJson : {}
  const before = (change.beforeJson && typeof change.beforeJson === 'object') ? change.beforeJson : {}
  const names = (list) => (Array.isArray(list) ? list : []).map((tag) => nameOfPersonRef(tag?.personId)).filter(Boolean)
  const url = change.entityId && treeId
    ? buildMediaUrl(`/trees/${encodeURIComponent(treeId)}/media/${encodeURIComponent(change.entityId)}`, API_BASE_URL)
    : null
  return { url, before: names(before.people), after: names(after.people) }
}

function getMomentPreview(change) {
  const data = (change.afterJson && typeof change.afterJson === 'object') ? change.afterJson : {}
  return { when: momentWhen(data), place: data.place || '', notes: data.notes || '', sources: data.sources || '' }
}

function formatAnnotationType(type) {
  if (type === 'sticker') return t('Sticker')
  if (type === 'drawing') return t('Dessin')
  if (type === 'text') return t('Texte')
  if (type === 'photo') return t('Photo canvas')
  return t('Annotation')
}

const PERSON_FIELD_LABELS = {
  firstName: t('Prénom'),
  lastName: t('Nom'),
  birthName: t('Nom de naissance'),
  nickname: t('Surnom'),
  sex: t('Sexe'),
  birthDate: t('Date de naissance'),
  deathDate: t('Date de décès'),
  deathPlace: t('Lieu de décès'),
  birthPlace: t('Lieu de naissance'),
  profession: t('Métier'),
  nationality: t('Nationalité'),
  region: t('Région'),
  notes: t('Notes'),
  toVerify: t('À vérifier'),
}

function displayVal(v, key) {
  if (key === 'sex') return sexLabel(v)
  if (key === 'toVerify') return v ? t('Oui') : t('Non')
  if (v === null || v === undefined || v === '') return null
  return String(v)
}

function nameOfPersonRef(id, sessionChanges = []) {
  if (!id) return null
  const key = String(id)
  if (key.startsWith('tmp:')) {
    const added = sessionChanges.find((c) => c.entityType === 'person' && c.afterJson?.ref === key)
    const name = treeNameLabel(added?.afterJson, { unknown: false })
    return name || t('la nouvelle personne')
  }
  const person = treePersons.find((candidate) => String(candidate.id) === key)
  const name = treeNameLabel(person, { unknown: false })
  return name || null
}

function getRelationLabel(change, sessionChanges) {
  const data = change.afterJson && typeof change.afterJson === 'object' ? change.afterJson : null
  if (!data) return null
  if (change.entityType === 'parent_child_link') {
    const child = nameOfPersonRef(data.childPersonId, sessionChanges)
    const parent = nameOfPersonRef(data.parentPersonId, sessionChanges)
    return child && parent ? t('{child}, enfant de {parent}', { child, parent }) : null
  }
  if (change.entityType === 'union') {
    const a = nameOfPersonRef(data.partner1PersonId, sessionChanges)
    const b = nameOfPersonRef(data.partner2PersonId, sessionChanges)
    return a && b ? t('{a} et {b}', { a, b }) : null
  }
  return null
}

function getPersonDisplayName(change, sessionChanges = []) {
  const relationLabel = getRelationLabel(change, sessionChanges)
  if (relationLabel) return relationLabel
  if (change.entityType === 'annotation') {
    const data = change.afterJson || change.after || {}
    return formatAnnotationType(data.type)
  }
  if (change.entityType === 'media') {
    const data = change.afterJson || {}
    return MEDIA_TYPE_LABELS[data.type] || t('Souvenir')
  }
  if (change.entityType === 'life_event') return momentLabel(change.afterJson || {})
  if (change.entityType === 'media_people') {
    const owner = nameOfPersonRef(change.afterJson?.ownerPersonId)
    return owner ? t('Photo de {name}', { name: owner }) : t('Personnes sur un souvenir')
  }
  const after = change.afterJson && typeof change.afterJson === 'object' ? change.afterJson : null
  const before = change.beforeJson && typeof change.beforeJson === 'object' ? change.beforeJson : null
  if (!after && !before) return null
  const data = { ...before, ...after }
  const name = treeNameLabel(data, { unknown: false })
  return name || null
}

function getFieldRows(change) {
  if (change.entityType !== 'person') return []
  const after = change.afterJson
  if (!after || typeof after !== 'object') return []
  const before = (change.beforeJson && typeof change.beforeJson === 'object') ? change.beforeJson : null

  return Object.entries(after)
    .filter(([key]) => PERSON_FIELD_LABELS[key])
    .map(([key, newVal]) => ({
      key,
      label: PERSON_FIELD_LABELS[key],
      oldVal: before !== null ? before[key] : undefined,
      newVal,
    }))
    .filter(({ newVal, oldVal }) => {
      if (oldVal !== undefined) return true
      return newVal !== null && newVal !== undefined && newVal !== ''
    })
}

function getAnnotationPreview(change, treeId) {
  const data = change.afterJson || change.after || {}
  const type = data.type
  if (!type) return null
  if (type === 'sticker') return { type, emoji: data.content || '?' }
  if (type === 'text') return { type, text: data.content || '' }
  if (type === 'drawing') return { type, color: data.style?.color || ANNOT_INK }
  if (type === 'photo') {
    try {
      const parsed = typeof data.content === 'string' ? JSON.parse(data.content) : data.content
      const prefix = `/trees/${treeId}/annotation-photos/`
      const photoPath = typeof parsed?.photoPath === 'string' ? parsed.photoPath : ''
      const isOwnPhoto = photoPath.startsWith(prefix) && /^[A-Za-z0-9-]+$/.test(photoPath.slice(prefix.length))
      return { type, url: isOwnPhoto ? buildMediaUrl(photoPath, API_BASE_URL) : null }
    } catch { return { type } }
  }
  return { type }
}

function proposedBy(session) {
  const date = new Date(session.createdAt)
  const sameYear = date.getFullYear() === new Date().getFullYear()
  const day = date.toLocaleDateString(dateLocale, { day: 'numeric', month: 'long', ...(sameYear ? {} : { year: 'numeric' }) })
  const parts = Object.fromEntries(new Intl.DateTimeFormat(dateLocale, { hour: '2-digit', minute: '2-digit' }).formatToParts(date).map((part) => [part.type, part.value]))
  const time = t('{hour} h {minute}', { hour: parts.hour, minute: parts.minute })
  return session.submittedByLabel
    ? t('Proposé par {name}, le {date} à {time}', { name: session.submittedByLabel, date: day, time })
    : t('Proposé par la famille, le {date} à {time}', { date: day, time })
}

function sessionSubject(changes = []) {
  const byPerson = new Map()
  for (const change of changes) {
    if (change.entityType !== 'person' || change.action === 'create') continue
    const name = getPersonDisplayName(change) || t('Une personne')
    const what = change.action === 'delete' ? [formatAction('delete')] : getFieldRows(change).map((row) => row.label)
    byPerson.set(name, [...new Set([...(byPerson.get(name) || []), ...what])])
  }
  return [...byPerson].map(([name, what]) => (what.length ? t('{name} : {what}', { name, what: what.join(', ') }) : name)).join(' · ')
}

function sessionPersonId(changes = []) {
  const known = (id) => (id != null && treePersons.some((person) => String(person.id) === String(id)) ? String(id) : null)
  for (const change of changes) {
    const data = change.afterJson && typeof change.afterJson === 'object' ? change.afterJson : {}
    const ids = change.entityType === 'person' ? [change.entityId]
      : change.entityType === 'parent_child_link' ? [data.childPersonId, data.parentPersonId]
        : change.entityType === 'union' ? [data.partner1PersonId, data.partner2PersonId]
          : change.entityType === 'media_people' ? [data.ownerPersonId]
            : [data.personId]
    const id = ids.map(known).find(Boolean)
    if (id) return id
  }
  return null
}

const ContributionPanel = ({
  visible,
  treeId,
  canModerate,
  loading,
  errorMessage,
  sessions,
  reviewingSessionId,
  onClose,
  onRefresh,
  onReviewSession,
  onShowPerson,
  onMakePortrait,
}) => {
  const [decisionMap, setDecisionMap] = useState({})
  const [collapsedSessions, setCollapsedSessions] = useState(new Set())
  const [confirmApproveAll, setConfirmApproveAll] = useState(null)
  const [portraits, setPortraits] = useState({})
  const [quoteBefore, quoteAfter] = t('« {text} »').split('{text}')

  const makePortrait = async (changeId, personId, url) => {
    setPortraits((current) => ({ ...current, [changeId]: 'busy' }))
    const done = await onMakePortrait(personId, url).catch(() => false)
    setPortraits((current) => ({ ...current, [changeId]: done ? 'done' : 'error' }))
  }

  useEffect(() => {
    if (!treeId) return
    try {
      const saved = localStorage.getItem(`contrib_decisions_${treeId}`)
      if (saved) setDecisionMap(JSON.parse(saved))
    } catch { /* ignore */ }
  }, [treeId])

  useEffect(() => {
    if (!treeId) return
    try {
      localStorage.setItem(`contrib_decisions_${treeId}`, JSON.stringify(decisionMap))
    } catch { /* ignore */ }
  }, [treeId, decisionMap])

  const toggleCollapse = (sessionId) => {
    setCollapsedSessions((prev) => {
      const next = new Set(prev)
      next.has(sessionId) ? next.delete(sessionId) : next.add(sessionId)
      return next
    })
  }

  const toggleChangeDecision = (sessionId, changeId, decision) => {
    setDecisionMap((current) => {
      const prev = current[sessionId]?.[changeId] || ''
      const next = prev === decision ? '' : decision
      return { ...current, [sessionId]: { ...(current[sessionId] || {}), [changeId]: next } }
    })
  }

  const getChangeDecision = (sessionId, changeId) =>
    decisionMap?.[sessionId]?.[changeId] || ''

  const buildChangeDecisions = (sessionId) => {
    const raw = decisionMap[sessionId] || {}
    return Object.entries(raw)
      .filter(([, d]) => d === 'approved' || d === 'rejected')
      .map(([changeId, decision]) => ({ changeId, decision }))
  }

  const getSessionSummary = (sessionId, changes) => {
    const decisions = decisionMap[sessionId] || {}
    let approved = 0, rejected = 0, pending = 0
    for (const ch of (changes || [])) {
      const d = decisions[ch.id] || ''
      if (d === 'approved') approved++
      else if (d === 'rejected') rejected++
      else pending++
    }
    return { approved, rejected, pending, total: (changes || []).length }
  }

  const applyDecisions = (sessionId, changes) => {
    const explicit = buildChangeDecisions(sessionId)
    const explicitIds = new Set(explicit.map((d) => d.changeId))
    const allDecisions = [
      ...explicit,
      ...(changes || [])
        .filter((ch) => !explicitIds.has(ch.id))
        .map((ch) => ({ changeId: ch.id, decision: 'rejected' })),
    ]
    onReviewSession(sessionId, { decision: 'rejected', changeDecisions: allDecisions })
  }

  useEffect(() => {
    if (!visible) return undefined
    const handleKeyDown = (e) => { if (e.key === 'Escape') onClose?.() }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [visible, onClose])

  if (!visible) return null

  return (
    <div className="pz-overlay contrib-overlay" onClick={() => onClose?.()}>
      <div
        className="pz-modal pz-modal--wide contrib-card"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="contribPanelTitle"
      >
        <div className="pz-modal-head">
          <h1 id="contribPanelTitle" className="pz-title contrib-title">{t('Propositions à relire')}{canModerate && <span className="contrib-count">{sessions.length || 0}</span>}</h1>
        </div>
        <button type="button" className="pz-btn pz-btn--ghost pz-btn--icon pz-modal-close" onClick={onClose} aria-label={t('Fermer')}>
          <X size={18} strokeWidth={2} />
        </button>

        {canModerate ? (
            <section className="contrib-block" aria-labelledby="contribPanelTitle">
            <div className="contrib-list-header">
              <Button variant="ghost" size="small" onClick={onRefresh} disabled={loading}><RefreshCw size={14} strokeWidth={2} />{t('Actualiser')}</Button>
            </div>

            {errorMessage && <div className="contrib-error">{errorMessage}</div>}

            {loading ? (
              <Skeleton variant="rows" count={3} />
            ) : sessions.length === 0 ? (
              <div className="contrib-empty">{t("Rien à relire pour l'instant. Les propositions de la famille apparaîtront ici.")}</div>
            ) : (
              <div className="contrib-list">
                {sessions.map((session) => {
                  const summary = getSessionSummary(session.id, session.changes)
                  const isReviewing = reviewingSessionId === session.id
                  const hasDecisions = summary.approved + summary.rejected > 0
                  const isCollapsed = collapsedSessions.has(session.id)
                  const title = proposalTitle(session.title) || sessionSubject(session.changes)
                  const personId = sessionPersonId(session.changes)

                  return (
                    <div key={session.id} className="contrib-item contrib-item-stack">

                      <div
                        className="contrib-item-main contrib-item-main--clickable"
                        onClick={() => toggleCollapse(session.id)}
                        role="button"
                        tabIndex={0}
                        aria-expanded={!isCollapsed}
                        onKeyDown={(e) => e.key === 'Enter' && toggleCollapse(session.id)}
                      >
                        <div className="contrib-item-top">
                          <strong className="contrib-session-title">{proposedBy(session)}</strong>
                          <ChevronDown
                            size={16}
                            strokeWidth={2}
                            className={`contrib-collapse-icon${isCollapsed ? '' : ' contrib-collapse-icon--up'}`}
                          />
                        </div>
                      </div>
                      <div className="contrib-item-meta">
                        {title && (
                          <>
                            <span className="contrib-meta-pill">{title}</span>
                            <span className="contrib-meta-sep">·</span>
                          </>
                        )}
                        <span className="contrib-meta-pill">{summary.total > 1 ? t('{n} modifications', { n: summary.total }) : t('{n} modification', { n: summary.total })}</span>
                        {hasDecisions && (
                          <>
                            <span className="contrib-meta-sep">·</span>
                            {summary.approved > 0 && <Badge tone="success">{summary.approved > 1 ? t('{n} acceptées', { n: summary.approved }) : t('{n} acceptée', { n: summary.approved })}</Badge>}
                            {summary.rejected > 0 && <Badge tone="danger">{summary.rejected > 1 ? t('{n} refusées', { n: summary.rejected }) : t('{n} refusée', { n: summary.rejected })}</Badge>}
                            {summary.pending > 0 && <Badge tone="warning">{t('{n} en attente', { n: summary.pending })}</Badge>}
                          </>
                        )}
                        {summary.pending === 0 && summary.total > 0 && (
                          <Badge tone="success">{t('Tout est relu')}</Badge>
                        )}
                        {personId && onShowPerson && (
                          <button type="button" className="pz-link contrib-show-person" onClick={() => onShowPerson(personId)}>{t("Voir sur l'arbre")}</button>
                        )}
                      </div>
                      {session.comment && (
                        <p className="contrib-session-comment">{t('« {text} »', { text: session.comment })}</p>
                      )}

                      {!isCollapsed && (() => {
                        const groupOrder = ['life_event', 'media', 'media_people', 'person', 'union', 'parent_child_link', 'annotation']
                        const groupLabels = { life_event: t('Moments'), media: t('Souvenirs'), media_people: t('Sur les photos'), person: t('Personnes'), union: t('Unions'), parent_child_link: t('Liens'), annotation: t('Annotations') }
                        const groupMap = {}
                        for (const ch of (session.changes || [])) {
                          const key = ch.entityType || 'other'
                          if (!groupMap[key]) groupMap[key] = []
                          groupMap[key].push(ch)
                        }
                        const orderedKeys = [
                          ...groupOrder.filter((k) => groupMap[k]),
                          ...Object.keys(groupMap).filter((k) => !groupOrder.includes(k)),
                        ]
                        const hasMultipleGroups = orderedKeys.length > 1

                        const renderChangeCard = (change) => {
                          const decision = getChangeDecision(session.id, change.id)
                          const isApproved = decision === 'approved'
                          const isRejected = decision === 'rejected'
                          const personName = getPersonDisplayName(change, session.changes || [])
                          const fields = getFieldRows(change)
                          const annPreview = change.entityType === 'annotation' ? getAnnotationPreview(change, treeId) : null
                          const mediaPreview = change.entityType === 'media' ? getMediaPreview(change, treeId) : null
                          const momentPreview = change.entityType === 'life_event' ? getMomentPreview(change) : null
                          const peoplePreview = change.entityType === 'media_people' ? getMediaPeoplePreview(change, treeId) : null
                          const portraitOnAccept = makesPortraitOnAccept(change, session.changes, treePersons)

                          return (
                            <div
                              key={change.id}
                              className={`contrib-change-card${isApproved ? ' contrib-change-card--approved' : ''}${isRejected ? ' contrib-change-card--rejected' : ''}`}
                            >
                              {change.conflictState === 'needs_review' ? (
                                <span className="contrib-action-badge contrib-action-badge--conflict" title={t('La fiche a changé depuis cette proposition')}>
                                  {change.action === 'update' ? t('À vérifier') : t('{action}, à vérifier', { action: formatAction(change.action) })}
                                </span>
                              ) : (
                                <span className={`contrib-action-badge contrib-action-badge--${change.action}`}>
                                  {formatAction(change.action)}
                                </span>
                              )}
                              <div className="contrib-change-card-head">
                                <span className="contrib-change-entity-name">
                                  {personName || formatEntityType(change.entityType)}
                                </span>
                                <div className="contrib-card-decisions">
                                  <button
                                    type="button"
                                    className={`contrib-decision-icon contrib-decision-icon--approve${isApproved ? ' active' : ''}`}
                                    onClick={(e) => { e.stopPropagation(); toggleChangeDecision(session.id, change.id, 'approved') }}
                                    disabled={isReviewing}
                                    title={t('Accepter')} aria-label={t('Accepter')}
                                  >
                                    <Check size={13} strokeWidth={2.5} />
                                  </button>
                                  <button
                                    type="button"
                                    className={`contrib-decision-icon contrib-decision-icon--reject${isRejected ? ' active' : ''}`}
                                    onClick={(e) => { e.stopPropagation(); toggleChangeDecision(session.id, change.id, 'rejected') }}
                                    disabled={isReviewing}
                                    title={t('Refuser')} aria-label={t('Refuser')}
                                  >
                                    <X size={13} strokeWidth={2.5} />
                                  </button>
                                </div>
                              </div>

                              {annPreview && (
                                <div className="contrib-annotation-preview">
                                  {annPreview.type === 'sticker' && <span className="contrib-ann-emoji">{annPreview.emoji}</span>}
                                  {annPreview.type === 'text' && <span className="contrib-ann-text">{t('« {text} »', { text: (annPreview.text || '').slice(0, 120) })}</span>}
                                  {annPreview.type === 'drawing' && (
                                    <span className="contrib-ann-drawing" style={{ borderLeftColor: annPreview.color }}>{t('Dessin libre')}</span>
                                  )}
                                  {annPreview.type === 'photo' && annPreview.url && (
                                    <img src={annPreview.url} className="contrib-ann-photo" alt={t('Photo canvas')} onError={(e) => { e.currentTarget.style.display = 'none' }} />
                                  )}
                                  {annPreview.type === 'photo' && !annPreview.url && (
                                    <span className="contrib-ann-text">{t('Photo (aperçu indisponible)')}</span>
                                  )}
                                </div>
                              )}

                              {mediaPreview && (
                                <div className="contrib-media-preview">
                                  {mediaPreview.type === 'photo' && mediaPreview.url && (
                                    <a href={mediaPreview.url} target="_blank" rel="noreferrer" className="contrib-media-photo">
                                      <img src={mediaPreview.url} alt={mediaPreview.caption || t('Photo proposée')} onError={(e) => { e.currentTarget.style.display = 'none' }} />
                                    </a>
                                  )}
                                  {portraitOnAccept && <p className="contrib-media-caption">{t('Accepter la met en portrait.')}</p>}
                                  {!portraitOnAccept && mediaPreview.type === 'photo' && mediaPreview.url && mediaPreview.personId && onMakePortrait && (
                                    <Button variant="secondary" size="small" disabled={portraits[change.id] === 'busy' || portraits[change.id] === 'done'} onClick={() => makePortrait(change.id, mediaPreview.personId, mediaPreview.url)}>
                                      {portraits[change.id] === 'done' ? t('En portrait') : <PzBusy busy={portraits[change.id] === 'busy'} busyLabel={t('Envoi en cours')}>{t('Mettre en portrait')}</PzBusy>}
                                    </Button>
                                  )}
                                  {portraits[change.id] === 'error' && <p className="pz-error" role="alert">{t("La photo n'a pas pu devenir le portrait. Réessayez.")}</p>}
                                  {mediaPreview.type !== 'photo' && mediaPreview.type !== 'citation' && mediaPreview.url && (
                                    <a href={mediaPreview.url} target="_blank" rel="noreferrer" className="pz-link">{t('Ouvrir le fichier')}</a>
                                  )}
                                  {mediaPreview.caption && (
                                    <p className="contrib-media-caption">{mediaPreview.type === 'citation' ? <>{quoteBefore}<SourceText text={mediaPreview.caption} />{quoteAfter}</> : mediaPreview.caption}</p>
                                  )}
                                </div>
                              )}

                              {peoplePreview && (
                                <div className="contrib-media-preview">
                                  {peoplePreview.url && (
                                    <a href={peoplePreview.url} target="_blank" rel="noreferrer" className="contrib-media-photo">
                                      <img src={peoplePreview.url} alt={t('Photo du souvenir')} onError={(e) => { e.currentTarget.style.display = 'none' }} />
                                    </a>
                                  )}
                                  <p className="contrib-media-caption">
                                    {peoplePreview.after.length ? t('Sur la photo, {names}', { names: peoplePreview.after.join(', ') }) : t('Plus personne sur la photo')}
                                  </p>
                                  {peoplePreview.before.length > 0 && (
                                    <p className="contrib-media-caption">{t('Avant, {names}', { names: peoplePreview.before.join(', ') })}</p>
                                  )}
                                </div>
                              )}

                              {momentPreview && (
                                <div className="contrib-moment-preview">
                                  {momentPreview.when && <span>{momentPreview.when}</span>}
                                  {momentPreview.place && <span>{momentPreview.place}</span>}
                                  {momentPreview.notes && <p>{momentPreview.notes}</p>}
                                  {momentPreview.sources && <p className="contrib-moment-source"><span>{t('Source')}</span> <SourceText text={momentPreview.sources} /></p>}
                                </div>
                              )}

                              {fields.length > 0 && (
                                <div className="contrib-change-fields">
                                  {fields.map(({ key, label, oldVal, newVal }) => (
                                    <div key={key} className="contrib-field-row">
                                      <span className="contrib-field-label">{label}</span>
                                      {oldVal !== undefined ? (
                                        <span className="contrib-field-diff">
                                          <span className="contrib-field-old">{displayVal(oldVal, key) ?? t('vide')}</span>
                                          <span className="contrib-field-arrow">→</span>
                                          <span className="contrib-field-new">{displayVal(newVal, key) ?? t('vide')}</span>
                                        </span>
                                      ) : (
                                        <span className="contrib-field-new">{displayVal(newVal, key) ?? t('vide')}</span>
                                      )}
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          )
                        }

                        return (
                          <>
                            <div className="contrib-change-list">
                              {orderedKeys.map((groupKey) => (
                                <div key={groupKey} className="contrib-change-group">
                                  {hasMultipleGroups && (
                                    <div className="contrib-group-header">{groupLabels[groupKey] || groupKey}</div>
                                  )}
                                  {groupMap[groupKey].map(renderChangeCard)}
                                </div>
                              ))}
                            </div>

                            <div className="contrib-session-footer">
                              {hasDecisions ? (
                                <>
                                  <button
                                    type="button"
                                    className="contrib-apply-btn"
                                    onClick={() => applyDecisions(session.id, session.changes)}
                                    disabled={isReviewing}
                                  >
                                    <PzBusy busy={isReviewing} busyLabel={t('Application en cours')}>{summary.pending > 1
                                      ? t('Appliquer mes choix, {n} sans réponse seront refusées', { n: summary.pending })
                                      : summary.pending === 1
                                        ? t('Appliquer mes choix, {n} sans réponse sera refusée', { n: summary.pending })
                                        : t('Appliquer mes choix')}</PzBusy>
                                  </button>
                                  <div className="contrib-session-quick">
                                    {confirmApproveAll === session.id ? (
                                      <div className="contrib-confirm-approve">
                                        <span>{t('Tout accepter ?')}</span>
                                        <button type="button" className="contrib-confirm-yes" onClick={() => { setConfirmApproveAll(null); onReviewSession(session.id, { decision: 'approved' }) }} disabled={isReviewing}>{t('Oui')}</button>
                                        <button type="button" className="contrib-confirm-no" onClick={() => setConfirmApproveAll(null)}>{t('Non')}</button>
                                      </div>
                                    ) : (
                                      <button type="button" className="contrib-quick-btn" onClick={() => setConfirmApproveAll(session.id)} disabled={isReviewing}>{t('Tout accepter')}</button>
                                    )}
                                    <button type="button" className="contrib-quick-btn" onClick={() => onReviewSession(session.id, { decision: 'rejected' })} disabled={isReviewing}>{t('Tout refuser')}</button>
                                  </div>
                                </>
                              ) : (
                                <div className="contrib-session-quick contrib-session-quick--full">
                                  {confirmApproveAll === session.id ? (
                                    <div className="contrib-confirm-approve">
                                      <span>{t('Accepter toutes les modifications de cette proposition ?')}</span>
                                      <button type="button" className="contrib-confirm-yes" onClick={() => { setConfirmApproveAll(null); onReviewSession(session.id, { decision: 'approved' }) }} disabled={isReviewing}>{t('Oui, tout accepter')}</button>
                                      <button type="button" className="contrib-confirm-no" onClick={() => setConfirmApproveAll(null)}>{t('Annuler')}</button>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      className="contrib-apply-btn contrib-apply-btn--approve"
                                      onClick={() => setConfirmApproveAll(session.id)}
                                      disabled={isReviewing}
                                    >
                                      <PzBusy busy={isReviewing} busyLabel={t('Application en cours')}>{t('Tout accepter')}</PzBusy>
                                    </button>
                                  )}
                                  <button type="button" className="contrib-quick-btn" onClick={() => onReviewSession(session.id, { decision: 'rejected' })} disabled={isReviewing}>{t('Tout refuser')}</button>
                                </div>
                              )}
                            </div>
                          </>
                        )
                      })()}

                    </div>
                  )
                })}
              </div>
            )}
            </section>
        ) : (
          <div className="contrib-readonly">
            {t("Ce panneau est réservé à l'administration de l'arbre.")}
          </div>
        )}
      </div>
    </div>
  )
}

export default ContributionPanel
