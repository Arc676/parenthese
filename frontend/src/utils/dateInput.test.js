import { describe, expect, it } from 'vitest'
import { dateEntryToText, dateWarnings, dateToInputText, datePrecisionsOf, describeEntry, formatDigitsAsDate, isYearOnly, parseDateEntry, parseDateInput, lifeSpanLabel, qualifiedYear, qualifierOf } from './dateInput.js'

describe('saisie d’une date (issue #77)', () => {
  it('une année seule ou une date complète', () => {
    expect(parseDateInput('1950')).toBe('1950-01-01')
    expect(parseDateInput('12/03/1950')).toBe('1950-03-12')
    expect(parseDateInput('2.3.1950')).toBe('1950-03-02')
    expect(parseDateInput('1950-03-12')).toBe('1950-03-12')
    expect(parseDateInput('  ')).toBe('')
  })

  it('refuse ce qui n’est pas une date', () => {
    expect(parseDateInput('31/02/1950')).toBeUndefined()
    expect(parseDateInput('195')).toBeUndefined()
    expect(parseDateInput('vers 1950')).toBeUndefined()
  })

  it('réaffiche la valeur comme on l’a tapée', () => {
    expect(dateToInputText('1950-01-01')).toBe('1950')
    expect(dateToInputText('1950-03-12')).toBe('12/03/1950')
    expect(dateToInputText(null)).toBe('')
    expect(isYearOnly('1950-01-01')).toBe(true)
    expect(isYearOnly('1950-03-12')).toBe(false)
  })
})

describe('formatDigitsAsDate', () => {
  it('pose les barres au-delà de quatre chiffres, pour le clavier numérique du téléphone', () => {
    expect(formatDigitsAsDate('1950')).toBe('1950')
    expect(formatDigitsAsDate('12031')).toBe('12/03/1')
    expect(formatDigitsAsDate('12031950')).toBe('12/03/1950')
    expect(parseDateInput(formatDigitsAsDate('12031950'))).toBe('1950-03-12')
  })

  it('laisse tel quel ce qui contient déjà un séparateur', () => {
    expect(formatDigitsAsDate('12/03/19')).toBe('12/03/19')
    expect(formatDigitsAsDate('1/3/1950')).toBe('1/3/1950')
  })
})

const FR = { order: 'dmy', sep: '/' }
const US = { order: 'mdy', sep: '/' }
const CA = { order: 'ymd', sep: '-' }

describe('région du navigateur (issue #152)', () => {
  it('en-US : le mois avant le jour', () => {
    expect(dateToInputText('1950-03-12', US)).toBe('03/12/1950')
    expect(parseDateInput('03/12/1950', US)).toBe('1950-03-12')
    expect(parseDateInput('12/25/1950', US)).toBe('1950-12-25')
    expect(parseDateInput('25/12/1950', US)).toBeUndefined()
    expect(formatDigitsAsDate('03121950', US)).toBe('03/12/1950')
  })
  it('fr-CA : l année d abord, avec des tirets', () => {
    expect(dateToInputText('1950-03-12', CA)).toBe('1950-03-12')
    expect(parseDateInput('1950-3-12', CA)).toBe('1950-03-12')
    expect(formatDigitsAsDate('19500312', CA)).toBe('1950-03-12')
    expect(formatDigitsAsDate('19503', CA)).toBe('1950-3')
  })
  it('une année seule ne change nulle part', () => {
    for (const f of [FR, US, CA]) {
      expect(dateToInputText('1950-01-01', f)).toBe('1950')
      expect(dateToInputText('1950', f)).toBe('1950')
      expect(parseDateInput('1950', f)).toBe('1950-01-01')
    }
  })
  it('l année en premier se lit partout', () => {
    expect(parseDateInput('1950-03-12', FR)).toBe('1950-03-12')
    expect(parseDateInput('1950/03/12', US)).toBe('1950-03-12')
  })
})

