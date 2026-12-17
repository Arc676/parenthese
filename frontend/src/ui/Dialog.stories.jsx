import { fn } from 'storybook/test'
import Button from './Button.jsx'
import Dialog from './Dialog.jsx'
import Field from './Field.jsx'

export default {
  title: 'Components/Dialog',
  component: Dialog,
  args: {
    open: true,
    onClose: fn(),
    eyebrow: 'Fiche de Louise',
    title: 'Ajouter un souvenir',
    description: 'Il apparaîtra sur sa fiche, visible par la famille.',
    children: <Field label="Le souvenir" multiline rows={4} placeholder="Ce qu’on raconte d’elle à table…" />,
    actions: <><Button variant="ghost">Annuler</Button><Button>Enregistrer</Button></>,
  },
  parameters: { layout: 'fullscreen', docs: { story: { inline: false, iframeHeight: 560 } } },
}

export const Default = {}
export const Wide = { args: { wide: true, title: 'Les personnes invitées', description: 'Chacune voit l’arbre depuis sa propre place.' } }
export const Danger = {
  args: {
    eyebrow: undefined,
    title: 'Supprimer cette photo ?',
    description: 'Elle disparaîtra de la fiche et de la frise. Ce n’est pas réversible.',
    children: undefined,
    actions: <><Button variant="ghost">Garder</Button><Button variant="danger">Supprimer</Button></>,
  },
}
export const Saving = { args: { actions: <><Button variant="ghost" disabled>Annuler</Button><Button loading loadingLabel="Enregistrement">Enregistrer</Button></> } }
export const Phone = { tags: ['phone'], globals: { viewport: { value: 'mobile1', isRotated: false } } }
export const Busy = { args: { busy: true, actions: <><Button variant="ghost" disabled>Annuler</Button><Button loading loadingLabel="Enregistrement">Enregistrer</Button></> } }
export const Nested = {
  render: (args) => (
    <Dialog {...args}>
      {args.children}
      <Dialog open nested onClose={fn()} title="Supprimer ce souvenir ?" description="Il disparaîtra de la fiche. Ce n’est pas réversible." actions={<><Button variant="ghost">Garder</Button><Button variant="danger">Supprimer</Button></>} />
    </Dialog>
  ),
}
