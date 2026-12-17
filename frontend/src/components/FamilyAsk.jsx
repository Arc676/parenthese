import { useEffect, useMemo, useRef, useState } from 'react'
import { Camera, Check, CircleMinus, Forward, ImagePlus, Mic, Pencil, Square, X } from 'lucide-react'
import './AskFamily.css'
import { t } from '../i18n/index.js'
import { withEmphasis } from '../utils/richText.jsx'
import { shortNameLabel } from '../utils/personName.js'
import { memoryHint } from '../utils/familyAsk.js'
import { sentText } from '../utils/notify.js'
import PzBusy from './PzBusy.jsx'
import { AskFace } from './AskFamilyDialog.jsx'
import { Button, Field } from '../ui'

const canRecord = () => typeof window !== 'undefined' && typeof window.MediaRecorder === 'function' && Boolean(navigator.mediaDevices?.getUserMedia)
const normalize = (value) => String(value || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
const clock = (seconds) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`

function PhotoQuestion({ person, busy, onSend, onForward, onSkip }) {
  const pick = (event) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (file) onSend(file)
  }
  return (
    <>
      <h2 className="pz-title ask-q-title">{withEmphasis(t('Vous avez une photo de <em>{name}</em> ?', { name: shortNameLabel(person) }))}</h2>
      <div className="ask-answers">
        <label className={`pz-btn pz-btn--primary pz-btn--block ask-answer${busy ? ' is-disabled' : ''}`}>
          <input type="file" accept="image/*" className="pz-sr" onChange={pick} disabled={busy} />
          <PzBusy busy={busy} busyLabel={t('Envoi en cours')}><ImagePlus size={19} strokeWidth={2} aria-hidden="true" />{t('Choisir une photo')}</PzBusy>
        </label>
        <label className={`pz-btn pz-btn--secondary pz-btn--block ask-answer${busy ? ' is-disabled' : ''}`}>
          <input type="file" accept="image/*" capture="environment" className="pz-sr" onChange={pick} disabled={busy} />
          <Camera size={19} strokeWidth={2} aria-hidden="true" />{t('Photographier un tirage')}
        </label>
        <Button variant="secondary" block className="ask-answer" onClick={onForward} disabled={busy}>
          <Forward size={19} strokeWidth={2} aria-hidden="true" /><span className="ask-grow">{t('Je sais qui en a une')}</span><span className="pz-small">{t('Faire suivre')}</span>
        </Button>
        <Button variant="ghost" block className="ask-answer ask-answer--quiet" onClick={onSkip} disabled={busy}>
          <CircleMinus size={19} strokeWidth={2} aria-hidden="true" />{t('Je n’en ai pas')}
        </Button>
      </div>
    </>
  )
}

function FacesQuestion({ person, media, chips = [], everyone = [], busy, onSend, onSkip }) {
  const [point, setPoint] = useState(null)
  const [named, setNamed] = useState([])
  const [other, setOther] = useState(false)
  const [query, setQuery] = useState('')
  const taken = new Set(named.map((tag) => String(tag.personId)))
  const found = useMemo(() => {
    const words = normalize(query).split(/\s+/).filter(Boolean)
    if (!words.length) return []
    return everyone.filter((candidate) => words.every((word) => normalize(`${candidate.firstName || ''} ${candidate.lastName || ''}`).includes(word))).slice(0, 5)
  }, [everyone, query])

  const tap = (event) => {
    const box = event.currentTarget.querySelector('img').getBoundingClientRect()
    setPoint({ x: Math.min(1, Math.max(0, (event.clientX - box.left) / box.width)), y: Math.min(1, Math.max(0, (event.clientY - box.top) / box.height)) })
    setOther(false)
    setQuery('')
  }
  const name = (candidate) => {
    setNamed((current) => [...current.filter((tag) => String(tag.personId) !== String(candidate.id)), { personId: String(candidate.id), x: point.x, y: point.y, person: candidate }])
    setPoint(null)
    setOther(false)
    setQuery('')
  }
  const chip = (candidate) => (
    <Button key={candidate.id} variant="secondary" size="small" className="ask-chip" onClick={() => name(candidate)}>
      <AskFace person={candidate} size="s" />{shortNameLabel(candidate)}
    </Button>
  )

  return (
    <>
      <button type="button" className="ask-pic" onClick={tap} aria-label={t('Toucher un visage')}>
        <img src={media.url} alt="" draggable="false" />
        {named.map((tag) => (
          <span key={tag.personId} className="ask-ring is-named" style={{ left: `${tag.x * 100}%`, top: `${tag.y * 100}%` }}>
            <span className="ask-ring-name">{shortNameLabel(tag.person)}</span>
          </span>
        ))}
        {point && <span className="ask-ring" style={{ left: `${point.x * 100}%`, top: `${point.y * 100}%` }} />}
      </button>
      <h2 className="pz-title ask-q-title">{t('Qui est sur cette photo ?')}</h2>
      <p className="pz-sub">{point ? t('Qui est-ce ?') : named.length ? t('Touchez un autre visage, ou continuez.') : t('Une photo rangée avec {name}, sans nom. Touchez un visage.', { name: shortNameLabel(person) })}</p>
      {point && (
        <div className="ask-chips">
          {chips.filter((candidate) => !taken.has(String(candidate.id))).map(chip)}
          <Button variant="secondary" size="small" className="ask-chip ask-chip--plain" onClick={() => setOther(true)}>{t('Une autre personne')}</Button>
          <Button variant="secondary" size="small" className="ask-chip ask-chip--plain" onClick={() => setPoint(null)}>{t('Je ne sais pas')}</Button>
        </div>
      )}
      {point && other && (
        <div className="ask-other">
          <input className="pz-input" type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t('Tapez un prénom')} aria-label={t('Prénom de la personne')} autoComplete="off" autoFocus />
          {found.length > 0 && <div className="ask-chips">{found.filter((candidate) => !taken.has(String(candidate.id))).map(chip)}</div>}
        </div>
      )}
      <div className="ask-foot">
        {named.length > 0 && (
          <Button block className="ask-answer" disabled={busy} onClick={() => onSend(named.map(({ personId, x, y }) => ({ personId, x, y })))}>
            <PzBusy busy={busy} busyLabel={t('Envoi en cours')}><Check size={19} strokeWidth={2} aria-hidden="true" />{t('Continuer')}</PzBusy>
          </Button>
        )}
        {named.length === 0 && <button type="button" className="pz-link" onClick={onSkip}>{t('Passer cette question')}</button>}
      </div>
    </>
  )
}

function useRecorder() {
  const [state, setState] = useState('idle')
  const [seconds, setSeconds] = useState(0)
  const [clip, setClip] = useState(null)
  const live = useRef({ recorder: null, stream: null, timer: null })

  const release = () => {
    window.clearInterval(live.current.timer)
    live.current.stream?.getTracks().forEach((track) => track.stop())
    live.current = { recorder: null, stream: null, timer: null }
  }
  useEffect(() => () => { release(); if (clip) URL.revokeObjectURL(clip.url) }, [clip])

  const start = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const recorder = new MediaRecorder(stream)
      const chunks = []
      recorder.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data) }
      recorder.onstop = () => {
        const type = (recorder.mimeType || 'audio/webm').split(';')[0]
        const file = new File(chunks, type.includes('mp4') ? 'souvenir.m4a' : 'souvenir.webm', { type })
        setClip({ file, url: URL.createObjectURL(file) })
        setState('done')
        release()
      }
      recorder.start()
      const begun = Date.now()
      live.current = { recorder, stream, timer: window.setInterval(() => setSeconds(Math.round((Date.now() - begun) / 1000)), 250) }
      setSeconds(0)
      setState('recording')
    } catch {
      release()
      setState('denied')
    }
  }
  const stop = () => live.current.recorder?.stop()
  const reset = () => { setClip(null); setSeconds(0); setState('idle') }
  return { state, seconds, clip, start, stop, reset }
}

function MemoryQuestion({ person, busy, onSend, onSkip }) {
  const recordable = canRecord()
  const [writing, setWriting] = useState(!recordable)
  const [text, setText] = useState('')
  const rec = useRecorder()
  const voice = !writing && rec.state !== 'denied'

  return (
    <>
      <h2 className="pz-title ask-q-title">{withEmphasis(t('Un souvenir de <em>{name}</em> ?', { name: shortNameLabel(person) }))}</h2>
      <p className="pz-sub">{memoryHint(person)}</p>
      {voice ? (
        <div className="ask-voice">
          {rec.state === 'done' ? (
            <>
              <audio className="ask-audio" src={rec.clip.url} controls />
              <Button block className="ask-answer" disabled={busy} onClick={() => onSend({ file: rec.clip.file })}>
                <PzBusy busy={busy} busyLabel={t('Envoi en cours')}>{t('Envoyer')}</PzBusy>
              </Button>
              <button type="button" className="pz-link" onClick={rec.reset} disabled={busy}>{t('Recommencer')}</button>
            </>
          ) : (
            <>
              <span className="ask-time">{clock(rec.seconds)}</span>
              <button type="button" className={`ask-rec${rec.state === 'recording' ? ' is-on' : ''}`} onClick={rec.state === 'recording' ? rec.stop : rec.start} aria-label={rec.state === 'recording' ? t('Arrêter') : t('Enregistrer')}>
                <span>{rec.state === 'recording' ? <Square size={28} strokeWidth={0} fill="currentColor" aria-hidden="true" /> : <Mic size={30} strokeWidth={2} aria-hidden="true" />}</span>
              </button>
              <p className="pz-small">{rec.state === 'recording' ? t('Touchez pour arrêter') : t('Touchez pour raconter à voix haute')}</p>
            </>
          )}
          {rec.state !== 'recording' && rec.state !== 'done' && (
            <button type="button" className="pz-link ask-write" onClick={() => setWriting(true)}><Pencil size={14} strokeWidth={2} aria-hidden="true" />{t('Écrire plutôt')}</button>
          )}
        </div>
      ) : (
        <div className="ask-voice">
          {rec.state === 'denied' && <p className="pz-small">{t('Le micro n’est pas disponible. Vous pouvez l’écrire.')}</p>}
          <div className="pz-field ask-text">
            <textarea rows={5} value={text} onChange={(event) => setText(event.target.value)} aria-label={t('Votre souvenir')} placeholder={t('Votre souvenir')} autoFocus />
          </div>
          <Button block className="ask-answer" disabled={busy || !text.trim()} onClick={() => onSend({ text: text.trim() })}>
            <PzBusy busy={busy} busyLabel={t('Envoi en cours')}>{t('Envoyer')}</PzBusy>
          </Button>
          {recordable && rec.state !== 'denied' && <button type="button" className="pz-link ask-write" onClick={() => setWriting(false)}><Mic size={14} strokeWidth={2} aria-hidden="true" />{t('Raconter à voix haute')}</button>}
        </div>
      )}
      {rec.state !== 'recording' && <button type="button" className="pz-link ask-skip" onClick={onSkip} disabled={busy}>{t('Passer cette question')}</button>}
    </>
  )
}

export default function FamilyAsk({
  open = false, title = '', asker = null, recipient = null, guestName = '', rows = [], questions = [], askName = false, defaultName = '',
  chipsFor, everyone = [], onPhoto, onFaces, onMemory, onForward, onClose,
}) {
  const [index, setIndex] = useState(-1)
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState('')
  const [name, setName] = useState(defaultName)

  if (!open || !questions.length) return null

  const total = questions.length
  const question = index >= 0 && index < total ? questions[index] : null
  const next = () => { setError(''); setIndex((current) => current + 1) }
  const answer = async (send) => {
    setBusy(true)
    setError('')
    const ok = await send()
    setBusy(false)
    if (ok) { setSent(true); next() }
    else setError(t('Ce n’est pas parti. Réessayez.'))
  }
  const signer = askName ? name.trim() : guestName

  return (
    <section className="pz-modal ask-sheet" role="dialog" aria-labelledby="askSheetTitle">
      {index < 0 && (
        <>
          <Button variant="ghost" iconOnly className="pz-modal-close" onClick={onClose} aria-label={t('Fermer')}><X size={18} strokeWidth={2} /></Button>
          <div className="ask-intro-head">
            {asker && <AskFace person={asker} size="m" />}
            <h1 id="askSheetTitle" className="pz-title ask-intro-title">{withEmphasis(title)}</h1>
          </div>
          <ul className="ask-list">
            {rows.map(({ person, label, line }) => (
              <li key={person.id} className="ask-list-row">
                <AskFace person={person} size="m" />
                <span className="ask-person-id">
                  <span className="ask-row-name">{label}</span>
                  <span className="pz-small">{line}</span>
                </span>
              </li>
            ))}
          </ul>
          {askName && (
            <Field label={t('Votre prénom')} id="askSheetName" type="text" value={name} onChange={(event) => setName(event.target.value)} autoComplete="given-name" maxLength={60} />
          )}
          <div className="ask-foot">
            <Button block className="ask-answer" onClick={next}>{t('Commencer')}</Button>
            <p className="pz-small">{total > 2 ? t('Environ deux minutes.') : t('Environ une minute.')}</p>
          </div>
        </>
      )}

      {question && (
        <>
          <div className="ask-top">
            <span className="ask-bars" aria-hidden="true">{questions.map((other, at) => <i key={at} className={at <= index ? 'is-on' : ''} />)}</span>
            <span className="ask-count" id="askSheetTitle">{t('{name} · {n} sur {total}', { name: shortNameLabel(question.person), n: index + 1, total })}</span>
            <Button variant="ghost" iconOnly onClick={onClose} aria-label={t('Fermer')}><X size={18} strokeWidth={2} /></Button>
          </div>
          {question.kind !== 'faces' && (
            <div className="ask-who">
              <AskFace person={question.person} size="xl" />
              {question.line && <p className="pz-small">{question.line}</p>}
            </div>
          )}
          {error && <p className="pz-error" role="alert">{error}</p>}
          {question.kind === 'photo' && (
            <PhotoQuestion key={index} person={question.person} busy={busy} onSkip={next} onForward={() => onForward(question.person)} onSend={(file) => answer(() => onPhoto(question.person, file, signer))} />
          )}
          {question.kind === 'faces' && (
            <FacesQuestion key={index} person={question.person} media={question.media} chips={chipsFor(question.person)} everyone={everyone} busy={busy} onSkip={next} onSend={(named) => answer(() => onFaces(question.media, named, signer))} />
          )}
          {question.kind === 'memory' && (
            <MemoryQuestion key={index} person={question.person} busy={busy} onSkip={next} onSend={(content) => answer(() => onMemory(question.person, content, signer))} />
          )}
        </>
      )}

      {index >= total && (
        <div className="ask-thanks">
          <span className="ask-thanks-mark" aria-hidden="true"><Check size={26} strokeWidth={2.2} /></span>
          <h1 id="askSheetTitle" className="pz-title ask-q-title">
            {sent ? sentText() : recipient || signer ? withEmphasis(t('Merci <em>{name}</em>.', { name: recipient ? shortNameLabel(recipient) : signer })) : t('Merci.')}
          </h1>
          <Button block className="ask-answer" onClick={onClose}>{t('Voir l’arbre de la famille')}</Button>
        </div>
      )}
    </section>
  )
}
