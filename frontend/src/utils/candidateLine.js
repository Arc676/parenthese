export function candidateLine(person, parents = []) {
  const names = parents.map((parent) => parent?.firstName).filter(Boolean)
  return [person?.birthYear, names.join(' & ')].filter(Boolean).join(' · ')
}

export function lifeYears(person) {
  if (!person.birthYear) return ''
  return person.deathYear ? `${person.birthYear} – ${person.deathYear}` : String(person.birthYear)
}
