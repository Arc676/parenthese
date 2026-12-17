import Card from './Card.jsx'

const Content = ({ title = 'Les étés à Collioure', text = 'Trois générations sous le même toit, chaque mois d’août.' }) => (
  <>
    <h3 className="pz-title" style={{ fontSize: 'var(--pz-text-heading)', margin: 0 }}>{title}</h3>
    <p className="pz-sub" style={{ margin: 'var(--pz-space-8) 0 0' }}>{text}</p>
  </>
)

export default {
  title: 'Components/Card',
  component: Card,
  args: { children: <Content /> },
  parameters: { layout: 'padded' },
}

export const Sheet = {}
export const Tinted = { args: { tinted: true, children: <Content title="Votre place dans l’arbre" text="Vous êtes reliée à 42 personnes." /> } }
export const Nested = {
  render: () => (
    <Card>
      <Content />
      <div style={{ display: 'grid', gap: 'var(--pz-space-12)', marginTop: 'var(--pz-space-16)' }}>
        <Card level="card"><Content title="1962" text="La maison de la rue des Pêcheurs." /></Card>
        <Card level="card" tinted><Content title="1987" text="Le dernier été avec Mamie." /></Card>
      </div>
    </Card>
  ),
}
export const Unpadded = { args: { padded: false, children: <div style={{ height: 'var(--pz-space-64)' }} /> } }
