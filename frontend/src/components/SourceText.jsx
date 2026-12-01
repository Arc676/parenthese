import { splitSourceLinks } from '../utils/sourceLinks.js'

export default function SourceText({ text }) {
  return splitSourceLinks(text).map((part, index) => (
    part.href
      ? <a key={index} className="pz-source-link" href={part.href} target="_blank" rel="noopener noreferrer">{part.text}</a>
      : part.text
  ))
}
