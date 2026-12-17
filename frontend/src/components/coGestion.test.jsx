import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import PersonCard from './PersonCard.jsx'
import AdminPanel from './AdminPanel.jsx'

vi.mock('react-dom', async (importOriginal) => ({ ...(await importOriginal()), createPortal: (node) => node }))
vi.stubGlobal('document', { body: null })

const noop = () => {}
const person = { id: 'p1', firstName: 'Marie', lastName: 'Martin', isAlive: true }

describe('fiche, « Modifier » d’un clic', () => {
  it('proposé quand App le donne (administrateur, hors démo), hors mode modification', () => {
    expect(renderToStaticMarkup(<PersonCard person={person} onQuickEdit={noop} onSave={noop} />)).toContain('pc-quick-edit')
  })

  it('absent pour la famille et la démo (App ne le donne pas), et déjà en modification', () => {
    expect(renderToStaticMarkup(<PersonCard person={person} onSave={noop} />)).not.toContain('pc-quick-edit')
    expect(renderToStaticMarkup(<PersonCard person={person} onQuickEdit={noop} editMode onSave={noop} />)).not.toContain('pc-quick-edit')
  })
})

describe('co-gestionnaire dans les menus', () => {
  it('le panneau a une rubrique Gestion', () => {
    const html = renderToStaticMarkup(<AdminPanel visible treeId="t1" authToken="x" isAdmin onClose={noop} />)
    expect(html).toContain('Gestion')
  })
})
