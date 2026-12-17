import { colors, contrast, hexOf, sizes } from './tokens.js'
import './foundations.css'

const paper = hexOf('color.background.page')
const surface = hexOf('color.background.surface')
const ink = hexOf('color.text.default')
const isSurface = (t) => ['background', 'border'].includes(t.path[1]) || t.path.join('.') === 'color.accent.50' || t.path.join('.').endsWith('.background')

const textGroups = ['color.text.', 'color.accent.700', 'color.accent.800', 'color.danger.default', 'color.danger.strong', 'color.success.default', 'color.warning.default', 'color.link', 'color.tree.birthday']
const isText = (t) => textGroups.some((p) => t.path.join('.') === p || (p.endsWith('.') && t.path.join('.').startsWith(p))) && !t.path.join('.').startsWith('color.text.faint')
const ownBackground = (t, list) => t.path[2] === 'default' && list.find((o) => o.path[1] === t.path[1] && o.path[2] === 'background')

function Ratio({ fg, bg, alpha, text }) {
  if (alpha < 1) return <span className="fd-ratio fd-ratio--na">translucent</span>
  const r = contrast(fg, bg)
  const min = text ? 4.5 : 3
  return <span className={`fd-ratio ${r >= min ? 'fd-ratio--ok' : 'fd-ratio--low'}`}>{r.toFixed(2)}{r >= min ? '' : ` < ${min}`}</span>
}

function Palette() {
  const list = colors()
  const groups = [...new Set(list.map((t) => t.path[1]))]
  return (
    <div className="fd">
      <p className="fd-lead">{list.length} colours, read from <code>design-system/tokens/semantic.tokens.json</code>. WCAG contrast is computed from these values: a text or line colour on the paper and on the surface (4.5 for text, 3 for a line), a background with the text set on it.</p>
      {groups.map((g) => (
        <section key={g} className="fd-group">
          <h2 className="fd-h">{g}</h2>
          <div className="fd-grid">
            {list.filter((t) => t.path[1] === g).map((t) => (
              <article key={t.name} className="fd-swatch">
                <div className="fd-chip" style={{ background: `var(${t.name})` }} />
                <div className="fd-meta">
                  <code className="fd-name">{t.name}</code>
                  <span className="fd-value">{t.hex}{t.alpha < 1 ? ` · ${Math.round(t.alpha * 100)}%` : ''}{t.alias ? ` · ${t.alias}` : ''}</span>
                  {isSurface(t)
                    ? <span className="fd-ratios"><span><code>--pz-ink</code> text on it</span><Ratio fg={ink} bg={t.hex} alpha={t.alpha} text /></span>
                    : <>
                        <span className="fd-ratios"><span>on the paper</span><Ratio fg={t.hex} bg={paper} alpha={t.alpha} text={isText(t)} /></span>
                        <span className="fd-ratios"><span>on the surface</span><Ratio fg={t.hex} bg={surface} alpha={t.alpha} text={isText(t)} /></span>
                        {ownBackground(t, list) && <span className="fd-ratios"><span>on <code>{ownBackground(t, list).name}</code></span><Ratio fg={t.hex} bg={ownBackground(t, list).hex} alpha={t.alpha} text /></span>}
                      </>}
                  {t.description && <p className="fd-desc">{t.description}</p>}
                </div>
              </article>
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}

function Type() {
  const list = sizes('font-size.')
  return (
    <div className="fd">
      <p className="fd-lead">The Tailwind scale in rem, named by role. Nothing people read goes below 14 px.</p>
      {list.map((t) => {
        const serif = ['name', 'heading', 'title', 'title-compact'].includes(t.path[1])
        return (
          <div key={t.name} className="fd-row">
            <div className="fd-row-meta">
              <code className="fd-name">{t.name}</code>
              <span className="fd-value">{[t.css, /^[\d.]+rem$/.test(t.css) && `${parseFloat(t.css) * 16} px`, t.alias].filter(Boolean).join(' · ')}</span>
            </div>
            <p className="fd-specimen" style={{ fontSize: `var(${t.name})`, fontFamily: serif ? 'var(--pz-serif)' : 'var(--pz-sans)' }}>Louise Martin, born in Lyon in 1931</p>
            {t.description && <p className="fd-desc">{t.description}</p>}
          </div>
        )
      })}
    </div>
  )
}

function Spacing() {
  const list = sizes('space.')
  return (
    <div className="fd">
      <p className="fd-lead">A base of 4. Every margin, gap and padding takes one of these values.</p>
      {list.map((t) => (
        <div key={t.name} className="fd-row fd-row--inline">
          <code className="fd-name">{t.name}</code>
          <span className="fd-value">{t.css}</span>
          <span className="fd-bar" style={{ width: `var(${t.name})` }} />
        </div>
      ))}
    </div>
  )
}

function Radii() {
  const list = sizes('radius.').filter((t) => !['small', 'medium', 'large'].includes(t.path[1]))
  return (
    <div className="fd">
      <p className="fd-lead">Radii follow nesting: a sheet, a card inside it, a control inside the card. Inner radius = outer radius − padding.</p>
      <div className="fd-grid">
        {list.map((t) => (
          <article key={t.name} className="fd-swatch">
            <div className="fd-radius" style={{ borderRadius: `var(${t.name})` }} />
            <div className="fd-meta">
              <code className="fd-name">{t.name}</code>
              <span className="fd-value">{t.css} · {t.alias}</span>
              {t.description && <p className="fd-desc">{t.description}</p>}
            </div>
          </article>
        ))}
      </div>
      <h2 className="fd-h">Concentric corners</h2>
      <div className="fd-nest fd-nest--sheet">
        <div className="fd-nest fd-nest--card">
          <div className="fd-nest fd-nest--control" />
        </div>
      </div>
    </div>
  )
}

export default { title: 'Foundations', parameters: { layout: 'padded', controls: { disable: true }, actions: { disable: true } }, tags: ['!autodocs'] }

export const Colors = { render: Palette }
export const Typography = { render: Type }
export const SpacingScale = { name: 'Spacing', render: Spacing }
export const Radius = { render: Radii }
