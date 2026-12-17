import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { LOCALES } from '../../i18n/index.js'
import LanguageSwitch from './LanguageSwitch.jsx'

describe('choix de la langue', () => {
  const html = renderToStaticMarkup(<LanguageSwitch className="pz-lang--screen" />)

  it('un seul déclencheur compact, fermé, qui annonce un menu', () => {
    expect(html.match(/<button/g)).toHaveLength(1)
    expect(html).toContain('aria-haspopup="menu"')
    expect(html).toContain('aria-expanded="false"')
    expect(html).toContain('aria-label="Langue')
    expect(html).toContain('>FR<')
    expect(html).toContain('pz-lang--screen')
  })

  it('les langues ne s’alignent plus en rangée', () => {
    expect(html).not.toContain('pz-lang-opt')
    expect(html).not.toContain('pz-lang-sep')
    for (const code of LOCALES.filter((c) => c !== 'fr')) expect(html).not.toContain(`>${code.toUpperCase()}<`)
  })
})
