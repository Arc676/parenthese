import { silhouetteUrl } from '../utils/silhouettes.js'
import './NoPhotoPortrait.css'

export default function NoPhotoPortrait({ person = null }) {
  return <span className="pz-nophoto" aria-hidden="true" style={{ '--pz-nophoto-mask': `url(${silhouetteUrl(person)})` }} />
}
