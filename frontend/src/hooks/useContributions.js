import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  fetchContributionStatus,
  listContributionSessions,
  submitContributionSession,
  reviewContributionSession,
} from '../api/treeApi'
import { forgetSentProposal, readSentProposals, rememberSentProposal } from '../utils/sentProposals'
import { getAccountErrorMessage } from '../utils/errorMessages'
import { toOpaqueTreeId, trackAppEvent } from '../utils/analytics'
import { t } from '../i18n/index.js'

const EMPTY_CONTRIB_STATE = {
  visible: false,
  loading: false,
  error: '',
  sessions: [],
  reviewingSessionId: '',
  errorSessionId: '',
}

export function useContributions({ canEditCurrentTree, canSubmitContribution, treeContext, refreshCurrentTreeGraph }) {
  const [contribState, setContribState] = useState({ ...EMPTY_CONTRIB_STATE })
  const [asideIds, setAsideIds] = useState(() => new Set())
  const setAside = useCallback((sessionId, aside) => {
    setAsideIds((current) => {
      const next = new Set(current)
      if (aside) next.add(sessionId)
      else next.delete(sessionId)
      return next
    })
  }, [])
  const shownState = useMemo(() => (asideIds.size
    ? { ...contribState, sessions: contribState.sessions.filter((session) => !asideIds.has(session.id)) }
    : contribState), [contribState, asideIds])

  // Pastille « Propositions à relire » : le compte se charge dès que le propriétaire ouvre son arbre, et se
  // remet à jour quand il revient sur l'onglet, sans attendre qu'il ouvre le panneau des propositions
  const { treeId, accessToken } = treeContext
  useEffect(() => {
    if (!canEditCurrentTree || !treeId || !accessToken) return undefined
    let cancelled = false
    const load = async () => {
      try {
        const sessions = await listContributionSessions(treeId, accessToken, 'pending')
        if (!cancelled) setContribState((current) => ({ ...current, sessions }))
      } catch {
        // Le panneau affichera l'erreur s'il est ouvert ; la pastille reste telle quelle
      }
    }
    load()
    const onVisible = () => { if (document.visibilityState === 'visible') load() }
    document.addEventListener('visibilitychange', onVisible)
    return () => { cancelled = true; document.removeEventListener('visibilitychange', onVisible) }
  }, [canEditCurrentTree, treeId, accessToken])

  // Ce que la famille a envoyé, gardé dans son navigateur jusqu'à la relecture : dessiné en fantôme « En attente »
  // (utils/ghosts.js). Chaque proposition est revérifiée au chargement et au retour sur l'onglet.
  const [sentProposals, setSentProposals] = useState([])
  const refreshSentProposals = useCallback(async () => {
    if (!treeId || !accessToken || canEditCurrentTree) { setSentProposals([]); return }
    const stored = readSentProposals(treeId)
    setSentProposals(stored)
    const stillPending = []
    for (const proposal of stored) {
      try {
        const status = await fetchContributionStatus(treeId, proposal.sessionId, accessToken)
        if (status === 'pending') stillPending.push(proposal)
        else forgetSentProposal(treeId, proposal.sessionId)
      } catch (error) {
        // Introuvable : relue puis effacée, ou d'un autre arbre. Hors ligne : on la garde
        if (error?.status === 404) forgetSentProposal(treeId, proposal.sessionId)
        else stillPending.push(proposal)
      }
    }
    setSentProposals(stillPending)
  }, [treeId, accessToken, canEditCurrentTree])
  useEffect(() => {
    refreshSentProposals()
    const onVisible = () => { if (document.visibilityState === 'visible') refreshSentProposals() }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [refreshSentProposals])

  const resetContribState = () => {
    setContribState({ ...EMPTY_CONTRIB_STATE })
  }

  const refreshContributionSessions = async () => {
    if (!canEditCurrentTree || !treeContext.treeId || !treeContext.accessToken) {
      setContribState((current) => ({
        ...current,
        loading: false,
        error: '',
        sessions: [],
      }))
      return
    }

    setContribState((current) => ({
      ...current,
      loading: true,
      error: '',
    }))

    try {
      const sessions = await listContributionSessions(treeContext.treeId, treeContext.accessToken, 'pending')
      setContribState((current) => ({
        ...current,
        loading: false,
        sessions,
      }))
    } catch (error) {
      setContribState((current) => ({
        ...current,
        loading: false,
        error: getAccountErrorMessage(error),
      }))
    }
  }

  const handleOpenContributionPanel = async () => {
    if (!canEditCurrentTree) {
      return
    }

    setContribState((current) => ({
      ...current,
      visible: true,
      error: '',
    }))

    if (canEditCurrentTree) {
      await refreshContributionSessions()
    }
  }

  const handleCloseContributionPanel = () => {
    setContribState((current) => ({
      ...current,
      visible: false,
      error: '',
      reviewingSessionId: '',
    }))
  }

  const handleSubmitContributionSession = async (payload) => {
    if (!treeContext.treeId || !treeContext.accessToken || !canSubmitContribution) {
      return { ok: false, error: t('Soumission non autorisée.') }
    }

    try {
      const result = await submitContributionSession(treeContext.treeId, payload, treeContext.accessToken)
      trackAppEvent('proposal_sent', {
        changes: Array.isArray(payload.changes) ? payload.changes.length : 0,
        status: result?.session?.status || 'pending',
        tree_id: toOpaqueTreeId(treeContext.treeId),
      })

      if (result?.session?.status === 'approved') {
        await refreshCurrentTreeGraph()
      } else if (result?.session?.id && !canEditCurrentTree) {
        rememberSentProposal(treeContext.treeId, {
          sessionId: result.session.id,
          label: payload.submittedByLabel || null,
          createdAt: result.session.createdAt || new Date().toISOString(),
          changes: payload.changes,
        })
        setSentProposals(readSentProposals(treeContext.treeId))
      }

      if (canEditCurrentTree) {
        await refreshContributionSessions()
      }
      return { ok: true }
    } catch (error) {
      return { ok: false, error: getAccountErrorMessage(error) }
    }
  }

  const handleReviewContributionSession = async (sessionId, reviewPayload, from = 'panel', { keepalive = false } = {}) => {
    if (!canEditCurrentTree || !treeContext.treeId || !treeContext.accessToken) {
      return
    }

    setContribState((current) => ({
      ...current,
      reviewingSessionId: sessionId,
      error: '',
      errorSessionId: '',
    }))

    try {
      await reviewContributionSession(
        treeContext.treeId,
        sessionId,
        reviewPayload,
        treeContext.accessToken,
        { keepalive },
      )

      trackAppEvent('proposal_reviewed', { decision: reviewPayload.decision, from, partial: Boolean(reviewPayload.changeDecisions?.length), tree_id: toOpaqueTreeId(treeContext.treeId) })
      if (keepalive) return
      await refreshCurrentTreeGraph()

      await refreshContributionSessions()

      setContribState((current) => ({
        ...current,
        reviewingSessionId: '',
      }))
      return true
    } catch (error) {
      if (error?.payload?.error === 'contribution_session_already_reviewed') {
        await refreshCurrentTreeGraph().catch(() => {})
        await refreshContributionSessions()
      }
      setContribState((current) => ({
        ...current,
        reviewingSessionId: '',
        error: getAccountErrorMessage(error),
        errorSessionId: sessionId,
      }))
    }
  }

  return {
    contribState: shownState,
    setAside,
    resetContribState,
    handleOpenContributionPanel,
    handleCloseContributionPanel,
    refreshContributionSessions,
    handleSubmitContributionSession,
    handleReviewContributionSession,
    sentProposals,
    refreshSentProposals,
  }
}
