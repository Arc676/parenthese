import { describe, expect, it } from 'vitest'
import { candidateLine } from './candidateLine.js'

describe('candidateLine', () => {
  it('donne l’année puis les parents', () => {
    expect(candidateLine({ birthYear: 1958 }, [{ firstName: 'Jacques' }, { firstName: 'Suzanne' }])).toBe('1958 · Jacques & Suzanne')
  })
  it('se contente de ce qui est connu', () => {
    expect(candidateLine({ birthYear: 1958 }, [])).toBe('1958')
    expect(candidateLine({}, [{ firstName: 'Jacques' }, { firstName: '' }])).toBe('Jacques')
    expect(candidateLine({})).toBe('')
  })
})
