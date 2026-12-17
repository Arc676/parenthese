import { useState, useEffect, useRef } from 'react'
import DateField from './DateField.jsx'
import { UserPlus, X, Search, ChevronDown } from 'lucide-react'
import './AddPersonPanel.css'
import PzBusy from './PzBusy.jsx'
import { t } from '../i18n/index.js'
import { isSurnameUppercase, treeNameLabel } from '../utils/personName.js'
import PersonName from './PersonName.jsx'
import { SEX_CHOICES } from '../utils/personSex.js'
import { findLikelyDuplicates } from '../utils/duplicates.js'
import PortraitThumb from './PortraitThumb.jsx'
import { withEmphasis } from '../utils/richText.jsx'
import NoPhotoPortrait from './NoPhotoPortrait.jsx'
import { kinNamePrefill, kinSexChoices, kinTitle } from '../utils/kinForm.js'
import { dateWarnings, datePrecisionsOf } from '../utils/dateInput.js'
import { presumedDeceased } from '../utils/lifeStatus.js'
import LifeStatusChoice from './LifeStatusChoice.jsx'

const DETAILS_KEY = 'pz-ajout-details'
function readDetailsOpen() {
  try { return localStorage.getItem(DETAILS_KEY) === '1' } catch { return false }
}
function writeDetailsOpen(open) {
  try { localStorage.setItem(DETAILS_KEY, open ? '1' : '0') } catch { /* stockage indisponible : la valeur reste en mémoire */ }
}

