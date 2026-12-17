import { Component } from 'react'
import { t } from '../i18n/index.js'

class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false, error: null }
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error }
  }

  componentDidCatch(error, errorInfo) {
    console.error('ErrorBoundary caught:', error, errorInfo)
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null })
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          height: '100vh',
          fontFamily: 'system-ui, sans-serif',
          color: 'var(--pz-ink)',
          background: 'var(--pz-bg)',
          padding: 'var(--pz-space-32)',
          textAlign: 'center',
        }}>
          <h1 style={{ fontSize: 'var(--pz-text-title-compact)', marginBottom: 'var(--pz-space-8)' }}>
            {t('Une erreur inattendue est survenue')}
          </h1>
          <p style={{ color: 'var(--pz-muted)', marginBottom: 'var(--pz-space-24)', maxWidth: '400px' }}>
            {t("L'application a rencontré un problème. Vous pouvez essayer de recharger ou revenir à l'écran précédent.")}
          </p>
          <div style={{ display: 'flex', gap: 'var(--pz-space-12)' }}>
            <button
              type="button"
              onClick={this.handleReset}
              style={{
                padding: 'var(--pz-space-8) var(--pz-space-20)',
                borderRadius: 'var(--pz-radius-control)',
                border: '1px solid var(--pz-line-strong)',
                background: 'var(--pz-surface)',
                color: 'var(--pz-ink)',
                cursor: 'pointer',
                fontSize: 'var(--pz-text-label)',
              }}
            >
              {t('Réessayer')}
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              style={{
                padding: 'var(--pz-space-8) var(--pz-space-20)',
                borderRadius: 'var(--pz-radius-control)',
                border: 'none',
                background: 'var(--pz-ink)',
                color: 'var(--pz-surface)',
                cursor: 'pointer',
                fontSize: 'var(--pz-text-label)',
              }}
            >
              {t('Recharger la page')}
            </button>
          </div>
          {this.state.error && (
            <pre style={{
              marginTop: 'var(--pz-space-32)',
              padding: 'var(--pz-space-16)',
              background: 'var(--pz-a100)',
              borderRadius: 'var(--pz-radius-inner)',
              fontSize: 'var(--pz-text-badge)',
              color: 'var(--pz-muted)',
              maxWidth: '600px',
              overflow: 'auto',
              textAlign: 'left',
            }}>
              {this.state.error.message || String(this.state.error)}
            </pre>
          )}
        </div>
      )
    }

    return this.props.children
  }
}

export default ErrorBoundary
