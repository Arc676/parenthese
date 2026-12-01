import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import PersonName from './PersonName.jsx'

describe('PersonName', () => {
  it('met un nom de famille latin en italique', () => {
    expect(renderToStaticMarkup(<PersonName person={{ firstName: 'Marie', lastName: 'Dupont' }} />)).toBe('Marie <em>Dupont</em>')
  })

  it('laisse droit un nom de famille chinois, collé au prénom', () => {
    expect(renderToStaticMarkup(<PersonName person={{ firstName: '仕龙', lastName: '房' }} />)).toBe('房仕龙')
    expect(renderToStaticMarkup(<PersonName person={{ firstName: '仕龙', lastName: '房' }} lastClassName="search-result-lastname" />)).toBe('房仕龙')
  })
})
