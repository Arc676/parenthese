import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  areParents, askFollow, askLine, askLink, askQuestions, askRelatives, askTitle, buildAskMessage, buildForwardMessage, buildGuestAskMessage, buildReminder, closeRelatives,
  followDates, hasUnnamedFace, isLiving, makesPortraitOnAccept, memoryHint, missingLine, missingOf, myKin, namedFaces, rankByMissing, readAskToken, theirKin,
  tooYoungForWork, yourKin,
} from './familyAsk.js'

function fakeWindow(href) {
  const url = new URL(href)
  const location = { pathname: url.pathname, search: url.search, hash: url.hash }
  vi.stubGlobal('window', {
    location,
    history: {
      state: null,
      replaceState: (_state, _title, next) => {
        const replaced = new URL(next, url.origin)
        Object.assign(location, { pathname: replaced.pathname, search: replaced.search, hash: replaced.hash })
      },
    },
  })
  return location
}

afterEach(() => vi.unstubAllGlobals())

const plain = (text) => text.replace(/[\u202F\u00A0]/g, ' ')

const P = (id, extra = {}) => ({ id, firstName: id.charAt(0).toUpperCase() + id.slice(1), lastName: 'Dupont', ...extra })
const people = {
  isabelle: P('isabelle', { sex: 'female' }),
  robert: P('robert', { sex: 'male' }),
  simone: P('simone', { sex: 'female', photo: 's.jpg' }),
  jean: P('jean', { sex: 'male', photo: 'j.jpg' }),
  marie: P('marie', { sex: 'female', photo: 'm.jpg' }),
  sophie: P('sophie', { sex: 'female' }),
  marc: P('marc', { sex: 'male' }),
  leo: P('leo', { sex: 'male' }),
}
const parentsOf = { isabelle: ['robert', 'simone'], sophie: ['robert', 'simone'], robert: ['jean', 'marie'], leo: ['isabelle', 'marc'] }
const byId = (id) => people[id]
const graph = {
  getParents: (id) => (parentsOf[id] || []).map(byId),
  getChildren: (id) => Object.entries(parentsOf).filter(([, list]) => list.includes(id)).map(([child]) => byId(child)),
  getPartners: (id) => ({ isabelle: ['marc'], marc: ['isabelle'], robert: ['simone'], simone: ['robert'] }[id] || []).map(byId),
}
const medias = {
  simone: [
    { id: 'm0', personId: 'simone', type: 'photo', people: [] },
    { id: 'm5', personId: 'simone', type: 'photo', people: [{ personId: 'simone', x: null, y: null }] },
    { id: 'm1', personId: 'simone', type: 'photo', people: [{ personId: 'simone', x: 0.5, y: 0.4 }, { personId: 'robert', x: null, y: null }] },
  ],
  sophie: [{ id: 'm6', personId: 'sophie', type: 'photo', people: [] }],
  jean: [{ id: 'm2', personId: 'jean', type: 'photo', people: [{ personId: 'jean', x: 0.4, y: 0.3 }] }, { id: 'm3', personId: 'jean', type: 'audio', people: [] }],
  marie: [{ id: 'm4', personId: 'marie', type: 'citation', people: [] }],
}
const missingFor = (person) => missingOf(person, medias[person.id] || [])

