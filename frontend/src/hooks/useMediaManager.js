import { useEffect, useRef, useState } from 'react'
import { uploadPersonMedia, reorderPersonMedia, deletePersonMedia, updatePersonMedia, updateMediaPeople, fetchPersonLife, uploadMediaThumbnail } from '../api/treeApi'
import { getPersonMedias, setMediaThumbnail } from '../data/mockData'
import { fileToBase64, getAccountErrorMessage } from '../utils/errorMessages'
import { getUploadMimeType, resolveUploadMediaType, validateMediaFile } from '../utils/mediaUpload'
import { prepareImageForUpload } from '../utils/photoImport.js'
import { captureVideoFrame, isVideoFileMime, videoThumbnailField } from '../utils/videoFrame.js'
import { readContributorName, saveContributorName } from '../utils/contributorName'
import { toOpaqueTreeId, trackAppEvent } from '../utils/analytics'
import { sizeBucket } from '../utils/photoImport.js'
import { t } from '../i18n/index.js'

const thumbnailAttempts = new Set()

function noticeFor(created) {
  return created?.status === 'pending'
    ? t("Merci, c'est envoyé. Le souvenir apparaîtra dans la fiche quand la personne qui gère l'arbre l'aura accepté.")
    : ''
}

export function useMediaManager({
  canEditCurrentTree,
  canSubmitContribution,
  selectedPerson,
  treeContext,
  refreshCurrentTreeGraph,
  refreshTreeAndKeepSelection,
  bumpAssetRevision,
}) {
  const [mediaManagerState, setMediaManagerState] = useState({ visible: false, loading: false, error: '', notice: '' })

  const selectedPersonMedias = selectedPerson ? getPersonMedias(selectedPerson.id) : []

  const canUploadMedia = canEditCurrentTree || canSubmitContribution
  const uploadViaRef = useRef('card')

  const trackMemory = (created, type, via, { people = 0, proposal = true } = {}) => {
    const pending = created?.status === 'pending'
    const tree_id = toOpaqueTreeId(treeContext.treeId)
    trackAppEvent('memory_added', { type, by: canEditCurrentTree ? 'manager' : 'family', status: pending ? 'pending' : 'applied', via, people: sizeBucket(people), tree_id })
    if (pending && proposal) trackAppEvent('proposal_sent', { kind: 'memory', changes: 1, status: 'pending', tree_id })
  }

  const setUploadVia = (via) => { uploadViaRef.current = via }

  const missingThumbnailIds = canEditCurrentTree
    ? selectedPersonMedias
      .filter((media) => media.type === 'video' && !media.thumbUrl && media.url && isVideoFileMime(media.mimeType) && !thumbnailAttempts.has(media.id))
      .map((media) => media.id)
      .join(',')
    : ''
  useEffect(() => {
    if (!missingThumbnailIds || !treeContext.treeId || !treeContext.accessToken) return
    const { treeId, accessToken } = treeContext
    const pending = selectedPersonMedias.filter((media) => missingThumbnailIds.split(',').includes(media.id))
    pending.forEach((media) => thumbnailAttempts.add(media.id))
    ;(async () => {
      // Une vidéo après l'autre : le navigateur n'en décode qu'une à la fois
      for (const media of pending) {
        const thumbnailBase64 = await captureVideoFrame(media.url)
        if (!thumbnailBase64) continue
        try {
          const saved = await uploadMediaThumbnail(treeId, media.id, thumbnailBase64, accessToken)
          if (saved?.thumbUrlPath && setMediaThumbnail(media.id, saved.thumbUrlPath)) bumpAssetRevision?.()
        } catch {
          continue
        }
      }
    })()
  }, [missingThumbnailIds]) // eslint-disable-line react-hooks/exhaustive-deps

  const handleOpenMediaManager = () => {
    if (!canUploadMedia || !selectedPerson) {
      return
    }

    setMediaManagerState({ visible: true, loading: false, error: '', notice: '' })
  }

  const handleCloseMediaManager = () => {
    uploadViaRef.current = 'card'
    setMediaManagerState((current) => ({
      ...current,
      visible: false,
      error: '',
    }))
  }

  const refreshAfterMediaMutation = async (personId) => {
    if (typeof refreshTreeAndKeepSelection === 'function') {
      await refreshTreeAndKeepSelection(personId, { relayout: false })
      return
    }

    await refreshCurrentTreeGraph({ relayout: false })
  }

  const handleUploadPersonMedia = async ({
    file,
    caption,
    source = null,
    mediaType,
    citationText = '',
    youtubeUrl = null,
    submittedByLabel = null,
    people = [],
  }) => {
    if (!canUploadMedia || !selectedPerson || !treeContext.treeId || !treeContext.accessToken) {
      return false
    }

    const byLabel = submittedByLabel ? { submittedByLabel } : {}
    if (submittedByLabel) saveContributorName(submittedByLabel)

    const personId = selectedPerson.id

    if (mediaType === 'video' && youtubeUrl) {
      setMediaManagerState((current) => ({ ...current, loading: true, error: '', notice: '' }))
      try {
        const created = await uploadPersonMedia(
          treeContext.treeId,
          personId,
          {
            type: 'video',
            mimeType: 'video/youtube',
            youtubeUrl,
            caption: caption || null,
            source,
            ...byLabel,
          },
          treeContext.accessToken,
        )
        trackMemory(created, 'youtube', uploadViaRef.current)
        await refreshAfterMediaMutation(personId)
        setMediaManagerState((current) => ({ ...current, loading: false, error: '', notice: noticeFor(created) }))
        return true
      } catch (error) {
        setMediaManagerState((current) => ({ ...current, loading: false, error: getAccountErrorMessage(error) }))
        return false
      }
    }

    const resolvedType = resolveUploadMediaType(file, mediaType)
    const resolvedCitationText = String(citationText || caption || '').trim()
    if (resolvedType === 'photo') file = await prepareImageForUpload(file)
    const validationError = validateMediaFile(file, resolvedType, { citationText: resolvedCitationText })
    if (validationError) {
      setMediaManagerState((current) => ({
        ...current,
        loading: false,
        error: validationError,
      }))
      return false
    }

    setMediaManagerState((current) => ({
      ...current,
      loading: true,
      error: '',
      notice: '',
    }))

    try {
      let created = null
      if (resolvedType === 'citation') {
        created = await uploadPersonMedia(
          treeContext.treeId,
          personId,
          {
            type: 'citation',
            caption: resolvedCitationText,
            source,
            ...byLabel,
          },
          treeContext.accessToken,
        )
      } else {
        const dataBase64 = await fileToBase64(file)

        created = await uploadPersonMedia(
          treeContext.treeId,
          personId,
          {
            type: resolvedType,
            fileName: file.name || 'upload.jpg',
            mimeType: getUploadMimeType(file, resolvedType),
            sizeBytes: file.size,
            dataBase64,
            caption,
            source,
            ...(resolvedType === 'photo' && people.length ? { people } : {}),
            ...(await videoThumbnailField(file, resolvedType)),
            ...byLabel,
          },
          treeContext.accessToken,
        )
      }

      trackMemory(created, resolvedType, uploadViaRef.current, { people: resolvedType === 'photo' ? people.length : 0 })
      await refreshAfterMediaMutation(personId)

      setMediaManagerState((current) => ({
        ...current,
        loading: false,
        error: '',
        notice: noticeFor(created),
      }))
      return true
    } catch (error) {
      setMediaManagerState((current) => ({
        ...current,
        loading: false,
        error: getAccountErrorMessage(error),
      }))
      return false
    }
  }

  const uploadMomentFile = async (personId, file, { lifeEventId, caption = null, submittedByLabel = null } = {}) => {
    if (!canUploadMedia || !treeContext.treeId || !treeContext.accessToken) throw new Error(t('Action non autorisée.'))
    const type = resolveUploadMediaType(file, 'auto')
    if (type === 'photo') file = await prepareImageForUpload(file)
    const validationError = validateMediaFile(file, type, {})
    if (validationError) throw new Error(validationError)
    try {
      const created = await uploadPersonMedia(
        treeContext.treeId,
        personId,
        {
          type,
          fileName: file.name || 'fichier',
          mimeType: getUploadMimeType(file, type),
          sizeBytes: file.size,
          dataBase64: await fileToBase64(file),
          caption: caption || null,
          source: null,
          lifeEventId,
          ...(await videoThumbnailField(file, type)),
          ...(submittedByLabel ? { submittedByLabel } : {}),
        },
        treeContext.accessToken,
      )
      trackMemory(created, type, 'moment', { proposal: false })
      return created
    } catch (error) {
      throw new Error(getAccountErrorMessage(error), { cause: error })
    }
  }

  const refreshMomentMedia = (personId) => refreshAfterMediaMutation(personId)

  const handleMovePersonMedia = async (mediaId, direction) => {
    if (!canEditCurrentTree || !selectedPerson || !treeContext.treeId || !treeContext.accessToken) {
      return
    }

    const personId = selectedPerson.id

    const orderedIds = selectedPersonMedias.map((media) => media.id)
    const currentIndex = orderedIds.findIndex((id) => id === mediaId)
    if (currentIndex < 0) {
      return
    }

    const nextIndex = currentIndex + direction
    if (nextIndex < 0 || nextIndex >= orderedIds.length) {
      return
    }

    const reordered = [...orderedIds]
    const [moved] = reordered.splice(currentIndex, 1)
    reordered.splice(nextIndex, 0, moved)

    setMediaManagerState((current) => ({
      ...current,
      loading: true,
      error: '',
    }))

    try {
      await reorderPersonMedia(treeContext.treeId, personId, reordered, treeContext.accessToken)
      await refreshAfterMediaMutation(personId)
      setMediaManagerState((current) => ({
        ...current,
        loading: false,
      }))
    } catch (error) {
      setMediaManagerState((current) => ({
        ...current,
        loading: false,
        error: getAccountErrorMessage(error),
      }))
    }
  }

  const handleDeletePersonMedia = async (mediaId) => {
    if (!canEditCurrentTree || !selectedPerson || !treeContext.treeId || !treeContext.accessToken) {
      return
    }

    const personId = selectedPerson.id

    setMediaManagerState((current) => ({
      ...current,
      loading: true,
      error: '',
    }))

    try {
      await deletePersonMedia(treeContext.treeId, personId, mediaId, treeContext.accessToken)
      await refreshAfterMediaMutation(personId)
      setMediaManagerState((current) => ({
        ...current,
        loading: false,
      }))
    } catch (error) {
      setMediaManagerState((current) => ({
        ...current,
        loading: false,
        error: getAccountErrorMessage(error),
      }))
    }
  }

  const handleUpdatePersonMedia = async (personId, mediaId, payload) => {
    if (!canEditCurrentTree || !treeContext.treeId || !treeContext.accessToken) {
      throw new Error('forbidden')
    }

    await updatePersonMedia(treeContext.treeId, personId, mediaId, payload, treeContext.accessToken)
    await refreshAfterMediaMutation(personId)
  }

  const handleUpdateMediaPeople = async (ownerPersonId, mediaId, people) => {
    if (!canUploadMedia || !treeContext.treeId || !treeContext.accessToken) {
      throw new Error('forbidden')
    }
    const name = canEditCurrentTree ? '' : readContributorName()
    const result = await updateMediaPeople(
      treeContext.treeId,
      mediaId,
      { people, ...(name ? { submittedByLabel: name } : {}) },
      treeContext.accessToken,
    )
    if (result?.status === 'pending') trackAppEvent('proposal_sent', { kind: 'people', changes: sizeBucket(people.length), status: 'pending', tree_id: toOpaqueTreeId(treeContext.treeId) })
    if (result?.status === 'approved') await refreshAfterMediaMutation(ownerPersonId)
    return result
  }

  const loadPersonLifeEvents = (personId) => fetchPersonLife(treeContext.treeId, personId, treeContext.accessToken)

  const resetMediaManager = () => {
    setMediaManagerState({ visible: false, loading: false, error: '' })
  }

  return {
    mediaManagerState,
    selectedPersonMedias,
    handleOpenMediaManager,
    handleCloseMediaManager,
    handleUploadPersonMedia,
    handleMovePersonMedia,
    uploadMomentFile,
    setUploadVia,
    refreshMomentMedia,
    handleDeletePersonMedia,
    handleUpdatePersonMedia,
    handleUpdateMediaPeople,
    loadPersonLifeEvents,
    resetMediaManager,
  }
}
