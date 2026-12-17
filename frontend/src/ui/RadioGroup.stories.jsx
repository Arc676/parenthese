import { useState } from 'react'
import RadioGroup from './RadioGroup.jsx'

const precision = [
  { value: 'exact', label: 'Exacte' },
  { value: 'about', label: 'Vers' },
  { value: 'before', label: 'Avant' },
  { value: 'after', label: 'Après' },
]

const roles = [
  { value: 'reader', label: 'Lecture', description: 'Voit l’arbre et les souvenirs, sans rien changer.' },
  { value: 'contributor', label: 'Contribution', description: 'Propose des ajouts, que vous relisez avant qu’ils apparaissent.' },
]

function Controlled(args) {
  const [value, setValue] = useState(args.value)
  return <RadioGroup {...args} value={value} onChange={setValue} />
}

export default {
  title: 'Components/RadioGroup',
  component: RadioGroup,
  args: { label: 'Précision de la date', options: precision },
  render: Controlled,
}

export const Default = {}
export const Selected = { args: { value: 'about' } }
export const Cards = { args: { label: 'Ce que ce proche peut faire', options: roles, value: 'reader', variant: 'cards' } }
export const Hover = { args: { value: 'exact' }, parameters: { pseudo: { hover: ['.pz-radio:nth-child(2)'] } } }
export const Focus = { args: { value: 'exact' }, parameters: { pseudo: { focusVisible: ['.pz-radio:first-child input'] } } }
export const WithHint = { args: { hint: 'Vers : à quelques années près.' } }
export const Error = { args: { label: 'Ce que ce proche peut faire', options: roles, variant: 'cards', error: 'Choisissez ce que ce proche pourra faire.' } }
export const Disabled = { args: { value: 'exact', disabled: true } }
export const OptionDisabled = { args: { label: 'Ce que ce proche peut faire', variant: 'cards', value: 'reader', options: [...roles, { value: 'owner', label: 'Propriétaire', description: 'Un seul propriétaire par arbre.', disabled: true }] } }
