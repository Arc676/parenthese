import { useState } from 'react'
import {
  confirmOidcClaim,
  deleteAccount,
  exchangeOidcCode,
  fetchAccountProfile,
  fetchLastOpenedTree,
  keepProvisionalAccount,
  loginUser,
  logoutUser,
  registerUser,
  resetPassword,
  startProvisionalAccount,
  resumeProvisionalSession,
  updateAccountFirstName,
  updateLastOpenedTree,
} from '../api/authApi'
import { listTrees } from '../api/treeApi'
import { getSource, mergeIdentity, toErrorCode, trackAppEvent } from '../utils/analytics'
import { getAccountDeletionErrorMessage, getAccountErrorMessage } from '../utils/errorMessages'
import { clearAccountLocalData } from '../utils/localHygiene.js'
import { t } from '../i18n/index.js'

const USER_TOKEN_STORAGE_KEY = 'user_auth_token'
const USER_PROFILE_STORAGE_KEY = 'user_auth_profile'

function saveUserProfile(user) {
  if (!user) {
    localStorage.removeItem(USER_PROFILE_STORAGE_KEY)
    return
  }

  localStorage.setItem(USER_PROFILE_STORAGE_KEY, JSON.stringify(user))
}

function loadUserProfile() {
  const raw = localStorage.getItem(USER_PROFILE_STORAGE_KEY)
  if (!raw) {
    return null
  }

  try {
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? parsed : null
  } catch {
    return null
  }
}

