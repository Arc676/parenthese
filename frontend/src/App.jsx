import { useEffect, useState, useCallback, useRef, useMemo } from 'react'
import { buildMediaUrl } from './utils/mediaToken.js'
import Galaxy from './components/Galaxy'
import PersonCard from './components/PersonCard.jsx'
import FirstPortraitButton from './components/FirstPortraitButton.jsx'
import { FamilyWelcome, SelfAsk, SouvenirPicker } from './components/FamilyOnboarding.jsx'
import FamilyAsk from './components/FamilyAsk.jsx'
import AskFamilyDialog from './components/AskFamilyDialog.jsx'
import { findSelfCandidates, hasAnsweredSelf, markSelfAnswered } from './utils/selfMatch.js'
import { readContributorName, saveContributorName } from './utils/contributorName.js'
import { datePrecisionsOf } from './utils/dateInput.js'
import { HELP_URL } from './utils/siteLinks.js'
import { fullNameLabel, setSurnameUppercase, shortNameLabel, treeNameLabel } from './utils/personName.js'
import { setPortraitShape } from './utils/portraitCrop.js'
import { useUndoable } from './hooks/useUndoable.js'
import { hasSeenFamilyWelcome, markFamilyWelcomeSeen } from './utils/familyWelcome'
import { buildShareLink, readShareKey } from './utils/shareKey.js'
import { areParents, askFollow, askLine, askLink, askQuestions, askRelatives, askTitle, buildForwardMessage, capitalized, isLiving, kinWord, makesPortraitOnAccept, missingOf, namedFaces, readAskToken, theirKin, yourKin } from './utils/familyAsk.js'
import { shareText } from './utils/copyText.js'
import { lifeYears } from './utils/candidateLine.js'
import MediaViewer from './components/MediaViewer'
import MediaManagerPanel from './components/MediaManagerPanel'
import AdminPanel from './components/AdminPanel'
import AccessGate from './components/AccessGate'
import EntryChoice from './components/EntryChoice'
import AccountDashboard from './components/AccountDashboard'
import InvitationScreen from './components/InvitationScreen.jsx'
import AccountPanel from './components/AccountPanel'
import TreeCreationWizard from './components/TreeCreationWizard'
import KeepTreeSheet from './components/KeepTreeSheet'
import PhotoStartPanel from './components/PhotoStartPanel.jsx'
import ContributionPanel from './components/ContributionPanel'
import InviteDialog from './components/InviteDialog'
import WhoSeesDialog from './components/WhoSeesDialog.jsx'
import LivingDialog from './components/LivingDialog.jsx'
import { EyeOff } from 'lucide-react'
import { discreetCount } from './utils/familyView.js'
import EditModeOverlay from './components/EditSessionBar.jsx'
import EditConfirmModal from './components/EditConfirmModal'
import DraftRestoreBanner from './components/DraftRestoreBanner'
import ProvisionalNotice from './components/ProvisionalNotice.jsx'
import AddPersonPanel from './components/AddPersonPanel'
import SearchSourcesPanel from './components/SearchSourcesPanel.jsx'
import ContextualNavbar from './components/navbar/ContextualNavbar'
import ZoomControl from './components/ZoomControl'
import CentreBar from './components/CentreBar'
import { AUTO_DEPTH, centredView, familyIndex } from './components/galaxy/centredView'
import { useSelf } from './hooks/useSelf.js'
import { nameWithYear, writeSelfId } from './utils/self.js'
import ExpandableSearch from './components/search/ExpandableSearch'
import { t, dateLocale } from './i18n/index.js'
import { notify, notifySent } from './utils/notify.js'
import Toaster from './components/Toaster.jsx'
import {
  createParentChildLink,
  updateParentChildLink,
  deleteParentChildLink,
  deletePerson,
  deleteUnion,
  deleteTree,
  createPerson,
  createTree,
  createUnion,
  batchAnnotations,
  deletePersonAvatar,
  deletePersonMedia,
  getTree,
  importGedcom,
  linkTreeAccess,
  updateTree,
  rotateTreePasswords,
  fetchSharePassword,
  rememberSharePassword,
  resolveTreeBySlug,
  saveAvatarCrop,
  uploadPersonAvatar,
  updatePerson,
  updateTreeSettings,
  uploadAnnotationPhoto,
  reorderSiblings,
  uploadPersonMedia,
  createFamilyAsk,
  listFamilyAsks,
  markFamilyAskSent,
  renewFamilyAsk,
  forwardFamilyAsk,
} from './api/treeApi'
import { getImmichErrorMessage, unassignImmichPerson } from './api/immichApi.js'
import { declineOidcClaim, fetchAuthOptions, oidcLinkUrl, oidcStartUrl, requestOidcLink } from './api/authApi'
import { isInAppBrowser, providerBlockedHere } from './utils/inAppBrowser'
import { useAuth } from './hooks/useAuth'
import { useTreeAccess, getTreeTokenStorageKey, getSlugFromPathname, readTreeAccessRole, TREE_ID_FROM_ENV } from './hooks/useTreeAccess'
import { useMediaManager } from './hooks/useMediaManager'
import { useContributions } from './hooks/useContributions'
import { useUserRole } from './hooks/useUserRole'
import { usePersonSearch } from './hooks/usePersonSearch'
import { useEditMode } from './hooks/useEditMode'
import { useAnnotations } from './hooks/useAnnotations'
import AnnotationToolbar from './components/annotations/AnnotationToolbar'
import TextInputOverlay from './components/annotations/TextInputOverlay'
import { joinFirstNames, splitFirstNames } from './utils/firstNames.js'
import { addAnnotation, annotations, filiations, getChildren, getParents, getPersonById, getPersonMedias, getPersonUnions, medias, persons, replaceGraph, unions } from './data/mockData'
import { gedcomSizeError, readGedcomFile } from './utils/gedcomText'
import { readGedcomBundle, zipErrorMessage } from './utils/gedcomBundle.js'
import { materializeFile } from './utils/zipReader.js'
import { loadMediaRefs, loadPhotoRefs, pickFirstFaces, prepareImageForUpload, saveMediaRefs, savePhotoRefs, sizeBucket } from './utils/photoImport'
import { fileToBase64, getAccountErrorMessage } from './utils/errorMessages'
import { getCoupleParentLinks, getSiblingParentLinks } from './utils/familyLinks'
import { getUploadMimeType, inferMediaTypeFromMimeType, validateMediaFile } from './utils/mediaUpload'
import { videoThumbnailField } from './utils/videoFrame.js'
import {
  getSource,
  rememberSource,
  identifyUser,
  resetUser,
  setCommonProps,
  toErrorCode,
  toInteractionMediaType,
  toJourneyRole,
  toOpaqueTreeId,
  toTreeKind,
  trackAppEvent,
} from './utils/analytics'
import './App.css'
import './styles/pz.css'
import { setBooting } from './bootSignal.js'
import { ghostsFromChanges, hasGhosts, mergeGhosts } from './utils/ghosts'
import { kinSlots, singleParentGroup } from './utils/kinSlots'
import { buildAnnotationBatch, isEmptyBatch, newBatchKey, readPendingBatch, writePendingBatch, clearPendingBatch, isFinalFailure } from './utils/annotationBatch'
import { kinAvailability, remainingParentSex } from './utils/kinForm'
import { kinLabel, kinPeople } from './utils/kinPeople'
import ProposalCard from './components/ProposalCard'
import { summarizeChanges } from './utils/proposalSummary'
import { applyFavicon, resetFavicon, treeFaviconHref } from './utils/favicon.js'
import { visualOf } from './utils/treeVisual.js'

function yearToIsoDate(value) {
  if (value === null || value === undefined || value === '') {
    return null
  }

  const raw = String(value).trim()

  // If user provided a full date YYYY-MM-DD, keep it.
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    return raw
  }

  const year = Number.parseInt(raw.slice(0, 4), 10)
  if (!Number.isFinite(year)) {
    return null
  }

  return `${String(year).padStart(4, '0')}-01-01`
}

function extractYearFromIsoDate(value) {
  if (!value || typeof value !== 'string') return null
  const year = Number.parseInt(value.slice(0, 4), 10)
  return Number.isFinite(year) ? year : null
}

