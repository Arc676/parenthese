import { describe, expect, it } from 'vitest'
import { splitSourceLinks } from './sourceLinks.js'

describe('liens dans une source', () => {
  it('laisse un texte sans lien tel quel', () => {
    expect(splitSourceLinks('Registre paroissial de Lille, 1852')).toEqual([{ text: 'Registre paroissial de Lille, 1852' }])
    expect(splitSourceLinks('')).toEqual([])
  })

  it('fait un lien d’une URL seule', () => {
    expect(splitSourceLinks('https://maps.app.goo.gl/AbC123')).toEqual([{ text: 'https://maps.app.goo.gl/AbC123', href: 'https://maps.app.goo.gl/AbC123' }])
  })

  it('garde le texte autour du lien', () => {
    expect(splitSourceLinks('Acte de Martin, voir http://archives.example.org/acte?id=4 page 2')).toEqual([
      { text: 'Acte de Martin, voir ' },
      { text: 'http://archives.example.org/acte?id=4', href: 'http://archives.example.org/acte?id=4' },
      { text: ' page 2' },
    ])
  })

  it('laisse la ponctuation de fin de phrase hors du lien', () => {
    expect(splitSourceLinks('La maison : https://www.google.com/maps/place/Lille.')).toEqual([
      { text: 'La maison : ' },
      { text: 'https://www.google.com/maps/place/Lille', href: 'https://www.google.com/maps/place/Lille' },
      { text: '.' },
    ])
    expect(splitSourceLinks('(voir https://example.org/a)')[1]).toEqual({ text: 'https://example.org/a', href: 'https://example.org/a' })
    expect(splitSourceLinks('https://fr.wikipedia.org/wiki/Lille_(Nord), ')[0].text).toBe('https://fr.wikipedia.org/wiki/Lille_(Nord)')
  })

  it('ne fait jamais un lien de javascript:', () => {
    const parts = splitSourceLinks('javascript:alert(1)')
    expect(parts).toEqual([{ text: 'javascript:alert(1)' }])
    expect(splitSourceLinks('JavaScript://example.org/%0Aalert(1)').some((part) => part.href)).toBe(false)
  })
})
