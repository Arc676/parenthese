import { describe, expect, it } from 'vitest'

import { askAnswers } from '../src/lib/family-asks.js'

const at = (day: number) => new Date(Date.UTC(2026, 11, day))

describe('réponses d’une demande', () => {
  it('range chaque réponse par personne visée et par question, la plus récente d’abord', () => {
    const answers = askAnswers(['robert', 'simone'], [
      {
        id: 's1', askId: 'a', submittedByLabel: 'Thomas', status: 'approved', createdAt: at(4),
        changes: [
          { entityType: 'media', entityId: 'm1', action: 'create', afterJson: { personId: 'robert', type: 'photo' }, decision: 'approved' },
          { entityType: 'media_people', entityId: 'm1', action: 'update', afterJson: { ownerPersonId: 'robert', people: [{ personId: 'robert' }] }, decision: 'approved' },
        ],
      },
      {
        id: 's2', askId: 'a', submittedByLabel: 'Thomas', status: 'pending', createdAt: at(5),
        changes: [{ entityType: 'media', entityId: 'm2', action: 'create', afterJson: { personId: 'simone', type: 'audio' }, decision: null }],
      },
      {
        id: 's3', askId: 'a', submittedByLabel: 'Thomas', status: 'pending', createdAt: at(6),
        changes: [{ entityType: 'media_people', entityId: 'old', action: 'update', afterJson: { ownerPersonId: 'simone', people: [] }, decision: null }],
      },
    ])
    expect(answers.map(({ sessionId, kind, personId }) => [sessionId, kind, personId])).toEqual([
      ['s3', 'faces', 'simone'],
      ['s2', 'memory', 'simone'],
      ['s1', 'photo', 'robert'],
    ])
    expect(answers[2]).toMatchObject({ status: 'approved', decision: 'approved', mediaId: 'm1', mediaType: 'photo', text: null })
  })

  it('ignore ce qui ne répond à aucune question de la demande', () => {
    expect(askAnswers(['robert'], [{
      id: 's1', askId: 'a', submittedByLabel: 'Thomas', status: 'pending', createdAt: at(4),
      changes: [
        { entityType: 'media', entityId: 'm1', action: 'create', afterJson: { personId: 'thomas', type: 'photo' }, decision: null },
        { entityType: 'media', entityId: 'm2', action: 'create', afterJson: { personId: 'robert', type: 'video' }, decision: null },
        { entityType: 'person', entityId: 'robert', action: 'update', afterJson: { profession: 'Menuisier' }, decision: null },
      ],
    }])).toEqual([])
  })
})