function normalizeSlug(value) {
  return String(value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

function generateSecurePassword() {
  if (typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID().replace(/-/g, '')
  }
  // crypto.randomUUID n'est exposé qu'en contexte sécurisé (HTTPS ou localhost) :
  // sur du HTTP simple, getRandomValues reste disponible et donne le même UUID v4.
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
}

const ANNOTATION_DRAFT_KEYS = ['addedAnnotations', 'modifiedAnnotations', 'deletedAnnotations', 'annotationsData']

function buildContributionChangesFromDraft(draft = {}) {
  const changes = []
  const relationTypeToCanonical = (relation) => {
    if (!relation || !relation.sourcePersonId || !relation.targetPersonId) {
      return null
    }

    const sourcePersonId = String(relation.sourcePersonId)
    const targetPersonId = String(relation.targetPersonId)
    const relationType = String(relation.relationType || '')

    if (relationType === 'spouse') {
      const ordered = [sourcePersonId, targetPersonId].sort()
      return {
        relationType: 'spouse',
        sourcePersonId,
        targetPersonId,
        key: `spouse:${ordered[0]}:${ordered[1]}`,
      }
    }

    if (relationType === 'parent' || relationType === 'child') {
      const parentPersonId = relationType === 'parent' ? targetPersonId : sourcePersonId
      const childPersonId = relationType === 'parent' ? sourcePersonId : targetPersonId
      return {
        relationType: 'parent_child_link',
        parentPersonId,
        childPersonId,
        key: `parent_child:${parentPersonId}:${childPersonId}`,
      }
    }

    return null
  }

  const resolveRemovedRelationEntity = (canonicalRelation) => {
    if (!canonicalRelation) {
      return null
    }

    if (canonicalRelation.relationType === 'spouse') {
      const union = unions.find((candidate) => (
        (String(candidate.partner1Id) === canonicalRelation.sourcePersonId
          && String(candidate.partner2Id) === canonicalRelation.targetPersonId)
        || (String(candidate.partner1Id) === canonicalRelation.targetPersonId
          && String(candidate.partner2Id) === canonicalRelation.sourcePersonId)
      ))

      if (!union) {
        return null
      }

      return {
        entityType: 'union',
        action: 'delete',
        entityId: String(union.id),
      }
    }

    let link = filiations.find((candidate) => (
      String(candidate.childId) === canonicalRelation.childPersonId
      && String(candidate.parentId) === canonicalRelation.parentPersonId
    ))

    if (!link) {
      const relatedUnionIds = new Set(
        unions
          .filter((candidate) => (
            String(candidate.partner1Id) === canonicalRelation.parentPersonId
            || String(candidate.partner2Id) === canonicalRelation.parentPersonId
          ))
          .map((candidate) => String(candidate.id)),
      )

      link = filiations.find((candidate) => (
        String(candidate.childId) === canonicalRelation.childPersonId
        && candidate.unionId
        && relatedUnionIds.has(String(candidate.unionId))
      ))
    }

    if (!link) {
      return null
    }

    return {
      entityType: 'parent_child_link',
      action: 'delete',
      entityId: String(link.id),
    }
  }

  const addedPersons = Array.isArray(draft.addedPersons) ? draft.addedPersons : []
  for (const person of addedPersons) {
    if (!person || typeof person !== 'object') continue
    // Prénom inconnu (chaîne vide) : la personne part quand même, nom de famille obligatoire comme avant
    // Nom de famille facultatif : seule une personne sans aucun nom est ignorée
    if (!person.firstName && !person.lastName) continue

    // Identifiant provisoire : le serveur le remplace par le vrai id pour créer les liens
    const ref = typeof person.ref === 'string' && person.ref.startsWith('tmp:') ? person.ref : null

    changes.push({
      entityType: 'person',
      action: 'create',
      after: {
        ...(ref ? { ref } : {}),
        firstName: String(person.firstName).trim(),
        lastName: String(person.lastName).trim(),
        birthName: person.birthName ? String(person.birthName).trim() : null,
        nickname: person.nickname ? String(person.nickname).trim() : null,
        sex: person.sex || null,
        birthDate: person.birthDate || null,
        deathDate: person.deathDate || null,
        ...datePrecisionsOf(person),
        isDeceased: !person.deathDate && Boolean(person.isDeceased),
        // Personne venue d'une source publique (panneau « Chercher quelqu'un ») : lieux, « à vérifier » et source
        ...(person.birthPlace ? { birthPlace: person.birthPlace } : {}),
        ...(person.deathPlace ? { deathPlace: person.deathPlace } : {}),
        ...(person.toVerify ? { toVerify: true } : {}),
        ...(person.notes ? { notes: person.notes } : {}),
      },
    })

    if (!ref) continue

    const linkedParentIds = new Set()
    for (const rel of Array.isArray(person.relations) ? person.relations : []) {
      if (!rel?.personId) continue
      const relatedId = String(rel.personId)
      if (rel.type === 'child') {
        linkedParentIds.add(relatedId)
        changes.push({ entityType: 'parent_child_link', action: 'create', after: { parentPersonId: relatedId, childPersonId: ref, parentageType: rel.adopted ? 'adoption' : 'biologique' } })
      } else if (rel.type === 'parent') {
        changes.push({ entityType: 'parent_child_link', action: 'create', after: { parentPersonId: ref, childPersonId: relatedId, parentageType: rel.adopted ? 'adoption' : 'biologique' } })
      } else if (rel.type === 'spouse') {
        changes.push({ entityType: 'union', action: 'create', after: { partner1PersonId: relatedId, partner2PersonId: ref, unionType: 'mariage' } })
      }
    }

    for (const link of Array.isArray(person.siblingParentLinks) ? person.siblingParentLinks : []) {
      if (!link?.parentId || linkedParentIds.has(String(link.parentId))) continue
      linkedParentIds.add(String(link.parentId))
      changes.push({
        entityType: 'parent_child_link',
        action: 'create',
        after: { parentPersonId: String(link.parentId), childPersonId: ref, viaUnionId: link.unionId || null, parentageType: 'biologique' },
      })
    }
  }

  // Lien avec ses parents basculé (naissance / adoption) sur un lien existant
  const parentageChanges = draft.parentageChanges && typeof draft.parentageChanges === 'object' ? draft.parentageChanges : {}
  for (const [childId, parentageType] of Object.entries(parentageChanges)) {
    for (const filiation of filiations) {
      if (String(filiation.childId) !== String(childId) || String(filiation.id).startsWith('local-')) continue
      if ((filiation.parentageType || 'biologique') === parentageType) continue
      changes.push({ entityType: 'parent_child_link', action: 'update', entityId: String(filiation.id), after: { parentageType } })
    }
  }

  const modifiedPersons = draft.modifiedPersons && typeof draft.modifiedPersons === 'object'
    ? draft.modifiedPersons
    : {}

  for (const [personId, rawChanges] of Object.entries(modifiedPersons)) {
    const source = rawChanges && typeof rawChanges === 'object' ? rawChanges : {}
    const after = {}

    if (Object.prototype.hasOwnProperty.call(source, 'firstName')) after.firstName = source.firstName || ''
    if (Object.prototype.hasOwnProperty.call(source, 'lastName')) after.lastName = source.lastName || ''
    if (Object.prototype.hasOwnProperty.call(source, 'birthName')) after.birthName = (source.birthName || '').trim() || null
    if (Object.prototype.hasOwnProperty.call(source, 'nickname')) after.nickname = (source.nickname || '').trim() || null
    if (Object.prototype.hasOwnProperty.call(source, 'sex')) after.sex = source.sex || null
    if (Object.prototype.hasOwnProperty.call(source, 'birthYear')) after.birthDate = yearToIsoDate(source.birthYear)
    if (Object.prototype.hasOwnProperty.call(source, 'deathYear')) after.deathDate = yearToIsoDate(source.deathYear)
    if (Object.prototype.hasOwnProperty.call(source, 'birthDatePrecision')) after.birthDatePrecision = source.birthDatePrecision || null
    if (Object.prototype.hasOwnProperty.call(source, 'deathDatePrecision')) after.deathDatePrecision = source.deathDatePrecision || null
    if (Object.prototype.hasOwnProperty.call(source, 'birthDateEnd')) after.birthDateEnd = source.birthDateEnd || null
    if (Object.prototype.hasOwnProperty.call(source, 'deathDateEnd')) after.deathDateEnd = source.deathDateEnd || null
    if (Object.prototype.hasOwnProperty.call(source, 'birthPlace')) after.birthPlace = (source.birthPlace || '').trim() || null
    if (Object.prototype.hasOwnProperty.call(source, 'deathPlace')) after.deathPlace = (source.deathPlace || '').trim() || null
    if (Object.prototype.hasOwnProperty.call(source, 'profession')) after.profession = (source.profession || '').trim() || null
    if (Object.prototype.hasOwnProperty.call(source, 'region')) after.region = (source.region || '').trim() || null
    if (Object.prototype.hasOwnProperty.call(source, 'nationality')) after.nationality = (source.nationality || '').trim() || null
    if (Object.prototype.hasOwnProperty.call(source, 'note')) after.notes = source.note || null
    if (Object.prototype.hasOwnProperty.call(source, 'isAlive')) {
      if (source.isAlive === true) after.deathDate = null
      after.isDeceased = source.isAlive === false
    }
    if (Object.prototype.hasOwnProperty.call(source, 'toVerify')) after.toVerify = Boolean(source.toVerify)

    if (Object.keys(after).length > 0) {
      changes.push({
        entityType: 'person',
        action: 'update',
        entityId: personId,
        after,
      })
    }
  }

  const deletedPersons = Array.isArray(draft.deletedPersons) ? draft.deletedPersons : []
  for (const personId of deletedPersons) {
    if (!personId) continue
    changes.push({
      entityType: 'person',
      action: 'delete',
      entityId: String(personId),
    })
  }

  const addedRelations = Array.isArray(draft.addedRelations) ? draft.addedRelations : []
  const removedRelations = Array.isArray(draft.removedRelations) ? draft.removedRelations : []
  const canonicalAddedRelations = []
  const canonicalRemovedRelations = []
  const addedRelationKeys = new Set()
  const removedRelationKeys = new Set()

  for (const relation of addedRelations) {
    const canonicalRelation = relationTypeToCanonical(relation)
    if (!canonicalRelation || addedRelationKeys.has(canonicalRelation.key)) continue
    canonicalAddedRelations.push(canonicalRelation)
    addedRelationKeys.add(canonicalRelation.key)
  }

  for (const relation of removedRelations) {
    const canonicalRelation = relationTypeToCanonical(relation)
    if (!canonicalRelation || removedRelationKeys.has(canonicalRelation.key)) continue
    canonicalRemovedRelations.push(canonicalRelation)
    removedRelationKeys.add(canonicalRelation.key)
  }

  const canceledRelationKeys = new Set(
    [...addedRelationKeys].filter((key) => removedRelationKeys.has(key)),
  )

  for (const canonicalRelation of canonicalAddedRelations) {
    if (canceledRelationKeys.has(canonicalRelation.key)) continue

    if (canonicalRelation.relationType === 'spouse') {
      changes.push({
        entityType: 'union',
        action: 'create',
        after: {
          partner1PersonId: canonicalRelation.sourcePersonId,
          partner2PersonId: canonicalRelation.targetPersonId,
          unionType: 'mariage',
        },
      })
    } else if (canonicalRelation.relationType === 'parent_child_link') {
      changes.push({
        entityType: 'parent_child_link',
        action: 'create',
        after: {
          parentPersonId: canonicalRelation.parentPersonId,
          childPersonId: canonicalRelation.childPersonId,
          parentageType: 'biologique',
        },
      })
    }
  }

  for (const relation of canonicalRemovedRelations) {
    if (canceledRelationKeys.has(relation.key)) continue
    const change = resolveRemovedRelationEntity(relation)
    if (!change) continue
    changes.push(change)
  }

  // Annotations (stickers, dessins, textes, photos canvas)
  const annData = Array.isArray(draft.annotationsData) ? draft.annotationsData : []
  const addedAnnIds = new Set(Array.isArray(draft.addedAnnotations) ? draft.addedAnnotations : [])
  const modifiedAnnIds = new Set(Array.isArray(draft.modifiedAnnotations) ? draft.modifiedAnnotations : [])
  const deletedAnnIds = Array.isArray(draft.deletedAnnotations) ? draft.deletedAnnotations : []

  for (const ann of annData) {
    const isAdded = addedAnnIds.has(ann.id)
    const isModified = modifiedAnnIds.has(ann.id)
    if (!isAdded && !isModified) continue
    const action = isAdded ? 'create' : 'update'
    const change = {
      entityType: 'annotation',
      action,
      after: {
        type: ann.type,
        x: ann.x,
        y: ann.y,
        content: ann.content,
        style: ann.style || {},
        zIndex: ann.zIndex || 0,
      },
    }
    if (action === 'update') change.entityId = String(ann.id)
    changes.push(change)
  }

  for (const annId of deletedAnnIds) {
    changes.push({ entityType: 'annotation', action: 'delete', entityId: String(annId) })
  }

  return changes
}

// Retour du fournisseur OIDC : #oidc=<jeton de passage> ou #oidc_error=<code>. Lu une seule fois au chargement de
// la page puis effacé de l'adresse (historique, partage d'écran).
function readOidcReturn() {
  if (typeof window === 'undefined') return null
  const params = new URLSearchParams(window.location.hash.slice(1))
  if (!params.has('oidc') && !params.has('oidc_error')) return null
  window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`)
  return { code: params.get('oidc'), error: params.get('oidc_error') }
}
const OIDC_RETURN = readOidcReturn()

function readRecovery() {
  if (typeof window === 'undefined') return null
  const params = new URLSearchParams(window.location.hash.slice(1))
  const token = params.get('reset')
  const code = params.get('oidc_claim')
  if (!token && !code) return null
  window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`)
  return token ? { kind: 'reset', token } : { kind: 'claim', code }
}
const RECOVERY = readRecovery()
// Lien de partage porteur du mot de passe (#cle=…, #247) : lu une fois, retiré de l'adresse
const SHARE_KEY = readShareKey()
const ASK_TOKEN = readAskToken()
const KEY_FAILED_MESSAGE = () => t("Ce lien n'ouvre plus l'arbre : son mot de passe a changé. Demandez le nouveau lien à la personne qui vous l'a envoyé.")

// Lien d'invitation à co-gérer un arbre (/invitation/<jeton>, issue #145) : lu une fois au chargement, la page
// d'invitation passe avant tout le reste jusqu'à ce que l'arbre s'ouvre
function readInvitationToken() {
  if (typeof window === 'undefined') return null
  return window.location.pathname.match(/^\/invitation\/([A-Za-z0-9_-]{20,100})$/)?.[1] ?? null
}
const INVITATION_TOKEN = readInvitationToken()
let oidcSignIn = null

// « Gardez votre arbre » à la cinquième personne, une fois par compte provisoire (#251)
// Dans le navigateur d'une appli (Facebook, Instagram, Messenger…), l'arbre vit dans le stockage de l'appli et ne
// suivra pas dans le navigateur du téléphone : on propose de le garder dès la première personne
const KEEP_PROMPT_AT = isInAppBrowser() ? 1 : 5
const KEEP_RETURN_AFTER_MS = 23 * 24 * 60 * 60 * 1000
const PROVISIONAL_NOTICE_HIDDEN_KEY = 'pz-provisional-notice-hidden'
const KEEP_ASKED_KEY = 'parenthese_keep_asked'
function hasAskedToKeep(userId) {
  try { return localStorage.getItem(KEEP_ASKED_KEY) === userId } catch { return false }
}
function markAskedToKeep(userId) {
  try { localStorage.setItem(KEEP_ASKED_KEY, userId) } catch { /* stockage refusé : la feuille reviendra */ }
}
// Raison de la feuille gardée le temps de l'aller-retour chez le fournisseur, lue une seule fois
const KEEP_REASON_KEY = 'parenthese_keep_reason'
function rememberPendingKeepReason(reason) {
  try { sessionStorage.setItem(KEEP_REASON_KEY, reason) } catch { /* sans stockage, l'envoi ne reprend pas tout seul */ }
}
function readPendingKeepReason() {
  try {
    const reason = sessionStorage.getItem(KEEP_REASON_KEY) || ''
    sessionStorage.removeItem(KEEP_REASON_KEY)
    return reason
  } catch {
    return ''
  }
}
const OIDC_KEEP_REASON = OIDC_RETURN ? readPendingKeepReason() : ''

// Retire une personne du graphe en mémoire, avec ses unions, ses liens et ses médias. Renvoie les tableaux tels
// qu'ils étaient avant le retrait, ou null si la personne n'y était plus
function removePersonFromGraph(personId) {
  const id = String(personId)
  if (!persons.some((candidate) => String(candidate.id) === id)) return null
  const snapshot = { persons, unions, filiations, medias }
  // Union retirée → l'autre partenaire, qui garde les enfants du couple (comme sur le serveur)
  const otherPartnerOf = new Map(unions
    .filter((union) => String(union.partner1Id) === id || String(union.partner2Id) === id)
    .map((union) => [union.id, String(union.partner1Id) === id ? union.partner2Id : union.partner1Id]))
  replaceGraph({
    persons: persons.filter((candidate) => String(candidate.id) !== id),
    unions: unions.filter((union) => !otherPartnerOf.has(union.id)),
    // En mémoire, un enfant du couple est relié à l'union : il passe directement à l'autre parent
    filiations: filiations
      .filter((filiation) => String(filiation.childId) !== id && String(filiation.parentId) !== id)
      .map((filiation) => (otherPartnerOf.has(filiation.unionId) ? { ...filiation, unionId: null, parentId: otherPartnerOf.get(filiation.unionId) } : filiation))
      .filter((filiation) => filiation.unionId || filiation.parentId != null),
    medias: medias.filter((media) => String(media.personId) !== id),
  })
  return snapshot
}

function App() {
  const auth = useAuth()
  const tree = useTreeAccess()
  useEffect(() => { setBooting(tree.bootState === 'loading') }, [tree.bootState])
  // Arbre partagé d'où l'on vient quand on ouvre l'écran compte : on y revient après connexion/création
  const pendingSharedTreeRef = useRef(null)
  // Son nom, affiché par l'écran compte : un ref lu au rendu ne redessine rien quand il change
  const [pendingSharedTreeName, setPendingSharedTreeName] = useState('')
  // Écran de compte ouvert depuis un arbre affiché : la croix y ramène
  const [accountFromTree, setAccountFromTree] = useState(false)
  const refreshTreeAndKeepSelection = useCallback(async (personId, options = {}) => {
    await tree.refreshCurrentTreeGraph({
      relayout: options.relayout !== false,
      avatarCacheBust: options.avatarCacheBust,
    })
    if (personId !== null && personId !== undefined) {
      const refreshedPerson = persons.find((candidate) => String(candidate.id) === String(personId)) || null
      tree.setSelectedPerson(refreshedPerson)
    }
  }, [tree.refreshCurrentTreeGraph, tree.setSelectedPerson]) // eslint-disable-line react-hooks/exhaustive-deps

  const media = useMediaManager({
    canEditCurrentTree: tree.canEditCurrentTree,
    canSubmitContribution: tree.canSubmitContribution,
    selectedPerson: tree.selectedPerson,
    treeContext: tree.treeContext,
    refreshCurrentTreeGraph: tree.refreshCurrentTreeGraph,
    refreshTreeAndKeepSelection,
    bumpAssetRevision: tree.bumpAssetRevision,
  })
  const contrib = useContributions({
    canEditCurrentTree: tree.canEditCurrentTree,
    canSubmitContribution: tree.canSubmitContribution,
    treeContext: tree.treeContext,
    refreshCurrentTreeGraph: tree.refreshCurrentTreeGraph,
  })

  const [adminPanelVisible, setAdminPanelVisible] = useState(false)
  // Premiers visages : fenêtre ouverte après un import GEDCOM, ou depuis les paramètres de l'arbre
  const [photoStart, setPhotoStart] = useState({ visible: false, personsImported: null, refs: [], mediaRefs: [], webPhotos: null, faces: [], bundledFiles: [] })
  const photoStartDirtyRef = useRef(false)
  const [showConfirmModal, setShowConfirmModal] = useState(false)
  const [showDraftBanner, setShowDraftBanner] = useState(false)
  const [provisionalLateVisit, setProvisionalLateVisit] = useState(null)
  const [provisionalNoticeHidden, setProvisionalNoticeHidden] = useState(() => {
    try { return sessionStorage.getItem(PROVISIONAL_NOTICE_HIDDEN_KEY) === '1' } catch { return false }
  })
  const [accountPanelVisible, setAccountPanelVisible] = useState(false)
  const [whoSeesVisible, setWhoSeesVisible] = useState(false)
  const [livingVisible, setLivingVisible] = useState(false)
  const [searchPanelVisible, setSearchPanelVisible] = useState(false)
  const [relationFeedback, setRelationFeedback] = useState({ loading: false, error: '' })
  const [avatarActionState, setAvatarActionState] = useState({
    loading: false,
    error: '',
  })
  const [treeNotFound, setTreeNotFound] = useState(false)
  // Icône de l'arbre du lien partagé, montrée par la porte (jamais la photo, lisible sans mot de passe)
  const [gateTreeIcon, setGateTreeIcon] = useState(null)
  const [accountEntryMode, setAccountEntryMode] = useState('login')
  const [recovery, setRecovery] = useState(RECOVERY)
  // Options de l'instance. Inscription fermée (ALLOW_REGISTRATION=false, #113) ou mot de passe désactivé
  // (PASSWORD_LOGIN=false, #115) : plus de « Créer un compte » nulle part. oidc : le bouton du fournisseur.
  const [authOptions, setAuthOptions] = useState({ registration: true, passwordLogin: true, oidc: null, provisional: false, signupPrompts: false })
  const registrationOpen = authOptions.registration !== false && authOptions.passwordLogin !== false
  // Invitations à créer son arbre (SIGNUP_PROMPTS, allumé sur l'instance hébergée) : « Faire le mien » pour la
  // famille, l'inscription au bout des messages de la démo, le message d'invitation de Noël
  const signupPrompts = authOptions.signupPrompts === true && registrationOpen
  // Message de la démo suivi de l'invitation ; le lien ouvre l'inscription sans recharger la page
  const demoSignupMessage = (lead) => (
    <span>
      {lead} {t('Pour votre famille,')}{' '}
      <a
        href="/?account=register&source=demo"
        className="pz-inline-link"
        onClick={(event) => { event.preventDefault(); handleUseAccount('register', 'demo') }}
      >{t('créez votre arbre')}</a>.
    </span>
  )
  const [treeWizardVisible, setTreeWizardVisible] = useState(false)
  const treeWizardFromRef = useRef('other')
  const [treeWizardStart, setTreeWizardStart] = useState('self')
  const pendingWizardStartRef = useRef(null)
  const openTreeWizard = (from) => {
    treeWizardFromRef.current = from
    setTreeWizardStart(pendingWizardStartRef.current || 'self')
    pendingWizardStartRef.current = null
    setTreeWizardVisible(true)
  }
  useEffect(() => {
    if (treeWizardVisible) trackAppEvent('tree_wizard_opened', { from: treeWizardFromRef.current })
  }, [treeWizardVisible])
  // L'arbre avant le compte (#251) : « Créer mon arbre » ouvre « Commencez par vous » sans écran de compte ; le
  // compte provisoire naît à la création de l'arbre. startedFromWelcome : « Retour » ramène à l'accueil.
  const canStartWithoutAccount = authOptions.provisional === true
  // Le bouton du fournisseur, sauf là où il échouerait : Google refuse les navigateurs intégrés aux applis. Si le mot
  // de passe est coupé sur l'instance, le bouton reste, c'est la seule porte.
  const providerAvailable = Boolean(authOptions.oidc) && !(authOptions.passwordLogin !== false && providerBlockedHere(authOptions.oidc?.name))
  const startedFromWelcomeRef = useRef(false)
  // « Gardez votre arbre » : { reason: 'fifth' | 'share' | 'menu', error? }
  const [keepSheet, setKeepSheet] = useState(null)
  const [treeWizardLoading, setTreeWizardLoading] = useState(false)
  const [contribInviteState, setContribInviteState] = useState({
    visible: false,
    shareUrl: '',
    knownPasswords: {
      share: '',
    },
    loading: false,
    error: '',
    message: '',
  })

  const buildEmptyTreeContext = useCallback((overrides = {}) => {
    // Sans arbre ouvert, les noms s'affichent tels qu'ils ont été tapés, les portraits dans leurs formes variées
    setSurnameUppercase(false)
    setPortraitShape('varied')
    return {
    treeId: '',
    treeName: '',
    treeDescription: '',
    treeOwnerName: '',
    treeOwnerEmail: '',
    role: '',
    accessMode: '',
    rootPersonId: null,
    accessToken: '',
    surnameUppercase: false,
    portraitShape: 'varied',
    ...overrides,
    }
  }, [])

  // Déterminer le rôle et permissions de l'utilisateur
  const userRole = useUserRole({
    treeContext: tree.treeContext,
    authenticated: auth.authenticated,
  })
  const me = useSelf({
    treeId: tree.treeContext.treeId,
    accountEmail: auth.userAuth.user?.email || '',
    isOwner: userRole.isOwner,
    persons,
    unions,
    filiations,
    rootPersonId: tree.treeContext.rootPersonId,
    revision: tree.graphRevision,
  })

  // Famille arrivée par le lien (mot de passe de partage, avec ou sans compte)
  const isFamilyVisitor = userRole.navbarType === 'contributor_anon' || userRole.navbarType === 'contributor_auth'
  const [familyWelcomeVisible, setFamilyWelcomeVisible] = useState(false)
  // Arrivé par le lien qui porte la clé : l'accueil au prénom remplace la porte
  const [arrivedByKey, setArrivedByKey] = useState(false)
  // Prénom donné à l'accueil ou à la porte : il signe les envois et sert à « C'est vous ? »
  const [visitorName, setVisitorName] = useState(() => readContributorName())
  // Change à chaque réponse à « C'est vous ? » : la question se referme
  const [selfAskTick, setSelfAskTick] = useState(0)
  const [souvenirPickerVisible, setSouvenirPickerVisible] = useState(false)
  const [pendingMediaPersonId, setPendingMediaPersonId] = useState(null)
  // Fiche en modification : elle enregistre ses changements avant qu'on la quitte (PersonCard, saveOnLeaveRef)
  const personSaveOnLeaveRef = useRef(null)
  const kinGraph = useMemo(() => ({
    persons,
    getParents,
    getChildren,
    getPartners: (id) => getPersonUnions(id)
      .map((union) => (String(union.partner1Id) === String(id) ? union.partner2Id : union.partner1Id))
      .map((partnerId) => persons.find((person) => String(person.id) === String(partnerId)))
      .filter(Boolean),
  }), [tree.graphRevision]) // eslint-disable-line react-hooks/exhaustive-deps
  const missingFor = useCallback((person) => missingOf(person, getPersonMedias(person.id)), [tree.graphRevision]) // eslint-disable-line react-hooks/exhaustive-deps

  const [ask, setAsk] = useState(null)
  const askReady = Boolean(ask && isFamilyVisitor && tree.bootState === 'ready')
  const askView = useMemo(() => {
    if (!askReady) return null
    const recipient = ask.to ? getPersonById(ask.to) : null
    const asker = ask.from ? getPersonById(ask.from) : null
    const questions = askQuestions(ask.questions, getPersonById, getPersonMedias)
    const asked = [...new Set(questions.map((question) => question.person))]
    const kinFrom = (person) => (recipient ? yourKin(kinLabel(kinGraph, recipient.id, person.id)) : '')
    const askerName = asker ? shortNameLabel(asker) : tree.treeContext.treeOwnerName
    return {
      recipient,
      guestName: ask.name || '',
      asker,
      askerName,
      title: askTitle({ askerName, about: asked, parents: areParents(asked, recipient?.id, getParents) }),
      rows: asked.map((person) => {
        const kin = kinFrom(person)
        return { person, label: kin ? `${shortNameLabel(person)}, ${kin}` : treeNameLabel(person), line: askLine(questions.filter((question) => question.person === person)) }
      }),
      questions: questions.map((question) => ({ ...question, line: [capitalized(kinFrom(question.person)), lifeYears(question.person)].filter(Boolean).join(' · ') })),
    }
  }, [askReady]) // eslint-disable-line react-hooks/exhaustive-deps

  const endAsk = useCallback(() => {
    setAsk(null)
    if (tree.treeContext.treeId) markFamilyWelcomeSeen(tree.treeContext.treeId)
  }, [tree.treeContext.treeId])

  useEffect(() => {
    if (!askView) return undefined
    if (!askView.questions.length) {
      endAsk()
      return undefined
    }
    const { recipient } = askView
    if (recipient) {
      if (!me.selfId) me.setSelf(recipient.id)
      markSelfAnswered(tree.treeContext.treeId)
    } else if (askView.guestName) markSelfAnswered(tree.treeContext.treeId)
    const frame = requestAnimationFrame(() => galaxyZoomApiRef.current?.focusPerson?.(recipient?.id ?? askView.questions[0].person.id))
    return () => cancelAnimationFrame(frame)
  }, [askView]) // eslint-disable-line react-hooks/exhaustive-deps

  const askSigner = (typed = '') => {
    const name = askView?.guestName || (askView?.recipient ? shortNameLabel(askView.recipient) : '') || auth.userAuth.user?.name || typed || visitorName || ''
    return name.trim() || null
  }

  const sendAskMedia = async (fields, typed) => {
    media.setUploadVia('family_ask')
    const sent = await media.handleUploadPersonMedia({ ...fields, submittedByLabel: askSigner(typed), refresh: false })
    media.setUploadVia('card')
    return sent
  }

  const sendAskPhoto = (person, file, typed) => sendAskMedia({ file, mediaType: 'photo', personId: person.id, people: [{ personId: String(person.id) }] }, typed)

  const sendAskMemory = (person, { file = null, text = '' }, typed) => sendAskMedia(
    file ? { file, mediaType: 'audio', personId: person.id } : { mediaType: 'citation', citationText: text, personId: person.id },
    typed,
  )

  const sendAskFaces = async (item, named, typed) => {
    const signer = askSigner(typed)
    if (signer) saveContributorName(signer)
    try {
      return Boolean(await media.handleUpdateMediaPeople(item.personId, item.id, namedFaces(item.people, named)))
    } catch {
      return false
    }
  }

  const forwardAsk = async (person) => {
    let link
    try {
      link = askLink(`${window.location.origin}${window.location.pathname}`, (await forwardFamilyAsk(tree.treeContext.treeId, ASK_TOKEN, [String(person.id)])).token)
    } catch {
      notify(t('Le lien de la demande n’a pas pu être créé. Réessayez.'))
      return
    }
    if (await shareText(buildForwardMessage({ askerName: askView?.askerName, person, link }))) notify(t('Message copié'))
  }

  useEffect(() => {
    if (isFamilyVisitor && arrivedByKey && tree.bootState === 'ready' && !ask && !hasSeenFamilyWelcome(tree.treeContext.treeId)) {
      setFamilyWelcomeVisible(true)
    }
  }, [isFamilyVisitor, arrivedByKey, tree.bootState, tree.treeContext.treeId, ask])

  // La personne choisie dans « Pour qui ? » est sélectionnée : ouvrir ses souvenirs
  useEffect(() => {
    if (pendingMediaPersonId == null) return
    if (String(tree.selectedPerson?.id) !== String(pendingMediaPersonId)) return
    setPendingMediaPersonId(null)
    media.handleOpenMediaManager()
  }, [pendingMediaPersonId, tree.selectedPerson]) // eslint-disable-line react-hooks/exhaustive-deps

  // Clé du lien essayée : true = ouvert, false = refusée (401, mot de passe changé), 'error' = panne ou trop de tentatives
  const unlockWithKey = async (treeId, key, options) => {
    try {
      return Boolean(await tree.handleUnlock(treeId, key, { ...options, rethrow: true }))
    } catch (error) {
      return error?.status === 401 ? false : 'error'
    }
  }
  const unlockWithAsk = async (treeId, options) => {
    try {
      const access = await tree.handleOpenAsk(treeId, ASK_TOKEN, { ...options, rethrow: true })
      if (access?.ask) setAsk(access.ask)
      return Boolean(access)
    } catch (error) {
      return error?.status === 404 ? false : 'error'
    }
  }
  // La porte après une clé : refusée, elle le dit ; panne ou tentatives, elle garde le message de handleUnlock
  const showKeyResult = (result) => {
    if (result === false) {
      keyRefusedRef.current = true
      tree.setGateError(KEY_FAILED_MESSAGE())
    } else if (result !== 'error') tree.setGateError('')
  }

  const closeFamilyWelcome = useCallback((name = '') => {
    markFamilyWelcomeSeen(tree.treeContext.treeId)
    setFamilyWelcomeVisible(false)
    trackAppEvent('family_welcome_closed', { gave_name: Boolean(name), tree_id: toOpaqueTreeId(tree.treeContext.treeId) })
    if (name && name !== readContributorName()) {
      saveContributorName(name)
      setVisitorName(name)
      // La visite notée à l'ouverture n'a pas de prénom : un nouveau chargement le lui ajoute
      tree.refreshCurrentTreeGraph({ relayout: false }).catch(() => {})
    }
  }, [tree.treeContext.treeId]) // eslint-disable-line react-hooks/exhaustive-deps

  // « C'est vous, Claire ? » : la famille qui a donné son prénom, pas encore reconnue ni interrogée sur cet arbre
  const selfAskOpen = useMemo(() => (
    isFamilyVisitor && tree.bootState === 'ready' && !familyWelcomeVisible && !ask && !me.selfId && !hasAnsweredSelf(tree.treeContext.treeId)
  ), [isFamilyVisitor, tree.bootState, tree.treeContext.treeId, familyWelcomeVisible, ask, me.selfId, selfAskTick]) // eslint-disable-line react-hooks/exhaustive-deps
  const selfCandidates = useMemo(() => (
    selfAskOpen && visitorName ? findSelfCandidates(persons, visitorName) : []
  ), [selfAskOpen, tree.graphRevision, visitorName]) // eslint-disable-line react-hooks/exhaustive-deps

  const selfAskShownRef = useRef('')
  useEffect(() => {
    const treeId = tree.treeContext.treeId
    if (!selfAskOpen || selfAskShownRef.current === treeId) return
    selfAskShownRef.current = treeId
    trackAppEvent('self_ask_shown', { candidates: sizeBucket(selfCandidates.length), tree_id: toOpaqueTreeId(treeId) })
  }, [selfAskOpen, selfCandidates.length, tree.treeContext.treeId])

  const answerSelfAsk = useCallback((person = null) => {
    trackAppEvent('self_ask_answered', { answer: person ? 'yes' : 'no', candidates: sizeBucket(selfCandidates.length), tree_id: toOpaqueTreeId(tree.treeContext.treeId) })
    if (person) {
      galaxyZoomApiRef.current?.frame?.(person.id)
      me.setSelf(person.id)
    }
    markSelfAnswered(tree.treeContext.treeId)
    setSelfAskTick((tick) => tick + 1)
  }, [tree.treeContext.treeId, selfCandidates.length]) // eslint-disable-line react-hooks/exhaustive-deps

  const accountUser = auth.userAuth.user || null

  // Les visages à demander en premier : la famille proche de « Moi » (ou de la personne de départ),
  // sinon les générations les plus récentes
  const computeFirstFaces = useCallback((limit) => pickFirstFaces({
    persons,
    limit,
    selfId: me.homeId,
    getParents,
    getChildren,
    getPartners: (id) => getPersonUnions(id)
      .map((union) => (union.partner1Id === id ? union.partner2Id : union.partner1Id))
      .map((partnerId) => persons.find((person) => person.id === partnerId))
      .filter(Boolean),
  }), [me.homeId])

  const askDialogOpen = contribInviteState.visible === 'ask'
  const askPeople = useMemo(() => {
    if (!askDialogOpen) return null
    const everyone = kinPeople(kinGraph, me.homeId)
      .filter((entry) => !entry.self && isLiving(entry.person))
      .map(({ person, label }) => ({ person, label: me.selfId ? yourKin(label) : label }))
    return { close: everyone.slice(0, 6), everyone }
  }, [askDialogOpen, kinGraph, me.homeId, me.selfId])
  const askerKin = useCallback((person) => kinLabel(kinGraph, me.homeId, person.id), [kinGraph, me.homeId])
  const describeForAsker = useCallback((person) => {
    const label = askerKin(person)
    return { person, missing: missingFor(person), relation: me.selfId ? yourKin(label) : kinWord(label) }
  }, [askerKin, missingFor, me.selfId])
  const askRelativesFor = useCallback((recipientId) => (recipientId == null
    ? askRelatives(me.homeId, null, kinGraph, missingFor).map(({ person }) => describeForAsker(person))
    : askRelatives(recipientId, me.homeId, kinGraph, missingFor)
      .map(({ person, missing }) => ({ person, missing, relation: theirKin(kinLabel(kinGraph, recipientId, person.id), person.sex) }))), [kinGraph, missingFor, me.homeId, describeForAsker])
  const createAskLink = useCallback(async ({ to = null, name = null, about }) => {
    const { id, token } = await createFamilyAsk(tree.treeContext.treeId, { to: to && String(to), name, about: about.map(String), from: me.selfId }, tree.treeContext.accessToken)
    return { id, link: askLink(contribInviteState.shareUrl, token) }
  }, [tree.treeContext.treeId, tree.treeContext.accessToken, me.selfId, contribInviteState.shareUrl])
  const treeShareLink = buildShareLink(contribInviteState.shareUrl, contribInviteState.knownPasswords.share)

  const [askList, setAskList] = useState(null)
  const loadAsks = useCallback(async () => {
    try {
      const asks = await listFamilyAsks(tree.treeContext.treeId, tree.treeContext.accessToken)
      setAskList(asks)
      return asks.length > 0
    } catch {
      setAskList((current) => current || [])
      return false
    }
  }, [tree.treeContext.treeId, tree.treeContext.accessToken])
  useEffect(() => {
    if (!askDialogOpen) {
      setAskList(null)
      return
    }
    loadAsks()
    contrib.refreshContributionSessions()
  }, [askDialogOpen]) // eslint-disable-line react-hooks/exhaustive-deps
  const askFollows = useMemo(() => (askList || []).flatMap((entry) => {
    const recipient = entry.to ? getPersonById(entry.to) : null
    if (entry.to && !recipient) return []
    const kinOf = (person) => (recipient ? theirKin(kinLabel(kinGraph, recipient.id, person.id), person.sex) : yourKin(askerKin(person)))
    const follow = askFollow(entry, getPersonById)
    const items = follow.items.map((item) => {
      const session = item.answer?.kind === 'photo' && contrib.contribState.sessions.find((candidate) => candidate.id === item.answer.sessionId)
      const change = session && session.changes.find((candidate) => candidate.entityType === 'media' && candidate.entityId === item.answer.mediaId)
      return { ...item, kin: kinOf(item.person), portrait: Boolean(change) && makesPortraitOnAccept(change, session.changes, persons) }
    })
    if (!items.length) return []
    return [{ ...follow, items, ask: entry, recipient, name: recipient ? shortNameLabel(recipient) : entry.name }]
  }), [askList, kinGraph, askerKin, contrib.contribState.sessions]) // eslint-disable-line react-hooks/exhaustive-deps
  const reviewAskAnswer = async (sessionId, decision) => {
    await reviewProposal(sessionId, { decision }, 'ask')
    if (decision === 'approved') await loadAsks()
  }
  const markAskSent = useCallback(async (askId) => {
    try {
      await markFamilyAskSent(tree.treeContext.treeId, askId, tree.treeContext.accessToken)
    } catch {
      return false
    }
    return loadAsks()
  }, [tree.treeContext.treeId, tree.treeContext.accessToken, loadAsks])
  const renewAskLink = useCallback(async (askId) => (
    askLink(contribInviteState.shareUrl, (await renewFamilyAsk(tree.treeContext.treeId, askId, tree.treeContext.accessToken)).token)
  ), [tree.treeContext.treeId, tree.treeContext.accessToken, contribInviteState.shareUrl])
  const askMediaUrl = useCallback((mediaId) => buildMediaUrl(`/trees/${encodeURIComponent(tree.treeContext.treeId)}/media/${encodeURIComponent(mediaId)}`, import.meta.env.VITE_API_BASE_URL || '/api'), [tree.treeContext.treeId])

  const openPhotoStart = useCallback(({ personsImported = null, refs = null, mediaRefs = null, webPhotos = null, treeId = null, bundledFiles = [] } = {}) => {
    photoStartDirtyRef.current = false
    setPhotoStart({
      visible: true,
      personsImported,
      refs: refs ?? loadPhotoRefs(treeId || tree.treeContext.treeId),
      mediaRefs: mediaRefs ?? loadMediaRefs(treeId || tree.treeContext.treeId),
      webPhotos,
      faces: computeFirstFaces(),
      bundledFiles,
    })
  }, [computeFirstFaces, tree.treeContext.treeId])


  const accountDisplayName = useMemo(() => {
    if (me.self) {
      const fullName = fullNameLabel(me.self, { unknown: false })
      if (fullName) {
        return fullName
      }
    }

    const firstName = accountUser?.firstName || accountUser?.name || ''
    if (firstName && String(firstName).trim()) {
      return String(firstName).trim()
    }

    const email = accountUser?.email || ''
    if (!email) {
      return t('Compte')
    }

    return String(email).split('@')[0] || t('Compte')
  }, [accountUser?.email, accountUser?.firstName, accountUser?.name, me.self])

  const accountEmail = accountUser?.email || ''
  const accountAvatarPhoto = me.self?.photo || ''
  const activeAccountTreeName = useMemo(() => {
    const activeTree = auth.accountTrees.find(
      (candidate) => String(candidate.id) === String(tree.treeContext.treeId),
    )
    return activeTree?.name || tree.treeContext.treeName || ''
  }, [auth.accountTrees, tree.treeContext.treeId, tree.treeContext.treeName])

  // Onglet du navigateur et écran d'accueil : le visuel de l'arbre ouvert (lettre, icône ou photo), sinon le logo
  const openTreeVisual = tree.treeContext.treeId ? tree.treeContext.treeVisual : null
  const faviconName = activeAccountTreeName
  useEffect(() => {
    if (!openTreeVisual) {
      resetFavicon()
      return undefined
    }
    let current = true
    treeFaviconHref({ name: faviconName, ...openTreeVisual }).then((href) => {
      if (current) applyFavicon(href)
    })
    return () => { current = false }
  }, [openTreeVisual, faviconName])

  const isDemoMode = tree.treeContext.accessMode === 'demo'

  const canEditInCurrentMode = tree.canSubmitContribution || isDemoMode

  // Recherche de personnes avec scoring
  const search = usePersonSearch(persons, tree.graphRevision)

  // Mode édition avec auto-save
  const editMode = useEditMode({
    treeId: tree.treeContext.treeId,
    canEdit: canEditInCurrentMode,
  })

  // Fantômes (1.5.1) : ce qui est proposé et pas encore dans l'arbre, dessiné en transparence à sa place.
  // Qui gère l'arbre voit les propositions en attente ; la famille voit son brouillon et ce qu'elle a envoyé.
  const ghostTreeId = tree.treeContext.treeId
  const ghosts = useMemo(() => {
    if (!ghostTreeId || isDemoMode) return null
    const graph = { unions }
    const list = []
    if (userRole.isAdmin) {
      for (const session of contrib.contribState.sessions || []) {
        if (session.status !== 'pending') continue
        list.push(ghostsFromChanges(session.changes, {
          source: 'pending', sessionId: session.id, label: session.submittedByLabel, createdAt: session.createdAt,
          summary: summarizeChanges(session.changes),
        }, graph))
      }
    } else if (tree.canSubmitContribution) {
      for (const proposal of contrib.sentProposals || []) {
        list.push(ghostsFromChanges(proposal.changes, {
          source: 'sent', sessionId: proposal.sessionId, label: proposal.label, createdAt: proposal.createdAt,
          summary: summarizeChanges(proposal.changes),
        }, graph))
      }
      if (editMode.hasDraft) {
        const draftChanges = buildContributionChangesFromDraft(editMode.restoreDraft())
        list.push(ghostsFromChanges(draftChanges, { source: 'draft', key: 'brouillon', summary: summarizeChanges(draftChanges) }, graph))
      }
    }
    // Cases à remplir : les parents et grands-parents qui manquent autour de soi, pour qui gère l'arbre. Seulement
    // autour de la personne reliée à « C'est vous ? » : la racine d'un arbre importé est souvent un ancêtre
    if (tree.canEditCurrentTree && me.selfId) {
      list.push(kinSlots({ selfId: me.selfId, persons, unions, filiations }))
    }
    const merged = mergeGhosts(list)
    // Photo posée sur l'arbre : l'adresse se refait depuis son chemin, seulement pour une photo de cet arbre
    const photoPrefix = `/trees/${ghostTreeId}/annotation-photos/`
    merged.annotations = merged.annotations.map((ann) => {
      if (ann.type !== 'photo') return ann
      try {
        const parsed = JSON.parse(ann.content)
        const ownPhoto = typeof parsed.photoPath === 'string' && parsed.photoPath.startsWith(photoPrefix)
          && /^[A-Za-z0-9-]+$/.test(parsed.photoPath.slice(photoPrefix.length))
        if (!ownPhoto) return null
        return { ...ann, content: JSON.stringify({ ...parsed, url: buildMediaUrl(parsed.photoPath, import.meta.env.VITE_API_BASE_URL || '/api') }) }
      } catch {
        return null
      }
    }).filter(Boolean)
    return hasGhosts(merged) ? merged : null
  }, [ghostTreeId, isDemoMode, userRole.isAdmin, tree.canSubmitContribution, tree.canEditCurrentTree, me.selfId, tree.treeContext.rootPersonId, contrib.contribState.sessions, contrib.sentProposals, editMode.hasDraft, editMode.draftRevision, tree.graphRevision]) // eslint-disable-line react-hooks/exhaustive-deps
  const [selectedGhost, setSelectedGhost] = useState(null)
  // Une proposition relue (ou un brouillon envoyé) emporte son fantôme : la carte ouverte se ferme
  useEffect(() => {
    if (selectedGhost && !ghosts?.persons.some((p) => p.id === selectedGhost.id)) setSelectedGhost(null)
  }, [ghosts, selectedGhost])

  const localEntityCounterRef = useRef(0)
  const makeLocalId = useCallback((prefix) => {
    localEntityCounterRef.current += 1
    return `${prefix}-${Date.now().toString(36)}-${localEntityCounterRef.current}`
  }, [])
  const shareSegmentStartedAtRef = useRef(0)
  const shareEntryRef = useRef('')
  const linkArrivalReportedRef = useRef(false)
  const keyRefusedRef = useRef(false)
  const treeOpenedRef = useRef('')

  const journeyRole = useMemo(
    () => toJourneyRole({ accessMode: tree.treeContext.accessMode, role: tree.treeContext.role, authenticated: auth.authenticated && !auth.provisional }),
    [tree.treeContext.accessMode, tree.treeContext.role, auth.authenticated, auth.provisional],
  )
  const opaqueTreeId = useMemo(
    () => toOpaqueTreeId(tree.treeContext.treeId),
    [tree.treeContext.treeId],
  )
  const isTrackableShareSession = Boolean(
    tree.bootState === 'ready'
    && tree.treeContext.accessMode === 'share'
    && tree.treeContext.treeId,
  )

  useEffect(() => {
    const ready = tree.bootState === 'ready'
    setCommonProps({
      tree_kind: ready ? toTreeKind({ accessMode: tree.treeContext.accessMode, provisional: auth.provisional }) : 'none',
      role: ready ? journeyRole : 'none',
    })
  }, [tree.bootState, tree.treeContext.accessMode, auth.provisional, journeyRole])

  useEffect(() => {
    if (tree.bootState !== 'ready' || tree.treeContext.accessMode !== 'member' || !tree.treeContext.treeId) return
    if (treeOpenedRef.current === tree.treeContext.treeId) return
    treeOpenedRef.current = tree.treeContext.treeId
    trackAppEvent('tree_opened', { persons: sizeBucket(persons.length), provisional: auth.provisional, tree_id: opaqueTreeId })
  }, [tree.bootState, tree.treeContext.accessMode, tree.treeContext.treeId]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (linkArrivalReportedRef.current || !getSlugFromPathname()) return
    if (tree.bootState === 'need-access') {
      linkArrivalReportedRef.current = true
      trackAppEvent('shared_link_opened', { outcome: treeNotFound ? 'not_found' : keyRefusedRef.current ? 'key_refused' : 'gate', with_key: Boolean(SHARE_KEY) })
    } else if (isTrackableShareSession) {
      linkArrivalReportedRef.current = true
      trackAppEvent('shared_link_opened', { outcome: 'opened', via: shareEntryRef.current || 'stored', with_key: Boolean(SHARE_KEY), tree_id: opaqueTreeId })
    } else if (tree.bootState === 'ready') {
      linkArrivalReportedRef.current = true
    }
  }, [tree.bootState, isTrackableShareSession, treeNotFound]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!isTrackableShareSession) {
      shareSegmentStartedAtRef.current = 0
      return undefined
    }

    trackAppEvent('tree_viewed', { via: shareEntryRef.current || 'stored', tree_id: opaqueTreeId })
    shareSegmentStartedAtRef.current = document.visibilityState === 'hidden' ? 0 : Date.now()

    const sendSegment = () => {
      if (!shareSegmentStartedAtRef.current) return
      const seconds = Math.max(1, Math.round((Date.now() - shareSegmentStartedAtRef.current) / 1000))
      shareSegmentStartedAtRef.current = 0
      trackAppEvent('tree_time_spent', { seconds, tree_id: opaqueTreeId }, { leaving: true })
    }
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') sendSegment()
      else if (!shareSegmentStartedAtRef.current) shareSegmentStartedAtRef.current = Date.now()
    }

    document.addEventListener('visibilitychange', handleVisibilityChange)
    window.addEventListener('pagehide', sendSegment)
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange)
      window.removeEventListener('pagehide', sendSegment)
      sendSegment()
    }
  }, [isTrackableShareSession, opaqueTreeId])

  const trackTreeInteraction = useCallback((mediaType) => {
    if (!isTrackableShareSession) return
    trackAppEvent('tree_interaction', {
      media_type: mediaType,
      tree_id: opaqueTreeId,
    })
  }, [isTrackableShareSession, opaqueTreeId])

  // Identifiant technique du compte, jamais l'adresse email. Remise à zéro seulement à la déconnexion.
  const wasAuthenticatedRef = useRef(false)
  useEffect(() => {
    if (auth.authenticated && auth.userAuth.user?.id) {
      wasAuthenticatedRef.current = true
      identifyUser(auth.userAuth.user.id)
      return
    }

    if (wasAuthenticatedRef.current) {
      wasAuthenticatedRef.current = false
      resetUser()
    }
  }, [auth.authenticated, auth.userAuth.user?.id])

  // La démo sert aussi de fond après une inscription : seuls les visiteurs sans compte comptent
  const demoOpenedRef = useRef(false)
  const demoInteractionsRef = useRef(new Set())
  useEffect(() => {
    if (!isDemoMode || tree.bootState !== 'ready' || auth.authenticated || demoOpenedRef.current) return
    demoOpenedRef.current = true
    const query = new URLSearchParams(window.location.search)
    trackAppEvent('demo_opened', { embed: query.has('embed'), source: getSource() })
  }, [isDemoMode, tree.bootState, auth.authenticated])

  const trackDemoInteraction = useCallback((type) => {
    if (!isDemoMode || auth.authenticated || demoInteractionsRef.current.has(type)) return
    demoInteractionsRef.current.add(type)
    trackAppEvent('demo_interaction', { type, embed: new URLSearchParams(window.location.search).has('embed') })
  }, [isDemoMode, auth.authenticated])

  // Annotations canvas (dessin, stickers, texte). La galaxie remplit annotationViewRef à chaque image :
  // centres des portraits affichés et annotations dessinées, pour poser et toucher au bon endroit
  const annotationViewRef = useRef(null)
  const annot = useAnnotations({
    editModeActive: editMode.isActive,
    updateDraft: editMode.updateDraft,
    viewRef: annotationViewRef,
  })

  // Anciennes annotations rattachées à leur personne par la galaxie : enregistrées une fois, style seul
  // (les autres champs ne sont pas envoyés). Sans droit d'administration, l'ancre reste calculée à chaque ouverture.
  const persistAnnotationAnchors = useCallback((anchored) => {
    const token = auth.userAuth.token
    const treeId = tree.treeContext.treeId
    if (isDemoMode || !userRole.isAdmin || !token || !treeId) return
    const update = anchored
      .filter((ann) => !String(ann.id).startsWith('local-'))
      .map((ann) => ({ id: ann.id, style: ann.style }))
    if (!update.length) return
    batchAnnotations(treeId, { update }, token).catch((err) => console.error('Failed to save annotation anchors:', err))
  }, [isDemoMode, userRole.isAdmin, auth.userAuth.token, tree.treeContext.treeId])

  // Quitter la fiche (changer de personne, la fermer, sortir du mode modification, envoyer, ouvrir un
  // souvenir) : ses changements sont enregistrés d'abord. Faux si ça échoue : la fiche reste ouverte
  // avec le message d'erreur, la saisie n'est pas jetée. En démo rien n'est persisté : on ne sauvegarde pas.
  const leaveSelectedPerson = useCallback(async () => {
    const current = tree.selectedPerson
    const saveOnLeave = personSaveOnLeaveRef.current
    if (!current || !saveOnLeave || isDemoMode) return true
    const outcome = await saveOnLeave()
    if (outcome === 'saved' && tree.canEditCurrentTree) notify(t('Modifications de {name} enregistrées', { name: shortNameLabel(current) }))
    return outcome !== 'blocked'
  }, [tree.selectedPerson, tree.canEditCurrentTree, isDemoMode])

  const chooseSelectedPerson = useCallback(async (next) => {
    if (!(await leaveSelectedPerson())) return false
    tree.setSelectedPerson(next)
    return true
  }, [leaveSelectedPerson, tree.setSelectedPerson])

  // Qui gère l'arbre : ses fiches s'enregistrent au fil de l'eau, et ce qui reste (dessins, mots posés sur l'arbre)
  // s'enregistre en sortant. Le bouton « Mettre à jour l'arbre » n'avait plus que ce rôle (#246).
  const savesOnLeave = userRole.isAdmin && !isDemoMode
  const editSubmitRef = useRef(null)
  const deactivateEditMode = useCallback(async () => {
    await editSubmitRef.current?.()
  }, [])

  const familyPreview = Boolean(tree.treeContext.familyPreview)
  const livingPrivacy = tree.treeContext.livingPrivacy || null
  const saveLivingChoice = async (save) => {
    const token = tree.treeContext.accessToken || auth.userAuth.token
    try {
      await save(token)
    } catch {
      notify(t('Le changement n’est pas enregistré. Réessayez.'))
      return
    }
    await refreshTreeAndKeepSelection(tree.selectedPerson?.id ?? null, { relayout: false })
  }
  const setPersonShownToFamily = (person, show) => saveLivingChoice((token) => updatePerson(tree.treeContext.treeId, person.id, { familyView: show ? 'full' : 'discreet' }, token))
  const answerLivingProposal = (discreet) => saveLivingChoice((token) => updateTreeSettings(tree.treeContext.treeId, { livingDiscreet: discreet }, token))
  const startFamilyPreview = async () => {
    if (editMode.isActive) await deactivateEditMode()
    setLivingVisible(false)
    setAdminPanelVisible(false)
    setContribInviteState((current) => ({ ...current, visible: false }))
    await tree.refreshCurrentTreeGraph({ asFamily: true })
    tree.setSelectedPerson(null)
  }
  const endFamilyPreview = async () => {
    await tree.refreshCurrentTreeGraph({ asFamily: false })
    tree.setSelectedPerson(null)
  }

  const [depth, setDepthState] = useState(AUTO_DEPTH)
  const [centreId, setCentreId] = useState(null)
  const [centreFor, setCentreFor] = useState(`${tree.treeContext.treeId}:${me.selfId}`)
  if (centreFor !== `${tree.treeContext.treeId}:${me.selfId}`) { setCentreFor(`${tree.treeContext.treeId}:${me.selfId}`); setCentreId(null) }
  const homeId = me.homeId
  const kinOf = useMemo(() => {
    const known = new Map()
    return (id) => {
      const key = String(id)
      if (homeId == null) return ''
      if (!known.has(key)) known.set(key, kinLabel(kinGraph, homeId, key))
      return known.get(key)
    }
  }, [homeId, kinGraph])
  const kinShown = (id) => {
    const label = kinOf(id)
    return label && me.selfId && String(me.selfId) === String(homeId) ? yourKin(label) : label
  }
  const centreView = useMemo(() => {
    const byId = (id) => (id == null ? null : persons.find((candidate) => String(candidate.id) === String(id)) || null)
    const home = byId(homeId)
    const current = centreId && String(centreId) !== String(homeId) ? byId(centreId) : null
    const label = current ? kinShown(current.id) : ''
    return {
      centreId: current ? String(current.id) : homeId != null ? String(homeId) : null,
      home: home ? { id: String(home.id), name: nameWithYear(home, persons), isSelf: Boolean(me.selfId) } : null,
      current: current ? { id: String(current.id), name: treeNameLabel(current), label } : null,
    }
  }, [centreId, homeId, me.selfId, kinOf]) // eslint-disable-line react-hooks/exhaustive-deps
  const recentre = useCallback((personId) => {
    const target = personId == null ? homeId : personId
    if (target == null || String(target) === String(centreView.centreId)) return
    if (!persons.some((person) => String(person.id) === String(target))) return
    galaxyZoomApiRef.current?.willRecentre?.(target)
    setCentreId(String(target) === String(homeId) ? null : String(target))
  }, [homeId, centreView.centreId])

  const setDepth = useCallback((value) => {
    galaxyZoomApiRef.current?.keepPersonInPlace?.(centreView.centreId)
    setDepthState(value)
    const shown = centredView(familyIndex({ persons, unions, filiations }), centreView.centreId, value).personIds?.size ?? persons.length
    notify(shown === 1 ? t('1 personne affichée') : t('{n} personnes affichées', { n: shown }), { duration: 1500 })
  }, [centreView.centreId])

  const handlePersonSelect = useCallback(async (personLike) => {
    const personId = personLike && typeof personLike === 'object' ? personLike.id : personLike
    if (personId === null || personId === undefined) {
      setSelectedGhost(null)
      await chooseSelectedPerson(null)
      return
    }
    // Case « ? » : son formulaire s'ouvre, le lien est déjà connu
    if (personLike && typeof personLike === 'object' && personLike.slot) {
      const child = persons.find((candidate) => String(candidate.id) === String(personLike.slot.childId))
      const role = personLike.slot.role
      openKinFormRef.current({ type: 'parent', person: child, sex: role === 'father' ? 'male' : role === 'mother' ? 'female' : null })
      return
    }
    // Personne proposée : sa carte de proposition, pas une fiche (elle n'existe pas encore dans l'arbre)
    if (personLike && typeof personLike === 'object' && personLike.ghost) {
      if (!(await leaveSelectedPerson())) return
      await chooseSelectedPerson(null)
      setSelectedGhost(personLike)
      return
    }
    setSelectedGhost(null)

    const freshPerson = persons.find((candidate) => String(candidate.id) === String(personId)) || personLike || null
    if (!(await leaveSelectedPerson())) return

    // Cliquer une personne pendant un ajout ferme le panneau d'ajout (il passe au-dessus de la fiche) ;
    // sa saisie reste en mémoire et reprend quand on rouvre « Ajouter »
    setAddPersonPanelVisible(false)

    tree.setSelectedPerson(freshPerson)
    if (freshPerson?.id != null && !personLike?.keepCentre) recentre(freshPerson.id)
    // Sur téléphone, la fiche couvre le bas : la personne touchée remonte dans le tiers du haut (#188). Sur
    // ordinateur, elle ne glisse que si la fiche, à gauche, la couvre
    if (freshPerson) galaxyZoomApiRef.current?.focusPerson?.(freshPerson.id, { ifCovered: !window.matchMedia?.('(max-width: 768px)').matches })
    trackTreeInteraction('text')
    trackDemoInteraction('person')
  }, [chooseSelectedPerson, leaveSelectedPerson, tree.setSelectedPerson, trackTreeInteraction, trackDemoInteraction, recentre]) // eslint-disable-line react-hooks/exhaustive-deps

  const handleMediaSelectFresh = useCallback(async (media, personLike) => {
    const personId = personLike && typeof personLike === 'object' ? personLike.id : personLike
    const freshPerson = personId !== null && personId !== undefined
      ? persons.find((candidate) => String(candidate.id) === String(personId)) || personLike || null
      : personLike || null

    if (!(await leaveSelectedPerson())) return
    tree.handleMediaSelect(media, freshPerson)
    trackTreeInteraction(toInteractionMediaType(media?.type))
    trackDemoInteraction('media')
  }, [tree.handleMediaSelect, trackTreeInteraction, trackDemoInteraction]) // eslint-disable-line react-hooks/exhaustive-deps

  // Ref that Galaxy fills with a pointer to its transformRef (for computing view center)
  const galaxyTransformReadRef = useRef(null)
  // Ref exposant l'API zoom de Galaxy au ZoomControl
  const galaxyZoomApiRef = useRef(null)
  const [selfPreviewId, setSelfPreviewId] = useState(null)
  const selfShownId = !selfAskOpen ? null : persons.some((person) => String(person.id) === String(selfPreviewId)) ? selfPreviewId : selfCandidates[0]?.id ?? null
  useEffect(() => {
    if (selfShownId == null) return undefined
    const frame = requestAnimationFrame(() => galaxyZoomApiRef.current?.focusPerson?.(selfShownId))
    return () => cancelAnimationFrame(frame)
  }, [selfShownId])

  // Called by AnnotationToolbar when user picks a photo file for canvas annotation
  const handleAnnotationPhotoFile = useCallback(async (file) => {
    const treeId = tree.treeContext.treeId
    const token = tree.treeContext.accessToken || auth.userAuth.token
    if (!treeId || !token || !file) return

    try {
      const dataBase64 = await fileToBase64(file)
      const result = await uploadAnnotationPhoto(
        treeId,
        {
          fileName: file.name || 'photo.jpg',
          mimeType: file.type || 'image/jpeg',
          sizeBytes: file.size,
          dataBase64,
        },
        token,
      )

      // Compute world-space view center so the photo appears in the middle of the screen
      const view = galaxyTransformReadRef.current?.current || { x: 0, y: 0, scale: 1 }
      const worldX = (window.innerWidth / 2 - view.x) / view.scale
      const worldY = (window.innerHeight / 2 - view.y) / view.scale

      // Get natural dimensions from the file
      const img = new Image()
      img.onload = () => {
        // Adresse d'affichage avec le jeton médias ; le serveur n'enregistre que photoPath
        const fullUrl = buildMediaUrl(result.photoPath, import.meta.env.VITE_API_BASE_URL || '/api')
        annot.placePhoto(worldX, worldY, result.photoPath, fullUrl, img.naturalWidth, img.naturalHeight)
        URL.revokeObjectURL(img.src)
      }
      img.onerror = () => URL.revokeObjectURL(img.src)
      img.src = URL.createObjectURL(file)
    } catch (error) {
      // Avant la 1.5.1, l'échec passait sous silence : la photo n'apparaissait pas et rien ne disait pourquoi
      notify(getAccountErrorMessage(error) || t("La photo n'a pas pu être envoyée. Réessayez."))
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tree.treeContext.treeId, tree.treeContext.accessToken, auth.userAuth.token])

  useEffect(() => {
    const treeId = tree.treeContext.treeId
    if (!treeId || editMode.isActive) return
    try {
      const stored = localStorage.getItem(`edit-draft-${treeId}`)
      if (!stored) return
      if (buildContributionChangesFromDraft(JSON.parse(stored)).length === 0) {
        localStorage.removeItem(`edit-draft-${treeId}`)
        return
      }
      if (!tree.canEditCurrentTree && tree.canSubmitContribution && !isDemoMode) return
      draftBannerReasonRef.current = 'reload'
      setShowDraftBanner(true)
    } catch {
      return
    }
  }, [tree.treeContext.treeId]) // eslint-disable-line react-hooks/exhaustive-deps

  // Toggle édition avec confirmation si draft en cours
  const handleEditToggle = useCallback(() => {
    if (editMode.isActive && editMode.hasDraft && isDemoMode) {
      setShowConfirmModal(true)
    } else if (editMode.isActive) {
      deactivateEditMode()
    } else {
      trackDemoInteraction('edit')
      editMode.toggle()
      if (isFamilyVisitor && !tree.selectedPerson) notify(t("Touchez une personne pour corriger sa fiche, ou dessinez sur l'arbre."))
    }
  }, [editMode.isActive, editMode.hasDraft, editMode.toggle, deactivateEditMode, trackDemoInteraction, isDemoMode, isFamilyVisitor, tree.selectedPerson]) // eslint-disable-line react-hooks/exhaustive-deps

  // Actions de la modal de confirmation
  const handleConfirmContinue = useCallback(() => {
    setShowConfirmModal(false)
  }, [])

  const handleConfirmSaveAndQuit = useCallback(async () => {
    const left = await leaveSelectedPerson()
    setShowConfirmModal(false)
    if (!left) return
    editMode.saveDraft()
    editMode.deactivate()
    if (isDemoMode && signupPrompts) notify(demoSignupMessage(t('Votre essai reste dans la démo.')), { duration: 6000 })
  }, [leaveSelectedPerson, editMode.saveDraft, editMode.deactivate, isDemoMode, signupPrompts]) // eslint-disable-line react-hooks/exhaustive-deps

  const handleConfirmDiscard = useCallback(() => {
    editMode.clearDraft()
    editMode.deactivate()
    setShowConfirmModal(false)
  }, [editMode.clearDraft, editMode.deactivate]) // eslint-disable-line react-hooks/exhaustive-deps

  const draftBannerReasonRef = useRef('reload')
  const draftBannerVisible = showDraftBanner && !editMode.isActive
  useEffect(() => {
    if (!draftBannerVisible) return
    const ageMs = Date.now() - new Date(editMode.draftTimestamp || Date.now()).getTime()
    trackAppEvent('draft_banner_shown', { reason: draftBannerReasonRef.current, age: ageMs < 3600000 ? 'lt_1h' : ageMs < 86400000 ? 'lt_1d' : 'gte_1d', tree_id: opaqueTreeId })
  }, [draftBannerVisible]) // eslint-disable-line react-hooks/exhaustive-deps

  const handleDraftRestore = useCallback(() => {
    trackAppEvent('draft_banner_answered', { choice: 'restore', reason: draftBannerReasonRef.current })
    editMode.activate()
    setShowDraftBanner(false)
  }, [editMode.activate]) // eslint-disable-line react-hooks/exhaustive-deps

  const handleDraftDiscard = useCallback(() => {
    trackAppEvent('draft_banner_answered', { choice: 'discard', reason: draftBannerReasonRef.current })
    editMode.clearDraft()
    setShowDraftBanner(false)
  }, [editMode.clearDraft]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    setAvatarActionState({ loading: false, error: '' })
  }, [tree.selectedPerson?.id])

  // Panneau ajout personne
  const [addPersonPanelVisible, setAddPersonPanelVisible] = useState(false)
  // Quitter le mode édition ferme le panneau d'ajout (sinon il réapparaît au retour, vide)
  useEffect(() => {
    if (!editMode.isActive) setAddPersonPanelVisible(false)
  }, [editMode.isActive])
  const [addPersonLoading, setAddPersonLoading] = useState(false)
  const [addPersonError, setAddPersonError] = useState('')

  // Ajouter un proche (#245) : depuis une case « ? », le « + » ou une fiche, le lien est connu et le formulaire est
  // court (prénom, nom, année). Le nom tapé dans la recherche d'une fiche passe en prénom et nom.
  const [addPersonPrefill, setAddPersonPrefill] = useState(null)
  // À qui le « + » ajoute un proche : la dernière personne touchée dans l'arbre, soi par défaut
  const [kinTargetId, setKinTargetId] = useState(null)
  useEffect(() => { setKinTargetId(null) }, [tree.treeContext.treeId])
  useEffect(() => { if (tree.selectedPerson?.id != null) setKinTargetId(String(tree.selectedPerson.id)) }, [tree.selectedPerson?.id])
  const kinTarget = useMemo(() => {
    const byId = (id) => (id == null ? null : persons.find((candidate) => String(candidate.id) === String(id)) || null)
    return byId(kinTargetId) || me.home
  }, [kinTargetId, me.home, tree.graphRevision]) // eslint-disable-line react-hooks/exhaustive-deps
  const kinChoicesFor = useCallback((person) => (person ? kinAvailability(getParents(person.id)) : null), [tree.graphRevision]) // eslint-disable-line react-hooks/exhaustive-deps
  // « Pour qui ? » : calculé à l'ouverture de la liste seulement
  const getKinPeople = useCallback(() => kinPeople({
    persons,
    getParents,
    getChildren,
    getPartners: (id) => getPersonUnions(id)
      .map((union) => (String(union.partner1Id) === String(id) ? union.partner2Id : union.partner1Id))
      .map((partnerId) => persons.find((person) => String(person.id) === String(partnerId)))
      .filter(Boolean),
  }, me.homeId).map((entry) => (me.selfId ? entry : { ...entry, label: '', self: false })), [me.homeId, me.selfId, tree.graphRevision]) // eslint-disable-line react-hooks/exhaustive-deps

  // Par où l'on ajoute une personne, pour les compteurs d'édition (aucun contenu de l'arbre ne part)
  const addPersonViaRef = useRef('menu')
  const openAddPanel = useCallback((via) => {
    addPersonViaRef.current = typeof via === 'string' ? via : 'menu'
    setAddPersonError('')
    // La famille ajoute dans son brouillon, donc dans le mode édition : elle y entre sans passer par le crayon.
    // Qui gère l'arbre ajoute directement, sans mode édition à quitter ensuite (#245).
    if (!editMode.isActive && !savesOnLeave) editMode.activate()
    setAddPersonPanelVisible(true)
  }, [editMode.isActive, editMode.activate, savesOnLeave]) // eslint-disable-line react-hooks/exhaustive-deps
  // Sans lien connu : le formulaire complet, avec « Place dans la famille »
  const handleOpenAddPerson = useCallback((via) => {
    setAddPersonPrefill(null)
    openAddPanel(via)
  }, [openAddPanel])

  const openKinForm = useCallback(async ({ type, person, sex = null, query = '', via = 'menu' }) => {
    if (!person) return
    const [first = '', ...rest] = String(query).trim().split(/\s+/)
    const personName = treeNameLabel(person, { unknown: false })
    const parents = type === 'parent' ? getParents(person.id) : []
    // Le second parent : son sexe se déduit du premier, et les deux forment un couple
    const coParent = parents.length === 1 ? parents[0] : null
    // Ses frères et sœurs qui n'ont que ce parent reçoivent aussi le second (#253)
    const group = coParent ? singleParentGroup({ childId: person.id, persons, unions, filiations }) : null
    if (!(await leaveSelectedPerson())) return
    await chooseSelectedPerson(null)
    setAddPersonPrefill({
      nonce: Date.now(),
      firstName: first,
      lastName: rest.join(' '),
      relation: { type, personId: person.id, personName },
      kin: {
        type,
        person: { id: person.id, firstName: person.firstName, lastName: person.lastName, sex: person.sex || null },
        sex: sex || remainingParentSex(parents),
        coParentId: coParent ? coParent.id : null,
        siblingIds: group?.siblingIds || [],
      },
    })
    openAddPanel(via)
  }, [leaveSelectedPerson, chooseSelectedPerson, openAddPanel, tree.graphRevision]) // eslint-disable-line react-hooks/exhaustive-deps
  const openKinFormRef = useRef(openKinForm)
  useEffect(() => { openKinFormRef.current = openKinForm }, [openKinForm])

  const handleCreateRelative = useCallback((type, query = '') => {
    openKinForm({ type, person: tree.selectedPerson, query, via: query ? 'fiche_recherche' : 'fiche' })
  }, [tree.selectedPerson, openKinForm])


  // « Ajouter un souvenir » : choisir la personne, puis ouvrir ses souvenirs
  const handleOpenSouvenirPicker = useCallback(() => {
    markFamilyWelcomeSeen(tree.treeContext.treeId)
    setFamilyWelcomeVisible(false)
    setSouvenirPickerVisible(true)
    trackAppEvent('souvenir_picker_opened', { tree_id: toOpaqueTreeId(tree.treeContext.treeId) })
  }, [tree.treeContext.treeId])

  const handleSouvenirPick = useCallback(async (person) => {
    if (!(await chooseSelectedPerson(person))) return
    setSouvenirPickerVisible(false)
    media.setUploadVia('souvenir_picker')
    setPendingMediaPersonId(person.id)
  }, [chooseSelectedPerson]) // eslint-disable-line react-hooks/exhaustive-deps

  const handleSouvenirPickerAddPerson = useCallback(() => {
    setSouvenirPickerVisible(false)
    handleOpenAddPerson()
  }, [handleOpenAddPerson])

  const handleCloseAddPerson = useCallback(() => {
    setAddPersonPanelVisible(false)
    setAddPersonError('')
  }, [])

  const handleAddPersonSubmit = useCallback(async (formData) => {
    if (!tree.treeContext.treeId && !isDemoMode) return
    // La fiche ouverte est enregistrée avant que la nouvelle personne ne la remplace
    if (!(await leaveSelectedPerson())) return

    setAddPersonLoading(true)
    setAddPersonError('')

    try {
      // Un frère ou une sœur reçoit les mêmes parents que la personne choisie :
      // sans parent connu, on s'arrête avant de créer quoi que ce soit.
      const siblingParentLinks = []
      if (Array.isArray(formData.relations)) {
        for (const rel of formData.relations) {
          if (rel.type !== 'sibling') continue
          const links = getSiblingParentLinks(rel.personId, filiations, unions)
          if (links.length === 0) {
            const sibling = persons.find((person) => String(person.id) === String(rel.personId))
            const siblingName = treeNameLabel(sibling, { unknown: false })
            setAddPersonError(siblingName
              ? t("Ajoutez d'abord un parent à {name} pour pouvoir lui rattacher un frère ou une sœur.", { name: siblingName })
              : t("Ajoutez d'abord un parent à cette personne pour pouvoir lui rattacher un frère ou une sœur."))
            return
          }
          siblingParentLinks.push(...links)
        }
      }
      // « Paul, Marie, Jean » pour un enfant ou un frère : une personne par prénom, mêmes liens pour chacune
      const firstNames = splitFirstNames(formData.firstName, formData.relations || [])
      const batch = firstNames.length > 1 ? { batch: firstNames.length } : {}
      // Un enfant ajouté à une personne qui n'a qu'un conjoint est l'enfant du couple : il passe par les liens
      // du couple, comme un frère ou une sœur. Une adoption reste au seul parent choisi.
      const relationCount = (formData.relations || []).length
      formData = {
        ...formData,
        relations: (formData.relations || []).filter((rel) => {
          if (rel.type !== 'child' || rel.adopted) return true
          const coupleLinks = getCoupleParentLinks(rel.personId, unions)
          if (!coupleLinks.length) return true
          siblingParentLinks.push(...coupleLinks)
          return false
        }),
      }

      const addOne = async (formData) => {
        if (!tree.canEditCurrentTree) {
          if (isDemoMode) {
            const personId = makeLocalId('local-person')
            const birthYear = extractYearFromIsoDate(formData.birthDate)
            const deathYear = extractYearFromIsoDate(formData.deathDate)
            const newPerson = {
              id: personId,
              firstName: formData.firstName,
              lastName: formData.lastName || '',
              birthName: formData.birthName || null,
              nickname: formData.nickname || null,
              sex: formData.sex || null,
              birthDate: formData.birthDate || null,
              deathDate: formData.deathDate || null,
              ...datePrecisionsOf(formData),
              birthYear,
              deathYear,
              isAlive: !deathYear,
              photo: null,
              frameType: 'round',
            }

            replaceGraph({ persons: [...persons, newPerson] })

            for (const rel of formData.relations) {
              if (rel.type === 'spouse') {
                const existsUnion = unions.some((union) => (
                  (String(union.partner1Id) === String(rel.personId) && String(union.partner2Id) === String(personId))
                  || (String(union.partner1Id) === String(personId) && String(union.partner2Id) === String(rel.personId))
                ))
                if (!existsUnion) {
                  unions.push({
                    id: makeLocalId('local-union'),
                    partner1Id: rel.personId,
                    partner2Id: personId,
                    unionType: 'mariage',
                    startYear: null,
                    endYear: null,
                    displayOrder: unions.length + 1,
                  })
                }
              } else if (rel.type === 'parent') {
                filiations.push({
                  id: makeLocalId('local-filiation'),
                  childId: rel.personId,
                  parentId: personId,
                  unionId: null,
                  parentageType: rel.adopted ? 'adoption' : 'biologique',
                  displayOrder: filiations.length + 1,
                })
              } else if (rel.type === 'child') {
                filiations.push({
                  id: makeLocalId('local-filiation'),
                  childId: personId,
                  parentId: rel.personId,
                  unionId: null,
                  parentageType: rel.adopted ? 'adoption' : 'biologique',
                  displayOrder: filiations.length + 1,
                })
              }
            }

            for (const link of siblingParentLinks) {
              const alreadyLinked = filiations.some((filiation) => (
                String(filiation.childId) === String(personId)
                && (link.unionId
                  ? String(filiation.unionId) === link.unionId
                  : String(filiation.parentId) === link.parentId)
              ))
              if (alreadyLinked) continue
              filiations.push({
                id: makeLocalId('local-filiation'),
                childId: personId,
                parentId: link.unionId ? null : link.parentId,
                unionId: link.unionId,
                parentageType: 'biologique',
                displayOrder: filiations.length + 1,
              })
            }

            tree.bumpGraphRevision()
            tree.setSelectedPerson({ ...newPerson })
          }

          const draft = editMode.restoreDraft()
          const ref = `tmp:${makeLocalId('personne')}`
          const addedPersons = [
            ...(draft.addedPersons || []),
            {
              ref,
              firstName: formData.firstName,
              lastName: formData.lastName,
              birthName: formData.birthName || null,
              nickname: formData.nickname || null,
              sex: formData.sex || null,
              birthDate: formData.birthDate || null,
              deathDate: formData.deathDate || null,
              ...datePrecisionsOf(formData),
              isDeceased: Boolean(formData.isDeceased),
              birthPlace: formData.birthPlace || null,
              deathPlace: formData.deathPlace || null,
              toVerify: Boolean(formData.toVerify),
              notes: formData.notes || null,
              relations: (formData.relations || []).map((rel) => ({ type: rel.type, personId: rel.personId, adopted: Boolean(rel.adopted) })),
              siblingParentLinks,
            },
          ]
          editMode.updateDraft({ addedPersons })
          trackAppEvent('person_added', { via: addPersonViaRef.current, role: 'family', relations: relationCount, tree_id: opaqueTreeId, ...batch })
          setAddPersonPanelVisible(false)
          return { id: isDemoMode ? null : `ghost:brouillon:${ref}`, demoPerson: isDemoMode ? persons[persons.length - 1] : null }
        }

        if (!auth.userAuth.token) return

        const newPerson = await createPerson(
          tree.treeContext.treeId,
          {
            firstName: formData.firstName,
            lastName: formData.lastName,
            birthName: formData.birthName,
            nickname: formData.nickname,
            sex: formData.sex || null,
            birthDate: formData.birthDate,
            deathDate: formData.deathDate,
            ...datePrecisionsOf(formData),
            isDeceased: Boolean(formData.isDeceased),
            // Personne venue d'une source publique (panneau « Chercher quelqu'un ») : lieux, « à vérifier » et source
            ...(formData.birthPlace ? { birthPlace: formData.birthPlace } : {}),
            ...(formData.deathPlace ? { deathPlace: formData.deathPlace } : {}),
            ...(formData.toVerify ? { toVerify: true } : {}),
            ...(formData.notes ? { notes: formData.notes } : {}),
          },
          auth.userAuth.token
        )

        // Créer les liens de relation
        const linkedParentIds = new Set()
        for (const rel of formData.relations) {
          if (rel.type === 'child') {
            linkedParentIds.add(String(rel.personId))
            await createParentChildLink(
              tree.treeContext.treeId,
              { parentPersonId: rel.personId, childPersonId: newPerson.id, parentageType: rel.adopted ? 'adoption' : 'biologique', displayOrder: 1 },
              auth.userAuth.token
            )
          } else if (rel.type === 'parent') {
            await createParentChildLink(
              tree.treeContext.treeId,
              { parentPersonId: newPerson.id, childPersonId: rel.personId, parentageType: rel.adopted ? 'adoption' : 'biologique', displayOrder: 1 },
              auth.userAuth.token
            )
          } else if (rel.type === 'spouse') {
            await createUnion(
              tree.treeContext.treeId,
              { partner1PersonId: rel.personId, partner2PersonId: newPerson.id, unionType: 'mariage', displayOrder: 1 },
              auth.userAuth.token
            )
          }
        }

        for (const link of siblingParentLinks) {
          if (linkedParentIds.has(link.parentId)) continue
          linkedParentIds.add(link.parentId)
          await createParentChildLink(
            tree.treeContext.treeId,
            {
              parentPersonId: link.parentId,
              childPersonId: newPerson.id,
              viaUnionId: link.unionId,
              parentageType: 'biologique',
              displayOrder: 1,
            },
            auth.userAuth.token
          )
        }

        // Mettre à jour le draft avec la nouvelle personne
        editMode.updateDraft({
          addedPersons: [...(editMode.restoreDraft().addedPersons || []), newPerson.id],
        })

        await tree.refreshCurrentTreeGraph()
        trackAppEvent('person_added', { via: addPersonViaRef.current, role: 'manager', relations: relationCount, tree_id: opaqueTreeId, ...batch })
        return newPerson
      }

      // Formulaire court : le lien est posé, le panneau se ferme et l'arbre montre la personne à sa place
      const closeIfKin = (result) => { if (result && formData.kin) setAddPersonPanelVisible(false) }
      if (firstNames.length < 2) {
        const result = await addOne(formData)
        closeIfKin(result)
        return result
      }

      const added = []
      for (const firstName of firstNames) {
        const result = await addOne({ ...formData, firstName })
        if (!result) break
        added.push(result)
      }
      if (!added.length) return null
      closeIfKin(added[0])
      const addedIds = added.map((result) => result.demoPerson?.id ?? result.id).filter((id) => id != null)
      // Sur téléphone, une fiche ouverte couvrirait la fratrie : pas de fiche, la caméra les cadre tous
      if (window.matchMedia?.('(max-width: 768px)').matches) {
        tree.setSelectedPerson(null)
        if (addedIds.length > 1) requestAnimationFrame(() => galaxyZoomApiRef.current?.focusPersons?.(addedIds))
      } else if (added[0].demoPerson) {
        tree.setSelectedPerson({ ...added[0].demoPerson })
      }
      return added[0]
    } catch (err) {
      setAddPersonError(err.message || t("Erreur lors de l'ajout de la personne"))
    } finally {
      setAddPersonLoading(false)
    }
    return null
  }, [auth.userAuth.token, tree.canEditCurrentTree, tree.treeContext.treeId, isDemoMode, makeLocalId]) // eslint-disable-line react-hooks/exhaustive-deps

  // Ordre d'une fratrie (glisser dans l'arbre ou flèches de la fiche) : appliqué tout de suite, enregistré ensuite.
  // L'arbre a déjà glissé à la nouvelle place ; en cas d'échec il revient en arrière et on le dit.
  const [siblingOrderRevision, setSiblingOrderRevision] = useState(0)
  const handleReorderSiblings = useCallback(async (order) => {
    const previous = new Map()
    order.forEach((entry, index) => {
      for (const filiation of filiations) {
        if (!entry.linkIds.includes(String(filiation.id))) continue
        previous.set(filiation, { displayOrder: filiation.displayOrder, orderChosen: filiation.orderChosen })
        Object.assign(filiation, { displayOrder: index + 1, orderChosen: true })
      }
    })
    setSiblingOrderRevision((current) => current + 1)
    if (isDemoMode) return
    try {
      await reorderSiblings(tree.treeContext.treeId, order, tree.treeContext.accessToken || auth.userAuth.token)
      trackAppEvent('display_setting_changed', { setting: 'sibling_order', value: 'moved', siblings: sizeBucket(order.length) })
    } catch (error) {
      for (const [filiation, values] of previous) Object.assign(filiation, values)
      setSiblingOrderRevision((current) => current + 1)
      notify(t("L'ordre n'a pas pu être enregistré. Réessayez."))
      throw error
    }
  }, [isDemoMode, tree.treeContext.treeId, tree.treeContext.accessToken, auth.userAuth.token])

  const canReorderSiblings = editMode.isActive && (tree.canEditCurrentTree || isDemoMode)
  const [siblingPlace, setSiblingPlace] = useState(null)
  useEffect(() => {
    const personId = tree.selectedPerson?.id
    setSiblingPlace(personId != null && canReorderSiblings ? galaxyZoomApiRef.current?.getSiblingPlace?.(personId) ?? null : null)
  }, [tree.selectedPerson?.id, canReorderSiblings, siblingOrderRevision, tree.graphRevision])

  // Soumission des modifications
  const handleEditSubmit = useCallback(async () => {
    // Les changements de la fiche ouverte doivent être dans le brouillon avant l'envoi
    if (!(await leaveSelectedPerson())) return
    if (isDemoMode) {
      // Démo: édition locale uniquement, jamais de persistance serveur.
      editMode.saveDraft()
      editMode.deactivate()
      if (signupPrompts) notify(demoSignupMessage(t('Votre essai reste dans la démo.')), { duration: 6000 })
      return
    }

    if (userRole.isAdmin) {
      const token = auth.userAuth.token
      const treeId = tree.treeContext.treeId
      const draft = editMode.restoreDraft()

      if (token && treeId) {
        // Appliquer les modifications de personnes depuis le draft. Ce qui échoue reste dans le brouillon, avec un
        // message : avant la 1.5.1, l'échec allait à la console et le brouillon était effacé quand même.
        const failures = []
        const modifiedPersons = { ...(draft.modifiedPersons || {}) }
        for (const [personId, rawChanges] of Object.entries(modifiedPersons)) {
          const payload = {}
          if (Object.prototype.hasOwnProperty.call(rawChanges, 'firstName')) payload.firstName = rawChanges.firstName || ''
          if (Object.prototype.hasOwnProperty.call(rawChanges, 'lastName')) payload.lastName = rawChanges.lastName || ''
          if (Object.prototype.hasOwnProperty.call(rawChanges, 'birthName')) payload.birthName = (rawChanges.birthName || '').trim() || null
          if (Object.prototype.hasOwnProperty.call(rawChanges, 'nickname')) payload.nickname = (rawChanges.nickname || '').trim() || null
          if (Object.prototype.hasOwnProperty.call(rawChanges, 'sex')) payload.sex = rawChanges.sex || null
          if (Object.prototype.hasOwnProperty.call(rawChanges, 'birthYear')) payload.birthDate = yearToIsoDate(rawChanges.birthYear)
          if (Object.prototype.hasOwnProperty.call(rawChanges, 'deathYear')) payload.deathDate = yearToIsoDate(rawChanges.deathYear)
          if (Object.prototype.hasOwnProperty.call(rawChanges, 'birthDatePrecision')) payload.birthDatePrecision = rawChanges.birthDatePrecision || null
          if (Object.prototype.hasOwnProperty.call(rawChanges, 'deathDatePrecision')) payload.deathDatePrecision = rawChanges.deathDatePrecision || null
          if (Object.prototype.hasOwnProperty.call(rawChanges, 'birthDateEnd')) payload.birthDateEnd = rawChanges.birthDateEnd || null
          if (Object.prototype.hasOwnProperty.call(rawChanges, 'deathDateEnd')) payload.deathDateEnd = rawChanges.deathDateEnd || null
          if (Object.prototype.hasOwnProperty.call(rawChanges, 'birthPlace')) payload.birthPlace = (rawChanges.birthPlace || '').trim() || null
          if (Object.prototype.hasOwnProperty.call(rawChanges, 'deathPlace')) payload.deathPlace = (rawChanges.deathPlace || '').trim() || null
          if (Object.prototype.hasOwnProperty.call(rawChanges, 'profession')) payload.profession = (rawChanges.profession || '').trim() || null
          if (Object.prototype.hasOwnProperty.call(rawChanges, 'region')) payload.region = (rawChanges.region || '').trim() || null
          if (Object.prototype.hasOwnProperty.call(rawChanges, 'nationality')) payload.nationality = (rawChanges.nationality || '').trim() || null
          if (Object.prototype.hasOwnProperty.call(rawChanges, 'isAlive')) {
            if (rawChanges.isAlive === true) payload.deathDate = null
            payload.isDeceased = rawChanges.isAlive === false
          }
          if (Object.prototype.hasOwnProperty.call(rawChanges, 'toVerify')) payload.toVerify = Boolean(rawChanges.toVerify)
          if (Object.prototype.hasOwnProperty.call(rawChanges, 'note')) payload.notes = rawChanges.note || null

          if (Object.keys(payload).length > 0) {
            try {
              await updatePerson(treeId, personId, payload, token)
              delete modifiedPersons[personId]
            } catch (err) {
              failures.push(getAccountErrorMessage(err))
            }
          }
        }

        // Appliquer les annotations
        const batchPayload = buildAnnotationBatch(draft)

        const hasAnnotationChanges = !isEmptyBatch(batchPayload)

        let annotationsFailed = false
        if (hasAnnotationChanges) {
          try {
            await batchAnnotations(treeId, batchPayload, token)
          } catch (err) {
            annotationsFailed = true
            failures.push(getAccountErrorMessage(err))
          }
        }

        if (failures.length > 0) {
          editMode.updateDraft({
            modifiedPersons,
            ...(annotationsFailed ? {} : { addedAnnotations: [], modifiedAnnotations: [], deletedAnnotations: [] }),
          })
          editMode.saveDraft()
          // Sans réseau, relire l'arbre échoue aussi : la sortie ne doit pas en dépendre
          await tree.refreshCurrentTreeGraph({ relayout: false }).catch(() => {})
          // On sort quand même (#253) : rester bloqué dans la modification sans réseau ne sert à rien. Ce qui n'est pas
          // enregistré reste sur cet appareil, et le bandeau « Des modifications non enregistrées vous attendent » le
          // rend avec « Restaurer » pour réessayer
          editMode.deactivate()
          draftBannerReasonRef.current = 'save_failed'
          setShowDraftBanner(true)
          trackAppEvent('edits_save_failed', { via: 'edit_mode', failures: sizeBucket(failures.length), annotations_failed: annotationsFailed, tree_id: opaqueTreeId })
          return
        }
      }

      // Les fiches s'enregistrent au fil de l'eau : en sortant, il ne reste souvent rien
      const annotationCount = ['addedAnnotations', 'modifiedAnnotations', 'deletedAnnotations'].reduce((total, key) => total + (draft[key] || []).length, 0)
      const hadChanges = Object.keys(draft.modifiedPersons || {}).length > 0 || annotationCount > 0
      if (hadChanges) {
        await tree.refreshCurrentTreeGraph({ relayout: false })
        trackAppEvent('tree_edits_saved', { via: 'edit_mode', persons: sizeBucket(Object.keys(draft.modifiedPersons || {}).length), annotations: sizeBucket(annotationCount), tree_id: opaqueTreeId })
      }
      editMode.clearDraft()
      editMode.deactivate()
    } else {
      if (await sendProposalRef.current?.({ withAnnotations: true })) editMode.deactivate()
    }
  }, [leaveSelectedPerson, userRole.isAdmin, auth.userAuth.token, tree.treeContext.treeId, isDemoMode]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { editSubmitRef.current = handleEditSubmit }, [handleEditSubmit])

  // Quitter la page en pleine modification (#253) : le brouillon est écrit tout de suite, sans attendre les 15 s de
  // l'enregistrement automatique. Qui gère l'arbre envoie aussi ses mots et dessins : l'envoi part avec keepalive, et
  // reste gardé avec sa clé jusqu'au retour, où il est renvoyé (le serveur ne crée rien deux fois).
  const leavePageRef = useRef(null)
  useEffect(() => {
    leavePageRef.current = (sending) => {
      if (!editMode.isActive) return
      const treeId = tree.treeContext.treeId
      const token = auth.userAuth.token
      if (!sending || !savesOnLeave || !treeId || !token) {
        editMode.saveDraft()
        return
      }
      const batch = buildAnnotationBatch(editMode.restoreDraft())
      if (isEmptyBatch(batch)) return
      const pending = { key: newBatchKey(), batch }
      if (!writePendingBatch(treeId, pending)) {
        editMode.saveDraft()
        return
      }
      // L'envoi est gardé à part : le brouillon ne le porte plus, sinon « Restaurer » le recréerait
      editMode.clearDraft()
      batchAnnotations(treeId, batch, token, { key: pending.key, keepalive: true }).catch(() => {})
    }
  })
  useEffect(() => {
    // En fermant la page, pagehide part avant visibilitychange : une fois la page quittée, plus rien ne se réécrit
    let left = false
    const onHidden = () => { if (document.visibilityState === 'hidden' && !left) leavePageRef.current?.(false) }
    const onPageHide = () => { left = true; leavePageRef.current?.(true) }
    const onPageShow = () => { left = false }
    document.addEventListener('visibilitychange', onHidden)
    window.addEventListener('pagehide', onPageHide)
    window.addEventListener('pageshow', onPageShow)
    return () => {
      document.removeEventListener('visibilitychange', onHidden)
      window.removeEventListener('pagehide', onPageHide)
      window.removeEventListener('pageshow', onPageShow)
    }
  }, [])

  // Au retour : l'envoi fait en quittant la page est renvoyé avec la même clé, puis oublié. Au chargement de l'arbre,
  // et quand le navigateur rend la page depuis son cache (retour arrière), sans la recharger
  useEffect(() => {
    const treeId = tree.treeContext.treeId
    const token = auth.userAuth.token
    if (!treeId || !token || !savesOnLeave) return undefined
    const resend = () => {
      const pending = readPendingBatch(treeId)
      if (!pending) return
      batchAnnotations(treeId, pending.batch, token, { key: pending.key })
        .then(() => {
          clearPendingBatch(treeId)
          return tree.refreshCurrentTreeGraph({ relayout: false })
        })
        .catch((err) => { if (isFinalFailure(err)) clearPendingBatch(treeId) })
    }
    resend()
    const onPageShow = (event) => { if (event.persisted) resend() }
    window.addEventListener('pageshow', onPageShow)
    return () => window.removeEventListener('pageshow', onPageShow)
  }, [tree.treeContext.treeId, auth.userAuth.token, savesOnLeave]) // eslint-disable-line react-hooks/exhaustive-deps

  const sendingProposalRef = useRef(null)
  const sendProposal = useCallback(async ({ withAnnotations = false } = {}) => {
    if (sendingProposalRef.current) await sendingProposalRef.current
    const draft = JSON.parse(JSON.stringify(editMode.restoreDraft()))
    const sent = withAnnotations ? draft : Object.fromEntries(Object.entries(draft).filter(([key]) => !ANNOTATION_DRAFT_KEYS.includes(key)))
    const changes = buildContributionChangesFromDraft(sent)
    if (changes.length === 0) return true
    const run = (async () => {
      const dateStr = new Date().toLocaleDateString(dateLocale, { day: '2-digit', month: '2-digit', year: 'numeric' })
      const contributorName = (auth.userAuth.user?.name || readContributorName() || '').trim()
      const title = (contributorName
        ? t('Contribution de {name} · {date}', { name: contributorName, date: dateStr })
        : t('Contribution de la famille · {date}', { date: dateStr })).slice(0, 120)
      const result = await contrib.handleSubmitContributionSession({
        title,
        ...(contributorName ? { submittedByLabel: contributorName } : {}),
        changes,
      })
      if (!result?.ok) {
        editMode.saveDraft()
        notify(result?.error || t("Erreur lors de l'envoi des contributions"))
        return false
      }
      editMode.forgetSent(sent)
      await refreshKeepingSelection({ relayout: false }).catch(() => {})
      notifySent()
      return true
    })()
    sendingProposalRef.current = run
    try {
      return await run
    } finally {
      if (sendingProposalRef.current === run) sendingProposalRef.current = null
    }
  }, [contrib, editMode, auth.userAuth.user]) // eslint-disable-line react-hooks/exhaustive-deps
  const sendProposalRef = useRef(null)
  useEffect(() => { sendProposalRef.current = sendProposal }, [sendProposal])

  const sendsProposals = editMode.isActive && !userRole.isAdmin && !isDemoMode && tree.canSubmitContribution
  const sendsLeftover = !tree.canEditCurrentTree && tree.canSubmitContribution && !isDemoMode && Boolean(tree.treeContext.accessToken)
  useEffect(() => {
    if (sendsLeftover) sendProposalRef.current?.({ withAnnotations: true })
  }, [sendsLeftover, tree.treeContext.treeId])

  useEffect(() => {
    if (!sendsProposals) return
    const pending = (editMode.restoreDraft().annotationsData || []).filter((ann) => !annotations.some((shown) => shown.id === ann.id))
    if (!pending.length) return
    pending.forEach(addAnnotation)
    tree.bumpGraphRevision()
  }, [tree.graphRevision]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!sendsProposals || !editMode.hasDraft) return undefined
    const timer = setTimeout(() => { sendProposalRef.current?.() }, 1500)
    return () => clearTimeout(timer)
  }, [sendsProposals, editMode.hasDraft, editMode.draftRevision])

  const resolveContributionShareUrl = useCallback(async () => {
    const slugFromPath = getSlugFromPathname()
    if (slugFromPath) {
      setContribInviteState((current) => ({
        ...current,
        shareUrl: `${window.location.origin}/arbre/${encodeURIComponent(slugFromPath)}`,
      }))
      return
    }

    if (!tree.treeContext.treeId) {
      setContribInviteState((current) => ({ ...current, shareUrl: '' }))
      return
    }

    const accessToken = tree.treeContext.accessToken || auth.userAuth.token
    if (!accessToken) {
      setContribInviteState((current) => ({ ...current, shareUrl: '' }))
      return
    }

    try {
      const result = await getTree(tree.treeContext.treeId, accessToken)
      const slug = result?.tree?.slug || ''
      setContribInviteState((current) => ({
        ...current,
        shareUrl: slug ? `${window.location.origin}/arbre/${encodeURIComponent(slug)}` : '',
      }))
    } catch {
      setContribInviteState((current) => ({ ...current, shareUrl: '' }))
    }
  }, [auth.userAuth.token, tree.treeContext.accessToken, tree.treeContext.treeId])

  const openInvite = useCallback(async (from = 'button', dialog = 'invite') => {
    const treeId = tree.treeContext.treeId
    trackAppEvent('share_panel_opened', { from: typeof from === 'string' ? from : 'button', tree_id: toOpaqueTreeId(treeId) })
    await resolveContributionShareUrl()
    let share = ''
    const accessToken = auth.userAuth.token || tree.treeContext.accessToken
    if (treeId && accessToken && tree.canEditCurrentTree) {
      try {
        share = (await fetchSharePassword(treeId, accessToken))?.share || ''
      } catch {
        share = ''
      }
    }
    setContribInviteState((current) => ({
      ...current,
      visible: dialog,
      knownPasswords: { share },
      error: '',
      message: '',
    }))
  }, [resolveContributionShareUrl, tree.treeContext.treeId, tree.canEditCurrentTree, tree.treeContext.accessToken, auth.userAuth.token]) // eslint-disable-line react-hooks/exhaustive-deps

  const reviewProposal = (sessionId, reviewPayload, from = 'panel') => {
    const refused = reviewPayload.decision === 'rejected' && !reviewPayload.changeDecisions?.some((entry) => entry.decision === 'approved')
    if (!refused) {
      const changes = contrib.contribState.sessions.find((session) => session.id === sessionId)?.changes || []
      const accepted = (id) => (reviewPayload.changeDecisions
        ? reviewPayload.changeDecisions.some((entry) => entry.changeId === id && entry.decision === 'approved')
        : reviewPayload.decision === 'approved')
      const portraits = changes.filter((change) => accepted(change.id) && makesPortraitOnAccept(change, changes, persons))
      return contrib.handleReviewContributionSession(sessionId, reviewPayload, from).then(async (done) => {
        if (!done) return
        for (const change of portraits) {
          await handleMakePortrait(change.afterJson.personId, buildMediaUrl(`/trees/${encodeURIComponent(tree.treeContext.treeId)}/media/${encodeURIComponent(change.entityId)}`, import.meta.env.VITE_API_BASE_URL || '/api'))
        }
      })
    }
    if (from === 'tree') setSelectedGhost(null)
    contrib.setAside(sessionId, true)
    undoable.start({
      message: t('Refusé'),
      commit: async ({ keepalive = false } = {}) => {
        await contrib.handleReviewContributionSession(sessionId, reviewPayload, from, { keepalive })
        contrib.setAside(sessionId, false)
      },
      undo: () => contrib.setAside(sessionId, false),
    })
  }

  const reviewFromTree = (sessionId) => ({
    busy: contrib.contribState.reviewingSessionId === sessionId,
    error: contrib.contribState.errorSessionId === sessionId ? contrib.contribState.error : '',
    onAccept: () => reviewProposal(sessionId, { decision: 'approved' }, 'tree'),
    onReject: () => reviewProposal(sessionId, { decision: 'rejected' }, 'tree'),
    onOpenDetails: () => { setSelectedGhost(null); contrib.handleOpenContributionPanel() },
  })

  const handleContributionPasswordRemember = useCallback(async ({ password }) => {
    const accessToken = auth.userAuth.token || tree.treeContext.accessToken
    if (!tree.treeContext.treeId || !accessToken) {
      return { ok: false, error: t('Session invalide.') }
    }

    setContribInviteState((current) => ({ ...current, loading: true, error: '', message: '' }))
    try {
      const result = await rememberSharePassword(tree.treeContext.treeId, String(password || '').trim(), accessToken)
      setContribInviteState((current) => ({
        ...current,
        knownPasswords: { share: result?.share || '' },
        loading: false,
        error: '',
        message: t("C'est bien lui. Rien ne change pour la famille."),
      }))
      return { ok: true }
    } catch (error) {
      const message = error?.status === 422
        ? t("Ce n'est pas le mot de passe actuel de l'arbre.")
        : getAccountErrorMessage(error)
      setContribInviteState((current) => ({ ...current, loading: false, error: message, message: '' }))
      return { ok: false, error: message }
    }
  }, [auth.userAuth.token, tree.treeContext.accessToken, tree.treeContext.treeId])

  const handleContributionPasswordRotate = useCallback(async ({ password }) => {
    if (!tree.treeContext.treeId) {
      return { ok: false, error: t('Arbre introuvable.') }
    }

    const accessToken = tree.treeContext.accessToken || auth.userAuth.token
    if (!accessToken) {
      return { ok: false, error: t('Session invalide.') }
    }

    const nextPassword = String(password || '').trim()
    if (nextPassword.length < 8) {
      return { ok: false, error: t('Minimum 8 caractères.') }
    }

    if (nextPassword === contribInviteState.knownPasswords.share) {
      setContribInviteState((current) => ({
        ...current,
        loading: false,
        error: '',
        message: t("C'est déjà le mot de passe actuel."),
      }))
      return { ok: true }
    }

    const payload = { password: nextPassword }

    setContribInviteState((current) => ({
      ...current,
      loading: true,
      error: '',
      message: '',
    }))

    try {
      await rotateTreePasswords(tree.treeContext.treeId, payload, accessToken)
      const storedPasswords = { share: nextPassword }

      setContribInviteState((current) => ({
        ...current,
        knownPasswords: storedPasswords,
        loading: false,
        error: '',
        message: t('Mot de passe changé. Envoyez le nouveau à la famille.'),
      }))
      return { ok: true }
    } catch (error) {
      const message = getAccountErrorMessage(error)
      setContribInviteState((current) => ({
        ...current,
        loading: false,
        error: message,
        message: '',
      }))
      return { ok: false, error: message }
    }
  }, [auth.userAuth.token, contribInviteState.knownPasswords.share, tree.treeContext.accessToken, tree.treeContext.treeId])

  // Sauvegarde modification personne (mode édition)
  // Admin → appel API direct et immédiat.
  // Contributeur/membre → mise dans le draft local, soumis ensuite pour approbation.
  const handlePersonSave = useCallback(async (personId, changes) => {
    if (!tree.canEditCurrentTree) {
      // Mode contribution : accumuler dans le draft local
      const draft = editMode.restoreDraft()
      const modifiedPersons = draft.modifiedPersons || {}
      modifiedPersons[personId] = { ...modifiedPersons[personId], ...changes }
      editMode.updateDraft({ modifiedPersons })
      if (!isDemoMode) {
        if (!(await sendProposalRef.current?.({ withAnnotations: true }))) throw new Error('proposal not sent')
        editMode.deactivate()
      }

      const localPerson = persons.find((candidate) => String(candidate.id) === String(personId))
      if (localPerson) {
        if (Object.prototype.hasOwnProperty.call(changes, 'firstName')) localPerson.firstName = changes.firstName || ''
        if (Object.prototype.hasOwnProperty.call(changes, 'lastName')) localPerson.lastName = changes.lastName || ''
        if (Object.prototype.hasOwnProperty.call(changes, 'birthName')) localPerson.birthName = changes.birthName || null
        if (Object.prototype.hasOwnProperty.call(changes, 'nickname')) localPerson.nickname = changes.nickname || null
        if (Object.prototype.hasOwnProperty.call(changes, 'sex')) localPerson.sex = changes.sex || null
        if (Object.prototype.hasOwnProperty.call(changes, 'birthYear')) {
          const iso = yearToIsoDate(changes.birthYear)
          localPerson.birthDate = iso
          localPerson.birthYear = iso ? Number(iso.slice(0, 4)) : null
        }
        if (Object.prototype.hasOwnProperty.call(changes, 'deathYear')) {
          const iso = yearToIsoDate(changes.deathYear)
          localPerson.deathDate = iso
          localPerson.deathYear = iso ? Number(iso.slice(0, 4)) : null
        }
        if (Object.prototype.hasOwnProperty.call(changes, 'birthDatePrecision')) localPerson.birthDatePrecision = changes.birthDatePrecision || null
        if (Object.prototype.hasOwnProperty.call(changes, 'deathDatePrecision')) localPerson.deathDatePrecision = changes.deathDatePrecision || null
        if (Object.prototype.hasOwnProperty.call(changes, 'birthDateEnd')) localPerson.birthDateEnd = changes.birthDateEnd || null
        if (Object.prototype.hasOwnProperty.call(changes, 'deathDateEnd')) localPerson.deathDateEnd = changes.deathDateEnd || null
        if (Object.prototype.hasOwnProperty.call(changes, 'birthPlace')) localPerson.birthPlace = changes.birthPlace || null
        if (Object.prototype.hasOwnProperty.call(changes, 'deathPlace')) localPerson.deathPlace = changes.deathPlace || null
        if (Object.prototype.hasOwnProperty.call(changes, 'profession')) localPerson.profession = changes.profession || null
        if (Object.prototype.hasOwnProperty.call(changes, 'region')) localPerson.region = changes.region || null
        if (Object.prototype.hasOwnProperty.call(changes, 'nationality')) localPerson.nationality = changes.nationality || null
        if (Object.prototype.hasOwnProperty.call(changes, 'note')) localPerson.note = changes.note || null
        if (Object.prototype.hasOwnProperty.call(changes, 'isAlive')) {
          if (changes.isAlive === true) {
            localPerson.deathYear = null
            localPerson.deathDate = null
          }
          localPerson.isAlive = changes.isAlive === true
          localPerson.isDeceased = changes.isAlive === false && !localPerson.deathYear
        }
        if (Object.prototype.hasOwnProperty.call(changes, 'toVerify')) localPerson.toVerify = Boolean(changes.toVerify)
        tree.setSelectedPerson({ ...localPerson })
      }
      return
    }

    // Admin : appliquer directement via l'API
    const accessToken = tree.treeContext.accessToken || auth.userAuth.token
    if (!accessToken || !tree.treeContext.treeId) return

    const payload = {}
    if (Object.prototype.hasOwnProperty.call(changes, 'firstName')) payload.firstName = changes.firstName || ''
    if (Object.prototype.hasOwnProperty.call(changes, 'lastName')) payload.lastName = changes.lastName || ''
    if (Object.prototype.hasOwnProperty.call(changes, 'birthName')) payload.birthName = (changes.birthName || '').trim() || null
    if (Object.prototype.hasOwnProperty.call(changes, 'nickname')) payload.nickname = (changes.nickname || '').trim() || null
    if (Object.prototype.hasOwnProperty.call(changes, 'sex')) payload.sex = changes.sex || null
    if (Object.prototype.hasOwnProperty.call(changes, 'birthYear')) payload.birthDate = yearToIsoDate(changes.birthYear)
    if (Object.prototype.hasOwnProperty.call(changes, 'deathYear')) payload.deathDate = yearToIsoDate(changes.deathYear)
    if (Object.prototype.hasOwnProperty.call(changes, 'birthDatePrecision')) payload.birthDatePrecision = changes.birthDatePrecision || null
    if (Object.prototype.hasOwnProperty.call(changes, 'deathDatePrecision')) payload.deathDatePrecision = changes.deathDatePrecision || null
    if (Object.prototype.hasOwnProperty.call(changes, 'birthDateEnd')) payload.birthDateEnd = changes.birthDateEnd || null
    if (Object.prototype.hasOwnProperty.call(changes, 'deathDateEnd')) payload.deathDateEnd = changes.deathDateEnd || null
    if (Object.prototype.hasOwnProperty.call(changes, 'birthPlace')) payload.birthPlace = (changes.birthPlace || '').trim() || null
    if (Object.prototype.hasOwnProperty.call(changes, 'deathPlace')) payload.deathPlace = (changes.deathPlace || '').trim() || null
    if (Object.prototype.hasOwnProperty.call(changes, 'profession')) payload.profession = (changes.profession || '').trim() || null
    if (Object.prototype.hasOwnProperty.call(changes, 'region')) payload.region = (changes.region || '').trim() || null
    if (Object.prototype.hasOwnProperty.call(changes, 'nationality')) payload.nationality = (changes.nationality || '').trim() || null
    if (Object.prototype.hasOwnProperty.call(changes, 'isAlive')) {
      if (changes.isAlive === true) payload.deathDate = null
      payload.isDeceased = changes.isAlive === false
    }
    if (Object.prototype.hasOwnProperty.call(changes, 'toVerify')) payload.toVerify = Boolean(changes.toVerify)
    if (Object.prototype.hasOwnProperty.call(changes, 'note')) payload.notes = changes.note || null

    if (Object.keys(payload).length > 0) {
      try {
        await updatePerson(tree.treeContext.treeId, personId, payload, accessToken)
      } catch (error) {
        trackAppEvent('edits_save_failed', { via: 'card', error: toErrorCode(error), tree_id: toOpaqueTreeId(tree.treeContext.treeId) })
        throw error
      }
      trackAppEvent('tree_edits_saved', { via: 'card', fields: sizeBucket(Object.keys(payload).length), tree_id: toOpaqueTreeId(tree.treeContext.treeId) })
      if (Object.prototype.hasOwnProperty.call(changes, 'isAlive')) trackAppEvent('display_setting_changed', { setting: 'life_status', value: changes.isAlive === false ? 'deceased' : 'alive' })
    }

    await refreshTreeAndKeepSelection(personId, { relayout: false, avatarCacheBust: Date.now() })
  }, [auth.userAuth.token, tree.canEditCurrentTree, tree.treeContext.accessToken, tree.treeContext.treeId, refreshTreeAndKeepSelection]) // eslint-disable-line react-hooks/exhaustive-deps

  const handlePersonAvatarUpload = useCallback(async (personId, file) => {
    const accessToken = tree.treeContext.accessToken || auth.userAuth.token
    if (!accessToken || !tree.treeContext.treeId) return

    setAvatarActionState({ loading: true, error: '' })
    const prepared = await prepareImageForUpload(file)
    const validationError = validateMediaFile(prepared, 'photo')
    if (validationError) {
      setAvatarActionState({ loading: false, error: validationError })
      return
    }

    try {
      const dataBase64 = await fileToBase64(prepared)
      await uploadPersonAvatar(
        tree.treeContext.treeId,
        personId,
        {
          fileName: prepared.name || 'avatar.jpg',
          mimeType: getUploadMimeType(prepared, 'photo'),
          sizeBytes: prepared.size,
          dataBase64,
        },
        accessToken,
      )
      trackAppEvent('portrait_added', { via: 'card' })
      await refreshTreeAndKeepSelection(personId, { relayout: true })
      setAvatarActionState({ loading: false, error: '' })
      // Aperçu de la photo envoyée, pour la fenêtre de recadrage qui s'ouvre tout de suite
      return { previewUrl: URL.createObjectURL(prepared) }
    } catch (error) {
      setAvatarActionState({ loading: false, error: getAccountErrorMessage(error) })
      return null
    }
  }, [auth.userAuth.token, tree.treeContext.accessToken, tree.treeContext.treeId, refreshTreeAndKeepSelection])

  const handleMakePortrait = useCallback(async (personId, url) => {
    const response = await fetch(url)
    if (!response.ok) return false
    const blob = await response.blob()
    return Boolean(await handlePersonAvatarUpload(personId, new File([blob], 'portrait.jpg', { type: blob.type || 'image/jpeg' })))
  }, [handlePersonAvatarUpload])

  // Recadrage du portrait enregistré : true si c'est fait, la fenêtre se ferme alors
  const handlePersonAvatarCrop = useCallback(async (personId, crop) => {
    const accessToken = tree.treeContext.accessToken || auth.userAuth.token
    if (!accessToken || !tree.treeContext.treeId) return false

    setAvatarActionState({ loading: true, error: '' })
    try {
      await saveAvatarCrop(tree.treeContext.treeId, personId, crop, accessToken)
      await refreshTreeAndKeepSelection(personId, { relayout: false, avatarCacheBust: Date.now() })
      setAvatarActionState({ loading: false, error: '' })
      return true
    } catch (error) {
      setAvatarActionState({
        loading: false,
        error: error?.payload?.error === 'avatar_from_immich'
          ? t('Les photos venues d’Immich ne se recadrent pas pour l’instant.')
          : getAccountErrorMessage(error),
      })
      return false
    }
  }, [auth.userAuth.token, tree.treeContext.accessToken, tree.treeContext.treeId, refreshTreeAndKeepSelection])

  // Visage venu d'Immich : recharger l'arbre pour montrer le nouveau portrait (ou le portrait restant)
  const handleImmichChange = useCallback(async (personId) => {
    await refreshTreeAndKeepSelection(personId, { relayout: false, avatarCacheBust: Date.now() })
  }, [refreshTreeAndKeepSelection])

  const handlePersonAvatarDelete = useCallback(async (personId, avatarFromImmich = false) => {
    const accessToken = tree.treeContext.accessToken || auth.userAuth.token
    if (!accessToken || !tree.treeContext.treeId) return

    setAvatarActionState({ loading: true, error: '' })

    try {
      // Portrait venu d'Immich : le désassignement retire le portrait et l'association d'un
      // coup ; la suppression seule laisserait une association pendante en base.
      if (avatarFromImmich) {
        await unassignImmichPerson(tree.treeContext.treeId, personId, accessToken)
        await refreshTreeAndKeepSelection(personId, { relayout: false, avatarCacheBust: Date.now() })
      } else {
        await deletePersonAvatar(tree.treeContext.treeId, personId, accessToken)
        await refreshTreeAndKeepSelection(personId, { relayout: true })
      }
      setAvatarActionState({ loading: false, error: '' })
    } catch (error) {
      setAvatarActionState({
        loading: false,
        error: avatarFromImmich ? getImmichErrorMessage(error, t) : getAccountErrorMessage(error),
      })
    }
  }, [auth.userAuth.token, tree.treeContext.accessToken, tree.treeContext.treeId, refreshTreeAndKeepSelection])

  // Suppressions annulables (personne, souvenir, moment) : l'écran change tout de suite, « Annuler » reste
  // possible quelques secondes, et la requête ne part qu'ensuite (voir hooks/useUndoable.js)
  const undoable = useUndoable()
  // Un rechargement de l'arbre vide la sélection : la requête part après le délai, quand une autre fiche
  // peut être ouverte, et c'est celle-là qu'on garde
  const selectedPersonIdRef = useRef(null)
  useEffect(() => { selectedPersonIdRef.current = tree.selectedPerson?.id ?? null }, [tree.selectedPerson])
  const refreshKeepingSelection = useCallback(
    (options) => refreshTreeAndKeepSelection(selectedPersonIdRef.current, options),
    [refreshTreeAndKeepSelection],
  )

  // Un rechargement de l'arbre pendant le délai ramènerait ce qui vient d'être supprimé : on le retire à nouveau
  useEffect(() => {
    if (undoable.reapply()) tree.bumpGraphRevision()
  }, [tree.graphRevision]) // eslint-disable-line react-hooks/exhaustive-deps

  const handlePersonDelete = useCallback(async (personId) => {
    if (!tree.treeContext.treeId && !isDemoMode) return

    const ownTree = !isDemoMode && tree.canEditCurrentTree
    if (isDemoMode || ownTree) {
      const accessToken = ownTree ? (tree.treeContext.accessToken || auth.userAuth.token) : null
      if (ownTree && !accessToken) return

      const target = persons.find((candidate) => String(candidate.id) === String(personId))
      const name = target ? shortNameLabel(target) : ''
      // Accordé quand le sexe est connu, « supprimé·e » seulement quand il ne l'est pas
      const sex = target?.sex
      const snapshot = removePersonFromGraph(personId)
      tree.setSelectedPerson(null)
      tree.bumpGraphRevision()
      if (!snapshot) return

      const treeId = ownTree ? tree.treeContext.treeId : null
      undoable.start({
        message: !name
          ? t("La personne est supprimée de l'arbre.")
          : sex === 'female'
            ? t("{name} est supprimée de l'arbre.", { name })
            : sex === 'male'
              ? t("{name} est supprimé de l'arbre.", { name })
              : t("{name} est supprimé·e de l'arbre.", { name }),
        reapply: () => Boolean(removePersonFromGraph(personId)),
        commit: async ({ keepalive = false } = {}) => {
          if (!treeId) return
          try {
            await deletePerson(treeId, personId, accessToken, { keepalive })
            if (!keepalive) await refreshKeepingSelection({ relayout: true })
          } catch {
            if (keepalive) return
            await refreshKeepingSelection({ relayout: true })
            notify(sex === 'female'
              ? t("{name} n'a pas pu être supprimée. Réessayez.", { name })
              : sex === 'male'
                ? t("{name} n'a pas pu être supprimé. Réessayez.", { name })
                : t("{name} n'a pas pu être supprimé·e. Réessayez.", { name }))
          }
        },
        undo: async () => {
          if (treeId) {
            await refreshTreeAndKeepSelection(personId, { relayout: true })
            return
          }
          replaceGraph(snapshot)
          tree.bumpGraphRevision()
          tree.setSelectedPerson(persons.find((candidate) => String(candidate.id) === String(personId)) || null)
        },
      })
      return
    }

    // Mettre a jour le draft
    const draft = editMode.restoreDraft()
    const deletedPersons = [...(draft.deletedPersons || []), personId]
    editMode.updateDraft({ deletedPersons })

    tree.setSelectedPerson(null)
  }, [auth.userAuth.token, undoable.start, tree.canEditCurrentTree, tree.treeContext.accessToken, tree.treeContext.treeId, isDemoMode]) // eslint-disable-line react-hooks/exhaustive-deps

  const handleMediaDelete = useCallback((mediaId) => {
    const personId = tree.selectedPerson?.id
    const { treeId, accessToken } = tree.treeContext
    if (!tree.canEditCurrentTree || !personId || !treeId || !accessToken) return
    const removeMedia = () => {
      if (!medias.some((candidate) => String(candidate.id) === String(mediaId))) return false
      replaceGraph({ medias: medias.filter((candidate) => String(candidate.id) !== String(mediaId)) })
      return true
    }
    // Une photo où d'autres sont identifiés disparaît aussi de leur fiche : le message le dit
    const removed = medias.find((candidate) => String(candidate.id) === String(mediaId))
    const alsoOn = (removed?.people || [])
      .filter((tag) => String(tag.personId) !== String(removed.personId))
      .map((tag) => persons.find((candidate) => String(candidate.id) === String(tag.personId)))
      .filter(Boolean)
      .map((person) => shortNameLabel(person))
    if (!removeMedia()) return
    tree.bumpGraphRevision()
    undoable.start({
      message: alsoOn.length
        ? t('La photo est supprimée. Elle était aussi sur la fiche de {names}.', { names: joinFirstNames(alsoOn, t('et')) })
        : t('Le souvenir est supprimé.'),
      reapply: removeMedia,
      commit: async ({ keepalive = false } = {}) => {
        try {
          await deletePersonMedia(treeId, personId, mediaId, accessToken, { keepalive })
          if (!keepalive) await refreshKeepingSelection({ relayout: false })
        } catch {
          if (keepalive) return
          await refreshKeepingSelection({ relayout: false })
          notify(t('La suppression n’a pas abouti. Réessayez dans un instant.'))
        }
      },
      undo: () => refreshKeepingSelection({ relayout: false }),
    })
  }, [tree.selectedPerson, tree.canEditCurrentTree, tree.treeContext, undoable.start, refreshKeepingSelection]) // eslint-disable-line react-hooks/exhaustive-deps

  // Ajout d'une relation (mode édition)
  const handleAddRelation = useCallback(async (sourcePersonId, targetPersonId, relationType) => {
    if (isDemoMode) {
      let relationAdded = false

      if (relationType === 'spouse') {
        const existsUnion = unions.some((candidate) => (
          (String(candidate.partner1Id) === String(sourcePersonId) && String(candidate.partner2Id) === String(targetPersonId))
          || (String(candidate.partner1Id) === String(targetPersonId) && String(candidate.partner2Id) === String(sourcePersonId))
        ))

        if (!existsUnion) {
          unions.push({
            id: makeLocalId('local-union'),
            partner1Id: sourcePersonId,
            partner2Id: targetPersonId,
            unionType: 'mariage',
            startYear: null,
            endYear: null,
            displayOrder: unions.length + 1,
          })
          relationAdded = true
        }
      } else {
        const childId = relationType === 'parent' ? sourcePersonId : targetPersonId
        const parentId = relationType === 'parent' ? targetPersonId : sourcePersonId
        const existsLink = filiations.some((candidate) => (
          String(candidate.childId) === String(childId)
          && String(candidate.parentId) === String(parentId)
        ))

        if (!existsLink) {
          filiations.push({
            id: makeLocalId('local-filiation'),
            childId,
            parentId,
            unionId: null,
            parentageType: 'biologique',
            displayOrder: filiations.length + 1,
          })
          relationAdded = true
        }
      }

      if (!relationAdded) {
        setRelationFeedback({ loading: false, error: t('Lien déjà présent') })
        return
      }

      const draft = editMode.restoreDraft()
      const addedRelations = [...(draft.addedRelations || []), { sourcePersonId, targetPersonId, relationType }]
      editMode.updateDraft({ addedRelations })
      tree.bumpGraphRevision()
      setRelationFeedback({ loading: false, error: '' })
      notify(signupPrompts ? demoSignupMessage(t('Lien ajouté à la démo.')) : t('Lien familial ajouté (démo locale)'), { duration: 6000 })
      return
    }

    if (!tree.canEditCurrentTree) {
      const draft = editMode.restoreDraft()
      const addedRelations = [...(draft.addedRelations || []), { sourcePersonId, targetPersonId, relationType }]
      editMode.updateDraft({ addedRelations })
      setRelationFeedback({ loading: false, error: '' })
      return
    }

    const accessToken = tree.treeContext.accessToken || auth.userAuth.token
    if (!accessToken || !tree.treeContext.treeId) return

    setRelationFeedback({ loading: true, error: '' })

    try {
      if (relationType === 'parent') {
        // sourcePersonId est l'enfant, targetPersonId est le parent
        await createParentChildLink(
          tree.treeContext.treeId,
          { parentPersonId: targetPersonId, childPersonId: sourcePersonId, parentageType: 'biologique', displayOrder: 1 },
          accessToken
        )
      } else if (relationType === 'child') {
        // sourcePersonId est le parent, targetPersonId est l'enfant
        await createParentChildLink(
          tree.treeContext.treeId,
          { parentPersonId: sourcePersonId, childPersonId: targetPersonId, parentageType: 'biologique', displayOrder: 1 },
          accessToken
        )
      } else if (relationType === 'spouse') {
        await createUnion(
          tree.treeContext.treeId,
          { partner1PersonId: sourcePersonId, partner2PersonId: targetPersonId, unionType: 'mariage', displayOrder: 1 },
          accessToken
        )
      }

      // Mettre à jour le draft
      const draft = editMode.restoreDraft()
      const addedRelations = [...(draft.addedRelations || []), { sourcePersonId, targetPersonId, relationType }]
      editMode.updateDraft({ addedRelations })

      await refreshTreeAndKeepSelection(sourcePersonId, { relayout: true })
      setRelationFeedback({ loading: false, error: '' })
      notify(t('Lien familial ajouté'))
    } catch (err) {
      setRelationFeedback({ loading: false, error: getAccountErrorMessage(err) })
      console.error('Failed to add relation:', err)
    }
  }, [auth.userAuth.token, tree.canEditCurrentTree, tree.treeContext.accessToken, tree.treeContext.treeId, refreshTreeAndKeepSelection, isDemoMode, makeLocalId]) // eslint-disable-line react-hooks/exhaustive-deps

  // Choix en attente d'un contributeur (brouillon), affiché sur la fiche avant l'envoi
  const [pendingParentage, setPendingParentage] = useState({})
  useEffect(() => { if (!editMode.isActive) setPendingParentage({}) }, [editMode.isActive]) // eslint-disable-line react-hooks/exhaustive-deps

  // Lien avec ses parents : naissance ou adoption, pour tous les liens parent de la personne
  const handleSetParentage = useCallback(async (childPersonId, parentageType) => {
    const childLinks = filiations.filter((candidate) => String(candidate.childId) === String(childPersonId))
    if (childLinks.length === 0) return

    if (isDemoMode) {
      for (const link of childLinks) link.parentageType = parentageType
      tree.bumpGraphRevision()
      setRelationFeedback({ loading: false, error: '' })
      notify(signupPrompts ? demoSignupMessage(t('Lien modifié dans la démo.')) : t('Lien modifié (démo locale)'), { duration: 6000 })
      return
    }

    if (!tree.canEditCurrentTree) {
      const draft = editMode.restoreDraft()
      const parentageChanges = { ...(draft.parentageChanges || {}), [String(childPersonId)]: parentageType }
      editMode.updateDraft({ parentageChanges })
      setPendingParentage((prev) => ({ ...prev, [String(childPersonId)]: parentageType }))
      setRelationFeedback({ loading: false, error: '' })
      return
    }

    const accessToken = tree.treeContext.accessToken || auth.userAuth.token
    if (!accessToken || !tree.treeContext.treeId) return

    setRelationFeedback({ loading: true, error: '' })
    try {
      for (const link of childLinks) {
        if (String(link.id).startsWith('local-') || (link.parentageType || 'biologique') === parentageType) continue
        await updateParentChildLink(tree.treeContext.treeId, link.id, { parentageType }, accessToken)
      }
      await refreshTreeAndKeepSelection(childPersonId, { relayout: true })
      setRelationFeedback({ loading: false, error: '' })
      notify(t('Lien modifié'))
    } catch (err) {
      setRelationFeedback({ loading: false, error: getAccountErrorMessage(err) })
      console.error('Failed to update parentage:', err)
    }
  }, [auth.userAuth.token, tree.canEditCurrentTree, tree.treeContext.accessToken, tree.treeContext.treeId, refreshTreeAndKeepSelection, isDemoMode]) // eslint-disable-line react-hooks/exhaustive-deps

  // Suppression d'une relation (mode édition)
  const handleRemoveRelation = useCallback(async (sourcePersonId, targetPersonId, relationType) => {
    if (isDemoMode) {
      let relationRemoved = false

      if (relationType === 'spouse') {
        for (let idx = unions.length - 1; idx >= 0; idx -= 1) {
          const union = unions[idx]
          if (
            (String(union.partner1Id) === String(sourcePersonId) && String(union.partner2Id) === String(targetPersonId))
            || (String(union.partner1Id) === String(targetPersonId) && String(union.partner2Id) === String(sourcePersonId))
          ) {
            const removedUnionId = union.id
            unions.splice(idx, 1)
            for (let fIdx = filiations.length - 1; fIdx >= 0; fIdx -= 1) {
              if (filiations[fIdx].unionId && String(filiations[fIdx].unionId) === String(removedUnionId)) {
                filiations.splice(fIdx, 1)
              }
            }
            relationRemoved = true
            break
          }
        }
      } else {
        const childId = relationType === 'parent' ? sourcePersonId : targetPersonId
        const parentId = relationType === 'parent' ? targetPersonId : sourcePersonId
        for (let idx = filiations.length - 1; idx >= 0; idx -= 1) {
          const filiation = filiations[idx]
          if (
            String(filiation.childId) === String(childId)
            && String(filiation.parentId) === String(parentId)
          ) {
            filiations.splice(idx, 1)
            relationRemoved = true
          }
        }
      }

      if (!relationRemoved) {
        setRelationFeedback({ loading: false, error: t('Relation introuvable pour suppression') })
        return
      }

      const draft = editMode.restoreDraft()
      const removedRelations = [...(draft.removedRelations || []), { sourcePersonId, targetPersonId, relationType }]
      editMode.updateDraft({ removedRelations })
      tree.bumpGraphRevision()
      setRelationFeedback({ loading: false, error: '' })
      notify(signupPrompts ? demoSignupMessage(t('Lien retiré de la démo.')) : t('Lien familial supprimé (démo locale)'), { duration: 6000 })
      return
    }

    if (!tree.canEditCurrentTree) {
      const draft = editMode.restoreDraft()
      const removedRelations = [...(draft.removedRelations || []), { sourcePersonId, targetPersonId, relationType }]
      editMode.updateDraft({ removedRelations })
      setRelationFeedback({ loading: false, error: '' })
      return
    }

    const accessToken = tree.treeContext.accessToken || auth.userAuth.token
    if (!accessToken || !tree.treeContext.treeId) return

    setRelationFeedback({ loading: true, error: '' })

    try {
      let relationRemoved = false

      if (relationType === 'spouse') {
        const union = unions.find((candidate) => (
          (String(candidate.partner1Id) === String(sourcePersonId) && String(candidate.partner2Id) === String(targetPersonId)) ||
          (String(candidate.partner1Id) === String(targetPersonId) && String(candidate.partner2Id) === String(sourcePersonId))
        ))

        if (union) {
          await deleteUnion(tree.treeContext.treeId, union.id, accessToken)
          relationRemoved = true
        }
      } else {
        const childId = relationType === 'parent' ? sourcePersonId : targetPersonId
        const parentId = relationType === 'parent' ? targetPersonId : sourcePersonId

        let link = filiations.find((candidate) => (
          String(candidate.childId) === String(childId) &&
          String(candidate.parentId) === String(parentId)
        ))

        if (!link) {
          const relatedUnionIds = new Set(
            unions
              .filter((candidate) => (
                String(candidate.partner1Id) === String(parentId) ||
                String(candidate.partner2Id) === String(parentId)
              ))
              .map((candidate) => candidate.id),
          )

          link = filiations.find((candidate) => (
            String(candidate.childId) === String(childId) &&
            candidate.unionId &&
            relatedUnionIds.has(candidate.unionId)
          ))
        }

        if (link) {
          await deleteParentChildLink(tree.treeContext.treeId, link.id, accessToken)
          relationRemoved = true
        }
      }

      if (!relationRemoved) {
        setRelationFeedback({ loading: false, error: t('Relation introuvable pour suppression') })
        return
      }

      const draft = editMode.restoreDraft()
      const removedRelations = [...(draft.removedRelations || []), { sourcePersonId, targetPersonId, relationType }]
      editMode.updateDraft({ removedRelations })

      await refreshTreeAndKeepSelection(sourcePersonId, { relayout: true })
      setRelationFeedback({ loading: false, error: '' })
      notify(t('Lien familial supprimé'))
    } catch (err) {
      setRelationFeedback({ loading: false, error: getAccountErrorMessage(err) })
      console.error('Failed to remove relation:', err)
    }
  }, [auth.userAuth.token, tree.canEditCurrentTree, tree.treeContext.accessToken, tree.treeContext.treeId, refreshTreeAndKeepSelection, isDemoMode]) // eslint-disable-line react-hooks/exhaustive-deps

  // Raccourcis clavier : Ctrl+E (toggle), Ctrl+S (save), ESC (quit)
  useEffect(() => {
    function handleKeyDown(e) {
      // Ignorer si focus dans un input/textarea
      const tag = document.activeElement?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return

      if (e.ctrlKey && e.key === 'e') {
        e.preventDefault()
        handleEditToggle()
      } else if (e.ctrlKey && e.key === 's') {
        if (editMode.isActive) {
          e.preventDefault()
          editMode.saveDraft()
        }
      } else if (e.key === 'Escape') {
        if (annot.selectedAnnotationId) {
          annot.selectAnnotation(null)
        } else if (editMode.isActive) {
          handleEditToggle()
        }
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (editMode.isActive && annot.selectedAnnotationId) {
          e.preventDefault()
          annot.deleteSelectedAnnotation()
        }
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }) // re-bind chaque render pour capter isActive/hasDraft à jour

  useEffect(() => {
    if (!tree.canEditCurrentTree) {
      setAdminPanelVisible(false)
    }
    if (!canEditInCurrentMode) {
      editMode.deactivate()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tree.canEditCurrentTree, canEditInCurrentMode])

  const openAccountTree = useCallback(async (entry, token, options = {}) => {
    const accessMode = entry?.accessMode || 'member'
    const role = entry?.role || (accessMode === 'share' ? 'contributor' : 'member')
    if (accessMode === 'share' && !shareEntryRef.current) shareEntryRef.current = 'account'

    await tree.openTreeGraph(entry.id, token, {
      treeName: entry?.name || '',
      treeDescription: entry?.description || '',
      treeOwnerName: entry?.ownerName || '',
      treeOwnerEmail: entry?.ownerEmail || '',
      role,
      accessMode,
      promptWizard: Boolean(options.promptWizard),
    })

    auth.persistLastOpenedTree({
      treeId: entry.id,
      accessMode,
    })
  }, [auth.persistLastOpenedTree, tree.openTreeGraph])

  // Bootstrap
  useEffect(() => {
    let active = true

    const bootstrap = async () => {
      const query = new URLSearchParams(window.location.search)

      // Explicit demo modes (landing iframe / forced demo)
      if (query.has('embed') || query.has('demo')) {
        tree.handleUseDemo()
        // Sans attendre : la démo s'ouvre tout de suite, les options (inscription, invitations) arrivent ensuite
        fetchAuthOptions().then((options) => { if (active && options) setAuthOptions(options) }).catch(() => {})
        return
      }

      // Lue en parallèle, attendue avant le premier écran sans session pour ne pas montrer un bouton qui disparaît
      let registrationAllowed = true
      let provisionalAllowed = false
      let providerName = ''
      const authOptionsReady = fetchAuthOptions()
        .then((options) => {
          registrationAllowed = options?.registration !== false && options?.passwordLogin !== false
          provisionalAllowed = options?.provisional === true
          providerName = options?.oidc?.name || ''
          if (active && options) setAuthOptions(options)
        })
        .catch(() => {})

      if (RECOVERY) {
        await authOptionsReady
        if (!active) return
        tree.setBootState('account')
        return
      }

      // Retour du fournisseur OIDC (lu une fois au chargement, voir OIDC_RETURN). Le jeton de passage ne sert qu'une
      // fois : un second passage du démarrage (React en développement) attend le même échange.
      if (OIDC_RETURN) {
        if (!OIDC_RETURN.code && !oidcSignIn) trackAppEvent(OIDC_KEEP_REASON ? 'keep_failed' : 'sign_in_failed', { method: 'oidc', stage: 'provider', ...(OIDC_KEEP_REASON ? { reason: OIDC_KEEP_REASON } : {}), error: toErrorCode({ code: OIDC_RETURN.error || 'oidc_failed' }) })
        oidcSignIn ??= OIDC_RETURN.code ? auth.handleOidcExchange(OIDC_RETURN.code, OIDC_KEEP_REASON ? { keepReason: OIDC_KEEP_REASON } : { from: getSlugFromPathname() ? 'shared_tree' : 'account' }) : Promise.resolve(false)
        const signedIn = await oidcSignIn
        if (!active) return
        if (!signedIn) await authOptionsReady
        if (!active) return
        if (!signedIn && auth.restoreUserProfile?.()?.provisional === true && auth.restoreUserToken()) {
          auth.clearAccountErrors()
          pendingKeepRef.current = {
            reason: OIDC_KEEP_REASON || 'menu',
            error: getAccountErrorMessage({ payload: { error: OIDC_RETURN.error || 'oidc_failed' } }, providerName),
          }
        } else if (!signedIn) {
          if (OIDC_RETURN.error) auth.setProviderError(getAccountErrorMessage({ payload: { error: OIDC_RETURN.error } }, providerName))
          setAccountEntryMode('login')
          tree.setBootState('account')
          return
        }
      }

      if (!OIDC_RETURN) {
        const resumed = await auth.resumeProvisional()
        if (!active) return
        const lastVisit = resumed?.lastVisitAt ? new Date(resumed.lastVisitAt).getTime() : NaN
        if (Date.now() - lastVisit > KEEP_RETURN_AFTER_MS) {
          pendingKeepRef.current = { reason: 'return', lastVisitAt: resumed.lastVisitAt }
          setProvisionalLateVisit(resumed.lastVisitAt)
        }
      }

      const slug = getSlugFromPathname()
      let resolvedTreeId = TREE_ID_FROM_ENV
      let resolvedTreeName = ''
      let resolvedTreeDescription = ''
      const resolvedTreeOwnerName = ''
      const resolvedTreeOwnerEmail = ''

      // Lien porteur de la clé : ouvre l'arbre sans passer par la porte. null = pas de clé, true = ouvert,
      // false = clé refusée (mot de passe changé), 'error' = panne ou trop de tentatives (la porte garde ce message)
      const openWithShareKey = async (treeId, userToken) => {
        if (!SHARE_KEY && !ASK_TOKEN) return null
        const options = { userToken, treeName: resolvedTreeName, treeDescription: resolvedTreeDescription }
        const access = ASK_TOKEN ? await unlockWithAsk(treeId, options) : await unlockWithKey(treeId, SHARE_KEY, options)
        if (access !== true) return access
        shareEntryRef.current = 'key'
        setArrivedByKey(true)
        if (userToken) {
          await auth.loadAccountTrees(userToken)
          auth.persistLastOpenedTree({ treeId, accessMode: 'share' })
        }
        return true
      }

      // Root app:
      // - not connected, arrivé par un lien de diffusion (?source=…) => la démo, comme avant le 18/10 : ces liens
      //   promettent l'arbre d'exemple et ont été envoyés sans ?demo (presse, créateurs, groupes)
      // - not connected => accueil à deux choix (variante B, 18/10)
      // - connected => continue bootstrap to open the user's tree
      if (!slug && !TREE_ID_FROM_ENV && !query.has('account')) {
        const userToken = auth.restoreUserToken()
        if (!userToken && query.has('source')) {
          tree.handleUseDemo()
          return
        }
        if (!userToken) {
          await authOptionsReady
          if (!active) return
          tree.setBootState('welcome')
          return
        }
      }

      setTreeNotFound(false)

      if (slug) {
        try {
          const treeInfo = await resolveTreeBySlug(slug)
          // Ancienne adresse d'un arbre renommé : la barre d'adresse prend la nouvelle, la clé du lien reste
          if (treeInfo.slug && treeInfo.slug !== slug) {
            window.history.replaceState(window.history.state, '', `/arbre/${encodeURIComponent(treeInfo.slug)}${window.location.search}${window.location.hash}`)
          }
          resolvedTreeId = treeInfo.id
          resolvedTreeName = treeInfo.name || ''
          resolvedTreeDescription = treeInfo.description || ''
          setGateTreeIcon(treeInfo.icon)
        } catch (error) {
          if (!active) return
          setGateTreeIcon(null)
          tree.setBootState('need-access')
          tree.setTreeContext(buildEmptyTreeContext())
          const notFound = error?.status === 404 || error?.payload?.error === 'tree_not_found'
          setTreeNotFound(notFound)
          tree.setGateError(notFound ? t("Cet arbre n'existe pas.") : t('Impossible de résoudre ce lien de partage.'))
          // Lien mort, mais la session du compte reste valable : « Créer mon arbre » ou « Mon compte »
          // doivent ouvrir le compte connecté, pas un écran de connexion vide
          const storedUserToken = auth.restoreUserToken()
          if (storedUserToken) {
            try {
              await auth.loadAccountTrees(storedUserToken)
              if (!active) return
              auth.setUserAuth({ token: storedUserToken, user: auth.restoreUserProfile?.() || null })
            } catch {
              auth.clearStoredUserToken()
            }
          }
          return
        }
      }

      const userToken = auth.restoreUserToken()
      if (userToken) {
        try {
          const { trees, lastOpenedTree } = await auth.loadAccountTrees(userToken)
          if (!active) return

          auth.setUserAuth({
            token: userToken,
            user: auth.restoreUserProfile?.() || null,
          })

          if (resolvedTreeId) {
            const resolvedTree = trees.find((entry) => String(entry.id) === String(resolvedTreeId))
            if (resolvedTree && !(ASK_TOKEN && resolvedTree.accessMode === 'share')) {
              try {
                await openAccountTree(resolvedTree, userToken, { promptWizard: true })
                return
              } catch {
                // Fallback vers ecran partage
              }
            }

            const keyOpened = await openWithShareKey(resolvedTreeId, userToken)
            if (!active || keyOpened === true) return

            tree.setTreeContext(buildEmptyTreeContext({
              treeId: resolvedTreeId,
              treeName: resolvedTreeName,
              treeDescription: resolvedTreeDescription,
              treeOwnerName: resolvedTreeOwnerName,
              treeOwnerEmail: resolvedTreeOwnerEmail,
            }))
            showKeyResult(keyOpened)
            tree.setBootState('need-access')
            return
          }

          const preferredTree = lastOpenedTree
            ? trees.find((entry) =>
              String(entry.id) === String(lastOpenedTree.treeId)
              && (!lastOpenedTree.accessMode || entry.accessMode === lastOpenedTree.accessMode))
            : null

          if (preferredTree) {
            try {
              await openAccountTree(preferredTree, userToken, { promptWizard: true })
              return
            } catch {
              // Fallback sur arbre suivant
            }
          }

          if (trees.length > 0) {
            try {
              await openAccountTree(trees[0], userToken, { promptWizard: true })
              return
            } catch {
              auth.setAccountError(t("Aucun arbre accessible n'a pu être chargé automatiquement."))
            }
            tree.setBootState('account')
            return
          }

          tree.handleUseDemo()
          setAccountEntryMode('register')
          openTreeWizard('account_empty')
          return
        } catch {
          auth.clearStoredUserToken()
        }
      }

      if (resolvedTreeId) {
        const shareToken = localStorage.getItem(getTreeTokenStorageKey(resolvedTreeId))
        if (shareToken && !ASK_TOKEN) {
          try {
            await tree.openTreeGraph(resolvedTreeId, shareToken, {
              treeName: resolvedTreeName,
              treeDescription: resolvedTreeDescription,
              treeOwnerName: resolvedTreeOwnerName,
              treeOwnerEmail: resolvedTreeOwnerEmail,
              // Rôle lu dans le jeton : un contributeur qui recharge la page reste contributeur
              role: readTreeAccessRole(shareToken),
              accessMode: 'share',
              promptWizard: false,
            })
            return
          } catch {
            localStorage.removeItem(getTreeTokenStorageKey(resolvedTreeId))
          }
        }
      }

      const keyOpened = resolvedTreeId ? await openWithShareKey(resolvedTreeId, '') : null
      if (!active || keyOpened === true) return

      await authOptionsReady
      if (!active) return

      if (resolvedTreeId) {
        tree.setTreeContext(buildEmptyTreeContext({
          treeId: resolvedTreeId,
          treeName: resolvedTreeName,
          treeDescription: resolvedTreeDescription,
          treeOwnerName: resolvedTreeOwnerName,
          treeOwnerEmail: resolvedTreeOwnerEmail,
        }))
        // Clé refusée (mot de passe changé depuis l'envoi du lien) : la porte le dit, le mot de passe ouvre encore
        showKeyResult(keyOpened)
        tree.setBootState('need-access')
        return
      }

      // ?account=register (CTA de la landing) : « Commencez par vous », sans écran de compte (#251) ; &start=import ouvre l'import
      if (query.get('account') === 'register' && query.get('start') === 'import') pendingWizardStartRef.current = 'import'
      if (query.get('account') === 'register' && provisionalAllowed) {
        startedFromWelcomeRef.current = true
        handleUseDemo()
        openTreeWizard('site_cta')
        return
      }
      // Instance sans arbre provisoire : écran compte directement en création
      if (query.get('account') === 'register' && registrationAllowed) {
        setAccountEntryMode('register')
        trackAppEvent('account_screen_viewed', { mode: 'register', from_shared_tree: false, via: 'lien', source: getSource() })
      }
      tree.setBootState('account')
    }

    bootstrap()

    return () => {
      active = false
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const handleUseDemo = () => {
    setTreeNotFound(false)
    tree.handleUseDemo()
    auth.clearAccountErrors()
    setAccountPanelVisible(false)
    setTreeWizardVisible(false)
    media.resetMediaManager()
    setAdminPanelVisible(false)
    contrib.resetContribState()
  }

  // Fallback auto: si l'utilisateur est connecté mais n'a aucun arbre,
  // on bascule automatiquement sur la démo (utile en production quand la création d'account laisse l'UI vide).
  // Sauf s'il a ouvert lui-même « Mon compte » : l'écran « Vos arbres » sait afficher un compte vide, et c'est
  // là que se trouvent la déconnexion et « Supprimer mon compte » (sans ça, introuvables sans arbre).
  useEffect(() => {
    if (
      tree.bootState === 'account' &&
      auth.authenticated &&
      !auth.accountLoading &&
      auth.accountTrees.length === 0 &&
      !accountFromTree &&
      !pendingSharedTreeRef.current // retour sur un arbre partagé en cours : pas d'assistant "votre arbre"
    ) {
      handleUseDemo()
      setAccountEntryMode('register')
      openTreeWizard('account_empty')
    }
  }, [tree.bootState, auth.authenticated, auth.accountLoading, auth.accountTrees.length, accountFromTree]) // eslint-disable-line react-hooks/exhaustive-deps

  // « Créer mon arbre » sans compte : l'arbre de démo derrière, « Commencez par vous » devant
  const handleStartWithoutAccount = (from = '') => {
    const startedFrom = tree.bootState === 'welcome' || tree.bootState === 'account'
    startedFromWelcomeRef.current = startedFrom
    handleUseDemo()
    openTreeWizard(typeof from === 'string' && from ? from : startedFrom ? tree.bootState : 'tree')
  }

  const handleCloseTreeWizard = (summary = {}) => {
    trackAppEvent('tree_wizard_closed', { from: treeWizardFromRef.current, start: summary.start || 'self', filled: Boolean(summary.filled), failed: Boolean(summary.failed) })
    setTreeWizardVisible(false)
    if (!auth.authenticated && startedFromWelcomeRef.current) {
      startedFromWelcomeRef.current = false
      tree.setBootState('welcome')
    }
  }

  const keepShownRef = useRef(false)
  useEffect(() => {
    if (!keepSheet) keepShownRef.current = false
    if (!keepSheet || !auth.provisional || keepShownRef.current) return
    keepShownRef.current = true
    trackAppEvent('keep_prompt_shown', {
      reason: keepSheet.reason,
      persons: sizeBucket(persons.length),
      oidc_offered: providerAvailable,
      after_error: Boolean(keepSheet.error),
    })
  }, [keepSheet, auth.provisional]) // eslint-disable-line react-hooks/exhaustive-deps
  const pendingKeepReasonRef = useRef('')
  const answerKeepPrompt = (choice, how = 'button') => {
    trackAppEvent('keep_prompt_answered', { reason: keepSheet?.reason || 'menu', choice, how, persons: sizeBucket(persons.length) })
  }

  // À la cinquième personne, une seule fois par compte provisoire : « Gardez votre arbre », avec « Plus tard »
  useEffect(() => {
    if (!auth.provisional || tree.bootState !== 'ready' || tree.treeContext.accessMode !== 'member') return
    if (keepSheet || treeWizardVisible || persons.length < KEEP_PROMPT_AT) return
    const userId = accountUser?.id
    if (!userId || hasAskedToKeep(userId)) return
    markAskedToKeep(userId)
    setKeepSheet({ reason: 'fifth' })
  }, [auth.provisional, tree.bootState, tree.treeContext.accessMode, tree.graphRevision, keepSheet, treeWizardVisible, accountUser?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  // Retour du fournisseur : arbre gardé (on reprend l'envoi s'il l'avait demandé), ou refus montré dans la feuille
  const pendingKeepRef = useRef(null)
  useEffect(() => {
    if (tree.bootState !== 'ready') return
    if (pendingKeepRef.current && auth.provisional) {
      setKeepSheet(pendingKeepRef.current)
      pendingKeepRef.current = null
      return
    }
    const reason = !auth.provisional && auth.authenticated && OIDC_RETURN?.code ? OIDC_KEEP_REASON : ''
    if (reason === 'share' && userRole.isAdmin) openInvite('after_keep')
  }, [tree.bootState, auth.provisional, auth.authenticated]) // eslint-disable-line react-hooks/exhaustive-deps

  const ownTreeAfterSignupRef = useRef(false)
  // via : la porte qui a mené à l'écran de compte (ajouter, compte, demo), pour les mesures
  const handleUseAccount = (mode = 'login', via = 'autre') => {
    const ctx = tree.treeContext
    // Sans compte et hors d'un arbre reçu : l'arbre d'abord, le compte quand il sert (#251). Depuis l'arbre d'une
    // famille, le compte reste demandé d'abord : il rattache cet arbre.
    const fromFamilyTree = Boolean(ctx.treeId) && ctx.accessMode !== 'member' && ctx.accessMode !== 'demo'
    if (mode === 'register' && ctx.accessMode === 'demo') trackDemoInteraction('create_tree')
    if (mode === 'register' && !auth.authenticated && canStartWithoutAccount && !fromFamilyTree) {
      handleStartWithoutAccount(ctx.accessMode === 'demo' ? 'demo' : '')
      return
    }
    // « Faire le mien » : après l'inscription, l'assistant de création s'ouvre au-dessus de l'arbre de la famille
    ownTreeAfterSignupRef.current = mode === 'register' && via === 'ajouter'
    // Inscription depuis un arbre reçu ou depuis la démo, sans source dans l'adresse : on le note
    if (mode === 'register' && ctx.treeId && ctx.accessMode !== 'member') rememberSource(ctx.accessMode === 'demo' ? 'demo' : 'arbre-partage')
    pendingSharedTreeRef.current = ctx.treeId && ctx.accessMode !== 'demo' && ctx.accessMode !== 'member'
      ? {
        treeId: ctx.treeId,
        treeName: ctx.treeName,
        treeDescription: ctx.treeDescription,
        treeOwnerName: ctx.treeOwnerName,
        treeOwnerEmail: ctx.treeOwnerEmail,
      }
      : null
    setPendingSharedTreeName(pendingSharedTreeRef.current?.treeName || '')
    setTreeNotFound(false)
    tree.setGateError('')
    auth.clearAccountErrors()
    setAccountPanelVisible(false)
    const entryMode = mode === 'register' && registrationOpen ? 'register' : 'login'
    setAccountEntryMode(entryMode)
    trackAppEvent('account_screen_viewed', { mode: entryMode, from_shared_tree: Boolean(pendingSharedTreeRef.current?.treeId), via, source: getSource() })
    media.resetMediaManager()
    setAdminPanelVisible(false)
    contrib.resetContribState()
    setAccountFromTree(tree.bootState === 'ready')
    tree.setBootState('account')
  }

  const handleBackToTree = () => {
    auth.clearAccountErrors()
    setAccountFromTree(false)
    tree.setBootState('ready')
  }

  const handleBackToAccess = () => {
    setAccountFromTree(false)
    setTreeNotFound(false)
    auth.clearAccountErrors()
    setAccountPanelVisible(false)
    setAccountEntryMode('login')
    tree.setGateError('')
    tree.setWizardVisibility(false)
    setTreeWizardVisible(false)
    media.resetMediaManager()
    setAdminPanelVisible(false)
    contrib.resetContribState()
    tree.setBootState('need-access')
  }

  const resumePendingSharedTree = async (token) => {
    const pending = pendingSharedTreeRef.current
    if (!pending?.treeId) {
      return false
    }

    const findPending = (trees) => trees.find((candidate) => String(candidate.id) === String(pending.treeId))
    try {
      let entry = null
      try {
        entry = findPending((await auth.loadAccountTrees(token)).trees)
        const shareToken = entry ? null : localStorage.getItem(getTreeTokenStorageKey(pending.treeId))
        if (shareToken) {
          await linkTreeAccess(pending.treeId, shareToken, token)
          entry = findPending((await auth.loadAccountTrees(token)).trees)
        }
        if (entry) {
          await openAccountTree(entry, token, { promptWizard: false })
          return 'opened'
        }
      } catch {
        entry = null
      }

      tree.setTreeContext(buildEmptyTreeContext(pending))
      tree.setGateError('')
      tree.setBootState('need-access')
      return 'gate'
    } finally {
      pendingSharedTreeRef.current = null
      setPendingSharedTreeName('')
    }
  }

  const handleLogin = async (email, password) => {
    const keepReason = auth.provisional ? pendingKeepReasonRef.current || 'menu' : ''
    pendingKeepReasonRef.current = ''
    const success = await auth.handleLogin(email, password, { keepReason, from: pendingSharedTreeRef.current?.treeId ? 'shared_tree' : 'account' })
    if (success) await openAfterSignIn()
  }

  const finishRecovery = async (signedIn, message) => {
    if (!signedIn) return
    setRecovery(null)
    await openAfterSignIn()
    notify(message)
  }

  const openAfterSignIn = async () => {
    const token = auth.restoreUserToken()
    if (!token) {
      tree.setBootState('account')
      return
    }

    if (await resumePendingSharedTree(token)) {
      return
    }

    const { trees, lastOpenedTree } = await auth.loadAccountTrees(token)
    const preferredTree = lastOpenedTree
      ? trees.find((entry) =>
        String(entry.id) === String(lastOpenedTree.treeId)
        && (!lastOpenedTree.accessMode || entry.accessMode === lastOpenedTree.accessMode))
      : null
    const target = preferredTree || trees[0] || null
    if (!target) {
      handleUseDemo()
      setAccountEntryMode('register')
      openTreeWizard('account_empty')
      return
    }

    try {
      await openAccountTree(target, token, { promptWizard: true })
    } catch {
      tree.setBootState('account')
    }
  }

  const handleRegister = async (firstName, email, password) => {
    const success = await auth.handleRegister(firstName, email, password)
    if (!success) {
      return
    }
    trackAppEvent('account_registered', { from_shared_tree: Boolean(pendingSharedTreeRef.current?.treeId), source: getSource() })

    const token = auth.restoreUserToken()
    const resumed = token ? await resumePendingSharedTree(token) : false
    if (resumed) {
      // L'arbre de la famille est rattaché au compte et rouvert ; « Faire le mien » ouvre aussi l'assistant
      if (resumed === 'opened' && ownTreeAfterSignupRef.current) openTreeWizard('own_tree')
      ownTreeAfterSignupRef.current = false
      return
    }

    handleUseDemo()
    setAccountEntryMode('register')
    openTreeWizard('account')
  }

  const handleOpenTreeFromAccount = async (treeId) => {
    if (!auth.userAuth.token) {
      return
    }

    auth.setAccountLoading(true)
    auth.clearAccountErrors()

    try {
      const treeInfo = auth.accountTrees.find((candidate) => String(candidate.id) === String(treeId))
      if (!treeInfo) {
        return
      }
      await openAccountTree(treeInfo, auth.userAuth.token, { promptWizard: true })
    } catch (error) {
      auth.setAccountError(getAccountErrorMessage(error))
    } finally {
      auth.setAccountLoading(false)
    }
  }

  const handleOpenTreeWizard = () => {
    auth.clearAccountErrors()
    openTreeWizard(tree.bootState === 'account' ? 'account' : 'menu')
  }

  const handleCreateTreeFromWizard = async (payload) => {
    if (!auth.userAuth.token && !canStartWithoutAccount) {
      return t('Session invalide ou expirée. Reconnectez-vous.')
    }

    setTreeWizardLoading(true)
    auth.setAccountLoading(true)
    auth.clearAccountErrors()
    const method = payload.gedcomFile ? 'gedcom' : 'manual'
    const start = auth.userAuth.token && !auth.provisional ? 'account' : 'provisional'
    const createFailed = (stage, error = null) => trackAppEvent('tree_create_failed', { method, start, stage, error: error ? toErrorCode(error) : stage })
    let stage = 'create'

    try {
      // Le fichier est vérifié avant de créer quoi que ce soit : jamais d'arbre vide derrière un fichier refusé
      let gedcom = null
      if (payload.gedcomFile) {
        let bundle
        try {
          bundle = await readGedcomBundle(payload.gedcomFile)
        } catch (error) {
          createFailed('gedcom_read', error)
          return error?.code === 'no_gedcom' ? error.message : zipErrorMessage(error)
        }
        const content = (await readGedcomFile(bundle.gedcomFile)).text
        const readError = !content.trim() ? t('Le fichier GEDCOM est vide.') : gedcomSizeError(content)
        if (readError) {
          createFailed('gedcom_read', { code: content.trim() ? 'gedcom_too_large' : 'gedcom_empty' })
          return readError
        }
        gedcom = { content, bundledFiles: bundle.bundledFiles, zipped: Boolean(bundle.fromZip) }
      }

      const token = auth.userAuth.token || await auth.handleStartProvisional(payload.selfFirstName || '')
      startedFromWelcomeRef.current = false
      const normalizedSlug = normalizeSlug(payload.treeName)
      const safeSlug = normalizedSlug.length >= 3
        ? normalizedSlug
        : `famille-${Date.now().toString(36)}`

      // Un seul mot de passe de partage, gardé chiffré par le serveur pour que le propriétaire le voie
      const sharePassword = generateSecurePassword()
      const createdTree = await createTree(
        {
          name: payload.treeName,
          slug: safeSlug,
          description: null,
          visitorPassword: sharePassword,
          contributorPassword: sharePassword,
        },
        token,
      )
      const treeCreatedProps = { method, start, tree_id: toOpaqueTreeId(createdTree.id), source: getSource() }

      // Le fichier remplace « vous » : la personne saisie ici existerait deux fois après l'import
      if (gedcom) {
        let imported
        try {
          imported = await importGedcom(createdTree.id, gedcom.content, token)
        } catch (error) {
          createFailed('gedcom_import', error)
          await deleteTree(createdTree.id, token).catch(() => {})
          await auth.loadAccountTrees(token).catch(() => {})
          return getAccountErrorMessage(error) || t("Impossible d'importer ce fichier GEDCOM.")
        }
        trackAppEvent('tree_created', { ...treeCreatedProps, persons: sizeBucket(imported.personsCreated || 0) })
        stage = 'open'
        const bundledFiles = gedcom.bundledFiles

        await auth.loadAccountTrees(token)
        await tree.openTreeGraph(createdTree.id, token, {
          treeName: createdTree.name || payload.treeName,
          treeDescription: createdTree.description || '',
          role: 'owner',
          accessMode: 'member',
          rootPersonId: null,
          promptWizard: false,
        })
        await auth.persistLastOpenedTree({ treeId: createdTree.id, accessMode: 'member' })
        setTreeWizardVisible(false)

        const refs = Array.isArray(imported.photoRefs) ? imported.photoRefs : []
        const mediaRefs = Array.isArray(imported.mediaRefs) ? imported.mediaRefs : []
        savePhotoRefs(createdTree.id, refs)
        saveMediaRefs(createdTree.id, mediaRefs)
        trackAppEvent('gedcom_imported', {
          persons: sizeBucket(imported.personsCreated || 0),
          photo_refs: sizeBucket(refs.length),
          media_refs: sizeBucket(mediaRefs.length),
          web_photos: sizeBucket(imported.webPhotos?.count || 0),
          web_photos_site: imported.webPhotos?.site || 'aucun',
          software: imported.software || 'inconnu',
          zipped: gedcom.zipped,
          via: 'wizard',
        })
        openPhotoStart({ personsImported: (imported.personsCreated || 0) + (imported.personsReused || 0), refs, mediaRefs, webPhotos: imported.webPhotos, bundledFiles })
        return null
      }

      trackAppEvent('tree_created', treeCreatedProps)
      stage = 'open'
      const createdSelf = await createPerson(
        createdTree.id,
        {
          firstName: payload.selfFirstName,
          lastName: payload.selfLastName,
          birthDate: yearToIsoDate(payload.selfBirthYear),
        },
        token,
      )

      if (createdSelf?.id) {
        await updateTree(
          createdTree.id,
          { rootPersonId: createdSelf.id },
          token,
        )
        // « Commencez par vous » : la personne saisie est celle qui crée l'arbre, reliée à « C'est vous ? »
        writeSelfId(localStorage, { email: accountEmail, treeId: createdTree.id }, createdSelf.id)
      }

      await auth.loadAccountTrees(token)
      await tree.openTreeGraph(createdTree.id, token, {
        treeName: createdTree.name || payload.treeName,
        treeDescription: createdTree.description || '',
        role: 'owner',
        accessMode: 'member',
        rootPersonId: createdSelf?.id || null,
        promptWizard: false,
      })
      await auth.persistLastOpenedTree({
        treeId: createdTree.id,
        accessMode: 'member',
      })

      setTreeWizardVisible(false)
      return null
    } catch (error) {
      createFailed(stage, error)
      const message = getAccountErrorMessage(error)
      auth.setAccountError(message)
      return message
    } finally {
      auth.setAccountLoading(false)
      setTreeWizardLoading(false)
    }
  }

  const handleShareClick = (from = 'button', dialog = 'invite') => {
    if (auth.provisional) {
      trackAppEvent('share_panel_opened', { from: typeof from === 'string' ? from : 'button', blocked_by_keep: true, tree_id: opaqueTreeId })
      setKeepSheet({ reason: 'share', dialog })
      return
    }
    openInvite(from, dialog)
  }

  const shareAfterKeepRef = useRef('')
  const handleKeepTree = async (email, password) => {
    const reason = keepSheet?.reason
    answerKeepPrompt('password')
    setKeepSheet((current) => (current ? { ...current, error: '' } : current))
    const kept = await auth.handleKeep(email, password, reason)
    if (!kept) return
    const token = auth.restoreUserToken()
    tree.setTreeContext((current) => ({ ...current, accessToken: token }))
    shareAfterKeepRef.current = reason === 'share' ? keepSheet?.dialog || 'invite' : ''
    setKeepSheet(null)
  }
  useEffect(() => {
    if (!shareAfterKeepRef.current || auth.provisional) return
    const dialog = shareAfterKeepRef.current
    shareAfterKeepRef.current = ''
    openInvite('after_keep', dialog)
  }, [tree.treeContext.accessToken, auth.provisional, accountEmail]) // eslint-disable-line react-hooks/exhaustive-deps

  const startProviderKeepingTree = async (reason) => {
    await requestOidcLink(auth.userAuth.token)
    rememberPendingKeepReason(reason)
    trackAppEvent('oidc_started', { purpose: 'keep', reason })
    window.location.assign(oidcLinkUrl())
  }
  const handleKeepWithProvider = async () => {
    answerKeepPrompt('oidc')
    auth.clearAccountErrors()
    try {
      await startProviderKeepingTree(keepSheet?.reason || 'menu')
    } catch (error) {
      trackAppEvent('keep_failed', { method: 'oidc', reason: keepSheet?.reason || 'menu', stage: 'ticket', error: toErrorCode(error) })
      setKeepSheet((current) => (current ? { ...current, error: getAccountErrorMessage(error) } : current))
    }
  }

  const handleLogout = async () => {
    setTreeNotFound(false)
    await auth.handleLogout()
    resetSignedOutState()
  }

  // Accueil « J'ai reçu un lien de famille » : la porte demande le code de l'arbre et son mot de passe
  const handleFamilyLinkChoice = () => {
    tree.setTreeContext(buildEmptyTreeContext())
    tree.setGateError('')
    tree.setBootState('need-access')
  }

  // « Ce n'est pas mon compte » : déconnexion, puis la porte du même arbre
  const handleNotMyAccount = async () => {
    setTreeNotFound(false)
    await auth.handleLogout()
    tree.setGateError('')
    tree.setBootState('need-access')
  }

  // Suppression du compte : même remise à zéro que la déconnexion une fois la session effacée.
  const handleDeleteAccount = async (confirmation) => {
    const errorMessage = await auth.handleDeleteAccount(confirmation)
    if (errorMessage) {
      return errorMessage
    }

    setTreeNotFound(false)
    resetSignedOutState()
    return null
  }

  function resetSignedOutState() {
    setAccountFromTree(false)
    tree.setWizardState({ visible: false, loading: false, error: '' })
    setAccountPanelVisible(false)
    setTreeWizardVisible(false)
    setAccountEntryMode('login')
    media.resetMediaManager()
    setAdminPanelVisible(false)
    contrib.resetContribState()
    tree.setBootState('account')
  }

  const handleGateUnlock = async (treeId, password) => {
    const access = await tree.handleUnlock(treeId, password, {
      userToken: auth.userAuth.token || '',
      treeName: tree.treeContext.treeName,
      treeDescription: tree.treeContext.treeDescription,
      treeOwnerName: tree.treeContext.treeOwnerName,
      treeOwnerEmail: tree.treeContext.treeOwnerEmail,
    })

    if (!access) {
      return
    }

    shareEntryRef.current = 'password'
    setTreeNotFound(false)
    // La porte a pu recevoir un prénom : il sert à « C'est vous ? »
    setVisitorName(readContributorName())
    if (auth.userAuth.token) {
      await auth.loadAccountTrees(auth.userAuth.token)
      auth.persistLastOpenedTree({
        treeId,
        accessMode: 'share',
      })
    }
  }

  // Un lien à clé collé dans l'onglet déjà ouvert : seul le « # » change, le navigateur ne recharge pas la page. On
  // relit la clé comme à l'ouverture (readShareKey la retire aussi de l'adresse) ; si la porte l'attend, elle ouvre l'arbre.
  useEffect(() => {
    const onHashChange = async () => {
      const key = readShareKey()
      if (!key || tree.bootState !== 'need-access' || !tree.treeContext.treeId) return
      const treeId = tree.treeContext.treeId
      const userToken = auth.userAuth.token || ''
      const access = await unlockWithKey(treeId, key, {
        userToken,
        treeName: tree.treeContext.treeName,
        treeDescription: tree.treeContext.treeDescription,
      })
      if (access !== true) {
        showKeyResult(access)
        return
      }
      setTreeNotFound(false)
      shareEntryRef.current = 'key'
      setArrivedByKey(true)
      if (userToken) {
        await auth.loadAccountTrees(userToken)
        auth.persistLastOpenedTree({ treeId, accessMode: 'share' })
      }
    }
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [tree.bootState, tree.treeContext.treeId, tree.treeContext.treeName, tree.treeContext.treeDescription, auth.userAuth.token]) // eslint-disable-line react-hooks/exhaustive-deps

  const handleTreeDeleted = async (deletedTreeId) => {
    if (!auth.userAuth.token) {
      handleUseAccount('login')
      return
    }

    try {
      const { trees, lastOpenedTree } = await auth.loadAccountTrees(auth.userAuth.token)

      const preferredTree = lastOpenedTree
        ? trees.find((entry) =>
          String(entry.id) === String(lastOpenedTree.treeId)
          && (!lastOpenedTree.accessMode || entry.accessMode === lastOpenedTree.accessMode))
        : null

      const nextTree = trees.find((entry) => String(entry.id) !== String(deletedTreeId)) || preferredTree || trees[0] || null
      if (nextTree) {
        await openAccountTree(nextTree, auth.userAuth.token, { promptWizard: true })
        return
      }

      handleUseDemo()
      setAccountEntryMode('register')
      openTreeWizard('tree_deleted')
    } catch {
      tree.setBootState('account')
    }
  }

  const handleGedcomImported = useCallback(async (result, treeIdOverride = null, bundledFiles = []) => {
    await refreshTreeAndKeepSelection(null, { relayout: true })
    const refs = Array.isArray(result?.photoRefs) ? result.photoRefs : []
    const mediaRefs = Array.isArray(result?.mediaRefs) ? result.mediaRefs : []
    savePhotoRefs(treeIdOverride || tree.treeContext.treeId, refs)
    saveMediaRefs(treeIdOverride || tree.treeContext.treeId, mediaRefs)
    trackAppEvent('gedcom_imported', {
      persons: sizeBucket(result?.personsCreated || 0),
      photo_refs: sizeBucket(refs.length),
      media_refs: sizeBucket(mediaRefs.length),
      web_photos: sizeBucket(result?.webPhotos?.count || 0),
      web_photos_site: result?.webPhotos?.site || 'aucun',
      software: result?.software || 'inconnu',
      zipped: bundledFiles.length > 0,
      via: 'admin',
    })
    setAdminPanelVisible(false)
    openPhotoStart({ personsImported: (result?.personsCreated || 0) + (result?.personsReused || 0), refs, mediaRefs, webPhotos: result?.webPhotos, bundledFiles })
  }, [refreshTreeAndKeepSelection, openPhotoStart, tree.treeContext.treeId])

  // Un portrait envoyé sans recharger l'arbre (rechargé une fois, à la fermeture de la fenêtre).
  // Renvoie un message d'erreur, ou '' si c'est fait.
  const sendPortrait = useCallback(async (personId, file) => {
    const accessToken = tree.treeContext.accessToken || auth.userAuth.token
    if (!accessToken || !tree.treeContext.treeId) return t('Session expirée, reconnectez-vous.')
    // Photo d'un zip : décompressée seulement maintenant
    const prepared = await prepareImageForUpload(await materializeFile(file))
    const validationError = validateMediaFile(prepared, 'photo')
    if (validationError) return validationError
    const payload = {
      fileName: prepared.name || 'avatar.jpg',
      mimeType: getUploadMimeType(prepared, 'photo'),
      sizeBytes: prepared.size,
      dataBase64: await fileToBase64(prepared),
    }
    // Trop d'envois d'un coup (429) : on attend et on réessaie, deux fois au plus
    for (let attempt = 0; ; attempt += 1) {
      try {
        await uploadPersonAvatar(tree.treeContext.treeId, personId, payload, accessToken)
        photoStartDirtyRef.current = true
        return ''
      } catch (error) {
        if (error?.status === 429 && attempt < 2) {
          await new Promise((resolve) => window.setTimeout(resolve, 15000))
          continue
        }
        return getAccountErrorMessage(error)
      }
    }
  }, [auth.userAuth.token, tree.treeContext.accessToken, tree.treeContext.treeId])

  const handlePhotoStartUploadOne = useCallback(async (personId, file) => {
    const error = await sendPortrait(personId, file)
    if (!error) trackAppEvent('portrait_added', { via: 'first_faces' })
    return error
  }, [sendPortrait])

  const handlePhotoStartBulk = useCallback(async (matches, onProgress) => {
    const placedIds = []
    for (let i = 0; i < matches.length; i += 1) {
      const error = await sendPortrait(matches[i].personId, matches[i].file)
      if (!error) placedIds.push(matches[i].personId)
      onProgress?.(i + 1)
    }
    trackAppEvent('portraits_bulk_placed', { placed: sizeBucket(placedIds.length), failed: sizeBucket(matches.length - placedIds.length) })
    return { placedIds }
  }, [sendPortrait])

  // Les autres fichiers retrouvés dans le dossier : des souvenirs, avec le titre et la source du logiciel
  const handlePhotoStartMedia = useCallback(async (matches, onProgress) => {
    const accessToken = tree.treeContext.accessToken || auth.userAuth.token
    const added = []
    for (let i = 0; i < matches.length; i += 1) {
      const { personId, caption, source } = matches[i]
      try {
        if (!accessToken || !tree.treeContext.treeId) break
        const file = await materializeFile(matches[i].file)
        const prepared = await prepareImageForUpload(file)
        const type = inferMediaTypeFromMimeType(prepared.type)
        if (!validateMediaFile(prepared, type)) {
          const payload = {
            type,
            fileName: prepared.name || file.name,
            mimeType: getUploadMimeType(prepared, type),
            sizeBytes: prepared.size,
            dataBase64: await fileToBase64(prepared),
            caption: caption ? String(caption).slice(0, 280) : null,
            source: source ? String(source).slice(0, 500) : null,
            ...(await videoThumbnailField(prepared, type)),
          }
          // Trop d'envois d'un coup (429) : on attend et on réessaie, deux fois au plus
          for (let attempt = 0; ; attempt += 1) {
            try {
              await uploadPersonMedia(tree.treeContext.treeId, personId, payload, accessToken)
              added.push(matches[i])
              photoStartDirtyRef.current = true
              break
            } catch (error) {
              if (error?.status === 429 && attempt < 2) {
                await new Promise((resolve) => window.setTimeout(resolve, 15000))
                continue
              }
              break
            }
          }
        }
      } catch {
        // Fichier illisible : compté comme non envoyé
      }
      onProgress?.(i + 1)
    }
    trackAppEvent('memories_bulk_added', { added: sizeBucket(added.length), failed: sizeBucket(matches.length - added.length) })
    return { added }
  }, [auth.userAuth.token, tree.treeContext.accessToken, tree.treeContext.treeId])

  const handlePhotoStartClose = useCallback(async () => {
    setPhotoStart((current) => ({ ...current, visible: false }))
    if (photoStartDirtyRef.current) {
      photoStartDirtyRef.current = false
      await refreshTreeAndKeepSelection(null, { relayout: true, avatarCacheBust: Date.now() })
    }
  }, [refreshTreeAndKeepSelection])

  if (INVITATION_TOKEN) {
    return (
      <div className="app">
        <InvitationScreen
          invitationToken={INVITATION_TOKEN}
          userToken={auth.userAuth.token || ''}
          userEmail={auth.userAuth.user?.email || ''}
          loading={auth.accountLoading}
          errorMessage={auth.accountError}
          providerErrorMessage={auth.providerError}
          onLogin={auth.handleLogin}
          onRegister={auth.handleRegister}
          onOidcLogin={providerAvailable ? () => { trackAppEvent('oidc_started', { purpose: 'invitation' }); window.location.assign(oidcStartUrl(`/invitation/${INVITATION_TOKEN}`)) } : undefined}
          onClearProviderError={() => auth.setProviderError('')}
          onLogout={handleLogout}
          onOpenApp={() => window.location.assign('/')}
        />
      </div>
    )
  }

  if (tree.bootState === 'loading') {
    return (
      <div className="app app-loading" />
    )
  }

  if (tree.bootState === 'welcome') {
    return (
      <div className="app">
        <EntryChoice
          onFamilyLink={handleFamilyLinkChoice}
          onLogin={() => handleUseAccount('login')}
          onRegister={registrationOpen || canStartWithoutAccount ? () => handleUseAccount('register') : undefined}
        />
      </div>
    )
  }

  if (tree.bootState === 'need-access') {
    return (
      <div className="app">
        <AccessGate
          initialTreeId={tree.treeContext.treeId}
          treeName={tree.treeContext.treeName}
          treeIcon={gateTreeIcon}
          treeDescription={tree.treeContext.treeDescription}
          treeOwnerName={tree.treeContext.treeOwnerName}
          treeOwnerEmail={tree.treeContext.treeOwnerEmail}
          treeNotFound={treeNotFound}
          loading={tree.gateLoading}
          errorMessage={tree.gateError}
          connected={Boolean(auth.userAuth.token)}
          connectedName={accountUser?.firstName || ''}
          onNotMyAccount={handleNotMyAccount}
          onSubmit={handleGateUnlock}
          onUseDemo={handleUseDemo}
          onUseAccount={handleUseAccount}
          canRegister={registrationOpen}
        />
      </div>
    )
  }

  if (tree.bootState === 'account') {
    return (
      <div className="app">
        <AccountDashboard
          authenticated={auth.authenticated && !auth.provisional}
          loading={auth.accountLoading}
          errorMessage={auth.accountError}
          providerErrorMessage={auth.providerError}
          trees={auth.accountTrees}
          activeTreeId={tree.treeContext.treeId}
          defaultMode={accountEntryMode}
          canRegister={registrationOpen}
          passwordLogin={authOptions.passwordLogin !== false}
          oidcName={authOptions.oidc?.name || ''}
          mailEnabled={authOptions.mail === true}
          instanceContact={authOptions.contact || ''}
          recovery={recovery}
          onResetPassword={async (token, password) => finishRecovery(await auth.handlePasswordReset(token, password), t('Mot de passe changé.'))}
          onConfirmClaim={async (code) => finishRecovery(await auth.handleOidcClaim(code), t('Désormais, {name} suffit pour entrer.', { name: authOptions.oidc?.name || '' }))}
          onDeclineClaim={(code) => { declineOidcClaim(code).catch(() => {}) }}
          onLeaveRecovery={() => setRecovery(null)}
          onClearError={() => auth.clearAccountErrors()}
          onOidcLogin={providerAvailable ? async () => {
            // « Se connecter » depuis un arbre provisoire : l'arbre suit, comme avec le mot de passe
            if (auth.provisional && auth.userAuth.token) {
              try {
                await startProviderKeepingTree(pendingKeepReasonRef.current || 'menu')
              } catch (error) {
                auth.setAccountError(getAccountErrorMessage(error))
              }
              return
            }
            trackAppEvent('oidc_started', { purpose: 'login' })
            window.location.assign(oidcStartUrl(getSlugFromPathname() ? window.location.pathname : '/'))
          } : undefined}
          hasPassword={auth.userAuth.user?.hasPassword !== false}
          accountFirstName={auth.userAuth.user?.firstName || ''}
          onUpdateFirstName={auth.handleUpdateFirstName}
          oidcLinked={auth.userAuth.user?.oidcLinked === true}
          onLinkOidc={providerAvailable && auth.userAuth.user?.oidcLinked === false ? async () => {
            try {
              await requestOidcLink(auth.userAuth.token)
              window.location.assign(oidcLinkUrl())
            } catch (error) {
              auth.setAccountError(getAccountErrorMessage(error, authOptions.oidc?.name || ''))
            }
          } : undefined}
          pendingTreeName={pendingSharedTreeName}
          onLogin={handleLogin}
          onRegister={handleRegister}
          onOpenTree={handleOpenTreeFromAccount}
          onStartTreeWizard={handleOpenTreeWizard}
          onLogout={handleLogout}
          onDeleteAccount={handleDeleteAccount}
          onBackToAccess={handleBackToAccess}
          onStartTree={canStartWithoutAccount && !auth.provisional && !pendingSharedTreeName ? handleStartWithoutAccount : undefined}
          onBackToTree={accountFromTree ? handleBackToTree : undefined}
          onUseDemo={handleUseDemo}
        />
      </div>
    )
  }

  const isEmptyTree = persons.length === 0
    && !!tree.treeContext.treeId
    && tree.canEditCurrentTree
    && tree.treeContext.accessMode !== 'demo'

  return (
    <div className="app">
      {/* Bannière de bienvenue (premier utilisateur, mode démo) */}
      {/* Arbre vide : le premier portrait, qu'on touche pour ajouter la première personne */}
      {isEmptyTree && <FirstPortraitButton onClick={() => { editMode.activate(); handleOpenAddPerson() }} />}
      {/* Recherche Expandable */}
      <ExpandableSearch
        results={search.results}
        hasResults={search.hasResults}
        onSearch={search.handleSearch}
        onClear={search.clearSearch}
        onResultClick={async (person) => {
          const fullPerson = persons.find(p => p.id === person.id)
          if (!fullPerson) return
          trackDemoInteraction('search')
          if (!(await chooseSelectedPerson(fullPerson))) return
          recentre(fullPerson.id)
          galaxyZoomApiRef.current?.focusPerson?.(fullPerson.id)
        }}
      />
      {auth.provisional && tree.bootState === 'ready' && tree.treeContext.accessMode === 'member' && !provisionalNoticeHidden
        && !keepSheet && !treeWizardVisible && !draftBannerVisible && !editMode.isActive && !tree.selectedPerson && (
        <ProvisionalNotice
          deletionAt={accountUser?.provisionalUntil || null}
          lateVisitAt={provisionalLateVisit}
          onKeep={() => setKeepSheet({ reason: 'notice' })}
          onDismiss={() => { setProvisionalNoticeHidden(true); try { sessionStorage.setItem(PROVISIONAL_NOTICE_HIDDEN_KEY, '1') } catch { return } }}
        />
      )}
      <DraftRestoreBanner
        visible={draftBannerVisible}
        draftTimestamp={editMode.draftTimestamp}
        onRestore={handleDraftRestore}
        onDiscard={handleDraftDiscard}
      />
      {/* Edit Mode Overlay */}
      <EditModeOverlay
        active={editMode.isActive && !familyPreview}
        role={userRole.isAdmin ? 'admin' : 'contributor'}
      />
      {/* Confirmation Modal (quitter mode édition avec draft) */}
      <EditConfirmModal
        visible={showConfirmModal}
        onContinue={handleConfirmContinue}
        onSaveAndQuit={handleConfirmSaveAndQuit}
        onDiscard={handleConfirmDiscard}
        demo={isDemoMode}
      />
      {/* Slide-in Ajouter Personne */}
      <AddPersonPanel
        visible={addPersonPanelVisible && (editMode.isActive || savesOnLeave)}
        persons={persons}
        loading={addPersonLoading}
        error={addPersonError}
        onSubmit={handleAddPersonSubmit}
        onClose={handleCloseAddPerson}
        prefill={addPersonPrefill}
        onWhoSees={() => setWhoSeesVisible(true)}
        discreetByDefault={Boolean(livingPrivacy?.discreetByDefault)}
        onOpenPerson={(person) => {
          trackAppEvent('duplicate_opened', { tree_id: opaqueTreeId })
          setAddPersonPanelVisible(false)
          handlePersonSelect(person)
        }}
      />
      <FamilyAsk
        open={Boolean(askView) && !tree.selectedPerson && !tree.selectedMedia && !media.mediaManagerState.visible}
        title={askView?.title}
        asker={askView?.asker}
        recipient={askView?.recipient}
        rows={askView?.rows}
        questions={askView?.questions}
        guestName={askView?.guestName}
        askName={!askView?.recipient && !askView?.guestName && !auth.userAuth.token && !visitorName}
        chipsFor={(person) => [...new Set([person, ...kinGraph.getPartners(person.id), ...getChildren(person.id), ...getParents(person.id)])].slice(0, 5)}
        everyone={persons}
        onPhoto={sendAskPhoto}
        onFaces={sendAskFaces}
        onMemory={sendAskMemory}
        onForward={forwardAsk}
        onClose={endAsk}
      />
      <FamilyWelcome
        visible={familyWelcomeVisible && !souvenirPickerVisible}
        treeName={tree.treeContext.treeName}
        askName={!auth.userAuth.token}
        onLook={closeFamilyWelcome}
      />
      {!tree.selectedPerson && !tree.selectedMedia && !media.mediaManagerState.visible && !souvenirPickerVisible && (
        <SelfAsk open={selfAskOpen} candidates={selfCandidates} people={persons} previewId={selfShownId} parentsOf={(person) => getParents(person.id)} onPreview={setSelfPreviewId} onConfirm={answerSelfAsk} onDecline={() => answerSelfAsk(null)} />
      )}
      <SouvenirPicker
        visible={souvenirPickerVisible}
        persons={persons}
        homeId={me.homeId}
        onPick={handleSouvenirPick}
        onAddPerson={handleSouvenirPickerAddPerson}
        onClose={() => setSouvenirPickerVisible(false)}
      />
      <Toaster />
      {familyPreview ? (
        <div className="lvd-preview-bar" role="status">
          <EyeOff size={16} strokeWidth={2} aria-hidden="true" />
          <span>{t('Vous voyez l’arbre comme la famille')}</span>
          <button type="button" className="pz-btn pz-btn--sm" onClick={endFamilyPreview}>{t('Revenir')}</button>
        </div>
      ) : (
      <ContextualNavbar
        userRole={userRole}
        pendingContributions={contrib.contribState.sessions?.length || 0}
        editModeActive={editMode.isActive}
        trees={auth.accountTrees}
        activeTreeId={tree.treeContext.treeId}
        onEditClick={handleEditToggle}
        onAddPersonClick={handleOpenAddPerson}
        onAddSouvenirClick={isFamilyVisitor || userRole.isAdmin ? handleOpenSouvenirPicker : undefined}
        onSearchClick={isFamilyVisitor || userRole.isAdmin ? () => setSearchPanelVisible(true) : undefined}
        helpUrl={HELP_URL}
        onContributionsClick={userRole.isAdmin ? contrib.handleOpenContributionPanel : undefined}
        onInviteClick={userRole.isAdmin ? () => handleShareClick('add_menu') : undefined}
        onAskFamilyClick={userRole.isAdmin ? () => handleShareClick('ask_menu', 'ask') : undefined}
        onTreeSelect={handleOpenTreeFromAccount}
        onCreateTree={handleOpenTreeWizard}
        onProfileClick={handleUseAccount}
        canRegister={registrationOpen}
        signupPrompts={signupPrompts}
        onAccountClick={() => (auth.provisional ? setKeepSheet({ reason: 'menu' }) : setAccountPanelVisible(true))}
        provisional={auth.provisional}
        onSettingsClick={() => setAdminPanelVisible(true)}
        onWhoSeesClick={() => setWhoSeesVisible(true)}
        onLogout={handleLogout}
        userDisplayName={accountDisplayName}
        userEmail={accountEmail}
        userAvatarPhoto={accountAvatarPhoto}
        userAvatarCrop={me.self?.avatarCrop ?? null}
        linkedPersonName={me.self ? fullNameLabel(me.self, { unknown: false }) : ''}
        activeTreeName={activeAccountTreeName}
        annotationTools={editMode.isActive ? {
          activeTool: annot.activeTool,
          onToolChange: annot.setActiveTool,
          currentStyle: annot.currentStyle,
          onStyleChange: annot.setCurrentStyle,
          selectedAnnotationId: annot.selectedAnnotationId,
          selectedSticker: annot.selectedSticker,
          onStickerSelect: annot.setSelectedSticker,
          onDelete: annot.deleteSelectedAnnotation,
          isDragging: annot.isDragging,
          isOverTrash: annot.isOverTrash,
          onPhotoFileSelected: handleAnnotationPhotoFile,
        } : null}
        kinTarget={kinTarget}
        kinChoices={kinChoicesFor(kinTarget)}
        getKinPeople={getKinPeople}
        onKinAdd={(type, person) => openKinForm({ type, person })}
        onKinTargetChange={(person) => setKinTargetId(String(person.id))}
        addHint={userRole.isOwner && !isDemoMode && tree.bootState === 'ready' ? (persons.length < 10 ? 'add' : 'share') : null}
      />
      )}
      <Galaxy
        onPersonSelect={handlePersonSelect}
        onMediaSelect={handleMediaSelectFresh}
        // La famille reconnue (« C'est vous ? », puis « C'est moi ») ressort comme une personne sélectionnée
        selectedPersonId={tree.selectedPerson?.id || selfShownId || null}
        selfPersonId={me.selfId}
        searchHighlightIds={search.matchedPersonIds}
        graphRevision={tree.graphRevision}
        annotationHandlers={editMode.isActive && !familyPreview ? annot : null}
        transformReadRef={galaxyTransformReadRef}
        zoomApiRef={galaxyZoomApiRef}
        focusPersonId={centreView.centreId}
        depth={depth}
        onRecentre={recentre}
        assetRevision={tree.assetRevision}
        reorderEnabled={canReorderSiblings}
        onReorderSiblings={handleReorderSiblings}
        fullNames={tree.treeContext.surnameShown}
        surnameUppercase={tree.treeContext.surnameUppercase}
        portraitShape={tree.treeContext.portraitShape}
        annotationViewRef={annotationViewRef}
        onAnnotationsAnchored={persistAnnotationAnchors}
        ghosts={familyPreview ? null : ghosts}
      />
      {centreView.home && tree.bootState === 'ready' && (
        <CentreBar
          home={centreView.home}
          current={centreView.current}
          depth={depth}
          onDepthChange={setDepth}
          lowered={editMode.isActive}
          total={persons.length}
          onRecentre={recentre}
          onFrame={(id) => galaxyZoomApiRef.current?.frame?.(id)}
          onLeave={() => chooseSelectedPerson(null)}
        />
      )}
      <ZoomControl zoomApiRef={galaxyZoomApiRef} />
      {selectedGhost && !tree.selectedPerson && !familyPreview && (
        <ProposalCard
          person={selectedGhost}
          summary={selectedGhost.ghost?.summary || ''}
          review={userRole.isAdmin && selectedGhost.ghost?.source === 'pending' ? reviewFromTree(selectedGhost.ghost.sessionId) : null}
          onClose={() => setSelectedGhost(null)}
        />
      )}
      {tree.selectedPerson && (
        <PersonCard
          person={tree.selectedPerson}
          onCentre={String(tree.selectedPerson.id) === String(centreView.centreId) ? undefined : recentre}
          kin={kinShown(tree.selectedPerson.id)}
          onWhoSees={() => setWhoSeesVisible(true)}
          onUndoable={undoable.start}
          onClose={() => chooseSelectedPerson(null)}
          onMediaSelect={handleMediaSelectFresh}
          saveOnLeaveRef={personSaveOnLeaveRef}
          editMode={editMode.isActive && !familyPreview}
          canManageMedia={(tree.canSubmitContribution || tree.canEditCurrentTree) && !familyPreview}
          onManageMedia={media.handleOpenMediaManager}
          onAvatarUpload={tree.canEditCurrentTree ? handlePersonAvatarUpload : undefined}
          onAvatarDelete={tree.canEditCurrentTree ? handlePersonAvatarDelete : undefined}
          onAvatarCrop={tree.canEditCurrentTree ? handlePersonAvatarCrop : undefined}
          treeId={tree.treeContext.treeId || null}
          immichToken={tree.treeContext.accessToken || auth.userAuth.token}
          onImmichChange={tree.canEditCurrentTree ? handleImmichChange : undefined}
          avatarActionLoading={avatarActionState.loading}
          avatarActionError={avatarActionState.error}
          isAdmin={userRole.isAdmin && !familyPreview}
          onSave={handlePersonSave}
          onDelete={handlePersonDelete}
          onAddRelation={handleAddRelation}
          onRemoveRelation={handleRemoveRelation}
          onSetParentage={handleSetParentage}
          pendingParentage={pendingParentage[String(tree.selectedPerson.id)] ?? null}
          onCreateRelative={(tree.canEditCurrentTree || tree.canSubmitContribution || isDemoMode) && !familyPreview ? handleCreateRelative : null}
          proposals={familyPreview ? [] : ghosts?.proposals.get(String(tree.selectedPerson.id)) || []}
          proposalReview={userRole.isAdmin && !familyPreview ? (patch) => (patch.ghost.source === 'pending' ? reviewFromTree(patch.ghost.sessionId) : null) : null}
          relationActionLoading={relationFeedback.loading}
          relationActionError={relationFeedback.error}
          siblingPlace={siblingPlace}
          onMoveSibling={(delta) => galaxyZoomApiRef.current?.moveSibling?.(tree.selectedPerson.id, delta)}
          onUploadMomentFile={(tree.canEditCurrentTree || tree.canSubmitContribution) && !familyPreview ? media.uploadMomentFile : undefined}
          onMomentSaved={media.refreshMomentMedia}
          onOpenPerson={async (personId) => {
            const target = persons.find((p) => String(p.id) === String(personId))
            if (!target || !(await chooseSelectedPerson(target))) return
            recentre(target.id)
            galaxyZoomApiRef.current?.focusPerson?.(target.id)
          }}
          onQuickEdit={((tree.canEditCurrentTree && userRole.isAdmin) || tree.canSubmitContribution) && !isDemoMode && !familyPreview ? handleEditToggle : undefined}
        />
      )}
      {/* Crayon de modification masqué en démo : rien n'y est enregistré */}
      {tree.selectedMedia && (
        <MediaViewer
          media={tree.selectedMedia.media}
          person={tree.selectedMedia.person}
          onClose={() => tree.setSelectedMedia(null)}
          canEdit={Boolean(tree.canEditCurrentTree && editMode.isActive && !isDemoMode)}
          onLoadLifeEvents={() => media.loadPersonLifeEvents(tree.selectedMedia.person.id)}
          onSave={async (payload) => {
            const { person, media: current } = tree.selectedMedia
            await media.handleUpdatePersonMedia(person.id, current.id, payload)
            // Le rafraîchissement de l'arbre referme la visionneuse : on la rouvre sur le souvenir modifié
            tree.setSelectedMedia({
              person,
              media: { ...current, label: payload.caption, lifeEventId: payload.lifeEventId },
            })
          }}
          getPerson={(id) => persons.find((p) => p.id === id) || null}
          allPersons={persons}
          canTag={Boolean((tree.canEditCurrentTree || tree.canSubmitContribution) && !isDemoMode)}
          onSavePeople={async (people) => {
            const { person, media: current } = tree.selectedMedia
            const result = await media.handleUpdateMediaPeople(person.id, current.id, people)
            // Appliqué tout de suite (administrateur) : la visionneuse rouvre le souvenir avec ses personnes
            if (result?.status === 'approved') tree.setSelectedMedia({ person, media: { ...current, people: result.people ?? people } })
            return result
          }}
          onOpenPerson={async (personId) => {
            const target = persons.find((p) => p.id === personId)
            if (!target) return
            tree.setSelectedMedia(null)
            if (!(await chooseSelectedPerson(target))) return
            recentre(target.id)
            galaxyZoomApiRef.current?.focusPerson?.(target.id)
          }}
        />
      )}
      <MediaManagerPanel
        treeId={tree.treeContext.treeId}
        token={tree.treeContext.accessToken || auth.userAuth.token}
        visible={media.mediaManagerState.visible}
        person={tree.selectedPerson}
        medias={media.selectedPersonMedias}
        loading={media.mediaManagerState.loading}
        errorMessage={media.mediaManagerState.error}
        canManage={tree.canEditCurrentTree}
        allPersons={persons}
        getPerson={(id) => persons.find((p) => p.id === id) || null}
        onClose={media.handleCloseMediaManager}
        onSent={() => {
          media.handleCloseMediaManager()
          notifySent()
        }}
        onUpload={media.handleUploadPersonMedia}
        onMove={media.handleMovePersonMedia}
        onDelete={handleMediaDelete}
      />
      <ContributionPanel
        visible={contrib.contribState.visible}
        treeId={tree.treeContext.treeId}
        canModerate={tree.canEditCurrentTree}
        loading={contrib.contribState.loading}
        errorMessage={contrib.contribState.error}
        sessions={contrib.contribState.sessions}
        reviewingSessionId={contrib.contribState.reviewingSessionId}
        onClose={contrib.handleCloseContributionPanel}
        onRefresh={contrib.refreshContributionSessions}
        onReviewSession={reviewProposal}
        onShowPerson={(personId) => { contrib.handleCloseContributionPanel(); handlePersonSelect(personId) }}
        onMakePortrait={handleMakePortrait}
      />
      <AskFamilyDialog
        visible={askDialogOpen && Boolean(askPeople) && askList !== null}
        recipients={askPeople?.close}
        everyone={askPeople?.everyone}
        people={persons}
        relativesFor={askRelativesFor}
        describe={describeForAsker}
        kinOf={askerKin}
        isParents={(about, recipientId) => areParents(about, recipientId ?? me.homeId, getParents)}
        buildLink={createAskLink}
        treeLink={treeShareLink}
        follows={askFollows}
        mediaUrl={askMediaUrl}
        onReview={reviewAskAnswer}
        onRenew={renewAskLink}
        onSent={markAskSent}
        onClose={() => setContribInviteState((current) => ({ ...current, visible: false }))}
      />
      <InviteDialog
        visible={contribInviteState.visible === 'invite'}
        treeId={tree.treeContext.treeId}
        shareUrl={contribInviteState.shareUrl}
        knownPassword={contribInviteState.knownPasswords.share}
        saving={contribInviteState.loading}
        error={contribInviteState.error}
        message={contribInviteState.message}
        seasonal={signupPrompts}
        onClose={() => setContribInviteState((current) => ({ ...current, visible: false }))}
        onRotatePassword={handleContributionPasswordRotate}
        onRememberPassword={handleContributionPasswordRemember}
        onWhoSees={() => setWhoSeesVisible(true)}
        livingPrivacy={livingPrivacy}
        livingCount={contribInviteState.visible === 'invite' ? persons.filter((person) => isLiving(person)).length : 0}
        discreetCount={contribInviteState.visible === 'invite' ? discreetCount(persons) : 0}
        onChooseLiving={() => setLivingVisible(true)}
        onAnswerLiving={answerLivingProposal}
      />
      <WhoSeesDialog visible={whoSeesVisible} onClose={() => setWhoSeesVisible(false)} />
      <LivingDialog
        visible={livingVisible && Boolean(livingPrivacy)}
        people={persons}
        onToggle={setPersonShownToFamily}
        onPreview={startFamilyPreview}
        onClose={() => setLivingVisible(false)}
      />
      <SearchSourcesPanel
        visible={searchPanelVisible}
        treeId={tree.treeContext.treeId}
        token={tree.treeContext.accessToken || auth.userAuth.token}
        persons={persons}
        // La famille ajoute aussi, en proposition que le propriétaire valide (même envoi qu'« Ajouter quelqu'un »)
        canApply={tree.canEditCurrentTree || tree.canSubmitContribution}
        proposes={!tree.canEditCurrentTree}
        onApply={async (personId, changes) => {
          await handlePersonSave(personId, changes)
        }}
        onCreate={handleAddPersonSubmit}
        createError={addPersonError}
        onClose={() => setSearchPanelVisible(false)}
      />
      <AccountPanel
        visible={accountPanelVisible}
        userDisplayName={accountDisplayName}
        userEmail={accountEmail}
        linkedPerson={me.self}
        selectedPersonId={me.selfId}
        people={persons}
        onSelectPerson={me.setSelf}
        onManageAccount={accountEmail ? () => handleUseAccount('login') : undefined}
        onClose={() => setAccountPanelVisible(false)}
      />
      <AdminPanel
        visible={adminPanelVisible}
        treeId={tree.treeContext.treeId}
        authToken={tree.treeContext.accessToken}
        isAdmin={userRole.isAdmin}
        isOwner={userRole.isOwner}
        currentUserId={auth.userAuth.user?.id || null}
        oidcName={authOptions.oidc?.name || ''}
        onTreeDeleted={handleTreeDeleted}
        onLeftTree={handleTreeDeleted}
        onOpenShare={() => { setAdminPanelVisible(false); handleShareClick('settings') }}
        onKeepRequired={auth.provisional ? () => { setAdminPanelVisible(false); setKeepSheet({ reason: 'manager' }) } : undefined}
        onTreeUpdated={(updated) => {
          if (updated) tree.setTreeContext((current) => ({ ...current, treeVisual: visualOf(updated) }))
          if (auth.userAuth.token) auth.loadAccountTrees(auth.userAuth.token).catch(() => {})
        }}
        onGedcomImported={handleGedcomImported}
        onOpenPhotoStart={() => { setAdminPanelVisible(false); openPhotoStart() }}
        livingCount={adminPanelVisible ? persons.filter((person) => isLiving(person)).length : 0}
        discreetCount={adminPanelVisible ? discreetCount(persons) : 0}
        onOpenLiving={livingPrivacy ? () => setLivingVisible(true) : null}
        onClose={() => setAdminPanelVisible(false)}
        surnameShown={tree.treeContext.surnameShown}
        onSurnameShownChange={(on) => tree.setTreeContext((current) => ({ ...current, surnameShown: on }))}
        surnameUppercase={tree.treeContext.surnameUppercase}
        onSurnameUppercaseChange={(on) => { setSurnameUppercase(on); tree.setTreeContext((current) => ({ ...current, surnameUppercase: on })) }}
        portraitShape={tree.treeContext.portraitShape}
        onPortraitShapeChange={(shape) => { setPortraitShape(shape); tree.setTreeContext((current) => ({ ...current, portraitShape: shape })) }}
      />
      <PhotoStartPanel
        visible={photoStart.visible}
        personsImported={photoStart.personsImported}
        photoRefs={photoStart.refs}
        mediaRefs={photoStart.mediaRefs}
        webPhotos={photoStart.webPhotos}
        bundledFiles={photoStart.bundledFiles}
        faces={photoStart.faces}
        onUploadOne={handlePhotoStartUploadOne}
        onBulkPlace={handlePhotoStartBulk}
        onBulkMedia={handlePhotoStartMedia}
        onRefsChange={(refs) => savePhotoRefs(tree.treeContext.treeId, refs)}
        onMediaRefsChange={(refs) => saveMediaRefs(tree.treeContext.treeId, refs)}
        onAskFamily={userRole.isAdmin ? () => { handlePhotoStartClose(); handleShareClick('photo_start', 'ask') } : undefined}
        onClose={handlePhotoStartClose}
      />
      {/* Annotation Toolbar (visible uniquement en mode édition) */}
      {editMode.isActive && (
        <AnnotationToolbar
          activeTool={annot.activeTool}
          onToolChange={annot.setActiveTool}
          currentStyle={annot.currentStyle}
          onStyleChange={annot.setCurrentStyle}
          selectedAnnotationId={annot.selectedAnnotationId}
          selectedAnnotation={annot.selectedAnnotation}
          selectedSticker={annot.selectedSticker}
          onStickerSelect={annot.setSelectedSticker}
          onDelete={annot.deleteSelectedAnnotation}
          onResizeSelected={annot.resizeSelected}
          onPhotoFileSelected={handleAnnotationPhotoFile}
          isDragging={annot.isDragging}
          isOverTrash={annot.isOverTrash}
        />
      )}
      {/* Text Input Overlay (saisie texte sur canvas) */}
      <TextInputOverlay
        textInputState={annot.textInputState}
        currentStyle={annot.currentStyle}
        onCommit={annot.commitTextInput}
        onCancel={annot.cancelTextInput}
      />
      {/* Onboarding premier arbre */}
      <TreeCreationWizard
        visible={treeWizardVisible}
        loading={treeWizardLoading}
        defaultFirstName={accountUser?.firstName || ''}
        initialStart={treeWizardStart}
        onClose={handleCloseTreeWizard}
        onSubmit={handleCreateTreeFromWizard}
      />
      {keepSheet && auth.provisional && (
        <KeepTreeSheet
          reason={keepSheet.reason}
          lastVisitAt={keepSheet.lastVisitAt || null}
          deletionAt={accountUser?.provisionalUntil || null}
          inApp={isInAppBrowser()}
          loading={auth.accountLoading}
          errorMessage={auth.accountError}
          providerErrorMessage={keepSheet.error || ''}
          passwordLogin={authOptions.passwordLogin !== false}
          oidcName={authOptions.oidc?.name || ''}
          onOidc={providerAvailable ? handleKeepWithProvider : undefined}
          onSubmit={handleKeepTree}
          onLogin={() => { answerKeepPrompt('login'); pendingKeepReasonRef.current = keepSheet.reason; setKeepSheet(null); handleUseAccount('login', 'garder') }}
          onClose={(how) => { answerKeepPrompt(keepSheet.reason === 'share' || keepSheet.reason === 'manager' ? 'cancel' : 'later', how); auth.clearAccountErrors(); setKeepSheet(null) }}
        />
      )}
    </div>
  )
}

export default App




