import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import MomentSheet from './MomentSheet.jsx'
import DateSpanField from './DateSpanField.jsx'
import { parseDateSpan } from '../utils/dateInput.js'

vi.mock('react-dom', async (importOriginal) => ({ ...(await importOriginal()), createPortal: (node) => node }))
vi.stubGlobal('document', { body: null })

const camille = { id: 'p1', firstName: 'Camille', lastName: 'Morel', isAlive: true }
const noop = () => {}

const unionEntry = (union = {}, extra = {}) => ({
  title: 'Mariage avec Louis Morel',
  milestone: { type: 'marriage', unionId: 'u1' },
  union: { id: 'u1', married: true, startDate: '', startDatePrecision: null, startPlace: '', endDate: '', endDatePrecision: null, endReason: null, ...union },
  mediaIds: [],
  event: null,
  ...extra,
})

const render = (entry, props = {}) => renderToStaticMarkup(
  <MomentSheet person={camille} entry={entry} treeId="t1" token="x" isAdmin onClose={noop} onSaved={noop} onUploadFile={noop} {...props} />,
).replace(/[\u00A0\u202F]/g, ' ')

describe('feuille du couple', () => {
  it('vide : le choix Mariage ou Union, un seul champ de date et les liens des autres champs', () => {
    const html = render(unionEntry())
    expect(html).toContain('role="radiogroup"')
    expect(html).toMatch(/aria-checked="true"[^>]*>Mariage</)
    expect(html).toMatch(/aria-checked="false"[^>]*>Union</)
    expect(html).toContain('id="ms-when"')
    for (const link of ['+ Lieu', '+ Photo ou document', '+ Source', '+ Note']) expect(html).toContain(link)
    expect(html).not.toContain('id="ms-place"')
    expect(html).not.toContain('id="ms-sources"')
    expect(html).not.toContain('id="ms-notes"')
    expect(html).not.toContain('Ajouter un fichier')
    expect(html).not.toContain('Plus de détails')
    expect(html).not.toContain('type="checkbox"')
    expect(html).not.toContain('id="ms-year"')
  })

  it('un champ déjà rempli s’affiche, sans son lien', () => {
    const html = render(unionEntry({ startPlace: 'Lyon' }, { mediaIds: ['m1'], event: { id: 'e1', type: 'marriage', sources: 'Acte de mariage', notes: 'À la mairie' } }), {
      medias: [{ id: 'm1', type: 'photo', url: '/m1.jpg', label: 'Photo du mariage' }],
    })
    expect(html).toContain('value="Lyon"')
    expect(html).toContain('Acte de mariage')
    expect(html).toContain('À la mairie')
    expect(html).toContain('Photo du mariage')
    expect(html).not.toContain('+ Lieu')
    expect(html).not.toContain('+ Source')
    expect(html).not.toContain('+ Note')
    expect(html).not.toContain('+ Photo ou document')
  })

  it('seul le lieu rempli : les trois autres liens restent', () => {
    const html = render(unionEntry({ startPlace: 'Lyon' }))
    expect(html).not.toContain('+ Lieu')
    for (const link of ['+ Photo ou document', '+ Source', '+ Note']) expect(html).toContain(link)
  })

  it('sans fin, ni question ni raison', () => {
    const html = render(unionEntry({ startDate: '2002-01-01' }))
    expect(html).toContain('value="2002"')
    expect(html).toContain('Mariage en 2002.')
    expect(html).not.toContain('Comment ça s’est fini')
    expect(html).not.toContain('>Divorce<')
    expect(html).not.toContain('>Séparation<')
  })

  it('avec une fin : le champ prérempli, ce que l’app a compris, puis la raison', () => {
    const html = render(unionEntry({ startDate: '2002-01-01', endDate: '2005-06-14', endReason: 'divorce' }))
    expect(html).toContain('value="2002–14/06/2005"')
    expect(html).toContain('Mariage en 2002, fin le 14 juin 2005.')
    expect(html).toContain('Comment ça s’est fini ?')
    expect(html).toMatch(/aria-pressed="true"[^>]*>Divorce</)
  })

  it('une union : en couple, et pas de divorce', () => {
    const html = render(unionEntry({ married: false, startDate: '1998-01-01', startDatePrecision: 'about', endDate: '2004-01-01', endReason: 'separation' }))
    expect(html).toContain('value="vers 1998–2004"')
    expect(html).toContain('En couple vers 1998, fin en 2004.')
    expect(html).toContain('>Séparation<')
    expect(html).not.toContain('>Divorce<')
    expect(render(unionEntry({ married: false, startDate: '1998-01-01', startDatePrecision: 'estimated' }))).toContain('En couple depuis environ 1998.')
  })
})

describe('feuille du couple : ce qui ne se perd pas', () => {
  it('une raison sans date de fin reste visible et choisie', () => {
    const html = render(unionEntry({ startDate: '2002-01-01', endReason: 'divorce' }))
    expect(html).toContain('Comment ça s’est fini ?')
    expect(html).toMatch(/aria-pressed="true"[^>]*>Divorce</)
  })

  it('le champ et la relecture disent « avant »', () => {
    const html = render(unionEntry({ startDate: '1900-01-01', startDatePrecision: 'before' }))
    expect(html).toContain('value="avant 1900"')
    expect(html).toContain('Mariage avant 1900.')
  })

  it('le message d’une date illisible s’affiche dès qu’on tente d’enregistrer', () => {
    const field = (text, showError) => renderToStaticMarkup(<DateSpanField id="w" label="Quand ?" text={text} span={parseDateSpan(text)} readback="" onChange={noop} showError={showError} />)
    expect(field('2005–2002', true)).toContain('La fin est avant le début.')
    expect(field('2005–2002', true)).toContain('aria-invalid="true"')
    expect(field('bientôt', true)).toContain('Je n’ai pas compris cette date.')
    expect(field('2005–2002', false)).not.toContain('La fin est avant le début.')
    expect(field('2002', true)).not.toContain('aria-invalid')
  })
})

describe('les autres moments gardent leur feuille', () => {
  it('un moment libre a toujours son année, sa case environ et le tiroir', () => {
    const html = render(null)
    expect(html).toContain('id="ms-year"')
    expect(html).toContain('environ')
    expect(html).toContain('Plus de détails')
    expect(html).not.toContain('role="radiogroup"')
    expect(html).not.toContain('+ Lieu')
  })
})
