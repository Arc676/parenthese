import { describe, expect, it } from 'vitest'
import { buildLifeTimeline, describeDate, typeOfTitle } from './lifeTimeline.js'

const robert = { id: 3, firstName: 'Robert', birthYear: 1920, deathYear: 1995, birthDate: '1920-03-12', deathDate: '1995-05-01', birthPlace: 'Limoges,87085,Haute-Vienne,,France,' }
const simone = { id: 5, firstName: 'Simone', lastName: 'Petit', birthYear: 1925, deathYear: 2010 }
const family = {
  parents: [{ id: 1, firstName: 'Jean', sex: 'male', deathYear: 1965 }, { id: 2, firstName: 'Marie', sex: 'female', deathYear: 2001 }],
  children: [{ id: 6, firstName: 'Jacques', birthYear: 1945, deathYear: 2015 }],
  siblings: [{ id: 4, firstName: 'André', sex: 'male', birthYear: 1923 }, { id: 9, firstName: 'Paul', sex: 'male', birthYear: 1915 }],
  unions: [{ id: 'u2', partner: simone, startYear: 1943, endYear: 1958, unionType: 'mariage' }],
}
const life = {
  person: { deathPlace: 'Brive-la-Gaillarde', birthDatePrecision: null },
  unions: [{ id: 'u2', startDate: '1943-06-12', startPlace: 'Limoges' }],
  events: [
    { id: 'e1', type: 'birth', sources: 'Registre A\nRegistre B' },
    { id: 'e2', type: 'occupation', date: '1946-01-01', dateEnd: '1981-01-01', datePrecision: 'from', description: 'Instituteur' },
    { id: 'e3', type: 'custom', label: 'Militaire', date: '1940-01-01', dateEnd: '1942-01-01', datePrecision: 'between', notes: 'Verdun' },
    { id: 'e4', type: 'residence', place: 'Rue des Écoles' },
  ],
}

