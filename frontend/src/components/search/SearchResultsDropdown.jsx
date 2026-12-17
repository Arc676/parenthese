import './SearchResultsDropdown.css'
import PersonName from '../PersonName.jsx'
import { t } from '../../i18n/index.js'
import PortraitThumb from '../PortraitThumb.jsx'
import { getParents } from '../../data/mockData'
import { candidateLine } from '../../utils/candidateLine.js'

const REASON_LABELS = {
  Nom: t('Nom'),
  'Nom de naissance': t('Nom de naissance'),
  Surnom: t('Surnom'),
  Métier: t('Métier'),
  Lieu: t('Lieu'),
  Date: t('Date'),
  Contenu: t('Contenu'),
  'À vérifier': t('À vérifier'),
}

function SearchResultsDropdown({
  results = [],
  query = '',
  onResultClick,
  onResultHover,
  onResultHoverEnd,
}) {
  const displayedResults = results.slice(0, 10)

  if (displayedResults.length === 0) {
    return (
      <div className="search-results-dropdown">
        <div className="search-result-empty">
          {t("Personne ne s'appelle « {query} » dans cet arbre", { query })}
        </div>
      </div>
    )
  }

  return (
    <div className="search-results-dropdown">
      <div className="search-results-list">
        {displayedResults.map(({ person, reason, matchDetail }) => {
          const line = candidateLine(person, getParents(person.id))
          return (
            <button
              key={person.id}
              type="button"
              className="search-result-item"
              onClick={() => onResultClick?.(person)}
              onMouseEnter={() => onResultHover?.(person)}
              onMouseLeave={() => onResultHoverEnd?.()}
            >
              <div className="search-result-thumb">
                {person.photo ? (
                  <PortraitThumb src={person.photo} crop={person.avatarCrop} />
                ) : (
                  <div className="search-result-initials">
                    {person.firstName?.[0] || '?'}
                  </div>
                )}
              </div>

              <div className="search-result-info">
                <div className="search-result-name">
                  <PersonName person={person} tree lastClassName="search-result-lastname" />
                </div>
                <div className="search-result-meta">
                  {line && <span className="search-result-line">{line}</span>}
                  {reason && reason.toLowerCase() !== 'nom' && <span className="search-result-badge">{REASON_LABELS[reason] || reason}</span>}
                  {matchDetail && matchDetail !== `${person.firstName} ${person.lastName}` && (
                    <span className="search-result-match-detail">{matchDetail}</span>
                  )}
                </div>
              </div>
            </button>
          )
        })}
      </div>

      {results.length > 10 && (
        <div className="search-results-footer">
          {t('{n} autres résultats, précisez la recherche', { n: results.length - 10 })}
        </div>
      )}
    </div>
  )
}

export default SearchResultsDropdown