describe('mois en lettres, français, anglais ou allemand', () => {
  it('jour, mois, année', () => {
    expect(parseDateInput('12 juin 1924', FR)).toBe('1924-06-12')
    expect(parseDateInput('1er août 1950', FR)).toBe('1950-08-01')
    expect(parseDateInput('12 June 1924', US)).toBe('1924-06-12')
    expect(parseDateInput('3 sept. 1901', FR)).toBe('1901-09-03')
    expect(parseDateInput('3 févr 1901', FR)).toBe('1901-02-03')
    expect(parseDateInput('3 FEVRIER 1901', FR)).toBe('1901-02-03')
  })
  it('mois, jour, année', () => {
    expect(parseDateInput('June 12, 1924', US)).toBe('1924-06-12')
    expect(parseDateInput('Aug 1st 1950', FR)).toBe('1950-08-01')
  })
  it('refuse un mois ambigu ou une date impossible', () => {
    expect(parseDateInput('12 ju 1924', FR)).toBeUndefined()
    expect(parseDateInput('12 jui 1924', FR)).toBeUndefined()
    expect(parseDateInput('31 juin 1924', FR)).toBeUndefined()
    expect(parseDateInput('juin 1924', FR)).toBeUndefined()
  })
  it('allemand : point après le jour, Umlaut facultatif, Jänner', () => {
    const DE = { order: 'dmy', sep: '.' }
    expect(parseDateInput('12. März 1950', DE)).toBe('1950-03-12')
    expect(parseDateInput('12 Marz 1950', DE)).toBe('1950-03-12')
    expect(parseDateInput('1. Okt. 1901', DE)).toBe('1901-10-01')
    expect(parseDateInput('24. Dezember 1944', DE)).toBe('1944-12-24')
    expect(parseDateInput('3. Jänner 1920', DE)).toBe('1920-01-03')
    expect(parseDateInput('12.03.1950', DE)).toBe('1950-03-12')
    expect(dateToInputText('1950-03-12', DE)).toBe('12.03.1950')
    expect(parseDateInput('31. Juni 1950', DE)).toBeUndefined()
  })
})

describe('date approchée (cas limites du 20/11)', () => {
  const fr = { order: 'dmy', sep: '/' }
  it('mois et année : en lettres, en chiffres, au pavé numérique', () => {
    for (const text of ['mars 1950', 'Mars 1950', 'March 1950', 'März 1950', '03/1950', '3.1950', '1950-03', '031950', '03/19/50']) {
      expect(parseDateEntry(text, fr)).toEqual({ date: '1950-03-01', precision: 'month' })
    }
  })

  it('vers une année, en français, en anglais, en allemand', () => {
    for (const text of ['vers 1920', 'Vers 1920', 'v. 1920', 'env. 1920', 'about 1920', 'circa 1920', 'ca. 1920', 'um 1920', '~1920']) {
      expect(parseDateEntry(text, fr)).toEqual({ date: '1920-01-01', precision: 'about' })
    }
  })

  it('une date exacte ou vide garde sa forme, le reste est refusé', () => {
    expect(parseDateEntry('1950', fr)).toEqual({ date: '1950-01-01', precision: null })
    expect(parseDateEntry('12/03/1950', fr)).toEqual({ date: '1950-03-12', precision: null })
    expect(parseDateEntry('', fr)).toEqual({ date: '', precision: null })
    for (const text of ['13/1950', 'vers mars', 'bientôt 1920', '10/11/19', 'vers 19']) {
      expect(parseDateEntry(text, fr)).toBeUndefined()
    }
  })

  it('réaffiche une date approchée comme on la dit', () => {
    expect(dateEntryToText('1920-01-01', 'about', fr)).toBe('vers 1920')
    expect(dateEntryToText('1890-01-01', 'estimated', fr)).toBe('vers 1890')
    expect(dateEntryToText('1945-01-01', 'after', fr)).toBe('après 1945')
    expect(dateEntryToText('1900-01-01', 'between', fr, '1910-01-01')).toBe('entre 1900 et 1910')
    expect(parseDateEntry(dateEntryToText('1900-01-01', 'between', fr, '1910-01-01'), fr)).toEqual({ date: '1900-01-01', precision: 'between', end: '1910-01-01' })
    expect(dateEntryToText('1950-03-01', 'month', fr)).toMatch(/^mars 1950$/i)
    expect(dateEntryToText('1950-03-12', null, fr)).toBe('12/03/1950')
    expect(parseDateEntry(dateEntryToText('1950-03-01', 'month', fr), fr)).toEqual({ date: '1950-03-01', precision: 'month' })
  })
})

