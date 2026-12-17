import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it } from 'vitest'
import MediaViewer from './MediaViewer.jsx'
import PersonCard from './PersonCard.jsx'
import MediaManagerPanel from './MediaManagerPanel.jsx'
import { replaceGraph, resetToDemoData } from '../data/mockData.js'

const URL = 'https://deces.example.org/fiche/abc123'
const TEXT = `Avis de décès : ${URL} (relevé en mairie)`
const citation = (label) => ({ id: 'c1', personId: 'p-link', type: 'citation', label })
const person = { id: 'p-link', firstName: 'Jeanne', lastName: 'Durand', isAlive: false }

const anchors = (html) => [...html.matchAll(/<a [^>]*>/g)].map(([tag]) => tag)

describe('lien dans le texte d’un souvenir', () => {
  afterEach(() => resetToDemoData())

  it('la visionneuse fait un lien de l’URL et garde le texte autour', () => {
    const html = renderToStaticMarkup(<MediaViewer media={citation(TEXT)} person={person} onClose={() => {}} />)
    const links = anchors(html).filter((tag) => tag.includes(URL))
    expect(links).toHaveLength(1)
    expect(links[0]).toContain('target="_blank"')
    expect(links[0]).toContain('rel="noopener noreferrer"')
    expect(html).toContain('Avis de décès : ')
    expect(html).toContain(' (relevé en mairie)')
  })

  it('un javascript: ne devient jamais un lien', () => {
    const html = renderToStaticMarkup(<MediaViewer media={citation('Voir javascript:alert(1) ici')} person={person} onClose={() => {}} />)
    expect(html).not.toContain('href="javascript')
    expect(anchors(html).filter((tag) => tag.includes('pz-source-link'))).toHaveLength(0)
    expect(html).toContain('Voir javascript:alert(1) ici')
  })

  it('sur la fiche, le lien de la citation n’est pas dans le bouton qui ouvre la visionneuse', () => {
    replaceGraph({ medias: [citation(TEXT)] })
    const html = renderToStaticMarkup(<PersonCard person={person} onSave={() => {}} />)
    const quote = html.match(/<blockquote class="pc-quote">([\s\S]*?)<\/blockquote>/)?.[1] ?? ''
    expect(quote).toContain(`href="${URL}"`)
    expect(quote).toMatch(/<button[^>]*class="pc-quote-open"[^>]*><\/button>/)
    expect(quote).toContain(' (relevé en mairie)')
  })

  it('la liste des souvenirs fait un lien de l’URL d’une citation', () => {
    const html = renderToStaticMarkup(<MediaManagerPanel visible person={person} medias={[citation(TEXT)]} canManage onClose={() => {}} />)
    expect(html).toContain(`href="${URL}"`)
    expect(html).toContain('Avis de décès : ')
  })
})
