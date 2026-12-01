import { familyNameFirst, firstNameLabel, isFirstNameUnknown, surnameInItalic, surnameLabel } from '../utils/personName.js'

export default function PersonName({ person, lastClassName = null, unknownClassName = null }) {
  const unknown = isFirstNameUnknown(person)
  const firstText = firstNameLabel(person)
  const first = unknown && unknownClassName ? <span className={unknownClassName}>{firstText}</span> : firstText
  const lastText = surnameLabel(person?.lastName)
  if (!lastText) return <>{first}</>
  const last = !surnameInItalic(person?.lastName) ? lastText : lastClassName ? <span className={lastClassName}>{lastText}</span> : <em>{lastText}</em>
  if (familyNameFirst(person) && !unknown) return <>{last}{first}</>
  return <>{first}{' '}{last}</>
}
