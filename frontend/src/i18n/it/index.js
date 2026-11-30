// Dizionario italiano, indicizzato sul testo francese passato a t().
// Le voci non ancora tradotte usano il fallback inglese.
import app from './app.js'
import arbre from './arbre.js'
import fiche from './fiche.js'
import contribution from './contribution.js'
import compte from './compte.js'
import photos from './photos.js'
import souvenir from './souvenir.js'
import gestion from './gestion.js'
import recherche from './recherche.js'
import proches from './proches.js'

export default {
  ...app,
  ...arbre,
  ...fiche,
  ...contribution,
  ...compte,
  ...photos,
  ...souvenir,
  ...gestion,
  ...recherche,
  ...proches,
}