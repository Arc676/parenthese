import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import AdminPanel from './AdminPanel.jsx'

vi.mock('react-dom', async (importOriginal) => ({ ...(await importOriginal()), createPortal: (node) => node }))
vi.stubGlobal('document', { body: null })

const clean = (html) => html.replaceAll('&#x27;', "'")
const panel = () => clean(renderToStaticMarkup(<AdminPanel visible treeId="t1" authToken="x" isAdmin isOwner onClose={() => {}} />))
const ORDER = ['Votre arbre', 'Gestion', 'Visites', 'Données', 'Avancé']

describe('les rubriques des paramètres de l arbre', () => {
  it('sur ordinateur, sont une navigation de cinq lignes, Votre arbre courante à l ouverture', () => {
    const html = panel()
    expect(html).toContain('<nav class="ts-nav" aria-label="Paramètres de l\'arbre">')
    const items = [...html.matchAll(/<button type="button" class="ts-nav-item"( aria-current="page")?>([^<]+)</g)]
      .map(([, current, label]) => ({ label, current: Boolean(current) }))
    expect(items).toEqual(ORDER.map((label, i) => ({ label, current: i === 0 })))
    expect(html).not.toContain('ts-tabs')
    expect(html).not.toContain('role="tab"')
  })

  it('sont rendues ensemble, dans l ordre, chacune sous son titre, pour la page unique du téléphone', () => {
    const html = panel()
    const sections = [...html.matchAll(/<section class="(ts-section(?: is-current)?)"[^>]*><h2[^>]*class="ts-section-title">([^<]+)</g)]
      .map(([, cls, label]) => ({ label, current: cls.includes('is-current') }))
    expect(sections).toEqual(ORDER.map((label, i) => ({ label, current: i === 0 })))
  })

  it('n ont plus de parcours en deux étapes au téléphone', () => {
    const html = panel()
    expect(html).not.toContain('ts-back')
    expect(html).not.toContain('ts-nav-chevron')
    expect(html).not.toContain('ts-window--')
  })
})
