import { useState } from 'react'
import NoPhotoPortrait from '../components/NoPhotoPortrait.jsx'

/**
 * The portrait of a person: square with soft corners, or round in a list. Without a photo, or when the photo fails, the silhouette of the tree.
 *
 * @param {object} props
 * @param {string} [props.src] The photo.
 * @param {string} props.alt Who is in the photo, or an empty string when the name is written next to it.
 * @param {'portrait' | 'round'} [props.shape='portrait'] Square with 24 % corners on a person card, round in lists.
 * @param {'small' | 'medium' | 'large'} [props.size='large'] 32, 44 or 84 px.
 * @param {string} [props.className] Extra classes.
 * @param {object} [props.person] Who it is, to pick the silhouette shown without a photo.
 */
export default function Portrait({ src, alt, shape = 'portrait', size = 'large', className = '', person = null }) {
  const [failed, setFailed] = useState(false)
  const classes = ['pz-portrait', `pz-portrait--${size}`, shape === 'round' && 'pz-portrait--round', className].filter(Boolean).join(' ')
  return (
    <span className={classes} {...(!src || failed ? (alt ? { role: 'img', 'aria-label': alt } : {}) : {})}>
      {src && !failed ? <img src={src} alt={alt} onError={() => setFailed(true)} /> : <NoPhotoPortrait person={person} />}
    </span>
  )
}
