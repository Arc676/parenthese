import { t } from '../i18n/index.js'
import { gedcomTooLargeMessage } from './gedcomText.js'

export function getShareErrorMessage(error) {
  if (error?.status === 401) {
    return t('Mot de passe invalide ou accès expiré.')
  }

  if (error?.status === 404) {
    return t('Arbre introuvable.')
  }

  if (error?.status === 429) {
    return tooManyAttemptsMessage(error)
  }

  return interruptedMessage(error)
}

// Trop d'essais : la durée vient de l'en-tête Retry-After quand le serveur l'envoie (api/client.js)
export function tooManyAttemptsMessage(error) {
  const seconds = Number(error?.retryAfterSeconds)
  if (!Number.isFinite(seconds) || seconds <= 90) return t('Trop de tentatives. Réessayez dans une minute.')
  const minutes = Math.ceil(seconds / 60)
  if (minutes < 55) return t('Trop de tentatives. Réessayez dans {count} minutes.', { count: minutes })
  return t('Trop de tentatives. Réessayez dans une heure.')
}

// Ces messages s'affichent à toute la famille : ni « backend » ni « API ». Réseau coupé ou serveur muet, puis le reste.
function interruptedMessage(error) {
  // Fichier choisi puis modifié, déplacé ou supprimé avant l'envoi (dossier synchronisé, galerie du téléphone) :
  // le navigateur refuse de le lire et réessayer n'y change rien, il faut le choisir de nouveau
  if (error?.name === 'NotReadableError' || error?.message === 'file_read_failed') {
    return t("Ce fichier n'a pas pu être lu. Il a peut-être changé depuis que vous l'avez choisi. Choisissez-le de nouveau.")
  }
  if (['network_error', 'request_timeout'].includes(error?.payload?.error) || error instanceof TypeError) {
    return t('La connexion a été coupée. Vérifiez le réseau, puis réessayez.')
  }
  return t("Ça n'a pas marché. Réessayez dans un moment.")
}

export function getAccountDeletionErrorMessage(error, confirmation = {}) {
  // Compte sans mot de passe (connexion OIDC) : l'email retapé, et une connexion récente chez le fournisseur
  if (error?.payload?.error === 'recent_sign_in_required') {
    return t('Pour supprimer le compte, reconnectez-vous avec votre fournisseur de connexion, puis recommencez dans le quart d’heure.')
  }

  if (error?.status === 403 && confirmation.confirmEmail !== undefined) {
    return t("Cette adresse n'est pas celle du compte.")
  }

  if (error?.status === 403) {
    return t('Mot de passe incorrect.')
  }

  if (error?.status === 401) {
    return t('Session expirée. Reconnectez-vous puis réessayez.')
  }

  if (error?.status === 400) {
    return t('Saisissez votre mot de passe actuel.')
  }

  if (error?.status === 429) {
    return tooManyAttemptsMessage(error)
  }

  return t('Impossible de supprimer le compte pour le moment. Réessayez plus tard.')
}

export const invalidCredentialsMessage = () => t('Email ou mot de passe incorrect.')

