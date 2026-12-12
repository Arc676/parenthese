import { useState, useRef, useEffect } from 'react'
import {
  Brush, Check, ImagePlus, Plus, User, Pencil, Type, Star, Trash2, Image, ArrowLeft, Search, TreeDeciduous,
} from 'lucide-react'
import AvatarMenu from './AvatarMenu'
import KinAddMenu from './KinAddMenu'
import DrawingOptions from '../annotations/DrawingOptions'
import TextOptions from '../annotations/TextOptions'
import StickerPicker from '../annotations/StickerPicker'
import { ANNOTATION_TOOLS, announceTool } from '../annotations/tools.js'
import { toJourneyRole, toOpaqueTreeId, trackAppEvent } from '../../utils/analytics'
import { t } from '../../i18n/index.js'
import { PHONE_QUERY } from '../../utils/sheetDrag'
import './ContextualNavbar.css'
import { initialOf } from '../../utils/initial.js'
import PortraitThumb from '../PortraitThumb.jsx'

const ANNOT_MENU = [
  { id: 'drawing', label: t('Dessiner'), Icon: Pencil },
  { id: 'text', label: t('Écrire un texte'), Icon: Type },
  { id: 'sticker', label: t('Poser un sticker'), Icon: Star },
  { id: 'photo', label: t('Poser une photo'), Icon: Image },
]

const HINTS = {
  add: { key: 'pz-astuce-ajouter', text: () => t("Pour ajouter quelqu'un, c'est ici.") },
  share: { key: 'pz-astuce-partager', text: () => t("Pour montrer l'arbre, c'est ici.") },
}
const hintUnseen = (kind) => {
  try { return Boolean(HINTS[kind]) && localStorage.getItem(HINTS[kind].key) !== '1' } catch { return false }
}

const ICON = { size: 18, strokeWidth: 2, 'aria-hidden': true }