export function useAuth() {
  const [userAuth, setUserAuth] = useState({ token: '', user: loadUserProfile() })
  const [accountTrees, setAccountTrees] = useState([])
  const [lastOpenedTree, setLastOpenedTree] = useState(null)
  const [accountLoading, setAccountLoading] = useState(false)
  const [accountError, setAccountError] = useState('')
  const [providerError, setProviderError] = useState('')

  const authenticated = Boolean(userAuth.token)
  const provisional = authenticated && userAuth.user?.provisional === true

  const clearAccountErrors = () => {
    setAccountError('')
    setProviderError('')
  }

  const refreshAccountProfile = async (token) => {
    try {
      const response = await fetchAccountProfile(token)
      if (!response?.user) return
      const merged = { ...(loadUserProfile() || {}), ...response.user }
      saveUserProfile(merged)
      setUserAuth((current) => (current.token === token ? { ...current, user: merged } : current))
    } catch {
      return
    }
  }

  const loadAccountTrees = async (token) => {
    const [response] = await Promise.all([listTrees(token), refreshAccountProfile(token)])
    const trees = Array.isArray(response?.trees) ? response.trees : []
    const lastTree = response?.lastOpenedTree || null
    setAccountTrees(trees)
    setLastOpenedTree(lastTree)
    return { trees, lastOpenedTree: lastTree }
  }

  const openSession = async (token, user, measure = {}) => {
    const previous = loadUserProfile()
    if (previous?.provisional === true && user?.provisional !== true) {
      mergeIdentity(previous.id, user?.id)
      trackAppEvent('account_kept', { method: measure.method || 'password', reason: measure.keepReason || 'menu', joined_existing: Boolean(user?.id && previous.id && user.id !== previous.id), source: getSource() })
    } else if (measure.method && measure.method !== 'register') {
      trackAppEvent('signed_in', { method: measure.method, from: measure.from || 'account' })
    }
    localStorage.setItem(USER_TOKEN_STORAGE_KEY, token)
    saveUserProfile(user || null)
    setUserAuth({ token, user })
    await Promise.all([
      loadAccountTrees(token),
      fetchLastOpenedTree(token).then((lastTree) => {
        if (lastTree) setLastOpenedTree(lastTree)
      }).catch(() => {}),
    ])
  }

  // Depuis un arbre provisoire, la session part avec la connexion : l'arbre rejoint le compte retrouvé
  const handleLogin = (email, password, measure = {}) => signIn(() => loginUser(email, password, provisional ? userAuth.token : ''), { ...measure, method: 'login' })

  const handleOidcExchange = (code, measure = {}) => signIn(() => exchangeOidcCode(code), { ...measure, method: 'oidc' })

  const handleOidcClaim = (code) => signIn(() => confirmOidcClaim(code), { method: 'oidc', from: 'claim' })

  const handlePasswordReset = (token, password) => signIn(() => resetPassword(token, password), { method: 'reset' })

  const signIn = async (request, measure) => {
    const wasProvisional = loadUserProfile()?.provisional === true
    setAccountLoading(true)
    clearAccountErrors()

    try {
      const result = await request()
      const storedProfile = loadUserProfile()
      const mergedUser = {
        ...(storedProfile && storedProfile.email === result.user?.email ? storedProfile : {}),
        ...(result.user || {}),
      }
      await openSession(result.token, mergedUser, measure)
      return true
    } catch (error) {
      trackAppEvent(wasProvisional ? 'keep_failed' : 'sign_in_failed', { method: measure.method, ...(wasProvisional ? { reason: measure.keepReason || 'menu' } : { from: measure.from || 'account' }), error: toErrorCode(error) })
      setAccountError(getAccountErrorMessage(error))
      return false
    } finally {
      setAccountLoading(false)
    }
  }

  const handleRegister = async (firstName, email, password, invitationToken) => {
    setAccountLoading(true)
    clearAccountErrors()

    try {
      const result = await registerUser(firstName, email, password, invitationToken)
      const mergedUser = {
        ...(result.user || {}),
        firstName: firstName || result.user?.firstName || '',
      }
      await openSession(result.token, mergedUser, { method: 'register' })
      return true
    } catch (error) {
      setAccountError(getAccountErrorMessage(error))
      return false
    } finally {
      setAccountLoading(false)
    }
  }

  const handleStartProvisional = async (firstName) => {
    const result = await startProvisionalAccount(firstName)
    localStorage.setItem(USER_TOKEN_STORAGE_KEY, result.token)
    saveUserProfile(result.user)
    setUserAuth({ token: result.token, user: result.user })
    return result.token
  }

  // Renvoie la visite d'avant, ou null sans arbre provisoire. Un arbre effacé entre-temps vide la session gardée.
  const resumeProvisional = async () => {
    const stored = restoreUserToken()
    if (stored && loadUserProfile()?.provisional !== true) return null
    try {
      const result = await resumeProvisionalSession(stored || '')
      localStorage.setItem(USER_TOKEN_STORAGE_KEY, result.token)
      saveUserProfile(result.user)
      setUserAuth({ token: result.token, user: result.user })
      return { lastVisitAt: result.lastVisitAt || null }
    } catch (error) {
      if (stored && error?.status === 401) clearStoredUserToken()
      return null
    }
  }

  const handleKeep = async (email, password, keepReason = 'menu') => {
    setAccountLoading(true)
    clearAccountErrors()
    try {
      const result = await keepProvisionalAccount(userAuth.token, email, password)
      await openSession(result.token, { ...(userAuth.user || {}), ...result.user }, { method: 'password', keepReason })
      return true
    } catch (error) {
      trackAppEvent('keep_failed', { method: 'password', reason: keepReason, error: toErrorCode(error) })
      setAccountError(getAccountErrorMessage(error))
      return false
    } finally {
      setAccountLoading(false)
    }
  }

  const handleLogout = async () => {
    const token = userAuth.token
    setAccountLoading(true)
    clearAccountErrors()

    try {
      if (token) {
        await logoutUser(token)
      }
    } catch {
      setAccountError('')
    } finally {
      localStorage.removeItem(USER_TOKEN_STORAGE_KEY)
      clearAccountLocalData()
      setUserAuth({ token: '', user: null })
      setAccountTrees([])
      setLastOpenedTree(null)
      setAccountLoading(false)
    }
  }

  const restoreUserToken = () => localStorage.getItem(USER_TOKEN_STORAGE_KEY)

  const clearStoredUserToken = () => {
    localStorage.removeItem(USER_TOKEN_STORAGE_KEY)
    localStorage.removeItem(USER_PROFILE_STORAGE_KEY)
    setUserAuth({ token: '', user: null })
    setAccountTrees([])
    setLastOpenedTree(null)
  }

  const handleDeleteAccount = async (confirmation) => {
    const token = userAuth.token
    if (!token) {
      return getAccountDeletionErrorMessage({ status: 401 })
    }

    try {
      await deleteAccount(token, confirmation)
    } catch (error) {
      return getAccountDeletionErrorMessage(error, confirmation)
    }

    clearStoredUserToken()
    clearAccountLocalData()
    return null
  }

  const handleUpdateFirstName = async (firstName) => {
    const token = userAuth.token
    try {
      const response = await updateAccountFirstName(token, firstName)
      const merged = { ...(loadUserProfile() || {}), firstName: response.user.firstName }
      saveUserProfile(merged)
      setUserAuth((current) => (current.token === token ? { ...current, user: merged } : current))
      return null
    } catch {
      return t('Votre prénom n’a pas pu être enregistré. Réessayez.')
    }
  }

  const persistLastOpenedTree = async (payload) => {
    if (!userAuth.token) {
      return null
    }

    try {
      const updated = await updateLastOpenedTree(userAuth.token, payload)
      if (updated) setLastOpenedTree(updated)
      return updated
    } catch {
      return null
    }
  }

  return {
    userAuth, setUserAuth,
    accountTrees,
    lastOpenedTree,
    accountLoading, setAccountLoading,
    accountError, setAccountError,
    providerError, setProviderError,
    clearAccountErrors,
    authenticated,
    provisional,
    loadAccountTrees,
    handleLogin,
    handleRegister,
    handleStartProvisional,
    handleKeep,
    resumeProvisional,
    handleOidcExchange,
    handleOidcClaim,
    handlePasswordReset,
    handleLogout,
    handleDeleteAccount,
    handleUpdateFirstName,
    restoreUserToken,
    restoreUserProfile: loadUserProfile,
    clearStoredUserToken,
    persistLastOpenedTree,
  }
}
