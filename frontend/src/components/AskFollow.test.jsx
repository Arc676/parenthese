import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import AskFollow from './AskFollow.jsx'

const noop = () => {}
const isabelle = { id: 'i', firstName: 'Isabelle', lastName: 'Dupont' }
const robert = { id: 'r', firstName: 'Robert', lastName: 'Dupont' }
const simone = { id: 's', firstName: 'Simone', lastName: 'Dupont', photo: 's.jpg' }
const answer = (extra) => ({ sessionId: 'x', status: 'pending', decision: null, mediaId: 'm', text: null, createdAt: '2026-12-05T10:00:00.000Z', ...extra })

const follow = (items) => ({
  ask: { id: 'a1', to: 'i', sentAt: '2026-12-04T09:00:00.000Z' },
  recipient: isabelle,
  name: 'Isabelle',
  items,
  answered: items.filter((item) => item.answer).length,
  answeredAt: '2026-12-05T10:00:00.000Z',
})
const render = (items) => renderToStaticMarkup(<AskFollow follows={[follow(items)]} mediaUrl={(id) => `/m/${id}`} onReview={noop} onRemind={noop} onAskOther={noop} />)
const plain = (html) => html.replace(/[\u202F\u00A0]/g, ' ')

describe('suivi des demandes', () => {
  it('dit qui, quand, combien, puis chaque question avec sa réponse et son geste', () => {
    const html = plain(render([
      { person: robert, kind: 'photo', kin: 'son père', portrait: true, answer: answer({ kind: 'photo', sessionId: 's1', mediaType: 'photo' }) },
      { person: simone, kind: 'memory', kin: 'sa mère', answer: answer({ kind: 'memory', sessionId: 's2', mediaType: 'audio' }) },
      { person: simone, kind: 'faces', media: { id: 'm9' }, answer: null },
    ]))
    expect(html).toContain('Isabelle Dupont')
    expect(html).toContain('Envoyée le 4 décembre · réponses le 5')
    expect(html).toContain('2 réponses sur 3')
    expect(html).toContain('Une photo de son père, Robert')
    expect(html).toContain('Isabelle a envoyé une photo')
    expect(html).toContain('Accepter, elle devient son portrait')
    expect(html).toContain('Refuser')
    expect(html).toContain('Raconter sa mère, Simone')
    expect(html).toContain('Message vocal d’Isabelle')
    expect(html).toContain('src="/m/m"')
    expect(html).toContain('Ajouter aux souvenirs de Simone')
    expect(html).toContain('Qui est sur cette photo ?')
    expect(html).toContain('Pas encore de réponse')
    expect(html).toContain('Relancer Isabelle')
    expect(html).toContain('Demander à quelqu’un d’autre')
  })

  it('une réponse relue garde son état, et sans question ouverte on ne relance pas', () => {
    const html = plain(render([
      { person: robert, kind: 'photo', kin: 'son père', answer: answer({ kind: 'photo', status: 'approved', decision: 'approved', mediaType: 'photo' }) },
      { person: simone, kind: 'memory', kin: '', answer: answer({ kind: 'memory', status: 'rejected', decision: 'rejected', mediaType: 'citation', text: 'Elle chantait.' }) },
    ]))
    expect(html).toContain('Accepté')
    expect(html).toContain('Refusé')
    expect(html).not.toContain('Elle chantait.')
    expect(html).toContain('Raconter Simone')
    expect(html).not.toContain('Relancer')
    expect(html).not.toContain('Accepter')
  })

  it('une réponse venue d’un lien suivi est signée du prénom de qui a répondu', () => {
    const html = plain(render([
      { person: robert, kind: 'photo', kin: 'son père', answer: answer({ kind: 'photo', mediaType: 'photo', by: 'Odile' }) },
      { person: robert, kind: 'memory', kin: 'son père', answer: answer({ kind: 'memory', sessionId: 's2', mediaType: 'citation', text: 'Il sifflait.' }) },
    ]))
    expect(html).toContain('Odile a envoyé une photo')
    expect(html).toContain('Isabelle a écrit un souvenir')
    expect(html).toContain('2 réponses sur 2')
  })
})