function ContextualNavbar({
  userRole,
  pendingContributions = 0,
  editModeActive = false,
  trees = [],
  activeTreeId = null,
  userDisplayName = '',
  userEmail = '',
  userAvatarPhoto = '',
  userAvatarCrop = null,
  linkedPersonName = '',
  activeTreeName = '',
  onEditClick,
  onAddPersonClick,
  onAddSouvenirClick,
  onSearchClick,
  helpUrl = '',
  onContributionsClick,
  onInviteClick,
  onAskFamilyClick,
  onTreeSelect,
  onCreateTree,
  onProfileClick,
  canRegister = true,
  signupPrompts = false,
  onAccountClick,
  provisional = false,
  onSettingsClick,
  onWhoSeesClick,
  onLogout,
  annotationTools = null,
  kinTarget = null,
  kinChoices = null,
  getKinPeople = null,
  onKinAdd = null,
  onKinTargetChange = null,
  addHint = null,
}) {
  const [openMenu, setOpenMenu] = useState(null)
  const [annotPanel, setAnnotPanel] = useState(null)
  const [annotMode, setAnnotMode] = useState(false)
  const [isPhone, setIsPhone] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia(PHONE_QUERY).matches
  )

  const [hint, setHint] = useState(() => (hintUnseen(addHint) ? addHint : null))
  useEffect(() => {
    if (hint !== addHint && hintUnseen(addHint)) setHint(addHint)
  }, [addHint]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!hint) return
    try { localStorage.setItem(HINTS[hint].key, '1') } catch { return }
  }, [hint])
  const closeHint = () => setHint(null)

  const navRef = useRef(null)
  const addBtnRef = useRef(null)
  const avatarBtnRef = useRef(null)
  const photoInputRef = useRef(null)

  useEffect(() => {
    const mql = window.matchMedia(PHONE_QUERY)
    const handler = (event) => setIsPhone(event.matches)
    mql.addEventListener('change', handler)
    return () => mql.removeEventListener('change', handler)
  }, [])

  useEffect(() => {
    function handleClickOutside(event) {
      if (isPhone) return
      if (navRef.current && !navRef.current.contains(event.target)) setOpenMenu(null)
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [isPhone])

  useEffect(() => {
    if (!annotPanel) return
    function handleClick(event) {
      if (navRef.current && navRef.current.contains(event.target)) return
      setAnnotPanel(null)
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [annotPanel])

  useEffect(() => {
    function handleEscape(event) {
      if (event.key === 'Escape') {
        setOpenMenu(null)
        setAnnotPanel(null)
      }
    }
    document.addEventListener('keydown', handleEscape)
    return () => document.removeEventListener('keydown', handleEscape)
  }, [])

  useEffect(() => {
    if (!editModeActive) {
      setAnnotPanel(null)
      setAnnotMode(false)
    }
  }, [editModeActive])

  const { navbarType, authenticated } = userRole
  const isOwner = navbarType === 'admin'
  const isFamily = (navbarType === 'contributor_anon' || navbarType === 'contributor_auth') && Boolean(onAddSouvenirClick)
  const isDemo = userRole.accessMode === 'demo' && !['admin', 'contributor_auth', 'contributor_anon', 'visitor'].includes(navbarType)
  const showMobileAnnot = isPhone && editModeActive && annotationTools
  const accountClickProps = {
    role: toJourneyRole({ accessMode: userRole.accessMode, role: userRole.role, authenticated }),
    tree_id: toOpaqueTreeId(activeTreeId),
  }

  const closeMenus = () => setOpenMenu(null)

  const handleCreateAccountClick = (via = 'compte') => {
    trackAppEvent('create_account_clicked', { ...accountClickProps, via })
    onProfileClick?.('register', via)
  }

  const handleAnnotToolClick = (toolId) => {
    annotationTools.onToolChange(toolId)
    if (toolId === 'photo') {
      setAnnotPanel(null)
      photoInputRef.current?.click()
    } else if (['drawing', 'text', 'sticker'].includes(toolId)) {
      setAnnotPanel((prev) => (prev === toolId ? null : toolId))
    } else {
      setAnnotPanel(null)
    }
  }

  const renderAnnotTrash = () => (
    <button
      className={`nav-annot-btn nav-annot-btn--trash${annotationTools.isDragging ? ' nav-annot-btn--drag-target' : ''}${annotationTools.isOverTrash ? ' nav-annot-btn--drag-over' : ''}`}
      onClick={annotationTools.onDelete}
      aria-label={t('Supprimer')}
      title={t('Supprimer')}
      data-annotation-trash=""
    >
      <Trash2 size={annotationTools.isOverTrash ? 22 : 18} strokeWidth={2} />
    </button>
  )

  const editLabel = editModeActive
    ? t('Terminer la modification')
    : isFamily
      ? t('Proposer des changements')
      : isDemo
        ? t('Modifier la démo')
        : t("Modifier l'arbre")

  const annotGroups = showMobileAnnot ? [{
    label: kinTarget ? t('Autre chose') : t('Ajouter'),
    items: ANNOT_MENU.map((tool) => ({
      key: tool.id,
      icon: <tool.Icon {...ICON} />,
      label: tool.label,
      onSelect: () => { setAnnotMode(true); handleAnnotToolClick(tool.id) },
    })),
  }] : []

  const canAdd = isFamily || isOwner || isDemo
  const otherItems = []
  if (onAddSouvenirClick) {
    otherItems.push({ key: 'souvenir', icon: <ImagePlus {...ICON} />, label: t('Un souvenir'), onSelect: onAddSouvenirClick })
  }
  if (canAdd) {
    otherItems.push({ key: 'word', icon: <Brush {...ICON} />, label: t("Un mot ou un dessin sur l'arbre"), onSelect: () => { if (!editModeActive) onEditClick?.() } })
  }
  if (onSearchClick) {
    otherItems.push({ key: 'search', icon: <Search {...ICON} />, label: t("Quelqu'un ailleurs"), sub: t('décès depuis 1970, archives, presse'), onSelect: onSearchClick })
  }
  const otherGroups = otherItems.length ? [{ label: canAdd && kinTarget ? t('Autre chose') : t('Ajouter'), items: otherItems }] : []
  const ownTreeInAddMenu = signupPrompts && canRegister && isFamily && !authenticated && !showMobileAnnot
  const isEmbed = typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('embed')
  const demoSignupInBar = signupPrompts && canRegister && isDemo && !isEmbed && !authenticated && !showMobileAnnot
  if (ownTreeInAddMenu) {
    otherGroups.push({ label: t('Votre famille'), items: [{ key: 'own-tree', icon: <TreeDeciduous {...ICON} />, label: t('Faire le mien'), sub: t('un arbre pour votre famille, gratuit'), onSelect: () => handleCreateAccountClick('ajouter') }] })
  }

  const hasAddMenu = canAdd || otherGroups.length > 0

  const renderAddMenu = (groups = otherGroups) => (
    <KinAddMenu
      phone={isPhone}
      triggerRef={addBtnRef}
      onClose={closeMenus}
      target={canAdd ? kinTarget : null}
      choices={kinChoices}
      getPeople={getKinPeople}
      onKin={(type) => onKinAdd?.(type, kinTarget)}
      onTarget={onKinTargetChange}
      onAddPerson={canAdd ? onAddPersonClick : null}
      onAsk={onAskFamilyClick}
      onInvite={onInviteClick}
      otherGroups={groups}
    />
  )

  const avatarInitial = initialOf(linkedPersonName || userDisplayName || userEmail, 'P')
  const pendingBadge = isOwner && onContributionsClick && pendingContributions > 0

  return (
    <nav
      ref={navRef}
      className={`contextual-navbar${isFamily && !editModeActive ? ' contextual-navbar--family' : ''}${showMobileAnnot ? ' contextual-navbar--annot-mobile' : ''}${annotationTools?.isDragging ? ' contextual-navbar--dragging' : ''}`}
    >
      {showMobileAnnot && annotPanel && (
        <div className="navbar-annot-panel">
          {annotPanel === 'drawing' && annotationTools.activeTool === 'drawing' && (
            <DrawingOptions
              currentStyle={annotationTools.currentStyle}
              onStyleChange={annotationTools.onStyleChange}
            />
          )}
          {annotPanel === 'text' && annotationTools.activeTool === 'text' && (
            <TextOptions
              currentStyle={annotationTools.currentStyle}
              onStyleChange={annotationTools.onStyleChange}
            />
          )}
          {annotPanel === 'sticker' && annotationTools.activeTool === 'sticker' && (
            <StickerPicker
              selected={annotationTools.selectedSticker}
              onSelect={annotationTools.onStickerSelect}
            />
          )}
        </div>
      )}

      {showMobileAnnot && (
        <input
          ref={photoInputRef}
          type="file"
          accept="image/*"
          style={{ display: 'none' }}
          onChange={(event) => {
            const file = event.target.files?.[0]
            if (file && annotationTools.onPhotoFileSelected) {
              annotationTools.onPhotoFileSelected(file)
            }
            event.target.value = ''
          }}
        />
      )}

      <div className={`navbar-content${showMobileAnnot ? ' navbar-content--annot' : ''}`}>
        {showMobileAnnot && !annotMode ? (
          <>
            <button
              type="button"
              className="nav-annot-exit"
              onClick={onEditClick}
              aria-label={t('Terminé')}
              title={t('Terminé')}
            >
              <Check size={20} strokeWidth={2.4} aria-hidden="true" />
            </button>

            <button
              type="button"
              ref={addBtnRef}
              className={`nav-add${openMenu === 'add' ? ' is-open' : ''}`}
              onClick={() => setOpenMenu((v) => (v === 'add' ? null : 'add'))}
              aria-expanded={openMenu === 'add'}
              aria-haspopup="menu"
              aria-label={t('Ajouter ou corriger')}
            >
              <Plus size={20} strokeWidth={2.2} aria-hidden="true" />
            </button>
            {openMenu === 'add' && renderAddMenu(annotGroups)}

            {(annotationTools.selectedAnnotationId || annotationTools.isDragging) && renderAnnotTrash()}
          </>
        ) : showMobileAnnot ? (
          <>
            <button
              className="nav-annot-btn"
              onClick={() => {
                setAnnotPanel(null)
                setAnnotMode(false)
                annotationTools.onToolChange('pointer')
              }}
              aria-label={t('Terminé')}
              title={t('Terminé')}
            >
              <ArrowLeft size={18} strokeWidth={2.5} />
            </button>

            <div className="nav-annot-sep" />

            {ANNOTATION_TOOLS.map((tool) => (
              <button
                key={tool.id}
                type="button"
                className={`nav-annot-btn${annotationTools.activeTool === tool.id ? ' nav-annot-btn--active' : ''}${annotPanel === tool.id ? ' nav-annot-btn--panel-open' : ''}`}
                onClick={(event) => { announceTool(tool.label, event); handleAnnotToolClick(tool.id) }}
                aria-pressed={annotationTools.activeTool === tool.id}
                aria-label={tool.label}
                title={tool.label}
              >
                <tool.Icon size={20} strokeWidth={2} />
              </button>
            ))}

            {(annotationTools.selectedAnnotationId || annotationTools.isDragging) && (
              <>
                <div className="nav-annot-sep" />
                {renderAnnotTrash()}
              </>
            )}
          </>
        ) : (
          <>
            {hasAddMenu && (
              <span className="nav-add-wrap">
                {hint && hint === addHint && canAdd && !openMenu && (
                  <button type="button" className="nav-add-hint" onClick={closeHint}>
                    {HINTS[hint].text()}
                  </button>
                )}
                <button
                  type="button"
                  ref={addBtnRef}
                  className={`nav-add${isPhone ? '' : ' nav-add--label'}${demoSignupInBar ? ' nav-add--soft' : ''}${openMenu === 'add' ? ' is-open' : ''}`}
                  onClick={() => { closeHint(); setOpenMenu((v) => (v === 'add' ? null : 'add')) }}
                  aria-expanded={openMenu === 'add'}
                  aria-haspopup="menu"
                  aria-label={t('Ajouter')}
                >
                  <Plus size={20} strokeWidth={2.2} aria-hidden="true" />
                  {!isPhone && <span className="nav-add-label">{t('Ajouter')}</span>}
                </button>
              </span>
            )}
            {hasAddMenu && openMenu === 'add' && renderAddMenu()}

            {canAdd && (
              <button
                type="button"
                className={`nav-add nav-add--soft${isPhone ? '' : ' nav-add--label'}${editModeActive ? ' is-editing' : ''}`}
                onClick={() => { closeMenus(); onEditClick?.() }}
                aria-pressed={editModeActive}
                aria-label={editLabel}
                title={editLabel}
              >
                {editModeActive ? <Check size={18} strokeWidth={2.4} aria-hidden="true" /> : <Pencil size={18} strokeWidth={2.2} aria-hidden="true" />}
                {!isPhone && <span className="nav-add-label">{editModeActive ? t('Terminé') : isFamily ? t('Proposer') : t('Modifier')}</span>}
              </button>
            )}

            {demoSignupInBar && (
              <button
                type="button"
                className="nav-add nav-add--label"
                onClick={() => { closeMenus(); handleCreateAccountClick('demo-barre') }}
              >
                <TreeDeciduous size={18} strokeWidth={2.2} aria-hidden="true" />
                <span className="nav-add-label">{t('Créer mon arbre')}</span>
              </button>
            )}

            <div className="nav-dropdown-wrapper">
              <button
                type="button"
                ref={avatarBtnRef}
                className={`nav-avatar${authenticated ? '' : ' nav-avatar--guest'}${userRole.isAdmin ? ' admin' : ''}${openMenu === 'account' ? ' active' : ''}`}
                onClick={() => setOpenMenu((v) => (v === 'account' ? null : 'account'))}
                aria-expanded={openMenu === 'account'}
                aria-haspopup="menu"
                aria-label={t('Menu compte')}
                title={t('Menu compte')}
              >
                {!authenticated ? (
                  <User size={20} strokeWidth={2} aria-hidden="true" />
                ) : userAvatarPhoto ? (
                  <PortraitThumb className="nav-avatar-photo" src={userAvatarPhoto} crop={userAvatarCrop} />
                ) : (
                  <span className="nav-avatar-initial" aria-hidden="true">{avatarInitial}</span>
                )}
                {pendingBadge && (
                  <span className="nav-avatar-badge" aria-hidden="true">{pendingContributions > 9 ? '9+' : pendingContributions}</span>
                )}
              </button>
              {openMenu === 'account' && (
                <AvatarMenu
                  phone={isPhone}
                  triggerRef={avatarBtnRef}
                  guest={!authenticated}
                  provisional={provisional}
                  onClose={closeMenus}
                  userDisplayName={userDisplayName}
                  userEmail={userEmail}
                  linkedPersonName={linkedPersonName}
                  trees={trees}
                  activeTreeId={activeTreeId}
                  activeTreeName={activeTreeName}
                  isOwner={isOwner}
                  pendingContributions={pendingContributions}
                  onContributionsClick={onContributionsClick}
                  helpUrl={helpUrl}
                  onAccountClick={onAccountClick}
                  onSelectTree={onTreeSelect}
                  onCreateTree={onCreateTree}
                  onSettings={onSettingsClick}
                  onWhoSees={onWhoSeesClick}
                  onLogin={() => onProfileClick?.('login', 'compte')}
                  onRegister={canRegister && !ownTreeInAddMenu && !demoSignupInBar ? () => handleCreateAccountClick('compte') : undefined}
                  onLogout={onLogout}
                />
              )}
            </div>
          </>
        )}
      </div>
    </nav>
  )
}

export default ContextualNavbar
