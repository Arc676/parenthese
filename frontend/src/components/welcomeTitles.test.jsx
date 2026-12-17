import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { FamilyWelcome } from './FamilyOnboarding.jsx'
import { LOCALES, translate } from '../i18n/index.js'

const noop = () => {}
const clean = (html) => html.replaceAll('&#x27;', "'")
const title = (html) => html.match(/<h[12][^>]*>(.*?)<\/h[12]>/)[1]
const welcome = (treeName) => title(clean(renderToStaticMarkup(<FamilyWelcome visible treeName={treeName} askName={false} onLook={noop} />)))

const NAMED = '{name} vous souhaite la bienvenue'
const PLAIN = "Bienvenue dans <em>l'arbre de la famille</em>"

describe('titre d’accueil, une phrase entière par langue', () => {
  it('l’arbre nommé souhaite la bienvenue, sinon « Bienvenue dans l’arbre de la famille »', () => {
    expect(welcome('La famille Rossi')).toBe('<em>La famille Rossi</em> vous souhaite la bienvenue')
    expect(welcome('')).toBe("Bienvenue dans <em>l'arbre de la famille</em>")
  })

  it('chaque langue traduit les deux phrases entières', () => {
    for (const lang of LOCALES.filter((l) => l !== 'fr')) {
      expect(translate(lang, NAMED)).toContain('{name}')
      expect(translate(lang, PLAIN)).toMatch(/<em>.+<\/em>/)
    }
    expect(translate('it', NAMED)).toBe('{name} ti dà il benvenuto')
  })
})
