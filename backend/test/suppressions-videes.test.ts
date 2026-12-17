import { describe, expect, it, vi } from 'vitest'

import { scrubDeletedEntities } from '../src/lib/entity-deletion.js'

describe('ce qui est supprimé depuis plus de 30 jours est vidé', () => {
  it('vide la fiche, les évènements et les unions supprimés avant la limite, sans toucher aux vivants', async () => {
    const now = new Date('2026-12-08T00:00:00.000Z')
    const db = {
      person: { updateMany: vi.fn().mockResolvedValue({ count: 2 }) },
      lifeEvent: { updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
      union: { updateMany: vi.fn().mockResolvedValue({ count: 0 }) },
    }
    expect(await scrubDeletedEntities(db as never, now)).toEqual({ persons: 2, lifeEvents: 1, unions: 0 })

    const limit = new Date('2026-11-08T00:00:00.000Z')
    for (const model of [db.person, db.lifeEvent, db.union]) {
      expect(model.updateMany.mock.calls[0][0].where.deletedAt).toEqual({ lt: limit })
    }
    expect(db.person.updateMany.mock.calls[0][0].data).toMatchObject({ firstName: '', lastName: '', birthDate: null, birthPlace: null, notes: null })
    expect(db.lifeEvent.updateMany.mock.calls[0][0].data).toMatchObject({ place: null, notes: null, date: null })
    expect(db.union.updateMany.mock.calls[0][0].data).toMatchObject({ startDate: null, startPlace: null, endDatePrecision: null, endReason: null })
  })
})
