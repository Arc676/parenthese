import { Check, ChevronRight, Globe, HelpCircle, Inbox, Lock, LogIn, LogOut, Plus, Settings, User, UserPlus } from 'lucide-react'
import { t } from '../../i18n/index.js'
import LanguageSwitch from './LanguageSwitch'
import { NavMenu, NavMenuGroup, NavMenuItem, NavMenuSep } from './NavMenu'
import './AvatarMenu.css'
import { initialOf } from '../../utils/initial.js'
import { visualOf } from '../../utils/treeVisual.js'
import TreeMark from '../TreeMark.jsx'

const ICON = { size: 18, strokeWidth: 2, 'aria-hidden': true }

function AvatarMenu({
  phone = false,
  triggerRef,
  guest = false,
  // Arbre fait avant le compte (#251) : l'en-tête mène à « Gardez votre arbre » ; ni déconnexion (l'arbre serait
  // perdu) ni second arbre
  provisional = false,
  onClose,
  userDisplayName,
  userEmail,
  linkedPersonName = '',
  trees = [],
  activeTreeId,
  activeTreeName = '',
  isOwner = false,
  pendingContributions = 0,
  onContributionsClick,
  helpUrl = '',
  onAccountClick,
  onSelectTree,
  onCreateTree,
  onSettings,
  onWhoSees,
  onLogin,
  onRegister,
  onLogout,
}) {
  const displayName = linkedPersonName || userDisplayName || t('Mon compte')
  const currentTreeName = trees.find((entry) => String(entry.id) === String(activeTreeId))?.name
    || activeTreeName || trees[0]?.name || t('Aucun arbre')

  const helpRow = (
    <div className="navm-row">
      {helpUrl ? (
        <NavMenuItem
          icon={<HelpCircle {...ICON} />}
          label={t('Aide')}
          onSelect={() => { window.open(helpUrl, '_blank', 'noopener'); onClose() }}
        />
      ) : (
        <span className="navm-item navm-text" aria-hidden="true">
          <span className="navm-ic"><Globe {...ICON} /></span>
          <span>{t('Langue')}</span>
        </span>
      )}
      <LanguageSwitch />
    </div>
  )

  const body = guest ? (
    <>
      <NavMenuItem icon={<LogIn {...ICON} />} label={t('Se connecter')} onSelect={() => { onClose(); onLogin?.() }} />
      {onRegister && <NavMenuItem icon={<UserPlus {...ICON} />} label={t('Créer mon arbre')} onSelect={() => { onClose(); onRegister() }} />}
      {/* Visiteur d'un arbre partagé : il dit qui il est, cette personne le suit dans chaque onglet de famille */}
      {activeTreeId && onAccountClick && (
        <>
          <NavMenuSep />
          <NavMenuItem
            icon={<User {...ICON} />}
            label={linkedPersonName || t('Qui êtes-vous dans cet arbre ?')}
            onSelect={() => { onClose(); onAccountClick() }}
            right={<ChevronRight size={16} aria-hidden="true" className="navm-chevron" />}
          />
        </>
      )}
      <NavMenuSep />
      {helpRow}
    </>
  ) : (
    <>
      <button type="button" role="menuitem" className="navm-item navm-head" onClick={() => { onClose(); onAccountClick?.() }}>
        <span className="navm-head-mono" aria-hidden="true">{initialOf(displayName)}</span>
        <span className="navm-text">
          <strong>{displayName}</strong>
          <small>{provisional ? t('Gardez votre arbre') : userEmail || t('Mon compte')}</small>
        </span>
        <ChevronRight size={16} aria-hidden="true" className="navm-chevron" />
      </button>

      {isOwner && onContributionsClick && pendingContributions > 0 && (
        <NavMenuItem
          icon={<Inbox {...ICON} />}
          label={t('Propositions à relire')}
          onSelect={() => { onClose(); onContributionsClick() }}
          right={<span className="navm-badge">{pendingContributions > 99 ? '99+' : pendingContributions}</span>}
        />
      )}

      <NavMenuSep />
      <NavMenuGroup label={t('Mes arbres')}>
        {trees.length > 1 ? trees.map((tree) => {
          // L'arbre en cours : affiché comme courant (coche terracotta), non cliquable, pas grisé
          const isActive = String(tree.id) === String(activeTreeId)
          return (
            <NavMenuItem
              key={tree.id}
              icon={<TreeMark base="navm-tree-mono" name={tree.name} {...visualOf(tree)} />}
              label={tree.name}
              onSelect={isActive ? undefined : () => { onClose(); onSelectTree?.(tree.id) }}
              disabled={isActive}
              className={isActive ? 'navm-current' : undefined}
              right={isActive ? <Check size={16} aria-hidden="true" className="navm-check" /> : null}
            />
          )
        }) : (
          <NavMenuItem
            // Un seul arbre, le cas de presque toutes les familles : son visuel, pas un pictogramme générique
            icon={<TreeMark base="navm-tree-mono" name={currentTreeName} {...visualOf(trees.find((tree) => String(tree.id) === String(activeTreeId)))} />}
            label={currentTreeName}
            disabled
            className="navm-current"
            right={<Check size={16} aria-hidden="true" className="navm-check" />}
          />
        )}
        {!provisional && <NavMenuItem icon={<Plus {...ICON} />} label={t('Créer un nouvel arbre')} onSelect={() => { onClose(); onCreateTree?.() }} />}
      </NavMenuGroup>

      {isOwner && (
        <>
          <NavMenuItem icon={<Settings {...ICON} />} label={t("Paramètres de l'arbre")} onSelect={() => { onClose(); onSettings?.() }} />
          {onWhoSees && <NavMenuItem icon={<Lock {...ICON} />} label={t('Qui voit cet arbre')} onSelect={() => { onClose(); onWhoSees() }} />}
        </>
      )}

      <NavMenuSep />
      {helpRow}
      {!provisional && (
        <>
          <NavMenuSep />
          <NavMenuItem danger icon={<LogOut {...ICON} />} label={t('Se déconnecter')} onSelect={() => { onClose(); onLogout?.() }} />
        </>
      )}
    </>
  )

  return (
    <NavMenu phone={phone} label={t('Menu compte')} onClose={onClose} triggerRef={triggerRef}>
      {body}
    </NavMenu>
  )
}

export default AvatarMenu
