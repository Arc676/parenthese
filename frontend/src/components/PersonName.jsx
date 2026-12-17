import { familyNameFirst, firstNameLabel, isFirstNameUnknown, surnameInItalic, surnameLabel, treeFamilyName } from '../utils/personName.js'

export default function PersonName({ person, tree = false, lastClassName = null, unknownClassName = null }) {
  const unknown = isFirstNameUnknown(person)
  const firstText = firstNameLabel(person)
  const first = unknown && unknownClassName ? <span className={unknownClassName}>{firstText}</span> : firstText
  const surname = tree ? treeFamilyName(person) : person?.lastName
  const lastText = surnameLabel(surname)
  if (!lastText) return <>{first}</>
  const last = !surnameInItalic(surname) ? lastText : lastClassName ? <span className={lastClassName}>{lastText}</span> : <em>{lastText}</em>
  if (familyNameFirst(person) && !unknown) return <>{last}{first}</>
  return <>{first}{' '}{last}</>
}
