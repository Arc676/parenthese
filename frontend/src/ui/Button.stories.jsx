import { Plus, X } from 'lucide-react'
import Button from './Button.jsx'

export default {
  title: 'Components/Button',
  component: Button,
  args: { children: 'Ajouter un souvenir', variant: 'primary' },
}

export const Primary = {}
export const Secondary = { args: { variant: 'secondary' } }
export const Soft = { args: { variant: 'soft' } }
export const Ghost = { args: { variant: 'ghost', children: 'Annuler' } }
export const Danger = { args: { variant: 'danger', children: 'Supprimer' } }
export const Small = { args: { size: 'small', children: 'Modifier' } }
export const WithIcon = { args: { children: <><Plus size={18} aria-hidden="true" />Ajouter</> } }
export const IconOnly = { args: { iconOnly: true, variant: 'ghost', 'aria-label': 'Fermer', children: <X size={20} aria-hidden="true" /> } }
export const Hover = { args: { variant: 'secondary' }, parameters: { pseudo: { hover: true } } }
export const Focus = { args: { variant: 'secondary' }, parameters: { pseudo: { focusVisible: true } } }
export const Disabled = { args: { disabled: true } }
export const Loading = { args: { loading: true, loadingLabel: 'Enregistrement' } }
export const Block = { args: { block: true }, parameters: { layout: 'padded' } }
