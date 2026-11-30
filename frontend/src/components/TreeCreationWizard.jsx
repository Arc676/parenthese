import { useEffect, useMemo, useState } from 'react'
import { FileUp } from 'lucide-react'
import './TreeCreationWizard.css'
import PzBusy from './PzBusy.jsx'
import { t } from '../i18n/index.js'
import { withEmphasis } from '../utils/richText.jsx'

const INITIAL_STATE = {
  selfFirstName: '',
  selfLastName: '',
  selfBirthYear: '',
  start: 'self',
  gedcomFile: null,
  software: null,
}

function exportGuides() {
  const kept = (site) => t('Les photos restent sur {site}, vous les ajouterez ensuite.', { site })
  return [
    { id: 'geneanet', name: 'Geneanet', steps: [t('Menu à côté du titre de l’arbre, « Exporter & Restaurer », puis « Exports et sauvegardes ».'), t('Choisissez votre arbre en ligne, au format GEDCOM.')], note: kept('Geneanet') },
    { id: 'heredis', name: 'Heredis', steps: [t('Fichier, Exporter, GEDCOM, en cochant « Créer un dossier de médias ».'), t('Mettez le .ged et ce dossier dans un zip.')], note: t('Les photos arrivent avec le zip.') },
    { id: 'myheritage', name: 'MyHeritage', steps: [t('Arbre, « Gérer arbres », puis « Exporter vers GEDCOM ».'), t('Le fichier vous arrive par e-mail.')], note: kept('MyHeritage') },
    { id: 'ancestry', name: 'Ancestry', steps: [t('Dans votre arbre, « Plus », puis « Configuration de l’arbre ».'), t('« Exporter l’arbre », puis « Télécharger votre fichier GEDCOM ».')], note: kept('Ancestry') },
    { id: 'filae', name: 'Filae', steps: [t('Icône Réglages en haut à droite de l’arbre, « Gedcom », puis « Exporter l’arbre ».'), t('Puis « Télécharger le fichier gedcom ».')], note: kept('Filae') },
    { id: 'familysearch', name: 'FamilySearch', steps: [t('FamilySearch n’exporte pas son arbre lui-même. Reliez-le à RootsMagic ou Ancestral Quest.'), t('Exportez-le en GEDCOM depuis ce logiciel.')] },
    { id: 'gramps', name: 'Gramps', steps: [t('Arbres familiaux, Exporter, puis GEDCOM.'), t('Pour les photos, mettez le .ged et leur dossier dans un zip.')] },
    { id: 'other', name: t('Autre logiciel'), steps: [t('Cherchez « Exporter » puis « GEDCOM » dans le menu Fichier ou les réglages de l’arbre.'), t('Si vos photos sont dans un dossier, mettez-le dans un zip avec le .ged.')] },
  ]
}

function treeNameFor(form) {
  if (form.start === 'import') return t('Mon arbre')
  return t('Famille {name}', { name: form.selfLastName.trim() })
}

