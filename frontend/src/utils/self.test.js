import { describe, expect, it } from 'vitest'
import { homeIdOf, nameWithYear, readSelfId, selfStorageKey, writeSelfId } from './self.js'

const memoryStorage = (entries = {}) => {
  const map = new Map(Object.entries(entries))
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
    map,
  }
}

describe('« vous », une seule source', () => {
  it('la personne de départ est vous, puis la racine de l’arbre, puis la plus entourée', () => {
    expect(homeIdOf({ selfId: 'lucie', rootPersonId: 'irene', fallbackId: 'eugene' })).toBe('lucie')
    expect(homeIdOf({ selfId: '', rootPersonId: 'irene', fallbackId: 'eugene' })).toBe('irene')
    expect(homeIdOf({ selfId: null, rootPersonId: null, fallbackId: 'eugene' })).toBe('eugene')
    expect(homeIdOf({})).toBeNull()
  })

  it('« C’est moi » et le panneau du compte écrivent et relisent la même entrée', () => {
    const storage = memoryStorage()
    writeSelfId(storage, { email: 'lucie@exemple.fr', treeId: 't1' }, 42)
    expect(readSelfId(storage, { email: 'lucie@exemple.fr', treeId: 't1' })).toBe('42')
    expect(readSelfId(storage, { email: '', treeId: 't1' })).toBe('')
    writeSelfId(storage, { email: 'lucie@exemple.fr', treeId: 't1' }, null)
    expect(readSelfId(storage, { email: 'lucie@exemple.fr', treeId: 't1' })).toBe('')
  })

  it('un proche sans compte garde son choix dans ce navigateur', () => {
    const storage = memoryStorage()
    writeSelfId(storage, { treeId: 't1' }, 'ines')
    expect(storage.map.has(selfStorageKey('', 't1'))).toBe(true)
    expect(readSelfId(storage, { treeId: 't1' })).toBe('ines')
  })

  it('le propriétaire d’un compte provisoire gardé reprend son choix sous son email', () => {
    const storage = memoryStorage({ [selfStorageKey('', 't1')]: 'lucie' })
    expect(readSelfId(storage, { email: 'lucie@exemple.fr', treeId: 't1', isOwner: true })).toBe('lucie')
    expect(storage.map.has(selfStorageKey('', 't1'))).toBe(false)
    expect(readSelfId(storage, { email: 'lucie@exemple.fr', treeId: 't1' })).toBe('lucie')
  })

  it('un stockage refusé ne casse rien', () => {
    const broken = { getItem: () => { throw new Error('refusé') }, setItem: () => { throw new Error('refusé') }, removeItem: () => {} }
    expect(readSelfId(broken, { treeId: 't1' })).toBe('')
    expect(() => writeSelfId(broken, { treeId: 't1' }, 'x')).not.toThrow()
  })

  it('le prénom prend l’année quand il est ambigu dans l’arbre', () => {
    const irene = { id: 1, firstName: 'Irène', birthYear: 1931 }
    const persons = [irene, { id: 2, firstName: 'Irène', birthYear: 1983 }, { id: 3, firstName: 'Marc', birthYear: 1960 }]
    expect(nameWithYear(irene, persons)).toBe('Irène, 1931')
    expect(nameWithYear(persons[2], persons)).toBe('Marc')
    expect(nameWithYear({ id: 4, firstName: 'Irène' }, persons)).toBe('Irène')
  })
})
