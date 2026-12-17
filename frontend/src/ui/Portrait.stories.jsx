import Portrait from './Portrait.jsx'

const photo = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 84 84"><rect width="84" height="84" fill="#e7d9c6"/><circle cx="42" cy="34" r="15" fill="#b98f6e"/><path d="M14 84c3-18 15-27 28-27s25 9 28 27z" fill="#8a6a52"/></svg>')}`

export default {
  title: 'Components/Portrait',
  component: Portrait,
  args: { src: photo, alt: 'Louise en 1962' },
}

export const Large = {}
export const Medium = { args: { size: 'medium' } }
export const Small = { args: { size: 'small' } }
export const Round = { args: { shape: 'round', size: 'medium' } }
export const NoPhoto = { args: { src: undefined, alt: 'Louise, sans photo', person: { id: 'louise', sex: 'female' } } }
export const BrokenPhoto = { args: { src: 'missing.jpg', alt: 'Louise, photo introuvable', person: { id: 'louise', sex: 'female' } } }
export const Sizes = {
  render: (args) => (
    <div style={{ display: 'flex', alignItems: 'end', gap: 'var(--pz-space-16)' }}>
      <Portrait {...args} size="large" />
      <Portrait {...args} size="medium" />
      <Portrait {...args} size="small" />
      <Portrait {...args} size="medium" shape="round" />
    </div>
  ),
}
