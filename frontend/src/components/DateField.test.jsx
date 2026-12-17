import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import DateField from './DateField.jsx'
import PersonCard from './PersonCard.jsx'

const field = (props) => renderToStaticMarkup(<DateField onChange={() => {}} {...props} />)
const inputs = (html) => html.match(/<input[^>]*>/g) ?? []

describe('saisie d’une date incertaine, un seul champ (décision du 04/12)', () => {
  it('un seul champ texte, qui laisse écrire des mots, et aucun sélecteur', () => {
    const html = field({ value: '1945-01-01', precision: 'after' })
    expect(inputs(html)).toHaveLength(1)
    expect(html).not.toContain('role="radiogroup"')
    expect(html).not.toContain('inputMode')
    expect(html).not.toContain('inputmode')
  })

  it('le champ vide montre qu’on peut écrire une date ou des mots', () => {
    expect(field({ value: '' })).toContain('placeholder="14/03/1928 ou après 1945"')
  })

  it('une date incertaine se garde dans le texte et se relit dessous', () => {
    const after = field({ value: '1945-01-01', precision: 'after' })
    expect(after).toContain('value="après 1945"')
    expect(after).toContain('Après 1945')
    const between = field({ value: '1900-01-01', precision: 'between', end: '1910-01-01' })
    expect(between).toContain('value="entre 1900 et 1910"')
    expect(between).toContain('Entre 1900 et 1910')
    expect(field({ value: '1890-01-01', precision: 'about' })).toContain('Vers 1890')
  })

  it('une précision lue dans un GEDCOM se dit « vers »', () => {
    const html = field({ value: '1890-01-01', precision: 'estimated' })
    expect(html).toContain('value="vers 1890"')
    expect(html).toContain('Vers 1890')
  })

  it('une date exacte, une année ou un mois ne se relisent pas', () => {
    expect(field({ value: '1950-03-12', precision: null })).not.toContain('pz-date-reading')
    expect(field({ value: '1950-01-01', precision: null })).not.toContain('pz-date-reading')
    expect(field({ value: '1950-03-01', precision: 'month' })).not.toContain('pz-date-reading')
  })

  it('la fiche dit la date et l’âge comme on les sait', () => {
    const jeanne = { id: 'p-j', firstName: 'Jeanne', lastName: 'Martin', isAlive: false, birthYear: 1890, birthDate: '1890-01-01', birthDatePrecision: 'about', deathYear: 1945, deathDate: '1945-07-14', deathDatePrecision: 'after' }
    const html = renderToStaticMarkup(<PersonCard person={jeanne} editMode={false} onSave={() => {}} />)
    expect(html).toContain('après le 14 juillet 1945')
    expect(html).toContain('vers 1890')
    expect(html).toContain('v. 1890')
    expect(html).toContain('ap. 1945')
    expect(html).toContain('au moins 55 ans au décès')
  })
})
