/**
 * A white surface on the paper, set apart by its hairline border.
 * A sheet is the outermost surface; a card sits inside a sheet, and its radius follows the concentric rule.
 *
 * @param {object} props
 * @param {'sheet' | 'card'} [props.level='sheet'] How deeply it is nested: sheet (22 px corners) or card inside a sheet (14 px).
 * @param {'div' | 'section' | 'article' | 'li'} [props.as='div'] The HTML element.
 * @param {boolean} [props.padded=true] Inner padding on the spacing scale: 24 px for a sheet, 16 px for a card.
 * @param {boolean} [props.tinted=false] The accent wash, for a note that speaks to the person.
 * @param {string} [props.className] Extra classes.
 * @param {import('react').ReactNode} [props.children] The content.
 */
export default function Card({ level = 'sheet', as: Tag = 'div', padded = true, tinted = false, className = '', children, ...rest }) {
  const classes = ['pz-card', padded && 'pz-card--padded', level === 'card' && 'pz-card--nested', tinted && 'pz-card--tinted', className].filter(Boolean).join(' ')
  return <Tag className={classes} {...rest}>{children}</Tag>
}
