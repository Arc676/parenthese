import { describe, expect, it } from 'vitest'

import type { MediaItem, Person, Union } from '../src/generated/prisma/client.js'
import { askRevealedIds } from '../src/lib/family-asks.js'
import { actorAskId, discreetIds, isDiscreet, isLiving, withoutRevealed } from '../src/lib/family-view.js'
import { buildGraphPayload } from '../src/utils/graph-payload.js'

const NOW = new Date('2026-12-04T00:00:00.000Z')

function person(id: string, fields: Partial<Person> = {}): Person {
  return {
    id, treeId: 't', firstName: id, lastName: 'Martin', birthName: 'Durand', nickname: 'Zozo',
    birthDate: new Date('1960-05-01T00:00:00.000Z'), deathDate: null, isDeceased: false, toVerify: false,
    birthPlace: 'Brive', birthDatePrecision: null, birthDateEnd: null, deathDatePrecision: null, deathDateEnd: null,
    deathPlace: null, profession: 'Architecte', region: 'Nouvelle-Aquitaine', nationality: 'Française',
    avatarPath: `t/${id}/avatar.jpg`, avatarMimeType: 'image/jpeg', avatarCrop: null, avatarBlurhash: 'LKO2?U%2Tw=w',
    sex: 'female', notes: 'Cabinet à Bordeaux', familyView: null, createdBy: null, updatedBy: null, immichPersonId: null,
    createdAt: NOW, updatedAt: NOW, deletedAt: null,
    ...fields,
  } as Person
}

const media = (id: string, personId: string) => ({
  id, treeId: 't', personId, type: 'photo', mimeType: 'image/jpeg', filePath: `t/${id}.jpg`, thumbPath: null,
  blurhash: null, caption: 'Diplôme', source: null, sizeBytes: 1, displayOrder: 1, isFeatured: false, uploadedBy: null,
  status: 'approved', contributionSessionId: null, lifeEventId: null, createdAt: NOW, updatedAt: NOW, deletedAt: null,
}) as MediaItem

const union = {
  id: 'u', treeId: 't', partner1PersonId: 'sophie', partner2PersonId: 'robert', unionType: 'marriage',
  startDate: new Date('1985-06-01T00:00:00.000Z'), endDate: null, displayOrder: 1, startPlace: 'Brive',
  startDatePrecision: null, createdAt: NOW, updatedAt: NOW, deletedAt: null,
} as Union

describe('vivants discrets : qui est vivant, qui est discret', () => {
  it('vivant : ni date de décès, ni « décédé », ni né il y a plus de 110 ans', () => {
    expect(isLiving(person('a'), NOW)).toBe(true)
    expect(isLiving(person('a', { deathDate: new Date('2001-01-01') }), NOW)).toBe(false)
    expect(isLiving(person('a', { isDeceased: true }), NOW)).toBe(false)
    expect(isLiving(person('a', { birthDate: new Date('1900-01-01') }), NOW)).toBe(false)
    expect(isLiving(person('a', { birthDate: null }), NOW)).toBe(true)
  })

  it('le choix de la fiche l’emporte sur la valeur de l’arbre, et un défunt n’est jamais discret', () => {
    expect(isDiscreet(person('a'), true, NOW)).toBe(true)
    expect(isDiscreet(person('a'), false, NOW)).toBe(false)
    expect(isDiscreet(person('a', { familyView: 'full' }), true, NOW)).toBe(false)
    expect(isDiscreet(person('a', { familyView: 'discreet' }), false, NOW)).toBe(true)
    expect(isDiscreet(person('a', { familyView: 'discreet', isDeceased: true }), false, NOW)).toBe(false)
  })
})