describe('frise de vie', () => {
  const entries = buildLifeTimeline(robert, family, life)
  const titles = entries.map((e) => e.title)

  it('range tout par date, les entrées sans date en bas', () => {
    expect(titles).toEqual([
      'Naissance à Limoges', 'Naissance de son frère André', 'Militaire', 'Mariage avec Simone Petit', 'Naissance de Jacques',
      'Instituteur', 'Fin de l’union avec Simone', 'Décès de son père Jean', 'Décès à Brive-la-Gaillarde', 'Résidence',
    ])
  })

  it('grands repères, précisions, âge et sources', () => {
    const birth = entries[0]
    expect(birth).toMatchObject({ kind: 'mile', year: 1920, sources: 'Registre A\nRegistre B' })
    expect(entries.find((e) => e.title === 'Instituteur').meta).toBe('jusqu’en 1981 · 26 ans')
    expect(entries.find((e) => e.title === 'Militaire')).toMatchObject({ kind: 'minor', meta: 'entre 1940 et 1942 · 20 ans', note: 'Verdun' })
    expect(entries.find((e) => e.title === 'Mariage avec Simone Petit')).toMatchObject({ kind: 'mile', meta: 'Limoges · 1943–1958 · 23 ans' })
  })

  it('famille limitée à sa vie : frère aîné, mère morte après lui, enfant mort après lui écartés', () => {
    expect(titles.join()).not.toMatch(/Paul|Marie|Décès de Jacques/)
  })

  it('sans données de la route, la famille et les repères suffisent', () => {
    const bare = buildLifeTimeline({ id: 1, firstName: 'X', birthYear: 1900 }, { children: [{ id: 2, firstName: 'Y', birthYear: 1930 }] }, null)
    expect(bare.map((e) => e.title)).toEqual(['Naissance', 'Naissance d’Y'])
    expect(buildLifeTimeline({ id: 1, firstName: 'X' }, {}, null)).toEqual([])
  })

  it('naissance, mariage et décès se complètent : leur ligne, ses souvenirs, et de quoi la créer', () => {
    const withMedia = buildLifeTimeline(robert, family, {
      ...life,
      events: [...life.events.map((e) => (e.id === 'e1' ? { ...e, mediaIds: ['acte'] } : e)), { id: 'e9', type: 'occupation', description: 'Maire', date: '1936-01-01', mediaIds: ['photo-1', 'photo-2'] }],
    })
    const birth = withMedia.find((e) => e.key === 'birth')
    expect(birth).toMatchObject({ milestone: { type: 'birth' }, mediaIds: ['acte'], event: expect.objectContaining({ id: 'e1' }) })
    expect(withMedia.find((e) => e.key === 'union-u2')).toMatchObject({ milestone: { type: 'marriage', unionId: 'u2' }, event: null, mediaIds: [] })
    expect(withMedia.find((e) => e.key === 'death')).toMatchObject({ milestone: { type: 'death' }, event: null })
    expect(withMedia.find((e) => e.title === 'Maire').mediaIds).toEqual(['photo-1', 'photo-2'])
  })

  it('décès sans date : le repère reste, en bas, « date inconnue » (issue #77)', () => {
    const entries = buildLifeTimeline({ id: 1, firstName: 'X', birthYear: 1900, isAlive: false }, {}, null)
    expect(entries.map((e) => [e.title, e.year, e.meta])).toEqual([['Naissance', 1900, ''], ['Décès', null, 'date inconnue']])
  })

  it('union sans date : avant le premier enfant du couple, sinon avant le décès du conjoint, sinon en bas', () => {
    const lucie = { id: 1, firstName: 'Lucie', birthYear: 1940 }
    const entries = buildLifeTimeline(lucie, {
      children: [{ id: 7, firstName: 'Hugo', birthYear: 1966 }, { id: 8, firstName: 'Léa', birthYear: 1981 }],
      unions: [
        { id: 'u1', partner: { id: 2, firstName: 'Marc', lastName: 'Roy', deathYear: 2013 }, unionType: 'mariage', childIds: [7] },
        { id: 'u2', partner: { id: 3, firstName: 'Paul', lastName: 'Vidal', deathYear: 2016 }, unionType: 'mariage', childIds: [] },
        { id: 'u3', partner: { id: 4, firstName: 'Yves', lastName: 'Mallet' }, unionType: 'mariage' },
      ],
    }, null)
    expect(entries.map((e) => e.title)).toEqual([
      'Naissance', 'En couple avec Marc Roy', 'Naissance d’Hugo', 'Naissance de Léa', 'Décès de Marc', 'En couple avec Paul Vidal', 'Décès de Paul', 'En couple avec Yves Mallet',
    ])
    // Aucune année inventée : colonne vide, « date inconnue » dit pourquoi
    for (const key of ['union-u1', 'union-u2', 'union-u3']) {
      expect(entries.find((e) => e.key === key)).toMatchObject({ year: undefined, meta: 'date inconnue' })
    }
    expect(entries.find((e) => e.key === 'union-u1')).not.toHaveProperty('sortYear')
  })

  it('couple : « Mariage » seulement quand c’est dit, sinon « En couple avec »', () => {
    const lucie = { id: 1, firstName: 'Lucie', birthYear: 1940 }
    const marc = { id: 2, firstName: 'Marc', lastName: 'Roy' }
    const title = (union, life = null) => buildLifeTimeline(lucie, { unions: [{ id: 'u1', partner: marc, ...union }] }, life).find((e) => e.key === 'union-u1').title
    // Le type « mariage » posé par défaut, sans date ni lieu ni document : pas un mariage
    expect(title({ unionType: 'mariage' })).toBe('En couple avec Marc Roy')
    expect(title({ unionType: 'mariage', startYear: 1962 })).toBe('Mariage avec Marc Roy')
    expect(title({ unionType: 'mariage' }, { unions: [{ id: 'u1', startPlace: 'Lille' }] })).toBe('Mariage avec Marc Roy')
    expect(title({ unionType: 'mariage' }, { events: [{ id: 'm', type: 'marriage', unionId: 'u1' }] })).toBe('Mariage avec Marc Roy')
    // « Pas un mariage » dit explicitement, même daté
    expect(title({ unionType: 'union', startYear: 1962 })).toBe('En couple avec Marc Roy')
  })

  it('les proches sont des liens vers leur fiche', () => {
    expect(entries.find((e) => e.key === 'union-u2').link).toEqual({ personId: 5, name: 'Simone Petit' })
    expect(entries.find((e) => e.key === 'child-6').link).toEqual({ personId: 6, name: 'Jacques' })
    expect(entries.find((e) => e.key === 'sibling-4').link).toEqual({ personId: 4, name: 'André' })
    expect(entries.find((e) => e.key === 'parent-death-1').link).toEqual({ personId: 1, name: 'Jean' })
    expect(entries.find((e) => e.key === 'birth').link).toBeUndefined()
  })

  it('un moment sans date dit « date inconnue »', () => {
    expect(entries.find((e) => e.title === 'Résidence').meta).toBe('Rue des Écoles · date inconnue')
  })

  it('dit les dates comme on les dit', () => {
    expect(describeDate('1879-01-01', null, 'about')).toBe('vers 1879')
    expect(describeDate('1879-01-01', null, 'before')).toBe('avant 1879')
    expect(describeDate('1920-03-12', null, null)).toBe('12 mars')
    expect(describeDate('1920-01-01', null, null)).toBe('')
  })
})

