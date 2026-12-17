import { t } from '../../i18n/index.js'
import { ANNOT_COLORS, isAnnotColor } from './palette.js'
import './TextOptions.css'


const FONT_SIZES = [
  { value: 14, label: t('Petit') },
  { value: 18, label: t('Normal') },
  { value: 24, label: t('Grand') },
  { value: 32, label: t('Très grand') },
]

export default function TextOptions({ currentStyle, onStyleChange }) {
  return (
    <div className="text-options">
      <div className="text-options__section">
        <span className="text-options__label">{t('Couleur')}</span>
        <div className="text-options__colors">
          {ANNOT_COLORS.map((color) => (
            <button
              key={color}
              className={`text-options__color-btn${isAnnotColor(currentStyle.color, color) ? ' text-options__color-btn--active' : ''}`}
              style={{ background: color }}
              onClick={() => onStyleChange({ ...currentStyle, color })}
              title={color}
            />
          ))}
        </div>
      </div>

      <div className="text-options__section">
        <span className="text-options__label">{t('Taille')}</span>
        <div className="text-options__sizes">
          {FONT_SIZES.map((fs) => (
            <button
              key={fs.value}
              className={`text-options__size-btn${currentStyle.fontSize === fs.value ? ' text-options__size-btn--active' : ''}`}
              onClick={() => onStyleChange({ ...currentStyle, fontSize: fs.value })}
            >
              {fs.value}
            </button>
          ))}
        </div>
      </div>

      <div className="text-options__section">
        <label className="text-options__toggle">
          <input
            type="checkbox"
            checked={currentStyle.stabilo || false}
            onChange={(e) => onStyleChange({ ...currentStyle, stabilo: e.target.checked })}
          />
          <span className="text-options__toggle-track">
            <span className="text-options__toggle-thumb" />
          </span>
          <span className="text-options__toggle-label">{t('Stabilo')}</span>
        </label>
      </div>
    </div>
  )
}