function TreeCreationWizard({
  visible,
  loading,
  defaultFirstName = '',
  initialStart = 'self',
  onClose,
  onSubmit,
}) {
  const [form, setForm] = useState(INITIAL_STATE)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!visible) {
      return
    }

    setError('')
    setForm({ ...INITIAL_STATE, start: initialStart, selfFirstName: defaultFirstName || '' })
    // Le compte provisoire, né pendant la création, ne doit pas vider le formulaire
  }, [visible]) // eslint-disable-line react-hooks/exhaustive-deps

  const canCreate = useMemo(() => {
    if (loading) return false
    if (form.start === 'import') return Boolean(form.gedcomFile)
    return form.selfFirstName.trim().length > 0 && form.selfLastName.trim().length > 0
  }, [form.selfFirstName, form.selfLastName, form.start, form.gedcomFile, loading])

  if (!visible) {
    return null
  }

  const guides = exportGuides()
  const guide = guides.find((item) => item.id === form.software)

  const updateField = (key, value) => {
    setForm((current) => ({ ...current, [key]: value }))
  }

  const handleClose = () => {
    const filled = form.start === 'import'
      ? Boolean(form.gedcomFile)
      : Boolean(form.selfFirstName.trim() && form.selfFirstName.trim() !== (defaultFirstName || '').trim()) || Boolean(form.selfLastName.trim() || form.selfBirthYear.trim())
    onClose?.({ start: form.start, filled, failed: Boolean(error) })
  }

  const handleCreate = async (event) => {
    event.preventDefault()
    if (!canCreate) return

    setError('')
    if (form.start === 'import') {
      const submitError = await onSubmit({ treeName: treeNameFor(form), gedcomFile: form.gedcomFile })
      if (submitError) setError(submitError)
      return
    }
    const submitError = await onSubmit({
      treeName: treeNameFor(form),
      selfFirstName: form.selfFirstName.trim(),
      selfLastName: form.selfLastName.trim(),
      selfBirthYear: form.selfBirthYear.trim(),
    })

    if (submitError) {
      setError(submitError)
    }
  }

  return (
    <div className="pz-overlay tree-wizard-overlay" role="dialog" aria-modal="true" aria-labelledby="treeWizardTitle">
      <div className="pz-modal tree-wizard-card">
        <form onSubmit={handleCreate} className="tw-form">
          <div className="pz-tabs tw-start" role="tablist" aria-label={t('Point de départ')}>
            <button type="button" role="tab" aria-selected={form.start === 'self'} className={`pz-tab ${form.start === 'self' ? 'is-active' : ''}`} onClick={() => updateField('start', 'self')}>
              {t('Je pars de moi')}
            </button>
            <button type="button" role="tab" aria-selected={form.start === 'import'} className={`pz-tab ${form.start === 'import' ? 'is-active' : ''}`} onClick={() => updateField('start', 'import')}>
              {t("J'ai déjà un arbre")}
            </button>
          </div>

          {form.start === 'import' ? (
            <>
              <div className="pz-modal-head">
                <h2 id="treeWizardTitle" className="pz-title">{withEmphasis(t('Importez <em>votre arbre</em>'))}</h2>
                <p className="pz-sub">{t('Parenthèse reprend les personnes, les liens et les dates de votre logiciel.')}</p>
              </div>
              <div className="pz-field">
                <span className="pz-label" id="wizardSoftware">{t('Votre arbre est sur')}</span>
                <div className="tw-software" role="group" aria-labelledby="wizardSoftware">
                  {guides.map((guide) => (
                    <button key={guide.id} type="button" className={`tw-chip ${form.software === guide.id ? 'is-active' : ''}`} aria-pressed={form.software === guide.id} onClick={() => updateField('software', form.software === guide.id ? null : guide.id)}>
                      {guide.name}
                    </button>
                  ))}
                </div>
                {guide && (
                  <div className="tw-guide">
                    <ol>{guide.steps.map((step) => <li key={step}>{step}</li>)}</ol>
                    {guide.note && <p>{guide.note}</p>}
                  </div>
                )}
              </div>
              <div className="pz-field">
                <label htmlFor="wizardGedcom" className="tw-photo">
                  <span className="tw-photo-icon" aria-hidden="true"><FileUp size={20} strokeWidth={1.8} /></span>
                  <span className="tw-photo-text">
                    <strong>{form.gedcomFile ? form.gedcomFile.name : t('Choisir le fichier .ged ou le zip')}</strong>
                    <span>{form.gedcomFile ? t('Cliquez pour en choisir un autre') : t('Exporté depuis votre logiciel. Un zip avec le .ged et ses photos fait tout en une fois.')}</span>
                  </span>
                </label>
                <input
                  id="wizardGedcom"
                  className="tw-photo-input"
                  type="file"
                  accept=".ged,.zip,.gdz,text/x-gedcom,text/plain,application/zip"
                  onChange={(event) => updateField('gedcomFile', event.target.files?.[0] || null)}
                />
              </div>
            </>
          ) : (
            <>
          <div className="pz-modal-head">
            <h2 id="treeWizardTitle" className="pz-title">{withEmphasis(t('Commencez <em>par vous</em>'))}</h2>
          </div>

          <div className="pz-row2">
            <div className="pz-field">
              <label htmlFor="wizardSelfFirstName">{t('Votre prénom')}</label>
              <input
                id="wizardSelfFirstName"
                type="text"
                maxLength={120}
                autoComplete="given-name"
                value={form.selfFirstName}
                onChange={(event) => updateField('selfFirstName', event.target.value)}
                required
              />
            </div>
            <div className="pz-field">
              <label htmlFor="wizardSelfLastName">{t('Votre nom')}</label>
              <input
                id="wizardSelfLastName"
                type="text"
                maxLength={112} /* « Famille » + le nom tient dans les 120 caractères du nom d’un arbre */
                autoComplete="family-name"
                value={form.selfLastName}
                onChange={(event) => updateField('selfLastName', event.target.value)}
                required
              />
            </div>
          </div>

          <div className="pz-field">
            <label htmlFor="wizardSelfBirthYear">{t('Année de naissance')} <span className="tw-optional">{t('facultatif')}</span></label>
            <input
              id="wizardSelfBirthYear"
              type="number"
              inputMode="numeric"
              min="1000"
              max="2999"
              value={form.selfBirthYear}
              onChange={(event) => updateField('selfBirthYear', event.target.value)}
              placeholder="1990"
            />
          </div>

            </>
          )}

          {error && <div className="pz-error tree-wizard-error" role="alert">{error}</div>}

          <div className="pz-modal-actions tw-actions">
            <button type="button" className="pz-btn pz-btn--ghost" onClick={handleClose} disabled={loading}>
              {t('Retour')}
            </button>
            <button type="submit" className="pz-btn pz-btn--primary" disabled={!canCreate}>
              <PzBusy busy={loading} busyLabel={form.start === 'import' ? t('Import en cours') : t("Création de l'arbre")}>
                {form.start === 'import' ? t('Importer mon arbre') : t('Créer mon arbre')}
              </PzBusy>
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

export default TreeCreationWizard