describe('frise de vie, proches sans prénom ni nom (#255)', () => {
  it('nomme « Prénom inconnu » au lieu de laisser un blanc, et garde le lien vers la fiche', () => {
    const anon = { id: 20, firstName: '', lastName: '', birthYear: 1950, deathYear: 1960 }
    const entries = buildLifeTimeline(
      { id: 1, firstName: 'Rose', birthYear: 1925, deathYear: 2000 },
      { children: [anon], unions: [{ id: 'u1', partner: { id: 21, firstName: '', lastName: '' }, startYear: 1948, endYear: 1970 }] },
      null,
    )
    const titles = entries.map((e) => e.title)
    expect(titles).toContain('Naissance de Prénom inconnu')
    expect(titles).toContain('Décès de Prénom inconnu')
    expect(titles).toContain('Mariage avec Prénom inconnu')
    expect(titles).toContain('Fin de l’union avec Prénom inconnu')
    expect(titles.some((title) => /de $|avec $/.test(title))).toBe(false)
    expect(entries.find((e) => e.title === 'Naissance de Prénom inconnu').link).toEqual({ personId: 20, name: 'Prénom inconnu' })
  })
})

describe('décès d’un enfant l’année du décès du parent (cas limites du 20/11)', () => {
  it('reste dans la frise, avant le décès du parent', () => {
    const parent = { id: 1, firstName: 'Louis', birthDate: '1890-01-01', deathDate: '1944-08-02' }
    const child = { id: 2, firstName: 'Paul', birthDate: '1920-01-01', deathDate: '1944-06-06' }
    const entries = buildLifeTimeline(parent, { children: [child] }, null)
    const keys = entries.map((entry) => entry.key)
    expect(keys).toContain('child-death-2')
    expect(keys.indexOf('child-death-2')).toBeLessThan(keys.indexOf('death'))
  })
})

describe('date au mois (cas limites du 20/11)', () => {
  it('se lit « mars », pas « 1 mars »', () => {
    expect(describeDate('1950-03-01', null, 'month')).toMatch(/^mars$/i)
    expect(describeDate('1920-01-01', null, 'about')).toBe('vers 1920')
  })
})

describe('décès saisi avant la naissance (cas limites du 20/11)', () => {
  it('la frise garde la famille au lieu de se vider', () => {
    const person = { id: 1, firstName: 'Louis', birthDate: '1950-01-01', deathDate: '1905-01-01' }
    const entries = buildLifeTimeline(person, { children: [{ id: 2, firstName: 'Paul', birthDate: '1930-01-01' }] }, null)
    expect(entries.map((entry) => entry.key)).toContain('child-2')
  })
})

