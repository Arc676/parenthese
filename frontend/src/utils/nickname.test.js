import { describe, expect, it } from 'vitest'
import { fitNickname, wrapSurname } from './nickname.js'

// Mesure fictive : 7 px par caractère, suffisant pour tester la règle de coupe
const ctx = { measureText: (text) => ({ width: text.length * 7 }) }

describe('fitNickname', () => {
  it('garde le surnom entier quand il tient', () => {
    expect(fitNickname(ctx, 'Loulou', 150)).toBe('Loulou')
  })

  it('coupe avec … sans dépasser la largeur', () => {
    const out = fitNickname(ctx, 'Tonton Jojo de Brive', 70)
    expect(out.endsWith('…')).toBe(true)
    expect(ctx.measureText(out).width).toBeLessThanOrEqual(70)
  })
})

describe('wrapSurname', () => {
  it('garde le nom sur une ligne quand il tient', () => {
    expect(wrapSurname(ctx, 'Lefèvre-Delacroix', 140)).toEqual(['Lefèvre-Delacroix'])
  })

  it('passe un nom composé sur deux lignes au trait d union, le trait reste en fin de ligne', () => {
    expect(wrapSurname(ctx, 'Lefèvre-Delacroix', 70)).toEqual(['Lefèvre-', 'Delacroix'])
  })

  it('préfère le trait d union à l espace, puis la coupe la plus équilibrée', () => {
    expect(wrapSurname(ctx, 'Oliveira da Costa-Vanderhaeghen', 140)).toEqual(['Oliveira da Costa-', 'Vanderhaeghen'])
    expect(wrapSurname(ctx, 'Van der Meulen-Lefèvre', 140)).toEqual(['Van der Meulen-', 'Lefèvre'])
    expect(wrapSurname(ctx, 'Van der Meulen', 70)).toEqual(['Van der', 'Meulen'])
  })

  it('coupe avec … ce qui ne tient toujours pas, sans dépasser la largeur', () => {
    const lines = wrapSurname(ctx, 'Abcdefghijklmnopqrstuvwxyz', 70)
    expect(lines).toHaveLength(1)
    expect(lines[0].endsWith('…')).toBe(true)
    const two = wrapSurname(ctx, 'Martin-Abcdefghijklmnopqrstuvwxyz', 70)
    expect(two[0]).toBe('Martin-')
    expect(two.every((line) => ctx.measureText(line).width <= 70)).toBe(true)
  })
})
