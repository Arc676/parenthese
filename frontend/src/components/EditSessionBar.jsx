import './EditModeOverlay.css'

function EditSessionBar({ active, role = 'contributor' }) {
  if (!active) return null
  return <div className={`edit-mode-border ${role === 'admin' ? 'edit-mode-border--admin' : 'edit-mode-border--contributor'}`} aria-hidden="true" />
}

export default EditSessionBar
