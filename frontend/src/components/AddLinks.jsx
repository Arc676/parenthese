export default function AddLinks({ links, fields, disabled = false }) {
  const hidden = links.filter((link) => !fields.isShown(link.key))
  if (hidden.length === 0) return null
  return (
    <div className="pz-add-links">
      {hidden.map((link) => (
        <button key={link.key} type="button" className="pz-link" onClick={() => fields.reveal(link.key)} disabled={disabled}>+ {link.label}</button>
      ))}
    </div>
  )
}
