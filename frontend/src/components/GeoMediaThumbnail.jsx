import { MapPin, Route } from 'lucide-react'
import './GeoMediaThumbnail.css'

const GeoMediaThumbnail = ({ media, className = '' }) => {
  const Icon = media?.type === 'gpx' ? Route : MapPin
  return (
    <div className={`geo-media-thumb ${className}`.trim()}>
      <span className="geo-media-thumb__badge">
        <Icon aria-hidden="true" />
      </span>
    </div>
  )
}

export default GeoMediaThumbnail