describe('ce qui manque', () => {
  it('une photo sans nom porte plusieurs personnes dont un visage n’est pas placé', () => {
    expect(hasUnnamedFace([])).toBe(false)
    expect(hasUnnamedFace([{ personId: 'a', x: null, y: null }])).toBe(false)
    expect(hasUnnamedFace([{ personId: 'a', x: 0.1, y: 0.2 }, { personId: 'b', x: 0.5, y: 0.2 }])).toBe(false)
    expect(hasUnnamedFace([{ personId: 'a', x: 0.1, y: 0.2 }, { personId: 'b', x: null, y: null }])).toBe(true)
  })

  it('un paysage ou un portrait seul ne compte pas comme une photo sans nom', () => {
    expect(missingFor(people.sophie).map((item) => item.kind)).toEqual(['photo', 'memory'])
  })

  it('un portrait, une photo où personne n’est placé, un souvenir', () => {
    expect(missingFor(people.robert).map((item) => item.kind)).toEqual(['photo', 'memory'])
    expect(missingFor(people.simone).map((item) => item.kind)).toEqual(['faces', 'memory'])
    expect(missingFor(people.simone)[0].media.id).toBe('m1')
    expect(missingFor(people.jean)).toEqual([])
    expect(missingFor(people.marie)).toEqual([])
  })

  it('se dit en une ligne courte, chez l’auteur et chez le proche', () => {
    expect(missingLine(missingFor(people.robert))).toBe('Pas de portrait · aucun souvenir')
    expect(missingLine(missingFor(people.simone))).toBe('Une photo sans nom · aucun souvenir')
    expect(missingLine([])).toBe('Bien renseigné')
    expect(askLine(missingFor(people.robert))).toBe('Sa photo · un souvenir')
  })
})

describe('les proches du destinataire', () => {
  it('parents, grands-parents, frères et sœurs, conjoint, enfants, chacun une fois', () => {
    expect(closeRelatives('isabelle', graph).map((person) => person.id)).toEqual(['robert', 'simone', 'jean', 'marie', 'sophie', 'marc', 'leo'])
  })

  it('les moins renseignés d’abord, l’ordre des liens à égalité', () => {
    const ranked = rankByMissing(closeRelatives('isabelle', graph), missingFor)
    expect(ranked.map(({ person }) => person.id)).toEqual(['robert', 'simone', 'sophie', 'marc', 'leo', 'jean', 'marie'])
    expect(ranked[0].missing.map((item) => item.kind)).toEqual(['photo', 'memory'])
  })

  it('sans la personne qui demande, même quand elle est de la fratrie', () => {
    const ids = (askerId) => askRelatives('isabelle', askerId, graph, missingFor).map(({ person }) => person.id)
    expect(ids('sophie')).not.toContain('sophie')
    expect(ids('sophie')).toHaveLength(6)
    expect(ids(null)).toContain('sophie')
  })

  it('reconnaît les deux parents', () => {
    expect(areParents([people.robert, people.simone], 'isabelle', graph.getParents)).toBe(true)
    expect(areParents([people.robert], 'isabelle', graph.getParents)).toBe(false)
    expect(areParents([people.robert, people.jean], 'isabelle', graph.getParents)).toBe(false)
  })

  it('vivants seulement pour « À qui ? »', () => {
    const now = new Date('2026-12-04')
    expect(isLiving({ isAlive: true, birthDate: '1960-01-01' }, now)).toBe(true)
    expect(isLiving({ isAlive: true, birthDate: '1900-01-01' }, now)).toBe(false)
    expect(isLiving({ isAlive: false }, now)).toBe(false)
  })

  it('nomme le lien depuis le destinataire et depuis soi', () => {
    expect(theirKin('Père', 'male')).toBe('son père')
    expect(theirKin('Mère', 'female')).toBe('sa mère')
    expect(theirKin('Épouse', 'female')).toBe('son épouse')
    expect(yourKin('Tante')).toBe('votre tante')
    expect(theirKin('', 'male')).toBe('')
  })
})

