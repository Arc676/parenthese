import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import PhotoStartPanel from './PhotoStartPanel.jsx'

// Les visages à compléter, sans aperçu : chaque portrait vide montre la silhouette (#244)
describe('PhotoStartPanel, visages sans photo', () => {
  it('affiche la silhouette, sans initiales', () => {
    const html = renderToStaticMarkup(
      <PhotoStartPanel
        visible
        personsImported={2}
        faces={[
          { id: 'a', firstName: 'Jeanne', lastName: 'Duval', birthYear: 1950 },
          { id: 'b', firstName: '小明', lastName: '王', birthYear: 1978 },
        ]}
        onClose={() => {}}
      />,
    )
    // Deux personnes, deux silhouettes ; plus aucune initiale
    expect(html.match(/class="pz-nophoto"/g)).toHaveLength(2)
    expect(html).not.toContain('>JD</span>')
    expect(html).not.toContain('>王</span>')
  })
})

describe('PhotoStartPanel, photos restées en ligne', () => {
  const render = (webPhotos) => renderToStaticMarkup(
    <PhotoStartPanel visible personsImported={412} webPhotos={webPhotos} faces={[]} onClose={() => {}} />,
  )

  it('dit combien de photos sont restées sur MyHeritage et pour combien de personnes', () => {
    const html = render({ count: 38, persons: 31, site: 'myheritage' })
    expect(html).toContain('38 photos sont restées sur MyHeritage')
    expect(html).toContain('Elles concernent 31 personnes.')
    expect(html).toContain('Comment les récupérer')
    expect(html).toContain('aria-expanded="false"')
    expect(html).not.toContain('Family Tree Builder')
  })

  it('site inconnu : le compte, sans bouton de guide', () => {
    const html = render({ count: 1, persons: 1, site: null })
    expect(html).toContain('1 photo est restée en ligne')
    expect(html).not.toContain('Comment la récupérer')
  })

  it('rien à dire quand aucune photo n’est restée en ligne', () => {
    expect(render({ count: 0, persons: 0, site: null })).not.toContain('restée')
    expect(render(null)).not.toContain('restée')
  })
})
