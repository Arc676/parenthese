import { t } from '../../i18n/index.js'
import { ANNOT_COLORS, isAnnotColor } from './palette.js'
import './DrawingOptions.css'


const BRUSH_WIDTHS = [
  { value: 2, label: t('Fin') },
  { value: 5, label: t('Moyen') },
  { value: 10, label: t('Épais') },
]

export default function DrawingOptions({ currentStyle, onStyleChange }) {
  return (
    <div className="drawing-options">
      <div className="drawing-options__section">
        <span className="drawing-options__label">{t('Couleur')}</span>
        <div className="drawing-options__colors">
          {ANNOT_COLORS.map((color) => (
            <button
              key={color}
              className={`drawing-options__color-btn${isAnnotColor(currentStyle.color, color) ? ' drawing-options__color-btn--active' : ''}`}
              style={{ background: color }}
              onClick={() => onStyleChange({ ...currentStyle, color })}
              title={color}
            />
          ))}
        </div>
      </div>

      <div className="drawing-options__section">
        <span className="drawing-options__label">{t('Épaisseur')}</span>
        <div className="drawing-options__widths">
          {BRUSH_WIDTHS.map((bw) => (
            <button
              key={bw.value}
              className={`drawing-options__width-btn${currentStyle.brushWidth === bw.value ? ' drawing-options__width-btn--active' : ''}`}
              onClick={() => onStyleChange({ ...currentStyle, brushWidth: bw.value })}
              title={bw.label}
            >
              <span
                className="drawing-options__width-preview"
                style={{ height: bw.value, background: currentStyle.color }}
              />
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