describe('quelqu’un hors de l’arbre', () => {
  it('propose les proches de la personne qui demande, les moins renseignés d’abord, sans elle', () => {
    const ranked = askRelatives('isabelle', null, graph, missingFor)
    expect(ranked.map(({ person }) => person.id)).toEqual(['robert', 'simone', 'sophie', 'marc', 'leo', 'jean', 'marie'])
    expect(ranked.map(({ person }) => person.id)).not.toContain('isabelle')
    expect(missingLine(ranked[0].missing)).toBe('Pas de portrait · aucun souvenir')
  })

  it('nomme le lien depuis soi, accordé', () => {
    expect(myKin('Grand-mère', 'female')).toBe('ma grand-mère')
    expect(myKin('Grand-père', 'male')).toBe('mon grand-père')
    expect(myKin('Arrière-grand-mère', 'female')).toBe('mon arrière-grand-mère')
    expect(myKin('', 'female')).toBe('')
  })

  const kin = { robert: 'Père', simone: 'Mère', jean: 'Grand-père', marie: 'Grand-mère' }
  const kinOf = (person) => kin[person.id] || ''

  it('écrit le message au prénom tapé et nomme le lien avec celui qui demande', () => {
    const text = buildGuestAskMessage({ name: 'Paul', about: [people.marie], kinOf, link: 'https://exemple.test/l', lang: 'fr-FR' })
    expect(plain(text)).toBe('Paul, je complète l’arbre de ma famille et j’ai quelques questions pour toi sur ma grand-mère Marie. Ça prend deux minutes :\nhttps://exemple.test/l')
    expect(text).not.toContain('tes parents')
  })

  it('accorde chaque lien quand il y a plusieurs personnes', () => {
    const text = buildGuestAskMessage({ name: 'Paul', about: [people.jean, people.marie, people.sophie], kinOf, link: 'L', lang: 'fr-FR' })
    expect(plain(text)).toContain('sur mon grand-père Jean, ma grand-mère Marie et Sophie. Ça prend')
  })

  it('dit « mes parents » quand ce sont les deux parents', () => {
    const text = buildGuestAskMessage({ name: 'Paul', about: [people.robert, people.simone], kinOf, parents: true, link: 'L', lang: 'fr-FR' })
    expect(plain(text)).toContain('sur mes parents, Robert et Simone. Ça prend')
  })

  it('rien sans prénom ni personne', () => {
    expect(buildGuestAskMessage({ name: '', about: [people.marie], link: 'L' })).toBe('')
    expect(buildGuestAskMessage({ name: 'Paul', about: [], link: 'L' })).toBe('')
  })
})

describe('les questions', () => {
  it('celles que la demande donne, avec la photo à nommer prise dans l’arbre', () => {
    const questions = askQuestions([
      { personId: 'robert', kind: 'photo', mediaId: null },
      { personId: 'simone', kind: 'faces', mediaId: 'm1' },
      { personId: 'inconnu', kind: 'memory', mediaId: null },
      { personId: 'simone', kind: 'faces', mediaId: 'disparue' },
    ], byId, (id) => medias[id] || [])
    expect(questions.map((question) => `${question.person.id}:${question.kind}`)).toEqual(['robert:photo', 'simone:faces'])
    expect(questions[1].media).toBe(medias.simone[2])
  })
})

describe('le message', () => {
  it('tutoie le destinataire, nomme ses parents et finit par le lien', () => {
    const text = buildAskMessage({ recipient: people.isabelle, about: [people.robert, people.simone], parents: true, link: 'https://exemple.test/l', lang: 'fr-FR' })
    expect(plain(text)).toBe('Isabelle, je complète l’arbre de la famille et j’ai quelques questions pour toi sur tes parents, Robert et Simone. Ça prend deux minutes :\nhttps://exemple.test/l')
  })

  it('nomme les personnes hors des parents', () => {
    const text = buildAskMessage({ recipient: people.isabelle, about: [people.jean], link: 'L', lang: 'fr-FR' })
    expect(text).toContain('pour toi sur Jean. Ça prend')
    expect(buildAskMessage({ recipient: people.isabelle, about: [], link: 'L' })).toBe('')
  })

  it('titre la feuille du proche et le message à faire suivre', () => {
    expect(askTitle({ askerName: 'Claire', about: [people.robert, people.simone], parents: true })).toBe('Claire cherche des infos sur <em>vos parents</em>')
    expect(askTitle({ askerName: 'Claire', about: [people.robert], lang: 'fr-FR' })).toBe('Claire cherche des infos sur <em>Robert</em>')
    expect(plain(buildForwardMessage({ askerName: 'Claire', person: people.robert, link: 'L' }))).toBe('Claire cherche une photo de Robert pour l’arbre de la famille. Tu en aurais une ?\nL')
  })
})

