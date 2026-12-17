import { useState } from 'react'
import { Check, Mic, Plus, Send, UserRound } from 'lucide-react'
import { t } from '../i18n/index.js'
import { shortNameLabel, treeNameLabel } from '../utils/personName.js'
import { followDates } from '../utils/familyAsk.js'
import { AskFace } from './AskFamilyDialog.jsx'
import { Badge, Button } from '../ui'

function questionTitle({ kind, person, kin }) {
  const name = shortNameLabel(person)
  if (kind === 'faces') return t('Qui est sur cette photo ?')
  if (kind === 'photo') return kin ? t('Une photo de {kin}, {name}', { kin, name }) : t('Une photo de {name}', { name })
  return kin ? t('Raconter {kin}, {name}', { kin, name }) : t('Raconter {name}', { name })
}

function answerLine(answer, name) {
  if (!answer) return t('Pas encore de réponse')
  const signer = answer.by || name
  if (answer.kind === 'photo') return t('{name} a envoyé une photo', { name: signer })
  if (answer.kind === 'faces') return t('{name} a nommé des visages', { name: signer })
  if (answer.mediaType === 'audio') return <span className="ask-fmt"><Mic size={14} strokeWidth={2} aria-hidden="true" />{t('Message vocal de {name}', { name: signer })}</span>
  return t('{name} a écrit un souvenir', { name: signer })
}

function Visual({ item, mediaUrl }) {
  const answer = item.answer
  const live = answer && answer.decision !== 'rejected' && answer.status !== 'rejected'
  if (item.kind === 'faces') {
    const mediaId = live ? answer.mediaId : item.media?.id
    return mediaId ? <img className="ask-follow-pic" src={mediaUrl(mediaId)} alt="" /> : <AskFace person={item.person} size="l" />
  }
  if (item.kind === 'photo' && live) return <span className="ask-face ask-face--l" aria-hidden="true"><img src={mediaUrl(answer.mediaId)} alt="" /></span>
  return <AskFace person={item.person} size="l" />
}

function Decided({ answer, refused }) {
  if (refused || answer.decision === 'rejected' || answer.status === 'rejected') return <Badge tone="danger">{t('Refusé')}</Badge>
  return <Badge tone="success">{t('Accepté')}</Badge>
}

function FollowRow({ item, signer, mediaUrl, busy, refused, onReview }) {
  const { answer, person } = item
  const pending = answer?.status === 'pending' && !refused
  const live = answer && answer.status !== 'rejected' && answer.decision !== 'rejected' && !refused
  return (
    <li className="ask-follow-row">
      <Visual item={item} mediaUrl={mediaUrl} />
      <span className="ask-person-id">
        <span className="ask-row-name">{questionTitle(item)}</span>
        <span className="pz-small">{answerLine(answer, signer)}</span>
      </span>
      {live && answer.mediaType === 'audio' && <audio className="ask-audio ask-follow-more" src={mediaUrl(answer.mediaId)} controls preload="metadata" />}
      {live && answer.text && <p className="ask-follow-text ask-follow-more">{answer.text}</p>}
      {answer && (
        <div className="ask-follow-acts ask-follow-more">
          {pending ? (
            <>
              {answer.kind === 'memory' ? (
                <Button variant="secondary" size="small" loading={busy} onClick={() => onReview(answer.sessionId, 'approved')}>
                  <Plus size={16} strokeWidth={2} aria-hidden="true" />{t('Ajouter aux souvenirs de {name}', { name: shortNameLabel(person) })}
                </Button>
              ) : (
                <Button size="small" loading={busy} onClick={() => onReview(answer.sessionId, 'approved')}>
                  <Check size={16} strokeWidth={2} aria-hidden="true" />{item.portrait ? t('Accepter, elle devient son portrait') : t('Accepter')}
                </Button>
              )}
              {answer.kind !== 'memory' && <Button variant="ghost" size="small" disabled={busy} onClick={() => onReview(answer.sessionId, 'rejected')}>{t('Refuser')}</Button>}
            </>
          ) : <Decided answer={answer} refused={refused} />}
        </div>
      )}
    </li>
  )
}

export default function AskFollow({ follows, mediaUrl, onReview, onRemind, onAskOther }) {
  const [busyId, setBusyId] = useState('')
  const [refused, setRefused] = useState(() => new Set())

  const review = async (sessionId, decision) => {
    if (decision === 'rejected') setRefused((current) => new Set(current).add(sessionId))
    setBusyId(sessionId)
    try {
      await onReview(sessionId, decision)
    } finally {
      setBusyId('')
    }
  }

  return (
    <div className="ask-follows">
      {follows.map((follow) => {
        const { ask, recipient, name, items, answered, answeredAt } = follow
        const open = items.some((item) => !item.answer)
        return (
          <section key={ask.id} className="ask-follow" aria-label={name}>
            <div className="ask-follow-head">
              {recipient ? <AskFace person={recipient} /> : <span className="ask-face ask-face--m ask-face--guest" aria-hidden="true"><UserRound size={20} strokeWidth={1.8} /></span>}
              <span className="ask-person-id">
                <span className="ask-person-name">{recipient ? treeNameLabel(recipient) : name}</span>
                <span className="pz-small">{followDates(ask.sentAt, answeredAt)}</span>
              </span>
              {answered > 0 && <Badge tone="accent">{answered > 1 ? t('{n} réponses sur {total}', { n: answered, total: items.length }) : t('{n} réponse sur {total}', { n: answered, total: items.length })}</Badge>}
            </div>
            <ul className="ask-rows">
              {items.map((item) => (
                <FollowRow
                  key={`${item.person.id}-${item.kind}-${item.answer?.sessionId || ''}`}
                  item={item}
                  signer={name}
                  mediaUrl={mediaUrl}
                  busy={Boolean(item.answer) && busyId === item.answer.sessionId}
                  refused={Boolean(item.answer) && refused.has(item.answer.sessionId)}
                  onReview={review}
                />
              ))}
            </ul>
            <div className="ask-follow-foot">
              {open && (
                <Button variant="secondary" size="small" onClick={() => onRemind(follow)}>
                  <Send size={16} strokeWidth={2} aria-hidden="true" />{t('Relancer {name}', { name })}
                </Button>
              )}
              <Button variant="ghost" size="small" onClick={() => onAskOther(follow)}>
                <Plus size={16} strokeWidth={2} aria-hidden="true" />{t('Demander à quelqu’un d’autre')}
              </Button>
            </div>
          </section>
        )
      })}
    </div>
  )
}
