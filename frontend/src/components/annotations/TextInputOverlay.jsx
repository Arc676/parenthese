import { useRef, useEffect } from 'react'
import { t } from '../../i18n/index.js'
import './TextInputOverlay.css'

export default function TextInputOverlay({
  textInputState,
  currentStyle,
  onCommit,
  onCancel,
}) {
  const inputRef = useRef(null)

  useEffect(() => {
    if (textInputState && inputRef.current) {
      inputRef.current.focus()
    }
  }, [textInputState])

  if (!textInputState) return null

  const style = textInputState.style || currentStyle

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      const text = inputRef.current?.value.trim()
      if (text) onCommit(text)
      else onCancel()
    }
    if (e.key === 'Escape') {
      e.preventDefault()
      onCancel()
    }
  }

  const handleBlur = () => {
    const text = inputRef.current?.value.trim()
    if (text) onCommit(text)
    else onCancel()
  }

  return (
    <div
      className="text-input-overlay"
      style={{
        left: textInputState.screenX,
        top: textInputState.screenY,
      }}
    >
      <input
        key={textInputState.editingId || 'new'}
        ref={inputRef}
        className="text-input-overlay__input"
        type="text"
        defaultValue={textInputState.text || ''}
        placeholder={t('Saisir du texte...')}
        style={{
          color: style.color,
          fontSize: style.fontSize,
          background: style.stabilo
            ? 'color-mix(in srgb, var(--pz-a300) 50%, transparent)'
            : 'color-mix(in srgb, var(--pz-surface) 85%, transparent)',
        }}
        onKeyDown={handleKeyDown}
        onBlur={handleBlur}
      />
    </div>
  )
}
