import Field from './Field.jsx'

export default {
  title: 'Components/Field',
  component: Field,
  args: { label: 'Prénom', placeholder: 'Louise' },
}

export const Default = {}
export const WithHint = { args: { label: 'Lieu de naissance', placeholder: 'Lyon', hint: 'La ville suffit, la date se règle à part.' } }
export const Filled = { args: { defaultValue: 'Louise' } }
export const Hover = { parameters: { pseudo: { hover: true } } }
export const Focus = { parameters: { pseudo: { focus: true } } }
export const Error = { args: { label: 'Adresse e-mail', type: 'email', defaultValue: 'louise@', error: 'Il manque la fin de l’adresse, après le @.' } }
export const Disabled = { args: { disabled: true, defaultValue: 'Louise' } }
export const Multiline = { args: { label: 'Un souvenir', placeholder: 'Ce qu’on raconte d’elle à table…', multiline: true, rows: 4 } }
