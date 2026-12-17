import { Code, Download, Eye, EyeOff, Inbox, KeyRound, Link, RotateCcw, Search, Server, Users } from 'lucide-react'
import { t } from '../i18n/index.js'
import { withEmphasis } from '../utils/richText.jsx'
import './WhoSeesDialog.css'
import { Dialog } from '../ui'

const ICON = { size: 18, strokeWidth: 2, 'aria-hidden': true, className: 'wsd-ic' }

const SECTIONS = [
  {
    title: t('Qui voit quoi'),
    rows: [
      { icon: Users, head: t('Les gestionnaires'), text: t('Le propriétaire et les co-gestionnaires voient et modifient tout.') },
      { icon: KeyRound, head: t('Ceux qui ont le lien'), text: t('Ils voient tout l’arbre. Une personne en vie gardée discrète n’y a que son prénom et sa place, sans dates, lieux, photos ni souvenirs.') },
      { icon: Eye, head: t('Quelqu’un qui a l’adresse, sans le mot de passe'), text: t('Il voit le nom de l’arbre, sa description et son visuel. Aucune personne de l’arbre.') },
      { icon: Search, head: t('Les moteurs de recherche'), text: t('Rien. L’app leur demande de ne pas l’indexer, et aucune personne ne se lit sans le mot de passe.') },
    ],
  },
  {
    title: t('Ce que les gestionnaires gardent en main'),
    rows: [
      { icon: EyeOff, head: t('Ils choisissent ce que la famille voit des vivants'), text: t('Fiche par fiche, ou dans la liste des personnes en vie. Ce qui est masqué ne part jamais du serveur, pas même par l’adresse d’une photo.') },
      { icon: Download, head: t('Eux seuls téléchargent l’arbre'), text: t('L’export de l’arbre entier, en fichier GEDCOM, leur est réservé.') },
      { icon: Inbox, head: t('Ce que la famille ajoute attend leur accord') },
      { icon: RotateCcw, head: t('Changer le mot de passe ferme l’arbre'), text: t('Tous ceux qui l’ouvraient avec l’ancien mot de passe n’y ont plus accès. Le nouveau lien part à qui on veut.') },
    ],
  },
  {
    title: t('Les limites'),
    rows: [
      { icon: Link, head: t('Le lien porte le mot de passe'), text: t('Il ouvre l’arbre sans rien taper, et cette partie du lien ne passe pas par le serveur. Un lien transféré ouvre donc l’arbre à qui le reçoit.') },
      { icon: Server, head: t('L’administrateur du serveur a accès aux données'), text: t('Comme sur tout service en ligne, la personne qui gère le serveur peut techniquement lire l’arbre.') },
      { icon: Code, head: t('Le code est public'), text: t('Chacun peut le lire. Parenthèse s’installe aussi sur votre propre serveur : l’administrateur, c’est alors vous.') },
    ],
  },
]

export default function WhoSeesDialog({ visible, onClose }) {
  return (
    <Dialog
      open={visible}
      nested
      onClose={onClose}
      className="wsd-card"
      closeLabel={t('Fermer')}
      title={withEmphasis(t('Qui voit <em>cet arbre</em>'))}
      description={t('Cet arbre n’est pas public.')}
    >
      {SECTIONS.map((section) => (
        <section key={section.title} className="wsd-section">
          <h2 className="pz-eyebrow">{section.title}</h2>
          <ul className="pz-card wsd-list">
            {section.rows.map(({ icon: Icon, head, text }) => (
              <li key={head} className="wsd-row">
                <Icon {...ICON} />
                <div>
                  <p className="wsd-head">{head}</p>
                  {text && <p className="pz-small">{text}</p>}
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </Dialog>
  )
}
