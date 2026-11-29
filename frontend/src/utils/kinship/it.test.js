import { describe, expect, it } from 'vitest'
import { namesBySex } from './test-helpers.js'

const both = namesBySex('it')

describe('nomenclatura italiana dei legami di parentela', () => {
  it('adatta il termine al genere della persona quando possibile', () => {
    expect(both(['up'])).toEqual(['Padre', 'Madre', 'Genitore'])
    expect(both(['up', 'up'])).toEqual(['Nonno', 'Nonna', 'Nonno/a'])
    expect(both(['down'])).toEqual(['Figlio', 'Figlia', 'Figlio/a'])
    expect(both(['sibling'])).toEqual(['Fratello', 'Sorella', 'Fratello/Sorella'])
    expect(both(['up', 'sibling'])).toEqual(['Zio', 'Zia', 'Zio/a'])
    expect(both(['sibling', 'down'])).toEqual(['Nipote', 'Nipote', 'Nipote'])
    expect(both(['spouse'])).toEqual(['Compagno', 'Compagna', 'Compagno/a'])
  })

  it('distingue fratellastri, fratelli acquisiti e affinità', () => {
    expect(both(['up', 'down'])).toEqual(['Fratellastro', 'Sorellastra', 'Fratellastro/Sorellastra'])
    expect(both(['up', 'spouse', 'down'])).toEqual(['Fratello acquisito', 'Sorella acquisita', 'Fratello/Sorella acquisito/a'])
    expect(both(['spouse', 'up'])).toEqual(['Suocero', 'Suocera', 'Suocero/a'])
    expect(both(['up', 'spouse'])).toEqual(['Patrigno', 'Matrigna', 'Genitore acquisito'])
  })

  it('compone i legami di cuginanza e generazioni ulteriori', () => {
    expect(both(['up', 'sibling', 'down'])).toEqual(['Cugino di primo grado', 'Cugina di primo grado', 'Cugino/a di primo grado'])
    expect(both(['up', 'up', 'up'])).toEqual(['Bisnonno', 'Bisnonna', 'Bisnonno/a'])
    expect(both(['down', 'down', 'down'])).toEqual(['Pronipote', 'Pronipote', 'Pronipote'])
  })
})