describe('le lien', () => {
  it('court, sans mot de passe : l’adresse de l’arbre et le jeton de la demande', () => {
    expect(askLink('https://exemple.test/arbre/x', 'Ab3_k9-Zq1w2E4r5')).toBe('https://exemple.test/arbre/x/d/Ab3_k9-Zq1w2E4r5')
    expect(askLink('https://exemple.test/arbre/x/', 'Ab3_k9-Zq1w2E4r5')).toBe('https://exemple.test/arbre/x/d/Ab3_k9-Zq1w2E4r5')
    expect(askLink('https://exemple.test/arbre/x', '')).toBe('')
  })

  it('se lit une fois et quitte l’adresse', () => {
    const location = fakeWindow('https://exemple.test/arbre/x/d/Ab3_k9-Zq1w2E4r5?source=sms')
    expect(readAskToken(location)).toBe('Ab3_k9-Zq1w2E4r5')
    expect(location.pathname).toBe('/arbre/x')
    expect(location.search).toBe('?source=sms')
  })

  it('ne lit rien sans demande ni un jeton mal formé', () => {
    expect(readAskToken(fakeWindow('https://exemple.test/arbre/x#cle=p'))).toBe('')
    const location = fakeWindow('https://exemple.test/arbre/x/d/<script>')
    expect(readAskToken(location)).toBe('')
    expect(location.pathname).toBe('/arbre/x/d/%3Cscript%3E')
  })
})

describe('les visages nommés', () => {
  it('place la personne déjà sur la photo, ajoute les autres', () => {
    const tags = namedFaces([{ personId: 'simone', x: null, y: null }], [{ personId: 'simone', x: 0.6, y: 0.3 }, { personId: 'robert', x: 0.2, y: 0.3 }])
    expect(tags).toEqual([{ personId: 'simone', x: 0.6, y: 0.3 }, { personId: 'robert', x: 0.2, y: 0.3 }])
  })
})

describe('portrait à l’acceptation', () => {
  const media = { id: 'ch1', entityType: 'media', entityId: 'm1', afterJson: { personId: 'a', type: 'photo' } }
  const tag = (list) => ({ entityType: 'media_people', entityId: 'm1', afterJson: { people: list } })

  it('met en portrait la photo de la seule personne de la fiche, sans portrait', () => {
    expect(makesPortraitOnAccept(media, [media, tag([{ personId: 'a' }])], [{ id: 'a' }])).toBe(true)
  })

  it('laisse les autres souvenirs', () => {
    expect(makesPortraitOnAccept(media, [media], [{ id: 'a' }])).toBe(false)
    expect(makesPortraitOnAccept(media, [media, tag([{ personId: 'a' }, { personId: 'b' }])], [{ id: 'a' }])).toBe(false)
    expect(makesPortraitOnAccept(media, [media, tag([{ personId: 'a' }])], [{ id: 'a', photo: 'p' }])).toBe(false)
  })
})

describe('l’indice du souvenir', () => {
  const now = new Date(2026, 11, 4)

  it('ne propose pas le métier avant 16 ans, aujourd’hui ou au décès', () => {
    expect(tooYoungForWork({ birthDate: '2018-03-01' }, now)).toBe(true)
    expect(tooYoungForWork({ birthDate: '1990-03-01' }, now)).toBe(false)
    expect(tooYoungForWork({ birthYear: 1930, deathYear: 1940 }, now)).toBe(true)
    expect(tooYoungForWork({ birthYear: 1930, deathYear: 1990 }, now)).toBe(false)
    expect(tooYoungForWork({}, now)).toBe(false)
  })

  it('garde le métier dans l’indice pour un adulte seulement', () => {
    expect(memoryHint({ birthDate: '2018-03-01' }, now).replace(/\s/g, ' ')).toBe('Des idées : sa voix, une habitude')
    expect(memoryHint({ birthDate: '1957-09-21' }, now).replace(/\s/g, ' ')).toBe('Des idées : son métier, sa voix, une habitude')
  })
})

