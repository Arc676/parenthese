import { t } from '../i18n/index.js'

export function exportGuides() {
  const zipped = t('Les photos arrivent avec le zip.')
  const later = t('Vous les ajouterez ensuite.')
  return [
    {
      id: 'geneanet',
      name: 'Geneanet',
      without: { steps: [t('Menu à côté du titre de l’arbre, « Exporter & Restaurer », puis « Exports et sauvegardes ».'), t('Choisissez votre arbre en ligne, au format GEDCOM.')] },
      with: { text: `${t('Geneanet donne les médias dans un zip à part, sans lien avec les fiches.')} ${later}` },
    },
    {
      id: 'heredis',
      name: 'Heredis',
      without: { steps: [t('Fichier, Exporter, puis GEDCOM.')] },
      with: { steps: [t('Fichier, Exporter, GEDCOM, en cochant « Créer un dossier de médias ».'), t('Mettez le .ged et ce dossier dans un zip.')], note: zipped },
    },
    {
      id: 'myheritage',
      name: 'MyHeritage',
      without: { steps: [t('Arbre, « Gérer arbres », puis « Exporter vers GEDCOM ».'), t('Le fichier vous arrive par e-mail.')] },
      with: {
        steps: [
          t('Arbre, « Gérer arbres », puis « Exporter vers GEDCOM », en incluant les photos.'),
          t('Ouvrez ce fichier dans Family Tree Builder, le logiciel gratuit de MyHeritage : il télécharge les photos.'),
          t('Exportez-le en GEDCOM, avec le sous-dossier des photos.'),
          t('Mettez le .ged et ce dossier dans un zip.'),
        ],
        note: zipped,
      },
    },
    {
      id: 'ancestry',
      name: 'Ancestry',
      without: { steps: [t('Dans votre arbre, « Plus », puis « Configuration de l’arbre ».'), t('« Exporter l’arbre », puis « Télécharger votre fichier GEDCOM ».')] },
      with: { text: t('Ancestry bloque la copie de ses photos par d’autres services. Enregistrez-les une par une depuis sa galerie, puis ajoutez-les ici.') },
    },
    {
      id: 'filae',
      name: 'Filae',
      without: { steps: [t('Icône Réglages en haut à droite de l’arbre, « Gedcom », puis « Exporter l’arbre ».'), t('Puis « Télécharger le fichier gedcom ».')] },
      with: { text: t('Les photos restent sur {site}, vous les ajouterez ensuite.', { site: 'Filae' }) },
    },
    {
      id: 'familysearch',
      name: 'FamilySearch',
      without: { steps: [t('FamilySearch n’exporte pas son arbre lui-même. Reliez-le à RootsMagic ou Ancestral Quest.'), t('Exportez-le en GEDCOM depuis ce logiciel.')] },
      with: { text: `${t('FamilySearch n’exporte pas les photos.')} ${later}` },
    },
    {
      id: 'gramps',
      name: 'Gramps',
      without: { steps: [t('Arbres familiaux, Exporter, puis GEDCOM.')] },
      with: { steps: [t('Arbres familiaux, Exporter, puis GEDCOM.'), t('Mettez le .ged et le dossier des photos dans un zip.')], note: zipped },
    },
    {
      id: 'other',
      name: t('Autre logiciel'),
      without: { steps: [t('Cherchez « Exporter » puis « GEDCOM » dans le menu Fichier ou les réglages de l’arbre.')] },
      with: { steps: [t('Cherchez « Exporter » puis « GEDCOM » dans le menu Fichier ou les réglages de l’arbre.'), t('Si vos photos sont dans un dossier, mettez-le dans un zip avec le .ged.')], note: zipped },
    },
  ]
}
