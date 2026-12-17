import { useCallback, useEffect, useMemo, useState } from 'react'
import { defaultCentreId, familyIndex } from '../components/galaxy/centredView'
import { homeIdOf, readSelfId, writeSelfId } from '../utils/self.js'

const storage = () => (typeof localStorage === 'undefined' ? null : localStorage)
const findPerson = (persons, id) => (id == null || id === '' ? null : persons.find((person) => String(person.id) === String(id)) || null)

export function useSelf({ treeId, accountEmail = '', isOwner = false, persons, unions, filiations, rootPersonId = null, revision }) {
  const [selfId, setSelfId] = useState('')

  useEffect(() => {
    setSelfId(storage() ? readSelfId(storage(), { email: accountEmail, treeId, isOwner }) : '')
  }, [accountEmail, treeId, isOwner])

  useEffect(() => {
    if (!selfId || !treeId || findPerson(persons, selfId)) return
    setSelfId('')
    if (storage()) writeSelfId(storage(), { email: accountEmail, treeId }, null)
  }, [accountEmail, selfId, revision, treeId])

  const setSelf = useCallback((personId) => {
    if (!treeId) return
    setSelfId(personId != null && personId !== '' ? String(personId) : '')
    if (storage()) writeSelfId(storage(), { email: accountEmail, treeId }, personId)
  }, [accountEmail, treeId])

  return useMemo(() => {
    const fallbackId = selfId || rootPersonId ? null : defaultCentreId(familyIndex({ persons, unions, filiations }))
    const homeId = homeIdOf({ selfId, rootPersonId, fallbackId })
    const self = findPerson(persons, selfId)
    return {
      selfId: self ? String(self.id) : null,
      self,
      homeId: homeId != null ? String(homeId) : null,
      home: findPerson(persons, homeId),
      setSelf,
    }
  }, [selfId, rootPersonId, revision, treeId, setSelf])
}