describe('le suivi d’une demande', () => {
  const answer = (personId, kind, extra = {}) => ({ personId, kind, sessionId: `s-${personId}-${kind}`, status: 'pending', decision: null, mediaId: 'x', mediaType: kind === 'photo' ? 'photo' : 'audio', text: null, createdAt: '2026-12-05T10:00:00.000Z', ...extra })

  it('une ligne par question de la demande, la réponse en face', () => {
    const ask = {
      items: [
        { personId: 'robert', kind: 'photo', mediaId: null, answer: answer('robert', 'photo') },
        { personId: 'robert', kind: 'memory', mediaId: null, answer: null },
        { personId: 'simone', kind: 'faces', mediaId: 'm1', answer: null },
        { personId: 'simone', kind: 'memory', mediaId: null, answer: answer('simone', 'memory', { by: 'Odile', createdAt: '2026-12-06T08:00:00.000Z' }) },
        { personId: 'inconnu', kind: 'memory', mediaId: null, answer: null },
      ],
    }
    const follow = askFollow(ask, byId)
    expect(follow.items.map((item) => [item.person.id, item.kind, Boolean(item.answer)])).toEqual([
      ['robert', 'photo', true],
      ['robert', 'memory', false],
      ['simone', 'faces', false],
      ['simone', 'memory', true],
    ])
    expect(follow.items[2].media.id).toBe('m1')
    expect(follow.answered).toBe(2)
    expect(follow.answeredAt).toBe('2026-12-06T08:00:00.000Z')
  })

  it('dit la date d’envoi et celle des réponses, le mois une seule fois', () => {
    expect(followDates('2026-12-04T09:00:00.000Z', null, 'fr-FR')).toBe('Envoyée le 4 décembre')
    expect(followDates('2026-12-04T09:00:00.000Z', '2026-12-05T10:00:00.000Z', 'fr-FR')).toBe('Envoyée le 4 décembre · réponses le 5')
    expect(followDates('2026-11-30T09:00:00.000Z', '2026-12-02T10:00:00.000Z', 'fr-FR')).toBe('Envoyée le 30 novembre · réponses le 2 décembre')
  })

  it('la relance ne cite que ce qui manque encore', () => {
    const items = [{ person: people.robert, kind: 'memory' }, { person: people.simone, kind: 'faces' }]
    expect(plain(buildReminder({ name: 'Isabelle', items, link: 'https://x/d/abc', lang: 'fr' })))
      .toBe('Isabelle, petite relance pour l’arbre de la famille : il me manque encore un souvenir de Robert et des noms sur une photo de Simone. Ça prend deux minutes :\nhttps://x/d/abc')
    expect(plain(buildReminder({ name: 'Paul', items: [{ person: people.isabelle, kind: 'photo' }], guest: true, lang: 'fr' })))
      .toBe('Paul, petite relance pour l’arbre de ma famille : il me manque encore une photo d’Isabelle. Ça prend deux minutes :')
    expect(buildReminder({ name: 'Paul', items: [] })).toBe('')
  })

  it('la relance regroupe ce qui manque par personne, sans répéter le prénom', () => {
    const items = [{ person: people.simone, kind: 'faces' }, { person: people.robert, kind: 'photo' }, { person: people.simone, kind: 'memory' }, { person: people.robert, kind: 'memory' }]
    expect(plain(buildReminder({ name: 'Thomas', items, lang: 'fr' })))
      .toBe('Thomas, petite relance pour l’arbre de la famille : il me manque encore des noms sur une photo et un souvenir de Simone et une photo et un souvenir de Robert. Ça prend deux minutes :')
    expect(plain(buildReminder({ name: 'Thomas', items: [{ person: people.isabelle, kind: 'faces' }, { person: people.isabelle, kind: 'memory' }], lang: 'fr' })))
      .toContain('il me manque encore des noms sur une photo et un souvenir d’Isabelle.')
  })
})
