import { describe, expect, it } from 'vitest'

import { gedcomSoftware } from '../src/lib/gedcom-software'
import { parseGedcom } from '../src/routes/gedcom'

const head = (...lines: string[]) => parseGedcom(['0 HEAD', ...lines, '0 @I1@ INDI', '1 NAME Jean /Dupont/', '0 TRLR'].join('\n'))

describe('logiciel d’origine d’un GEDCOM', () => {
  it('reconnaît le logiciel par son nom ou sa société', () => {
    expect(gedcomSoftware(head('1 SOUR GENEANET', '2 NAME Geneanet'))).toBe('geneanet')
    expect(gedcomSoftware(head('1 SOUR HEREDIS 2024 PC'))).toBe('heredis')
    expect(gedcomSoftware(head('1 SOUR Gramps', '2 VERS 5.2'))).toBe('gramps')
    expect(gedcomSoftware(head('1 SOUR FTB', '2 NAME Family Tree Builder', '2 CORP MyHeritage Ltd.'))).toBe('myheritage')
  })

  it('préfère le SOUR à la société qui édite le logiciel', () => {
    expect(gedcomSoftware(head('1 SOUR FTM', '2 NAME Family Tree Maker for Mac OS X', '2 CORP Ancestry.com'))).toBe('ftm')
    expect(gedcomSoftware(head('1 SOUR Legacy', '2 NAME Legacy (R)', '2 CORP MyHeritage USA Inc.'))).toBe('legacy')
    expect(gedcomSoftware(head('1 SOUR SyniumFamilyTree', '2 CORP Synium Software GmbH Germany'))).toBe('macfamilytree')
  })

  it('ne renvoie qu’une valeur de la liste, jamais le texte du fichier', () => {
    expect(gedcomSoftware(head('1 SOUR Logiciel de la famille Dupont'))).toBe('autre')
    expect(gedcomSoftware(parseGedcom('0 @I1@ INDI\n1 NAME Jean /Dupont/'))).toBe('inconnu')
  })
})
