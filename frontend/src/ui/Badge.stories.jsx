import Badge from './Badge.jsx'

export default {
  title: 'Components/Badge',
  component: Badge,
  args: { children: 'Institutrice' },
}

export const Neutral = {}
export const Accent = { args: { tone: 'accent', children: 'Vous' } }
export const Dot = { args: { tone: 'accent', dot: true, children: 'En attente' } }
export const Success = { args: { tone: 'success', children: 'Acceptée' } }
export const Warning = { args: { tone: 'warning', dot: true, children: 'En attente' } }
export const Danger = { args: { tone: 'danger', children: 'Refusée' } }
export const Small = { args: { size: 'small', children: '12' } }
export const Group = {
  render: () => (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--pz-space-8)' }}>
      <Badge>Institutrice</Badge>
      <Badge>Lyon</Badge>
      <Badge tone="accent">Vous</Badge>
      <Badge tone="accent" dot>Invitation envoyée</Badge>
      <Badge tone="success">Acceptée</Badge>
      <Badge tone="warning" dot>En attente</Badge>
      <Badge tone="danger">Refusée</Badge>
    </div>
  ),
}
