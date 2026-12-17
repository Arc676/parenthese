import { useState } from 'react'
import Tabs from './Tabs.jsx'

const tabs = [
  { id: 'histoire', label: 'Histoire' },
  { id: 'photos', label: 'Photos', count: 12 },
  { id: 'liens', label: 'Liens', count: 3 },
]

const panels = {
  histoire: 'Louise est née à Lyon en 1931, dans la maison de la rue des Pêcheurs.',
  photos: 'Douze photos, de 1936 à 1998.',
  liens: 'Fille de Jeanne et de Marcel, mère de Paul.',
  archives: 'Les actes numérisés.',
}

function Controlled(args) {
  const [value, setValue] = useState(args.value)
  return (
    <div style={{ display: 'grid', gap: 'var(--pz-space-16)' }}>
      <Tabs {...args} value={value} onChange={setValue} />
      {args.tabs.map((t) => (
        <div key={t.id} role="tabpanel" id={`${t.id}-panel`} aria-labelledby={`${t.id}-tab`} hidden={t.id !== value} className="pz-sub">
          {panels[t.id]}
        </div>
      ))}
    </div>
  )
}

export default {
  title: 'Components/Tabs',
  component: Tabs,
  args: { tabs, value: 'histoire', label: 'Sections de la fiche' },
  render: Controlled,
}

export const Default = {}
export const SecondSelected = { args: { value: 'photos' } }
export const Hover = { parameters: { pseudo: { hover: ['[role="tab"]:nth-child(2)'] } } }
export const Focus = { parameters: { pseudo: { focusVisible: ['[role="tab"][aria-selected="true"]'] } } }
export const WithDisabled = { args: { tabs: [...tabs, { id: 'archives', label: 'Archives', disabled: true }] } }