describe('vivants discrets : le graphe selon qui le lit', () => {
  const persons = [person('sophie', { familyView: 'discreet' }), person('robert', { deathDate: new Date('1995-01-01'), birthDate: new Date('1920-01-01'), lastName: 'Dupont', birthName: null, nickname: null, birthPlace: 'Tulle', profession: 'Instituteur', region: null, nationality: null, notes: null })]
  const discreet = discreetIds(persons, false, NOW)
  const tags = [{ mediaId: 'm-robert', personId: 'sophie', x: 0.5, y: 0.5 }, { mediaId: 'm-robert', personId: 'robert', x: null, y: null }]
  const build = (masked: boolean) => buildGraphPayload('t', persons, [union], [], [media('m-sophie', 'sophie'), media('m-robert', 'robert')], [], tags, { discreet, masked })

  it('la famille reçoit le prénom, le sexe et la place, rien de ce qui est masqué', () => {
    const graph = build(true)
    const sophie = graph.persons.find((p) => p.id === 'sophie')!
    expect(sophie).toMatchObject({
      firstName: 'sophie', lastName: '', birthName: null, nickname: null, birthDate: null, birthPlace: null,
      profession: null, region: null, nationality: null, notes: null, avatarUrlPath: null, avatarBlurhash: null, discreet: true,
    })
    expect(JSON.stringify(graph)).not.toMatch(/Martin|Bordeaux|Architecte|Brive|1960|1985|m-sophie/)
    expect(graph.unions[0]).toMatchObject({ partner1PersonId: 'sophie', startDate: null, endDate: null })
    expect(graph.medias.map((m) => m.id)).toEqual(['m-robert'])
    expect(graph.medias[0].people.map((p) => p.personId)).toEqual(['robert'])
    expect(graph.persons.find((p) => p.id === 'robert')).toMatchObject({ lastName: 'Dupont', discreet: false })
  })

  it('les gestionnaires reçoivent tout, avec la marque discrète pour la fiche', () => {
    const graph = build(false)
    const sophie = graph.persons.find((p) => p.id === 'sophie')!
    expect(sophie).toMatchObject({ lastName: 'Martin', birthDate: '1960-05-01', profession: 'Architecte', notes: 'Cabinet à Bordeaux', discreet: true })
    expect(sophie.avatarUrlPath).toBe('/trees/t/persons/sophie/avatar')
    expect(graph.unions[0].startDate).toBe('1985-06-01')
    expect(graph.medias.map((m) => m.id)).toEqual(['m-sophie', 'm-robert'])
    expect(graph.medias[1].people.map((p) => p.personId)).toEqual(['sophie', 'robert'])
  })
})

describe('vivants discrets : celui qui arrive par une demande', () => {
  const persons = [person('thomas'), person('sophie'), person('lea')]
  const ask = { recipientPersonId: 'thomas', aboutPersonIds: ['sophie'] }

  it('voit en entier le destinataire et les personnes visées, pas les autres vivants discrets', () => {
    const discreet = withoutRevealed(discreetIds(persons, true, NOW), askRevealedIds(ask))
    expect([...discreet]).toEqual(['lea'])
    const graph = buildGraphPayload('t', persons, [], [], [], [], [], { discreet, masked: true })
    expect(graph.persons.find((p) => p.id === 'thomas')).toMatchObject({ lastName: 'Martin', profession: 'Architecte', discreet: false })
    expect(graph.persons.find((p) => p.id === 'sophie')).toMatchObject({ lastName: 'Martin', discreet: false })
    expect(graph.persons.find((p) => p.id === 'lea')).toMatchObject({ lastName: '', profession: null, discreet: true })
  })

  it('une demande transmise sans destinataire ne montre que les personnes visées', () => {
    expect([...askRevealedIds({ recipientPersonId: null, aboutPersonIds: ['sophie'] })]).toEqual(['sophie'])
  })

  it('la demande se lit dans le jeton d’arbre, jamais dans un compte', () => {
    expect(actorAskId({ kind: 'tree_access', treeId: 't', role: 'contributor', accessVersion: 1, askId: 'a1' })).toBe('a1')
    expect(actorAskId({ kind: 'tree_access', treeId: 't', role: 'contributor', accessVersion: 1 })).toBeNull()
    expect(actorAskId({ kind: 'user', userId: 'u', email: null })).toBeNull()
    expect(actorAskId(null)).toBeNull()
  })
})