describe('dates en chinois, telles que l’appli les affiche (PR #273)', () => {
  const ZH = { order: 'ymd', sep: '/' }
  it('jour, mois et année en 年/月/日', () => {
    expect(parseDateInput('1950年3月12日', ZH)).toBe('1950-03-12')
    expect(parseDateInput('1950 年 3 月 12 日', ZH)).toBe('1950-03-12')
    expect(parseDateInput('1950年03月12号', ZH)).toBe('1950-03-12')
    expect(parseDateInput('１９５０年３月１２日', ZH)).toBe('1950-03-12')
    expect(parseDateInput('1950年', ZH)).toBe('1950-01-01')
    expect(parseDateInput('1950/03/12', ZH)).toBe('1950-03-12')
    expect(parseDateInput('1950年2月31日', ZH)).toBeUndefined()
    const shown = new Date(Date.UTC(1950, 2, 12)).toLocaleDateString('zh-CN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
    expect(parseDateInput(shown, ZH)).toBe('1950-03-12')
  })

  it('un mois, et « vers » une année', () => {
    expect(parseDateEntry('1950年3月', ZH)).toEqual({ date: '1950-03-01', precision: 'month' })
    const shown = new Date(Date.UTC(1950, 2, 1)).toLocaleDateString('zh-CN', { month: 'long', year: 'numeric', timeZone: 'UTC' })
    expect(parseDateEntry(shown, ZH)).toEqual({ date: '1950-03-01', precision: 'month' })
    for (const text of ['约1920', '约1920年', '大约1920', '大约 1920 年', '1920年左右', '1920左右']) {
      expect(parseDateEntry(text, ZH)).toEqual({ date: '1920-01-01', precision: 'about' })
    }
    for (const text of ['1950年13月', '约19', '三月1950']) {
      expect(parseDateEntry(text, ZH)).toBeUndefined()
    }
  })
})

describe('avertissements doux des dates (cas limites du 20/11)', () => {
  const today = '2026-11-20'
  it('signale un décès avant la naissance', () => {
    expect(dateWarnings({ birthDate: '1950-03-12', deathDate: '1949-12-31' }, today).death).toBe('Le décès est avant la naissance')
    expect(dateWarnings({ birthDate: '1950-03-12', deathDate: '2001-01-01' }, today)).toEqual({ birth: '', death: '' })
  })
  it('compare à l’année près une date à l’année, au mois ou « vers »', () => {
    expect(dateWarnings({ birthDate: '1950-06-12', deathDate: '1950-01-01' }, today).death).toBe('')
    expect(dateWarnings({ birthDate: '1920-01-01', birthDatePrecision: 'about', deathDate: '1919-05-01', deathDatePrecision: 'month' }, today).death).toBe('Le décès est avant la naissance')
  })
  it('signale une date dans le futur', () => {
    expect(dateWarnings({ birthDate: '2026-12-01' }, today).birth).toBe('Cette date est dans le futur')
    expect(dateWarnings({ birthDate: '2026-01-01' }, today).birth).toBe('')
    expect(dateWarnings({ birthDate: '1950-01-01', deathDate: '2027-01-01' }, today).death).toBe('Cette date est dans le futur')
  })
})

describe('date incertaine : vers, avant, après, entre (choix 03)', () => {
  const fr = { order: 'dmy', sep: '/' }
  const ZH = { order: 'ymd', sep: '/' }

  it('lit avant et après, en toutes lettres ou abrégés', () => {
    for (const text of ['après 1945', 'Après 1945', 'apres 1945', 'ap. 1945', 'aft 1945', 'AFT 1945', 'after 1945', 'nach 1945', 'dopo il 1945', '> 1945', '1945年后', '1945年以后']) {
      expect(parseDateEntry(text, fr)).toEqual({ date: '1945-01-01', precision: 'after' })
    }
    for (const text of ['avant 1945', 'av. 1945', 'bef 1945', 'before 1945', 'vor 1945', 'prima del 1945', '< 1945', '1945年前']) {
      expect(parseDateEntry(text, fr)).toEqual({ date: '1945-01-01', precision: 'before' })
    }
  })

  it('lit un jour précis après le mot', () => {
    expect(parseDateEntry('avant le 14 juillet 1945', fr)).toEqual({ date: '1945-07-14', precision: 'before' })
    expect(parseDateEntry('après 14/07/1945', fr)).toEqual({ date: '1945-07-14', precision: 'after' })
    expect(parseDateEntry('after the 14 July 1945', fr)).toEqual({ date: '1945-07-14', precision: 'after' })
  })

  it('lit entre deux dates, dans l’ordre', () => {
    for (const text of ['entre 1900 et 1910', 'Entre 1900 et 1910', 'between 1900 and 1910', 'BET 1900 AND 1910', 'zwischen 1900 und 1910', 'tra il 1900 e il 1910']) {
      expect(parseDateEntry(text, fr)).toEqual({ date: '1900-01-01', precision: 'between', end: '1910-01-01' })
    }
    expect(parseDateEntry('从1900到1910', ZH)).toEqual({ date: '1900-01-01', precision: 'between', end: '1910-01-01' })
    expect(parseDateEntry('entre le 3 mars 1900 et le 5 mai 1910', fr)).toEqual({ date: '1900-03-03', precision: 'between', end: '1910-05-05' })
    for (const text of ['entre 1910 et 1900', 'entre 1900 et 1900', 'entre 1900', 'après', 'après mars', '1945年前后后']) {
      expect(parseDateEntry(text, fr)).toBeUndefined()
    }
  })

  it('« 1920年前后 » reste « vers »', () => {
    expect(parseDateEntry('1920年前后', ZH)).toEqual({ date: '1920-01-01', precision: 'about' })
  })

  it('se réécrit dans le champ et se relit à l’identique', () => {
    expect(dateEntryToText('1945-01-01', 'after', fr)).toBe('après 1945')
    expect(dateEntryToText('1945-07-14', 'before', fr)).toBe('avant 14/07/1945')
    expect(dateEntryToText('1900-01-01', 'between', fr, '1910-01-01')).toBe('entre 1900 et 1910')
    for (const [value, precision, end] of [['1945-01-01', 'after'], ['1945-07-14', 'before'], ['1900-01-01', 'between', '1910-01-01']]) {
      expect(parseDateEntry(dateEntryToText(value, precision, fr, end), fr)).toEqual({ date: value, precision, ...(end ? { end } : {}) })
    }
  })

  it('se dit sur la fiche', () => {
    expect(describeEntry('1945-01-01', 'after')).toBe('après 1945')
    expect(describeEntry('1945-07-14', 'after')).toBe('après le 14 juillet 1945')
    expect(describeEntry('1945-07-14', 'before')).toBe('avant le 14 juillet 1945')
    expect(describeEntry('1900-01-01', 'between', '1910-01-01')).toBe('entre 1900 et 1910')
    expect(describeEntry('1920-01-01', 'about')).toBe('vers 1920')
    expect(describeEntry('1920-01-01', 'estimated')).toBe('vers 1920')
    expect(describeEntry('1950-03-12', null)).toBe('12 mars 1950')
    expect(describeEntry('1950-01-01', null)).toBe('1950')
  })

  it('s’abrège sous le portrait', () => {
    expect(qualifiedYear(1890, 'about')).toBe('v. 1890')
    expect(qualifiedYear(1945, 'after')).toBe('ap. 1945')
    expect(qualifiedYear(1945, 'before')).toBe('av. 1945')
    expect(qualifiedYear(1900, 'between', '1910-01-01')).toBe('1900/1910')
    expect(qualifiedYear(1950, 'month')).toBe('1950')
    expect(qualifiedYear(1950, null)).toBe('1950')
  })

  it('le choix segmenté reprend les précisions lues dans un GEDCOM', () => {
    expect(qualifierOf('calculated')).toBe('about')
    expect(qualifierOf('between')).toBe('between')
    expect(qualifierOf('month')).toBe('exact')
    expect(qualifierOf(null)).toBe('exact')
  })

  it('la fin d’une période part seulement avec « entre »', () => {
    expect(datePrecisionsOf({ birthDate: '1900-01-01', birthDatePrecision: 'between', birthDateEnd: '1910-01-01', deathDate: '1950-01-01', deathDatePrecision: 'after', deathDateEnd: '1960-01-01' }))
      .toEqual({ birthDatePrecision: 'between', birthDateEnd: '1910-01-01', deathDatePrecision: 'after', deathDateEnd: null })
  })

  it('une date incertaine se compare à l’année près', () => {
    expect(dateWarnings({ birthDate: '1945-07-14', birthDatePrecision: 'after', deathDate: '1945-01-01', deathDatePrecision: 'before' }, '2026-12-04').death).toBe('')
  })
})

describe('lifeSpanLabel', () => {
  it('n’affiche rien sans date, jamais un tiret seul', () => {
    expect(lifeSpanLabel({ isAlive: true })).toBe('')
    expect(lifeSpanLabel({ isAlive: false })).toBe('')
    expect(lifeSpanLabel({ birthYear: 1957, isAlive: true })).toBe('1957')
    expect(lifeSpanLabel({ birthYear: 1928, isAlive: false })).toBe('1928–?')
    expect(lifeSpanLabel({ deathYear: 2009, isAlive: false })).toBe('?–2009')
    expect(lifeSpanLabel({ birthYear: 1928, deathYear: 2008, deathDatePrecision: 'after', isAlive: false })).toBe('1928–ap. 2008')
  })
})
