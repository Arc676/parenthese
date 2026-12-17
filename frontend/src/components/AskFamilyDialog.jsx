import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, Check, Plus, Search, Send, UserRound, X } from 'lucide-react'
import './AskFamily.css'
import { t } from '../i18n/index.js'
import { withEmphasis } from '../utils/richText.jsx'
import { shortNameLabel, treeNameLabel } from '../utils/personName.js'
import { buildAskMessage, buildGuestAskMessage, buildReminder, missingLine } from '../utils/familyAsk.js'
import { copyText, shareText } from '../utils/copyText.js'
import { notify } from '../utils/notify.js'
import PortraitThumb from './PortraitThumb.jsx'
import NoPhotoPortrait from './NoPhotoPortrait.jsx'
import AskFollow from './AskFollow.jsx'
import { Button, Field } from '../ui'

const FIRST_CHECKED = 2
const FIRST_SHOWN = 4
const SEARCH_MAX = 8
const LINK_DELAY_MS = 250
const GUEST = 'guest'
const NAME_MAX = 60

const normalize = (value) => String(value || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

function matching(people, query, max) {
  const words = normalize(query).split(/\s+/).filter(Boolean)
  if (!words.length) return null
  return people.filter((person) => {
    const name = normalize(`${person.firstName || ''} ${person.lastName || ''} ${person.birthName || ''} ${person.nickname || ''}`)
    return words.every((word) => name.includes(word))
  }).slice(0, max)
}

export function AskFace({ person, size = 'm' }) {
  return (
    <span className={`ask-face ask-face--${size}`} aria-hidden="true">
      {person?.photo ? <PortraitThumb src={person.photo} crop={person.avatarCrop} /> : <NoPhotoPortrait person={person} />}
    </span>
  )
}

export default function AskFamilyDialog({
  visible, recipients = [], everyone = [], people = [], relativesFor, describe, kinOf, isParents, buildLink, treeLink = '',
  follows = [], mediaUrl, onReview, onRenew, onSent, onClose,
}) {
  const [recipientId, setRecipientId] = useState(null)
  const [step, setStep] = useState('who')
  const [query, setQuery] = useState('')
  const [guestName, setGuestName] = useState('')
  const [aboutQuery, setAboutQuery] = useState('')
  const [picked, setPicked] = useState([])
  const [checked, setChecked] = useState([])
  const [message, setMessage] = useState('')
  const [edited, setEdited] = useState(false)
  const [allShown, setAllShown] = useState(false)
  const [link, setLink] = useState('')
  const [linkFailed, setLinkFailed] = useState(false)
  const [seed, setSeed] = useState([])
  const [reminding, setReminding] = useState(null)
  const linksRef = useRef(new Map())
  const remindLinksRef = useRef(new Map())
  const askIdsRef = useRef(new Map())
  const lastLinkRef = useRef('')
  const messageRef = useRef(null)

  useEffect(() => {
    if (!visible) return undefined
    setStep(follows.length ? 'follow' : 'who')
    setQuery('')
    setGuestName('')
    setSeed([])
    setRecipientId(recipients[0] ? String(recipients[0].person.id) : null)
    const onKey = (event) => { if (event.key === 'Escape') onClose?.() }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [visible]) // eslint-disable-line react-hooks/exhaustive-deps

  const found = useMemo(() => {
    const persons = matching(everyone.map(({ person }) => person), query, SEARCH_MAX)
    return persons && everyone.filter(({ person }) => persons.includes(person))
  }, [everyone, query])

  const guest = recipientId === GUEST
  const recipient = useMemo(() => everyone.find(({ person }) => String(person.id) === recipientId)?.person || null, [everyone, recipientId])
  const name = guest ? guestName.trim() : recipient ? shortNameLabel(recipient) : ''
  const relatives = useMemo(() => {
    if (step !== 'about' || !recipientId) return []
    const own = relativesFor(guest ? null : recipientId)
    return [...picked, ...own.filter(({ person }) => !picked.some((other) => String(other.person.id) === String(person.id)))]
  }, [step, recipientId, guest, picked, relativesFor])
  const aboutFound = useMemo(() => (guest && step === 'about' ? matching(people, aboutQuery, SEARCH_MAX) : null), [guest, step, people, aboutQuery])
  const about = useMemo(() => relatives.filter(({ person }) => checked.includes(String(person.id))).map(({ person }) => person), [relatives, checked])
  const askKey = step === 'about' && name && about.length ? `${guest ? `${GUEST}:${name}` : recipient.id}|${about.map((person) => person.id).join(',')}` : ''

  useEffect(() => {
    setLinkFailed(false)
    if (!askKey) {
      setLink('')
      return undefined
    }
    const known = linksRef.current.get(askKey)
    if (known) {
      setLink(known)
      return undefined
    }
    setLink('')
    let current = true
    const timer = setTimeout(async () => {
      try {
        const created = await buildLink(guest ? { name, about: about.map((person) => person.id) } : { to: recipient.id, about: about.map((person) => person.id) })
        linksRef.current.set(askKey, created.link)
        askIdsRef.current.set(created.link, created.id)
        if (current) setLink(created.link)
      } catch {
        if (current) setLinkFailed(true)
      }
    }, LINK_DELAY_MS)
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [askKey]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (step !== 'about' || !name || !link) return
    const previous = lastLinkRef.current
    lastLinkRef.current = link
    if (edited && previous) {
      setMessage((current) => current.replace(previous, link))
      return
    }
    setMessage(guest
      ? buildGuestAskMessage({ name, about, kinOf, parents: isParents(about, null), link })
      : buildAskMessage({ recipient, about, parents: isParents(about, recipient.id), link }))
  }, [step, link]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!visible) return null

  const goAbout = () => {
    const list = relativesFor(guest ? null : recipientId)
    const seeded = seed.filter((person) => String(person.id) !== recipientId)
    setPicked(seeded.filter((person) => !list.some((entry) => String(entry.person.id) === String(person.id))).map(describe))
    setAboutQuery('')
    setChecked(seeded.length
      ? seeded.map((person) => String(person.id))
      : list.filter(({ missing }) => missing.length).slice(0, FIRST_CHECKED).map(({ person }) => String(person.id)))
    setEdited(false)
    setAllShown(false)
    lastLinkRef.current = ''
    setStep('about')
  }
  const toggle = (id) => setChecked((current) => (current.includes(id) ? current.filter((other) => other !== id) : [...current, id]))
  const pick = (person) => {
    const id = String(person.id)
    if (!relatives.some((entry) => String(entry.person.id) === id)) setPicked((current) => [describe(person), ...current])
    setChecked((current) => (current.includes(id) ? current : [...current, id]))
    setAboutQuery('')
  }

  const send = async () => {
    if (await shareText(message)) {
      notify(t('Message copié'))
      if (await onSent?.(askIdsRef.current.get(link))) setStep('follow')
      return
    }
    messageRef.current?.focus()
    messageRef.current?.select()
  }

  const askOther = (follow) => {
    const others = recipients.filter(({ person }) => String(person.id) !== String(follow.ask.to))
    setSeed(follow.items.filter((item) => !item.answer).map((item) => item.person).filter((person, index, all) => all.indexOf(person) === index))
    setRecipientId(others[0] ? String(others[0].person.id) : null)
    setQuery('')
    setGuestName('')
    setStep('who')
  }

  const askNew = () => {
    setSeed([])
    setRecipientId(recipients[0] ? String(recipients[0].person.id) : null)
    setQuery('')
    setGuestName('')
    setStep('who')
  }

  const remind = async (follow) => {
    const reminder = { follow, link: remindLinksRef.current.get(follow.ask.id) || '', message: '', failed: false }
    setReminding(reminder)
    setStep('remind')
    let link = reminder.link
    if (!link) {
      try {
        link = await onRenew(follow.ask.id)
        remindLinksRef.current.set(follow.ask.id, link)
      } catch {
        setReminding((current) => (current?.follow === follow ? { ...current, failed: true } : current))
        return
      }
    }
    const items = follow.items.filter((item) => !item.answer)
    setReminding((current) => (current?.follow === follow
      ? { ...current, link, message: buildReminder({ name: follow.name, items, guest: !follow.recipient, link }) }
      : current))
  }

  const sendReminder = async () => {
    if (await shareText(reminding.message)) {
      notify(t('Message copié'))
      setStep('follow')
      return
    }
    messageRef.current?.focus()
    messageRef.current?.select()
  }

  const backToFollows = follows.length > 0 && (
    <button type="button" className="pz-eyebrow ask-back" onClick={() => setStep('follow')}>
      <ArrowLeft size={14} strokeWidth={2} aria-hidden="true" />{t('Vos demandes')}
    </button>
  )

  const copyTreeLink = async () => {
    if (await copyText(treeLink)) notify(t('Lien copié'))
  }

  const list = found ?? recipients

  return (
    <div className="pz-overlay" onClick={() => onClose?.()}>
      <div className="pz-modal ask-dialog" role="dialog" aria-modal="true" aria-labelledby="askTitle" onClick={(event) => event.stopPropagation()}>
        <Button variant="ghost" iconOnly className="pz-modal-close" onClick={onClose} aria-label={t('Fermer')}>
          <X size={18} strokeWidth={2} />
        </Button>

        {step === 'follow' ? (
          <>
            <div className="pz-modal-head">
              <p className="pz-eyebrow">{t('Demander à la famille')}</p>
              <h1 id="askTitle" className="pz-title">{withEmphasis(t('Vos <em>demandes</em>'))}</h1>
            </div>
            <Button size="small" className="ask-new" onClick={askNew}>
              <Plus size={16} strokeWidth={2} aria-hidden="true" />{t('Nouvelle demande')}
            </Button>
            <AskFollow follows={follows} mediaUrl={mediaUrl} onReview={onReview} onRemind={remind} onAskOther={askOther} />
          </>
        ) : step === 'remind' && reminding ? (
          <>
            <div className="pz-modal-head">
              {backToFollows}
              <h1 id="askTitle" className="pz-title">{withEmphasis(t('Relancer <em>{name}</em>', { name: reminding.follow.name }))}</h1>
            </div>
            <div className="pz-field">
              <label htmlFor="askMessage">{t('Le message')}</label>
              <textarea id="askMessage" ref={messageRef} rows={5} value={reminding.message} readOnly={!reminding.link} placeholder={reminding.failed ? '' : t('Le lien se prépare…')} onChange={(event) => setReminding((current) => ({ ...current, message: event.target.value }))} />
              {reminding.failed && <p className="pz-small" role="alert">{t('Le lien de la demande n’a pas pu être créé. Réessayez.')}</p>}
            </div>
            <div className="ask-send">
              <Button block disabled={!reminding.link || !reminding.message.trim()} onClick={sendReminder}>
                <Send size={17} strokeWidth={2} aria-hidden="true" />{t('Envoyer à {name}', { name: reminding.follow.name })}
              </Button>
            </div>
          </>
        ) : step === 'who' ? (
          <>
            <div className="pz-modal-head">
              {backToFollows || <p className="pz-eyebrow">{t('Demander à la famille')}</p>}
              <h1 id="askTitle" className="pz-title">{withEmphasis(t('À <em>qui</em> ?'))}</h1>
            </div>
            <label className="ask-search">
              <Search size={18} strokeWidth={2} aria-hidden="true" />
              <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t('Chercher dans la famille')} aria-label={t('Chercher dans la famille')} autoComplete="off" />
            </label>
            <div className="ask-group">
              {!found && list.length > 0 && <p className="pz-eyebrow ask-group-label">{t('Vos proches')}</p>}
              {found && list.length === 0 && <p className="pz-small">{t('Personne ne correspond à cette recherche.')}</p>}
              <ul className="ask-people" role="listbox" aria-label={t('À qui ?')}>
                {list.map(({ person, label }) => {
                  const id = String(person.id)
                  const active = id === recipientId
                  return (
                    <li key={id}>
                      <button type="button" role="option" aria-selected={active} className={`ask-person${active ? ' is-active' : ''}`} onClick={() => setRecipientId(id)}>
                        <AskFace person={person} />
                        <span className="ask-person-id">
                          <span className="ask-person-name">{treeNameLabel(person)}</span>
                          {label && <span className="pz-small">{label}</span>}
                        </span>
                        {active && <Check size={18} strokeWidth={2.2} className="ask-check" aria-hidden="true" />}
                      </button>
                    </li>
                  )
                })}
              </ul>
              {!found && (
                <button type="button" aria-pressed={guest} className={`ask-person${guest ? ' is-active' : ''}`} onClick={() => setRecipientId(GUEST)}>
                  <span className="ask-face ask-face--m ask-face--guest" aria-hidden="true"><UserRound size={20} strokeWidth={1.8} /></span>
                  <span className="ask-person-id">
                    <span className="ask-person-name">{t('Quelqu’un hors de l’arbre')}</span>
                  </span>
                  {guest && <Check size={18} strokeWidth={2.2} className="ask-check" aria-hidden="true" />}
                </button>
              )}
              {guest && !found && (
                <Field className="ask-guest-name" label={t('Son prénom')} id="askGuestName" type="text" value={guestName} onChange={(event) => setGuestName(event.target.value)} maxLength={NAME_MAX} autoComplete="off" required autoFocus />
              )}
            </div>
            <Button block disabled={!name} onClick={goAbout}>
              {name ? t('Continuer avec {name}', { name }) : t('Continuer')}<ArrowRight size={17} strokeWidth={2} aria-hidden="true" />
            </Button>
          </>
        ) : (
          <>
            <div className="pz-modal-head">
              <button type="button" className="pz-eyebrow ask-back" onClick={() => setStep('who')}>
                <ArrowLeft size={14} strokeWidth={2} aria-hidden="true" />{t('Demander à {name}', { name })}
              </button>
              <h1 id="askTitle" className="pz-title">{withEmphasis(guest ? t('Sur <em>qui</em> demander à {name} ?', { name }) : t('Sur <em>qui</em> lui demander ?'))}</h1>
            </div>
            {guest && (
              <div className="ask-group">
                <label className="ask-search">
                  <Search size={18} strokeWidth={2} aria-hidden="true" />
                  <input type="search" value={aboutQuery} onChange={(event) => setAboutQuery(event.target.value)} placeholder={t('Chercher dans l’arbre')} aria-label={t('Chercher dans l’arbre')} autoComplete="off" />
                </label>
                {aboutFound && (aboutFound.length === 0 ? (
                  <p className="pz-small">{t('Personne ne correspond à cette recherche.')}</p>
                ) : (
                  <ul className="ask-people" aria-label={t('Chercher dans l’arbre')}>
                    {aboutFound.map((person) => (
                      <li key={person.id}>
                        <button type="button" className="ask-person" onClick={() => pick(person)}>
                          <AskFace person={person} />
                          <span className="ask-person-id"><span className="ask-person-name">{treeNameLabel(person)}</span></span>
                          {checked.includes(String(person.id)) && <Check size={18} strokeWidth={2.2} className="ask-check" aria-hidden="true" />}
                        </button>
                      </li>
                    ))}
                  </ul>
                ))}
              </div>
            )}
            {aboutFound || (relatives.length === 0 && guest) ? null : relatives.length === 0 ? (
              <p className="pz-small">{t('{name} n’a pas encore de proches dans l’arbre.', { name })}</p>
            ) : (
              <div className="ask-group">
                <ul className="ask-rows">
                  {(allShown ? relatives : relatives.slice(0, FIRST_SHOWN)).map(({ person, missing, relation }) => {
                    const id = String(person.id)
                    const on = checked.includes(id)
                    return (
                      <li key={id}>
                        <label className={`ask-row${on ? ' is-on' : ''}`}>
                          <input type="checkbox" checked={on} onChange={() => toggle(id)} />
                          <AskFace person={person} size="l" />
                          <span className="ask-person-id">
                            <span className="ask-row-name">{relation ? `${treeNameLabel(person)}, ${relation}` : treeNameLabel(person)}</span>
                            <span className="pz-small">{missingLine(missing)}</span>
                          </span>
                        </label>
                      </li>
                    )
                  })}
                </ul>
                {!allShown && relatives.length > FIRST_SHOWN && (
                  <button type="button" className="pz-link ask-more" onClick={() => setAllShown(true)}>{guest ? t('Voir vos autres proches ({n})', { n: relatives.length - FIRST_SHOWN }) : t('Voir ses autres proches ({n})', { n: relatives.length - FIRST_SHOWN })}</button>
                )}
              </div>
            )}
            {about.length > 0 && (
              <div className="pz-field">
                <label htmlFor="askMessage">{t('Le message')}</label>
                <textarea id="askMessage" ref={messageRef} rows={5} value={link ? message : ''} readOnly={!link} placeholder={linkFailed ? '' : t('Le lien se prépare…')} onChange={(event) => { setMessage(event.target.value); setEdited(true) }} />
                {linkFailed && <p className="pz-small" role="alert">{t('Le lien de la demande n’a pas pu être créé. Réessayez.')}</p>}
              </div>
            )}
            <div className="ask-send">
              <Button block disabled={!about.length || !link || !message.trim()} onClick={send}>
                <Send size={17} strokeWidth={2} aria-hidden="true" />{t('Envoyer à {name}', { name })}
              </Button>
              {treeLink && <button type="button" className="pz-link" onClick={copyTreeLink}>{t('Ou copier simplement le lien de l’arbre')}</button>}
            </div>
          </>
        )}
      </div>
    </div>
  )
}
