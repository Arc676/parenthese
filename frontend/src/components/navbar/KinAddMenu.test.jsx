import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import KinAddMenu from './KinAddMenu.jsx'

const noop = () => {}
const souvenir = { key: 'souvenir', icon: null, label: 'Un souvenir', onSelect: noop }
const otherGroups = [{ label: 'Autre chose', items: [{ key: 'search', icon: null, label: "Quelqu'un ailleurs", onSelect: noop }] }]
const labels = (html) => [...html.matchAll(/class="navm-text">(?:<strong>)?([^<]+)/g)].map((m) => m[1].replace(/&#x27;/g, "'"))

describe('menu « Ajouter »', () => {
  it('une personne choisie : ses proches et un souvenir, puis le reste, la famille en dernier', () => {
    const html = renderToStaticMarkup(
      <KinAddMenu target={{ id: 'l', firstName: 'Lucie', birthYear: 1950 }} onKin={noop} souvenir={souvenir} onAsk={noop} onInvite={noop} otherGroups={otherGroups} />,
    )
    expect(labels(html)).toEqual(['Un parent', 'Un frère ou une sœur', 'Un conjoint', 'Un enfant', 'Un souvenir', "Quelqu'un ailleurs", 'Demander à la famille', "Partager l'arbre"])
  })

  it('personne de choisi : le souvenir reste dans le premier groupe', () => {
    const html = renderToStaticMarkup(
      <KinAddMenu onKin={noop} onAddPerson={noop} souvenir={souvenir} onAsk={noop} onInvite={noop} otherGroups={otherGroups} />,
    )
    expect(labels(html)).toEqual(['Une personne', 'Un souvenir', "Quelqu'un ailleurs", 'Demander à la famille', "Partager l'arbre"])
  })

  it('sans ajout de personne, le souvenir ouvre le menu', () => {
    const html = renderToStaticMarkup(<KinAddMenu onKin={noop} souvenir={souvenir} otherGroups={otherGroups} />)
    expect(labels(html)).toEqual(['Un souvenir', "Quelqu'un ailleurs"])
  })
})