describe('moment tapé à la main', () => {
  it('un libellé connu prend son type, sans accents ni casse', () => {
    expect(typeOfTitle('Inhumation')).toBe('burial')
    expect(typeOfTitle('  résidence ')).toBe('residence')
    expect(typeOfTitle('RESIDENCE')).toBe('residence')
    expect(typeOfTitle('emigration')).toBe('emigration')
    expect(typeOfTitle('Diplôme')).toBe('graduation')
  })

  it('un titre libre reste sans type', () => {
    expect(typeOfTitle('Premier vélo')).toBeNull()
    expect(typeOfTitle('Inhumation de Martin')).toBeNull()
    expect(typeOfTitle('')).toBeNull()
  })

  it('« Décès » n’est pas un moment connu : la fiche le traite à part', () => {
    expect(typeOfTitle('Décès')).toBeNull()
    expect(typeOfTitle('deces')).toBeNull()
  })
})

describe('date incertaine dans la frise (choix 03)', () => {
  const jeanne = { id: 20, firstName: 'Jeanne', birthYear: 1890, birthDate: '1890-01-01', deathYear: 1945, deathDate: '1945-07-14', isAlive: false }
  const kin = { children: [{ id: 21, firstName: 'Louise', birthYear: 1952 }] }
  const jeanneLife = { person: { birthDatePrecision: 'about', deathDatePrecision: 'after' }, unions: [], events: [] }

  it('un décès « après » se range à son année, avec « au moins » devant l’âge', () => {
    const entries = buildLifeTimeline(jeanne, kin, jeanneLife)
    expect(entries.map((e) => e.key)).toEqual(['birth', 'death', 'child-21'])
    const death = entries.find((e) => e.key === 'death')
    expect(death.yearLabel).toBe('ap. 1945')
    expect(death.meta).toBe('après le 14 juillet 1945 · au moins 55 ans')
    expect(entries[0].yearLabel).toBe('v. 1890')
  })

  it('un décès « entre » n’a pas d’âge, et la frise court jusqu’à la fin de la période', () => {
    const life2 = { person: { deathDatePrecision: 'between', deathDateEnd: '1952-01-01' }, unions: [], events: [] }
    const entries = buildLifeTimeline({ ...jeanne, deathDate: '1945-01-01' }, kin, life2)
    expect(entries.map((e) => e.key)).toContain('child-21')
    expect(entries.find((e) => e.key === 'death').meta).toBe('entre 1945 et 1952')
  })

  it('« avant » et « après » gardent le jour', () => {
    expect(describeDate('1945-07-14', null, 'before')).toBe('avant le 14 juillet 1945')
    expect(describeDate('1945-01-01', null, 'after')).toBe('après 1945')
  })
})

describe('décès « après » dans la frise', () => {
  const henri = { id: 30, firstName: 'Henri', birthYear: 1925, birthDate: '1925-01-01', deathYear: 2008, deathDate: '2008-01-01', isAlive: false }
  const life = { person: { deathDatePrecision: 'after' }, unions: [], events: [{ id: 'm', type: 'retirement', date: '2008-06-01' }] }
  const family = {
    unions: [{ id: 'u', partner: { id: 31, firstName: 'Odette', lastName: 'Morel', birthName: 'Simon', deathYear: 2018, deathDate: '2018-03-02' } }],
    children: [{ id: 32, firstName: 'Anne', birthYear: 1950 }],
  }

  it('passe avant un fait d’une année plus tardive, et après les faits connus de son année', () => {
    const keys = buildLifeTimeline(henri, family, life).map((e) => e.key)
    expect(keys.indexOf('death')).toBeLessThan(keys.indexOf('partner-death-u'))
    expect(keys.indexOf('death')).toBeGreaterThan(keys.indexOf('event-m'))
  })

  it('élide « de » devant un prénom à voyelle', () => {
    const titles = buildLifeTimeline(henri, family, life).map((e) => e.title)
    expect(titles).toContain('Décès d’Odette')
    expect(titles).toContain('Naissance d’Anne')
  })

  it('nomme le conjoint comme sur l’arbre, par son nom de naissance', () => {
    const titles = buildLifeTimeline(henri, family, life).map((e) => e.title)
    expect(titles).toContain('En couple avec Odette Simon')
  })
})