// providerName : le nom du fournisseur OIDC de l'instance, pour les refus qui renvoient vers lui
export function getAccountErrorMessage(error, providerName = '') {
  const errorCode = error?.payload?.error || error?.message || ''

  if (errorCode === 'recent_sign_in_required') {
    return t('Pour relier votre compte {name}, déconnectez-vous puis reconnectez-vous, et recommencez dans le quart d’heure.', { name: providerName || t('du fournisseur') })
  }

  if (errorCode === 'image_too_large') {
    return t('Image trop volumineuse (maximum 5 Mo).')
  }

  if (errorCode === 'photo_heic_unsupported') {
    return t("Cette photo est au format HEIC, que Parenthèse ne lit pas encore. Envoyez-la en JPEG, ou faites-en une capture d'écran.")
  }

  if (errorCode === 'invalid_avatar_mime_type') {
    return t("Format d'avatar invalide. Utilisez une image.")
  }

  if (errorCode === 'size_mismatch' || errorCode === 'invalid_base64_data' || errorCode === 'empty_media_file') {
    return t('Le fichier média envoyé est invalide.')
  }

  if (errorCode === 'invalid_media_mime_type') {
    return t('Le format de fichier ne correspond pas au type de média choisi.')
  }

  if (errorCode === 'contribution_session_already_reviewed') {
    return t('Cette proposition a déjà été relue, peut-être par une autre personne qui gère l’arbre.')
  }

  if (errorCode === 'photo_too_large') {
    return t('Cette photo est trop lourde. Essayez une photo plus petite.')
  }

  if (errorCode === 'too_many_pending_photos') {
    return t("Beaucoup de photos attendent déjà la relecture sur cet arbre. Réessayez quand la personne qui le gère les aura vues.")
  }

  if (errorCode === 'invalid_annotation_photo_mime_type') {
    return t('Ce fichier n’est pas une photo que Parenthèse sait afficher (JPEG, PNG, WebP ou GIF).')
  }

  // Import GEDCOM : fichier au-delà des limites du serveur, ou un autre import en cours sur l'instance
  if (errorCode === 'gedcom_too_large') {
    return gedcomTooLargeMessage()
  }

  if (errorCode === 'gedcom_import_busy') {
    return t('Un autre import est en cours sur Parenthèse. Réessayez dans une minute.')
  }

  if (errorCode === 'provisional_quota_exceeded') {
    return t('Un arbre pas encore gardé a peu de place pour les souvenirs. Gardez votre arbre pour en ajouter d’autres.')
  }

  if (errorCode === 'storage_full') {
    return t('Parenthèse manque de place pour le moment. Réessayez plus tard.')
  }

  if (errorCode === 'storage_quota_exceeded') {
    return t("L'arbre n'a plus de place pour de nouveaux souvenirs. Son propriétaire peut en supprimer.")
  }

  // Inscription, ou « Gardez votre arbre », avec l'adresse d'un compte qui existe déjà
  if (errorCode === 'email_already_exists') {
    return t('Cette adresse a déjà un compte. Connectez-vous avec elle.')
  }

  if (errorCode === 'password_login_disabled') {
    return t('Sur cette instance, la connexion passe par le bouton du fournisseur.')
  }

  if (errorCode === 'oidc_email_unverified') {
    return t("Votre fournisseur de connexion n'indique pas que votre adresse email est vérifiée. Vérifiez-la chez lui, puis réessayez.")
  }

  if (errorCode === 'oidc_identity_taken') {
    return t('Ce compte du fournisseur est déjà relié à un autre compte Parenthèse.')
  }

  if (errorCode === 'oidc_link_expired') {
    return t('Le lien pour relier le compte a expiré. Recommencez depuis votre compte.')
  }

  if (errorCode === 'oidc_email_taken') {
    return t('Cette adresse a déjà un compte, relié à un autre compte {name}.', { name: providerName || t('du fournisseur') })
  }

  if (errorCode === 'invalid_credentials') {
    return invalidCredentialsMessage()
  }

  if (errorCode === 'reset_link_invalid') {
    return t('Ce lien ne marche plus.')
  }

  if (errorCode === 'oidc_email_missing') {
    return t("Votre fournisseur de connexion n'a pas donné d'adresse email. La personne qui héberge l'instance doit autoriser le partage de l'email.")
  }

  if (errorCode === 'oidc_unavailable') {
    return t('Le fournisseur de connexion ne répond pas. Réessayez dans un moment.')
  }

  if (errorCode === 'oidc_denied') {
    return t("{name} a refusé la connexion. Votre compte n'a peut-être pas accès à cette instance.", { name: providerName || t('Le fournisseur de connexion') })
  }

  if (errorCode === 'oidc_client_rejected') {
    return t("{name} ne reconnaît pas Parenthèse. La personne qui héberge l'instance doit vérifier l'identifiant et le secret du client.", { name: providerName || t('Le fournisseur de connexion') })
  }

  if (errorCode === 'oidc_failed' || errorCode === 'invalid_handoff') {
    return t("La connexion n'a pas abouti. Réessayez.")
  }

  if (errorCode === 'registration_closed') {
    return t("Cette instance n'accepte plus de nouveaux comptes. Demandez à la personne qui l'héberge.")
  }

  // Lien d'invitation à co-gérer un arbre (issue #145)
  if (errorCode === 'invitation_email_mismatch') {
    return t("Cette invitation est pour une autre adresse. Utilisez l'adresse à laquelle vous avez été invité.")
  }

  if (errorCode === 'invitation_invalid' || errorCode === 'invitation_used' || errorCode === 'invitation_expired') {
    return t("Ce lien d'invitation ne marche plus. Demandez-en un nouveau à la personne qui vous a invité.")
  }

  if (errorCode === 'already_owner') {
    return t('Vous êtes déjà propriétaire de cet arbre.')
  }

  if (errorCode === 'citation_text_required') {
    return t('Ajoutez le texte de la citation.')
  }

  if (errorCode === 'database_error' || (error?.status === 500 && error?.payload?.error === 'database_error')) {
    return interruptedMessage(error)
  }

  if (error?.status === 503 && error?.message === 'database_unavailable') {
    return interruptedMessage(error)
  }

  if (error?.status === 400) {
    if (error?.message === 'invalid_payload' || error?.payload?.error === 'invalid_payload') {
      const fieldErrors = error?.payload?.details?.fieldErrors || {}
      const formErrors = error?.payload?.details?.formErrors || []

      if (fieldErrors.slug?.length) {
        return t("Adresse de l'arbre invalide : 3 à 64 caractères, lettres minuscules, chiffres et tirets.")
      }

      if (fieldErrors.name?.length) {
        return t("Nom d'arbre invalide : entre 2 et 120 caractères.")
      }

      if (fieldErrors.visitorPassword?.length || fieldErrors.contributorPassword?.length) {
        return t('Mots de passe invalides : entre 8 et 128 caractères.')
      }

      // Le détail de validation (nom du champ, message en anglais) ne parle qu'au développeur
      const firstField = Object.keys(fieldErrors)[0]
      if (import.meta.env?.DEV && firstField && Array.isArray(fieldErrors[firstField]) && fieldErrors[firstField].length > 0) {
        return `${firstField}: ${fieldErrors[firstField][0]}`
      }

      if (import.meta.env?.DEV && Array.isArray(formErrors) && formErrors.length > 0) {
        return t('Erreur formulaire : {error}', { error: formErrors[0] })
      }
    }

    return t('Données invalides. Vérifiez les champs.')
  }

  if (error?.status === 401) {
    return t('Session invalide ou identifiants incorrects.')
  }

  if (error?.status === 403) {
    return t('Accès refusé pour cet arbre.')
  }

  if (error?.status === 404) {
    return t('Ressource introuvable.')
  }

  if (errorCode === 'slug_already_exists') {
    return t("Cette adresse d'arbre est déjà prise. Choisissez-en une autre.")
  }

  if (error?.status === 409) {
    return t("C'est déjà enregistré.")
  }

  if (error?.status === 429) {
    return tooManyAttemptsMessage(error)
  }

  return interruptedMessage(error)
}

export function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()

    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        reject(new Error('invalid_file_reader_result'))
        return
      }

      const commaIndex = reader.result.indexOf(',')
      if (commaIndex < 0) {
        reject(new Error('invalid_data_url'))
        return
      }

      resolve(reader.result.slice(commaIndex + 1))
    }

    reader.onerror = () => {
      reject(reader.error || new Error('file_read_failed'))
    }

    reader.readAsDataURL(file)
  })
}
