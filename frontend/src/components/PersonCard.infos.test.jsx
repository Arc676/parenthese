import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import PersonCard from './PersonCard.jsx'

// Onglet Infos : en modification, seuls les champs remplis s'affichent ; les vides sont des pastilles
const sparse = {
  id: 'p-sparse',
  firstName: 'Marie',
  lastName: 'Martin',
  nickname: 'Mamie Mimi',
  isAlive: false,
  birthDate: null,
  deathDate: null,
}

const render = (person, editMode) => renderToStaticMarkup(
  <PersonCard person={person} editMode={editMode} onSave={() => {}} />,
)

describe('PersonCard, onglet Infos', () => {
  it('en modification, une pastille par champ vide et le champ rempli reste affiché', () => {
    const html = render(sparse, true)
    expect(html).toContain('+ Date de naissance')
    expect(html).toContain('+ Lieu de naissance')
    expect(html).toContain('+ Nom de naissance')
    expect(html).toContain('+ Date de décès')
    expect(html).toContain('+ Lieu de décès')
    expect(html).toContain('+ Métier')
    expect(html).toContain('+ Région')
    expect(html).toContain('+ Nationalité')
    expect(html).toContain('+ Notes')
    // Le surnom est rempli : il n'a pas de pastille, il a son champ
    expect(html).not.toContain('+ Surnom')
    expect(html).toContain('Mamie Mimi')
  })

  it('une personne vivante n’a ni pastille de décès ni champ de décès', () => {
    const html = render({ ...sparse, isAlive: true, nickname: null }, true)
    expect(html).not.toContain('+ Date de décès')
    expect(html).not.toContain('+ Lieu de décès')
    expect(html).toContain('+ Surnom')
  })

  // Le statut montre les deux choix, celui qui vaut est coché (live du 22/11 : « En vie » seul ne disait pas qu'on pouvait le changer)
  const statusButtons = (html) => [...html.matchAll(/<button[^>]*role="radio"[^>]*data-value="(?:true|false)"[^>]*aria-checked="(true|false)"[^>]*>([^<]+)<\/button>/g)]
    .map(([, checked, label]) => ({ label, checked: checked === 'true' }))

  it('en modification, le statut offre « En vie » et « Décédé(e) », la personne vivante sur « En vie »', () => {
    const html = render({ ...sparse, isAlive: true }, true)
    expect(html).toContain('role="radiogroup"')
    expect(statusButtons(html)).toEqual([{ label: 'En vie', checked: true }, { label: 'Décédé(e)', checked: false }])
  })

  it('une personne décédée : « Décédée » coché pour une femme, et la ligne Décès est là', () => {
    const html = render({ ...sparse, sex: 'female', deathDate: '1970-03-02' }, true)
    expect(statusButtons(html)).toEqual([{ label: 'En vie', checked: false }, { label: 'Décédée', checked: true }])
    expect(html).toContain('data-pc-field="deathYear"')
  })

  it('une personne vivante n’a pas de ligne Décès en modification', () => {
    const html = render({ ...sparse, isAlive: true }, true)
    expect(html).not.toContain('data-pc-field="deathYear"')
    expect(html).not.toContain('data-pc-field="deathPlace"')
  })

  it('en lecture, pas de pastille, et le lieu de décès s’affiche quand il existe', () => {
    const html = render({ ...sparse, deathPlace: 'Nantes, France', deathDate: '1970-03-02' }, false)
    expect(html).not.toContain('pc-fill-chip')
    expect(html).toContain('Lieu de décès')
    expect(html).toContain('Nantes')
  })

  it('en modification, une date incertaine est un seul champ qui la dit en mots, sans sélecteur', () => {
    const html = render({ ...sparse, deathDate: '1945-01-01', deathDatePrecision: 'after' }, true)
    const row = html.slice(html.indexOf('data-pc-field="deathYear"'), html.indexOf('data-pc-field="deathPlace"'))
    expect(row.match(/<input[^>]*>/g)).toHaveLength(1)
    expect(row).toContain('value="après 1945"')
    expect(row).toContain('Après 1945')
    expect(row).not.toContain('role="radio"')
  })

  it('en lecture, le lieu de décès absent n’a pas de ligne', () => {
    const html = render(sparse, false)
    expect(html).not.toContain('Lieu de décès')
  })
})