function AddPersonPanel({ visible, persons = [], loading = false, error = '', onSubmit, onClose, prefill = null, onOpenPerson = null, onWhoSees = null, discreetByDefault = false }) {
  const [firstName, setFirstName] = useState('')
  const [unknownFirstName, setUnknownFirstName] = useState(false)
  const [lastName, setLastName] = useState('')
  const [birthName, setBirthName] = useState('')
  const [nickname, setNickname] = useState('')
  const [sex, setSex] = useState(null)
  const [birthDate, setBirthDate] = useState('')
  const [deathDate, setDeathDate] = useState('')
  const [birthDatePrecision, setBirthDatePrecision] = useState(null)
  const [deathDatePrecision, setDeathDatePrecision] = useState(null)
  const [dateEnds, setDateEnds] = useState({ birth: null, death: null })
  const warnings = dateWarnings({ birthDate, deathDate, birthDatePrecision, deathDatePrecision })
  const [deceased, setDeceased] = useState(false)
  const [statusTouched, setStatusTouched] = useState(false)
  const [adopted, setAdopted] = useState(false)
  const [dateFieldsKey, setDateFieldsKey] = useState(0)
  const [relations, setRelations] = useState([])
  const [relationSearch, setRelationSearch] = useState('')
  const [relationDropdownOpen, setRelationDropdownOpen] = useState(false)
  const [selectedRelationType, setSelectedRelationType] = useState('parent')
  const [touched, setTouched] = useState({})
  const [justAdded, setJustAdded] = useState(false)
  const [kin, setKin] = useState(null)
  const [detailsOpen, setDetailsOpen] = useState(readDetailsOpen)
  const [sexMissing, setSexMissing] = useState(false)
  const [autoLastName, setAutoLastName] = useState('')

  const firstNameRef = useRef(null)
  const panelRef = useRef(null)

  useEffect(() => {
    if (!prefill) { setKin(null); return }
    if (!prefill.nonce) return
    const nextKin = prefill.kin || null
    setKin(nextKin)
    setFirstName(prefill.firstName || '')
    setUnknownFirstName(false)
    const autoName = nextKin ? kinNamePrefill(nextKin, nextKin.sex || null) : ''
    setAutoLastName(autoName)
    setLastName(prefill.lastName || autoName)
    if (nextKin) {
      setSex(nextKin.sex || null)
      setBirthName('')
      setNickname('')
      setBirthDate('')
      setDeathDate('')
      setBirthDatePrecision(null)
      setDeathDatePrecision(null)
      setDeceased(false)
      setStatusTouched(false)
      setDateFieldsKey((k) => k + 1)
      setSexMissing(false)
    }
    setTouched({})
    if (prefill.relation?.personId != null) {
      setSelectedRelationType(prefill.relation.type)
      setRelations([{ personId: prefill.relation.personId, personName: prefill.relation.personName || '', type: prefill.relation.type }])
    }
  }, [prefill?.nonce, prefill === null]) // eslint-disable-line react-hooks/exhaustive-deps

  const duplicates = unknownFirstName ? [] : findLikelyDuplicates(persons, firstName, lastName)

  useEffect(() => {
    if (visible) {
      setTimeout(() => firstNameRef.current?.focus(), 300)
    }
  }, [visible])

  useEffect(() => {
    if (!visible) return

    function handleKeyDown(e) {
      if (e.key === 'Escape') {
        onClose()
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [visible, onClose])

  useEffect(() => {
    if (!relationDropdownOpen) return

    function handleClick(e) {
      if (!e.target.closest('.relation-dropdown-wrapper')) {
        setRelationDropdownOpen(false)
      }
    }

    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [relationDropdownOpen])

  useEffect(() => {
    if (justAdded && !loading && !error) {
      setFirstName('')
      setUnknownFirstName(false)
      setLastName('')
      setBirthName('')
      setNickname('')
      setSex(null)
      setBirthDate('')
      setDeathDate('')
      setBirthDatePrecision(null)
      setDeathDatePrecision(null)
      setDeceased(false)
      setStatusTouched(false)
      setDateFieldsKey((k) => k + 1)
      setRelations([])
      setTouched({})
      setSexMissing(false)
      setJustAdded(false)
      firstNameRef.current?.focus()
    }
  }, [justAdded, loading, error])

  const filteredPersons = persons.filter((p) => {
    if (!relationSearch) return true
    const fullName = `${p.firstName || ''} ${p.lastName || ''}`.toLowerCase()
    return fullName.includes(relationSearch.toLowerCase())
  })

  const handleAddRelation = (person) => {
    if (relations.some((r) => r.personId === person.id)) return

    setRelations((prev) => [
      ...prev,
      { personId: person.id, personName: treeNameLabel(person), type: selectedRelationType },
    ])
    setRelationSearch('')
    setRelationDropdownOpen(false)
  }

  const handleRemoveRelation = (personId) => {
    setRelations((prev) => prev.filter((r) => r.personId !== personId))
  }

  const changeBirthDate = (date, precision, end) => {
    setBirthDate(date)
    setBirthDatePrecision(precision)
    setDateEnds((prev) => ({ ...prev, birth: end }))
    if (!statusTouched) setDeceased(presumedDeceased(date))
  }
  const chooseStatus = (value) => {
    setDeceased(value)
    setStatusTouched(true)
  }

  const handleSubmit = (e) => {
    e.preventDefault()
    const keptDeath = deceased ? deathDate : ''
    const lifeFields = {
      deathDate: keptDeath || null,
      ...datePrecisionsOf({ birthDate, deathDate: keptDeath, birthDatePrecision, deathDatePrecision, birthDateEnd: dateEnds.birth, deathDateEnd: dateEnds.death }),
      isDeceased: deceased && !keptDeath,
    }

    if (!unknownFirstName && !firstName.trim()) {
      setTouched({ firstName: true })
      firstNameRef.current?.focus()
      return
    }

    const choices = kin ? kinSexChoices(kin) : null
    if (choices?.required && !sex) {
      setSexMissing(true)
      return
    }

    setJustAdded(true)

    if (kin) {
      const isMother = kin.type === 'parent' && sex === 'female'
      const shortName = lastName.trim()
      const otherName = birthName.trim()
      const names = isMother && otherName
        ? { lastName: otherName, birthName: shortName || null }
        : isMother ? { lastName: shortName, birthName: null } : { lastName: shortName, birthName: otherName || null }
      const kinRelations = relations.map((rel) => ({ ...rel, adopted: false }))
      if (kin.type === 'parent' && kin.coParentId != null) kinRelations.push({ personId: kin.coParentId, personName: '', type: 'spouse' })
      if (kin.type === 'parent') {
        for (const siblingId of kin.siblingIds || []) kinRelations.push({ personId: siblingId, personName: '', type: 'parent', adopted: false })
      }
      onSubmit({
        firstName: unknownFirstName ? '' : firstName.trim(),
        ...names,
        nickname: nickname.trim() || null,
        sex,
        birthDate: birthDate || null,
        ...lifeFields,
        relations: kinRelations,
        kin: true,
      })
      return
    }

    onSubmit({
      firstName: unknownFirstName ? '' : firstName.trim(),
      lastName: lastName.trim(),
      birthName: birthName.trim() || null,
      nickname: nickname.trim() || null,
      sex,
      birthDate: birthDate || null,
      ...lifeFields,
      relations: relations.map((rel) => ({ ...rel, adopted: adopted && (rel.type === 'child' || rel.type === 'parent') })),
    })
  }

  const relationTypeLabels = {
    parent: t('Parent de'),
    child: t('Enfant de'),
    spouse: t('Conjoint·e de'),
    sibling: t('Frère·Sœur de'),
  }
  const relationTypeTabs = {
    parent: t('Parent'),
    child: t('Enfant'),
    spouse: t('Conjoint·e'),
    sibling: t('Frère·Sœur'),
  }

  const typedName = !unknownFirstName && firstName.trim() ? firstName.trim().split(/[\s,]+/)[0] : ''
  const submitLabel = typedName ? t('Ajouter {name}', { name: typedName }) : t('Ajouter')
  const sexChoices = kin ? kinSexChoices(kin) : null
  const isMotherForm = kin?.type === 'parent' && sex === 'female'

  const chooseKinSex = (value) => {
    const next = sexChoices?.required ? value : (sex === value ? null : value)
    setSex(next)
    setSexMissing(false)
    if (lastName === autoLastName) {
      const autoName = kinNamePrefill(kin, next)
      setAutoLastName(autoName)
      setLastName(autoName)
    }
  }

  const toggleDetails = () => {
    const next = !detailsOpen
    writeDetailsOpen(next)
    setDetailsOpen(next)
  }

  const statusField = (
    <div className="pz-field">
      <span className="pz-label" id="ap-status-label">{t('Statut')}</span>
      <LifeStatusChoice deceased={deceased} sex={sex} name={typedName} className="apn-types apn-sex" labelledBy="ap-status-label" onChange={chooseStatus} onWhoSees={onWhoSees} discreet={discreetByDefault} />
    </div>
  )

  const duplicateBox = duplicates.length > 0 && (
    <div className="apn-duplicate" role="status">
      {duplicates.map((p) => (
        <p key={p.id} className="apn-duplicate-line">
          <span>{p.birthYear
            ? t('{name} ({year}) est déjà dans l’arbre.', { name: treeNameLabel(p), year: p.birthYear })
            : t('{name} est déjà dans l’arbre.', { name: treeNameLabel(p) })}</span>
          {onOpenPerson && (
            <button type="button" className="pz-btn pz-btn--ghost pz-btn--sm" onClick={() => onOpenPerson(p)}>{t('Ouvrir sa fiche')}</button>
          )}
        </p>
      ))}
    </div>
  )

  const renderKinForm = () => (
    <>
      {sexChoices && (
        <div className="pz-field">
          <div className="pz-tabs apn-types apn-kin-sex" role="radiogroup" aria-label={t('Lien')} aria-invalid={sexMissing || undefined}>
            {sexChoices.options.map(({ value, label }) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={sex === value}
                className={`pz-tab ${sex === value ? 'is-active' : ''}`}
                onClick={() => chooseKinSex(value)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      )}
      {sexMissing && <p className="apn-error-text">{t('Son père ou sa mère ?')}</p>}

      <div className="pz-field">
        <label htmlFor="ap-firstName">{t('Prénom')}</label>
        <input
          ref={firstNameRef}
          id="ap-firstName"
          type="text"
          className={touched.firstName && !unknownFirstName && !firstName.trim() ? 'apn-input--error' : ''}
          value={firstName}
          onChange={(e) => setFirstName(e.target.value)}
          autoComplete="off"
          autoCapitalize="words"
          enterKeyHint="done"
          disabled={unknownFirstName}
          aria-invalid={touched.firstName && !unknownFirstName && !firstName.trim()}
        />
      </div>
      {touched.firstName && !unknownFirstName && !firstName.trim() && (
        <p className="apn-error-text">{t('Il faut au moins un prénom.')}</p>
      )}
      {(!firstName.trim() || unknownFirstName) && (
        <label className="apn-deceased">
          <input
            type="checkbox"
            checked={unknownFirstName}
            onChange={(e) => {
              setUnknownFirstName(e.target.checked)
              setTouched({})
            }}
          />
          {t('Je ne connais pas son prénom')}
        </label>
      )}

      <div className="pz-field">
        <label htmlFor="ap-lastName">{isMotherForm ? t('Nom de naissance') : t('Nom')}</label>
        <input
          id="ap-lastName"
          type="text"
          className={isSurnameUppercase() ? 'pz-caps' : undefined}
          value={lastName}
          onChange={(e) => setLastName(e.target.value)}
          autoComplete="off"
          autoCapitalize="words"
        />
      </div>

      {duplicateBox}

      <div className="pz-field">
        <label htmlFor="ap-birthDate">{t('Année de naissance')} <span className="apn-optional">{t('facultatif')}</span></label>
        <DateField key={`b-${dateFieldsKey}`} id="ap-birthDate" value={birthDate} precision={birthDatePrecision} end={dateEnds.birth} warning={warnings.birth} onChange={changeBirthDate} />
      </div>

      {statusField}
      {deceased && (
        <div className="pz-field">
          <label htmlFor="ap-deathDate">{t('Décès')} <span className="apn-optional">{t('vide si inconnue')}</span></label>
          <DateField key={`d-${dateFieldsKey}`} id="ap-deathDate" value={deathDate} precision={deathDatePrecision} end={dateEnds.death} warning={warnings.death} onChange={(date, precision, end) => { setDeathDate(date); setDeathDatePrecision(precision); setDateEnds((prev) => ({ ...prev, death: end })) }} />
        </div>
      )}

      {detailsOpen && (
        <>
          <div className="pz-field">
            <label htmlFor="ap-birthName">
              {isMotherForm ? t("Nom d'usage") : t('Nom de naissance')} <span className="apn-optional">{t('si différent')}</span>
            </label>
            <input
              id="ap-birthName"
              type="text"
              className={isSurnameUppercase() ? 'pz-caps' : undefined}
              value={birthName}
              onChange={(e) => setBirthName(e.target.value)}
              autoComplete="off"
            />
          </div>
          <div className="pz-field">
            <label htmlFor="ap-nickname">{t('Surnom')} <span className="apn-optional">{t('facultatif')}</span></label>
            <input id="ap-nickname" type="text" value={nickname} onChange={(e) => setNickname(e.target.value)} autoComplete="off" maxLength={120} />
          </div>
        </>
      )}
      <button type="button" className="pz-link apn-more" onClick={toggleDetails} aria-expanded={detailsOpen}>
        {detailsOpen ? t('Moins de détails') : t('Plus de détails')}
      </button>

      {error && <div className="pz-error" role="alert">{error}</div>}
    </>
  )

  return (
    <div
      className={`add-person-panel ${visible ? 'add-person-panel--open' : ''}`}
      ref={panelRef}
      role="dialog"
      aria-labelledby="addPersonTitle"
      aria-hidden={!visible}
    >
      <div className="apn-head">
        <div className="pz-modal-head">
          <h2 id="addPersonTitle" className="pz-title">{withEmphasis(kin ? kinTitle(kin, sex) : t("Ajouter <em>quelqu'un</em>"))}</h2>
        </div>
        <button type="button" className="pz-btn pz-btn--ghost pz-btn--icon apn-close" onClick={onClose} aria-label={t('Fermer')}>
          <X size={18} strokeWidth={2} />
        </button>
      </div>

      <form className="apn-form" onSubmit={handleSubmit}>
        <div className="apn-scroll">
          {kin ? renderKinForm() : (<>
          <div className="pz-row2 apn-row">
            <div className="pz-field">
              <label htmlFor="ap-firstName">{t('Prénom')}</label>
              <input
                ref={firstNameRef}
                id="ap-firstName"
                type="text"
                className={touched.firstName && !unknownFirstName && !firstName.trim() ? 'apn-input--error' : ''}
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                placeholder={t('Marie')}
                autoComplete="off"
                disabled={unknownFirstName}
                aria-invalid={touched.firstName && !unknownFirstName && !firstName.trim()}
              />
            </div>
            {(!firstName.trim() || unknownFirstName) && (
              <label className="apn-deceased apn-row-check">
                <input
                  type="checkbox"
                  checked={unknownFirstName}
                  onChange={(e) => {
                    setUnknownFirstName(e.target.checked)
                    setTouched({})
                  }}
                />
                {t('Je ne connais pas son prénom')}
              </label>
            )}
            <div className="pz-field">
              <label htmlFor="ap-lastName">{t('Nom')}</label>
              <input
                id="ap-lastName"
                type="text"
                className={isSurnameUppercase() ? 'pz-caps' : undefined}
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                placeholder={t('Dupont')}
                autoComplete="off"
              />
            </div>
          </div>
          {touched.firstName && !unknownFirstName && !firstName.trim() && (
            <p className="apn-error-text">{t('Il faut au moins un prénom.')}</p>
          )}
          {duplicateBox}

          <div className="pz-field">
            <span className="pz-label" id="ap-sex-label">{t('Sexe')} <span className="apn-optional">{t('facultatif')}</span></span>
            <div className="pz-tabs apn-types apn-sex" role="group" aria-labelledby="ap-sex-label">
              {SEX_CHOICES.map(({ value, label }) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={sex === value}
                  className={`pz-tab ${sex === value ? 'is-active' : ''}`}
                  onClick={() => setSex(sex === value ? null : value)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {statusField}

          <div className="pz-row2 apn-row">
            <div className="pz-field">
              <label htmlFor="ap-birthDate">{t('Naissance')}</label>
              <DateField key={`b-${dateFieldsKey}`} id="ap-birthDate" value={birthDate} precision={birthDatePrecision} end={dateEnds.birth} warning={warnings.birth} onChange={changeBirthDate} />
            </div>
            {deceased && (
              <div className="pz-field">
                <label htmlFor="ap-deathDate">{t('Décès')} <span className="apn-optional">{t('vide si inconnue')}</span></label>
                <DateField key={`d-${dateFieldsKey}`} id="ap-deathDate" value={deathDate} precision={deathDatePrecision} end={dateEnds.death} warning={warnings.death} onChange={(date, precision, end) => { setDeathDate(date); setDeathDatePrecision(precision); setDateEnds((prev) => ({ ...prev, death: end })) }} />
              </div>
            )}
          </div>

          {detailsOpen && (<>
          <div className="pz-field">
            <label htmlFor="ap-birthName">{t('Nom de naissance')} <span className="apn-optional">{t('si différent')}</span></label>
            <input
              id="ap-birthName"
              type="text"
              className={isSurnameUppercase() ? 'pz-caps' : undefined}
              value={birthName}
              onChange={(e) => setBirthName(e.target.value)}
              placeholder={t('Martin')}
              autoComplete="off"
            />
          </div>

          <div className="pz-field">
            <label htmlFor="ap-nickname">{t('Surnom')} <span className="apn-optional">{t('facultatif')}</span></label>
            <input
              id="ap-nickname"
              type="text"
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              placeholder={t('Loulou')}
              autoComplete="off"
              maxLength={120}
            />
          </div>
          </>)}
          <button type="button" className="pz-link apn-more" onClick={toggleDetails} aria-expanded={detailsOpen}>
            {detailsOpen ? t('Moins de détails') : t('Plus de détails')}
          </button>

          <section className="apn-section">
            <h3 className="apn-section-title">{t('Place dans la famille')}</h3>

            <div className="pz-tabs apn-types" role="radiogroup" aria-label={t('Type de lien')}>
              {Object.entries(relationTypeTabs).map(([type, label]) => (
                <button
                  key={type}
                  type="button"
                  role="radio"
                  aria-checked={selectedRelationType === type}
                  className={`pz-tab ${selectedRelationType === type ? 'is-active' : ''}`}
                  onClick={() => setSelectedRelationType(type)}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="pz-field relation-dropdown-wrapper apn-relation">
              <label htmlFor="ap-relationSearch">{relationTypeLabels[selectedRelationType]}</label>
              <div className="apn-search">
                <Search size={15} strokeWidth={2} className="apn-search-icon" />
                <input
                  id="ap-relationSearch"
                  type="text"
                  value={relationSearch}
                  onChange={(e) => {
                    setRelationSearch(e.target.value)
                    setRelationDropdownOpen(true)
                  }}
                  onFocus={() => setRelationDropdownOpen(true)}
                  placeholder={t("Chercher dans l'arbre")}
                  autoComplete="off"
                />
                <ChevronDown size={15} strokeWidth={2} className="apn-search-chevron" />
              </div>

              {relationDropdownOpen && filteredPersons.length > 0 && (
                <ul className="apn-dropdown">
                  {filteredPersons.slice(0, 8).map((p) => (
                    <li key={p.id}>
                      <button type="button" className="apn-dropdown-item" onClick={() => handleAddRelation(p)}>
                        <span className="apn-avatar" aria-hidden="true">
                          {p.photo ? <PortraitThumb src={p.photo} crop={p.avatarCrop} /> : <NoPhotoPortrait person={p} />}
                        </span>
                        <span className="apn-dropdown-name"><PersonName person={p} /></span>
                        {(p.birthYear || p.birthDate) && (
                          <span className="apn-dropdown-date">{p.birthYear || String(p.birthDate).slice(0, 4)}</span>
                        )}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {(selectedRelationType === 'child' || selectedRelationType === 'parent') && (
              <label className="apn-deceased">
                <input type="checkbox" checked={adopted} onChange={(e) => setAdopted(e.target.checked)} />
                {sex === 'male' ? t('Adopté') : sex === 'female' ? t('Adoptée') : t('Adopté(e)')}
              </label>
            )}

            {relations.length > 0 && (
              <div className="apn-links">
                {relations.map((rel) => (
                  <div key={rel.personId} className="apn-link">
                    <span className="apn-link-type">{relationTypeLabels[rel.type]}</span>
                    <span className="apn-link-name">{rel.personName}</span>
                    <button
                      type="button"
                      className="pz-btn pz-btn--ghost pz-btn--icon apn-link-remove"
                      onClick={() => handleRemoveRelation(rel.personId)}
                      aria-label={t('Retirer {name}', { name: rel.personName })}
                    >
                      <X size={14} strokeWidth={2.2} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {error && <div className="pz-error" role="alert">{error}</div>}
          </>)}
        </div>

        <div className="apn-actions">
          <button type="button" className="pz-btn pz-btn--ghost" onClick={onClose}>
            {t('Annuler')}
          </button>
          <button type="submit" className="pz-btn pz-btn--primary" disabled={loading}>
            <UserPlus size={16} strokeWidth={2} />
            <PzBusy busy={loading} busyLabel={t('Ajout en cours')}>{submitLabel}</PzBusy>
          </button>
        </div>
      </form>
    </div>
  )
}

export default AddPersonPanel
