import { useState } from 'react'
import { Plus, Play, FileText, Mic, Paperclip } from 'lucide-react'
import { t } from '../i18n/index.js'
import { buildLifeTimeline } from '../utils/lifeTimeline.js'
import './LifeTimeline.css'
import { blurPlaceholder } from '../utils/blurhash.js'
import Skeleton from './Skeleton.jsx'
import { useVideoThumbnail } from '../hooks/useVideoThumbnail.js'
import './VideoThumb.css'
import { shortNameLabel } from '../utils/personName.js'
import SourceText from './SourceText.jsx'

// Onglet Vie de la fiche : naissance, unions et décès en grands repères, les autres événements
// plus petits entre eux, la famille proche en retrait. Les sources restent repliées.
function Sources({ text }) {
  const [open, setOpen] = useState(false)
  const list = text.split('\n').map((s) => s.trim()).filter(Boolean)
  if (list.length === 0) return null
  return (
    <div className="lt-sources">
      <button type="button" className="lt-src" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        {list.length === 1 ? t('1 source') : t('{n} sources', { n: list.length })}
      </button>
      {open && (
        <ul className="lt-src-list">
          {list.map((source) => <li key={source}><SourceText text={source} /></li>)}
        </ul>
      )}
    </div>
  )
}

// Titre d'une ligne : le prénom d'un proche ouvre sa fiche ; le reste du titre ouvre la modification du moment
// (administrateur). Un bouton ne peut pas en contenir un autre : les deux sont côte à côte.
function Title({ entry, editable, onEdit, onOpenPerson }) {
  const editLabel = t('Modifier « {title} »', { title: entry.title })
  const link = onOpenPerson ? entry.link : null
  const at = link ? entry.title.indexOf(link.name) : -1
  if (at < 0) {
    return editable ? (
      <button type="button" className="lt-title lt-title--edit" onClick={() => onEdit?.(entry)} aria-label={editLabel}>{entry.title}</button>
    ) : <div className="lt-title">{entry.title}</div>
  }
  const before = entry.title.slice(0, at)
  const after = entry.title.slice(at + link.name.length)
  const edit = (text) => (editable && text.trim()
    ? <button type="button" className="lt-title--edit" onClick={() => onEdit?.(entry)} aria-label={editLabel}>{text}</button>
    : text)
  return (
    <div className="lt-title">
      {edit(before.trimEnd())}{/\s$/.test(before) ? ' ' : ''}
      <button type="button" className="lt-person" onClick={() => onOpenPerson(link.personId)}>{link.name}</button>
      {before.trim() ? after : edit(after)}
    </div>
  )
}

const FILE_LABELS = { video: t('Vidéo'), audio: t('Enregistrement'), document: t('Document') }

function FileChip({ media, onOpen }) {
  const Icon = media.type === 'video' ? Play : media.type === 'audio' ? Mic : media.type === 'document' ? FileText : Paperclip
  return (
    <button type="button" className="lt-file" onClick={() => onOpen?.(media)}>
      <Icon size={14} strokeWidth={1.8} aria-hidden="true" />
      <span className="lt-file-label">{media.label || FILE_LABELS[media.type] || t('Souvenir')}</span>
    </button>
  )
}

// Vidéo YouTube avec sa miniature, rangée avec les photos ; la pastille d'avant si la miniature ne vient pas
function VideoAttachment({ media, onOpen }) {
  const { showImage, onError } = useVideoThumbnail(media.thumbUrl)
  if (!showImage) return <FileChip media={media} onOpen={onOpen} />
  return (
    <button type="button" className="lt-photo" onClick={() => onOpen?.(media)} aria-label={t('Voir « {title} »', { title: media.label })}>
      <span className="video-thumb video-thumb--image">
        <img src={media.thumbUrl} alt="" loading="lazy" onError={onError} />
        <span className="video-thumb-play" aria-hidden="true"><Play size={14} fill="currentColor" strokeWidth={0} /></span>
      </span>
    </button>
  )
}

// Souvenirs rattachés au moment : les photos et les vidéos YouTube en vignettes, le reste (acte, voix) en pastilles
function Attachments({ medias, onOpen }) {
  if (medias.length === 0) return null
  const isThumb = (m) => (m.type === 'photo' && m.url) || (m.type === 'video' && m.thumbUrl)
  const thumbs = medias.filter(isThumb)
  const others = medias.filter((m) => !isThumb(m))
  return (
    <div className="lt-attach">
      {thumbs.length > 0 && (
        <div className="lt-photos">
          {thumbs.map((media) => media.type === 'video'
            ? <VideoAttachment key={media.id} media={media} onOpen={onOpen} />
            : (
              <button key={media.id} type="button" className="lt-photo" onClick={() => onOpen?.(media)} aria-label={t('Voir « {title} »', { title: media.label })}>
                <img src={media.url} alt="" loading="lazy" {...blurPlaceholder(media.blurhash)} />
              </button>
            ))}
        </div>
      )}
      {others.map((media) => <FileChip key={media.id} media={media} onOpen={onOpen} />)}
    </div>
  )
}

export default function LifeTimeline({
  person, family, life, loading = false, failed = false, medias = [],
  canAdd = false, canEdit = false, notice = '', onAdd, onEdit, onOpenMedia, onOpenPerson,
}) {
  const entries = buildLifeTimeline(person, family, life)
  const mediaById = new Map(medias.map((m) => [String(m.id), m]))
  const addButton = canAdd && (
    <button type="button" className="pz-btn pz-btn--soft pz-btn--block lt-add" onClick={onAdd}>
      <Plus size={16} strokeWidth={2} />
      {t('Ajouter un moment')}
    </button>
  )
  const noticeLine = notice && <p className="pz-success lt-notice" role="status">{notice}</p>

  if (entries.length === 0) {
    // Premier chargement, aucune date connue sur la fiche : la place de la frise, au lieu d'un « pas encore de
    // date » qui serait faux une seconde après. Avec des dates connues, elles s'affichent tout de suite.
    if (loading && !life) return <Skeleton variant="timeline" count={3} label={t('Chargement de la frise')} />
    return (
      <div className="pc-empty">
        <p className="pz-sub">{t('Pas encore de date connue pour {name}.', { name: shortNameLabel(person) })}</p>
        <p className="pz-small">{t('Les dates de naissance, d’union et de décès, et celles de sa famille, apparaîtront ici.')}</p>
        {noticeLine}
        {addButton}
      </div>
    )
  }

  return (
    <div className="lt" aria-busy={loading || undefined}>
      {noticeLine}
      <ol className="lt-rail">
        {entries.map((entry) => {
          const editable = canEdit && (entry.event || entry.milestone)
          const attached = (entry.mediaIds || []).map((id) => mediaById.get(String(id))).filter(Boolean)
          return (
            <li key={entry.key} className={`lt-ev lt-ev--${entry.kind}`}>
              <span className="lt-year">{entry.year ?? ''}</span>
              <div className="lt-body">
                <Title entry={entry} editable={editable} onEdit={onEdit} onOpenPerson={onOpenPerson} />
                {entry.meta && <div className="lt-meta">{entry.meta}</div>}
                {entry.note && <p className="lt-note">{entry.note}</p>}
                {entry.sources && <Sources text={entry.sources} />}
                <Attachments medias={attached} onOpen={onOpenMedia} />
              </div>
            </li>
          )
        })}
      </ol>
      {failed && <p className="pz-small lt-failed">{t('Les autres événements n’ont pas pu être chargés.')}</p>}
      {addButton}
    </div>
  )
}
