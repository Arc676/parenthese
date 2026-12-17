import { treeNameLabel } from '../utils/personName.js'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, Search, UserPlus, X } from 'lucide-react'
import './FamilyOnboarding.css'
import { t } from '../i18n/index.js'
import { readContributorName } from '../utils/contributorName.js'
import { NavMenuItem } from './navbar/NavMenu.jsx'
import PortraitThumb from './PortraitThumb.jsx'
import { withEmphasis } from '../utils/richText.jsx'
import NoPhotoPortrait from './NoPhotoPortrait.jsx'
import { candidateLine, lifeYears } from '../utils/candidateLine.js'
import { Button } from '../ui'

export function FamilyWelcome({ visible, treeName, askName = true, onLook }) {
  const [name, setName] = useState(() => readContributorName())

  useEffect(() => {
    if (!visible) return undefined
    const onKey = (e) => { if (e.key === 'Escape') onLook?.('') }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [visible, onLook])

  if (!visible) return null

  const [welcomeBefore, welcomeAfter] = t('{name} vous souhaite la bienvenue').split('{name}')

  return (
    <div className="pz-overlay fo-overlay">
      <form
        className="pz-modal fo-welcome"
        role="dialog"
        aria-modal="true"
        aria-labelledby="foWelcomeTitle"
        onSubmit={(e) => { e.preventDefault(); onLook?.(askName ? name.trim() : '') }}
      >
        <h1 id="foWelcomeTitle" className="pz-title fo-title">
          {treeName
            ? <>{welcomeBefore}<em>{treeName}</em>{welcomeAfter}</>
            : withEmphasis(t("Bienvenue dans <em>l'arbre de la famille</em>"))}
        </h1>
        {askName && (
          <div className="pz-field">
            <label htmlFor="foVisitorName">{t('Votre prénom')} <span className="fo-optional">{t('facultatif')}</span></label>
            <input
              id="foVisitorName"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoComplete="given-name"
              maxLength={60}
            />
          </div>
        )}
        <div className="fo-foot">
          <Button type="submit" block className="fo-big">{t('Voir l’arbre')}</Button>
        </div>
      </form>
    </div>
  )
}

export function SelfAsk({ open = false, candidates = [], people = [], previewId = null, parentsOf, onPreview, onConfirm, onDecline }) {
  const [query, setQuery] = useState('')
  const matches = useMemo(() => {
    const words = normalize(query).split(/\s+/).filter(Boolean)
    if (!words.length) return null
    return people.filter((person) => {
      const name = normalize(`${person.firstName || ''} ${person.lastName || ''} ${person.birthName || ''}`)
      return words.every((word) => name.includes(word))
    }).slice(0, 40)
  }, [people, query])
  if (!open) return null
  const list = matches ?? candidates
  const shown = people.find((person) => String(person.id) === String(previewId)) || null
  return (
    <div className="navm-pop fo-self" role="dialog" aria-labelledby="foSelfTitle">
      <h2 id="foSelfTitle" className="fo-self-title">{t('Où êtes-vous dans l’arbre ?')}</h2>
      <input
        className="fo-self-search"
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder={t('Votre prénom ou votre nom')}
        aria-label={t('Votre prénom ou votre nom')}
        autoComplete="off"
      />
      <div className="fo-self-list">
        {list.length === 0 ? (
          matches && <p className="pz-small fo-self-empty">{t('Personne ne correspond à cette recherche.')}</p>
        ) : list.map((person) => {
          const sub = candidateLine(person, parentsOf?.(person) || [])
          const active = shown && String(person.id) === String(shown.id)
          return (
            <NavMenuItem
              key={person.id}
              className={active ? 'is-active' : ''}
              icon={<span className="fo-self-thumb">{person.photo ? <PortraitThumb src={person.photo} crop={person.avatarCrop} /> : <NoPhotoPortrait person={person} />}</span>}
              label={treeNameLabel(person)}
              sub={sub || null}
              right={active ? <Check size={16} strokeWidth={2.2} className="fo-self-check" aria-hidden="true" /> : null}
              onSelect={() => onPreview?.(person.id)}
            />
          )
        })}
      </div>
      <div className="fo-self-actions">
        <Button disabled={!shown} onClick={() => onConfirm?.(shown)}>{t("C'est moi")}</Button>
        <Button variant="ghost" onClick={onDecline}>{list.length === 0 ? t('Plus tard') : t("Ce n'est pas moi")}</Button>
      </div>
    </div>
  )
}

function normalize(value) {
  return String(value || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()
}

export function SouvenirPicker({ visible, persons = [], homeId = null, onPick, onAddPerson, onClose }) {
  const [query, setQuery] = useState('')
  const inputRef = useRef(null)

  useEffect(() => {
    if (!visible) return undefined
    setQuery('')
    const timer = window.setTimeout(() => inputRef.current?.focus(), 120)
    const onKey = (e) => { if (e.key === 'Escape') onClose?.() }
    document.addEventListener('keydown', onKey)
    return () => { window.clearTimeout(timer); document.removeEventListener('keydown', onKey) }
  }, [visible, onClose])

  const results = useMemo(() => {
    const q = normalize(query)
    if (!q) {
      const root = persons.find((p) => String(p.id) === String(homeId))
      const withPhoto = persons.filter((p) => p !== root && p.photo)
      return [root, ...withPhoto].filter(Boolean).slice(0, 6)
    }
    const words = q.split(/\s+/)
    return persons
      .filter((p) => {
        const full = normalize(`${p.firstName} ${p.lastName} ${p.birthName || ''}`)
        return words.every((w) => full.includes(w))
      })
      .slice(0, 20)
  }, [persons, query, homeId])

  if (!visible) return null

  const [whoBefore, whoAfter] = t('Pour {who} ?').split('{who}')

  return (
    <div className="pz-overlay fo-overlay" onClick={() => onClose?.()}>
      <div className="pz-modal fo-picker" role="dialog" aria-modal="true" aria-labelledby="foPickerTitle" onClick={(e) => e.stopPropagation()}>
        <div className="pz-modal-head">
          <p className="pz-eyebrow">{t('Ajouter un souvenir')}</p>
          <h1 id="foPickerTitle" className="pz-title fo-title">{whoBefore}<em>{t('qui')}</em>{whoAfter}</h1>
        </div>
        <button type="button" className="pz-btn pz-btn--ghost pz-btn--icon pz-modal-close" onClick={onClose} aria-label={t('Fermer')}>
          <X size={18} aria-hidden="true" />
        </button>

        <label className="fo-search">
          <Search size={20} strokeWidth={2} aria-hidden="true" />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('Tapez un prénom')}
            aria-label={t('Prénom de la personne')}
            autoComplete="off"
            enterKeyHint="search"
          />
        </label>

        <ul className="fo-list">
          {results.map((person) => (
            <li key={person.id}>
              <button type="button" className="fo-person" onClick={() => onPick?.(person)}>
                <span className="fo-thumb" aria-hidden="true">
                  {person.photo ? <PortraitThumb src={person.photo} crop={person.avatarCrop} /> : <span>{person.firstName?.[0] || '?'}</span>}
                </span>
                <span className="fo-name">
                  <strong>{treeNameLabel(person)}</strong>
                  {lifeYears(person) && <small>{lifeYears(person)}</small>}
                </span>
              </button>
            </li>
          ))}
        </ul>

        {query.trim() && results.length === 0 && (
          <p className="fo-empty">{t("Personne ne s'appelle « {name} » dans l'arbre.", { name: query.trim() })}</p>
        )}

        {onAddPerson && (
          <button type="button" className="fo-add-person" onClick={onAddPerson}>
            <UserPlus size={18} strokeWidth={2} aria-hidden="true" />
            {t("La personne n'est pas dans l'arbre ? Ajoutez-la")}
          </button>
        )}
      </div>
    </div>
  )
}
