# 0007. Couleurs des cartes, des lieux et des alertes

[English version](0007-map-and-status-colours.md) · Décidé, décembre 2026 · Modifié, décembre 2026 : les lieux et les trajets prennent la palette

## Contexte

La palette, c'est le terracotta sur papier chaud. Quelques endroits de l'interface ont besoin d'autres teintes, et c'est voulu :

- les aperçus de carte et la visionneuse, où un lieu est vert et un trajet bleu ;
- les pastilles qui notent un résultat de recherche ;
- les badges et les cartes de l'écran de relecture (accepté, refusé, conflit).

Ces couleurs étaient écrites à la main. Les rapprocher du token le plus proche aurait changé les bleus et les verts en gris ou en terracotta : elles attendaient leurs propres tokens.

## Décision

De nouveaux tokens portent les couleurs telles qu'elles sont aujourd'hui à l'écran. Aucune teinte ne change.

| Token | Valeur | Usage |
|---|---|---|
| `--pz-warning`, `--pz-warning-bg`, `--pz-warning-border` | #7a5600, #fff1d6, #ecd29a | un conflit à régler : texte à 5,95:1 sur son fond |
| `--pz-warning-mark`, `--pz-success-mark` | #e0b25a, #7fae74 | la pastille à côté d'un mot qui note un résultat ; jamais du texte |
| `--pz-success-border`, `--pz-success-border-soft` | #b9d8b2, #cfe3cb | une carte acceptée, un badge sur le fond de succès |
| `--pz-danger-border` | #f1c9c4 | une carte refusée, un badge de suppression, la zone de danger des paramètres |

Les variantes transparentes ne sont pas des tokens : elles s'écrivent à partir du token, `color-mix(in srgb, var(--pz-warning) 24%, transparent)`, qui donne la même couleur que l'ancien `rgba()`.

## Modification : les lieux et les trajets

Le vert des lieux et le bleu des trajets sont retirés, avec leurs onze tokens (`--pz-place-*`, `--pz-route-*`) et les primitives `pine` et `blue`. À côté des photos d'une famille, ils faisaient lire un lieu comme une application de cartes plutôt que comme un souvenir.

Un lieu et un trajet sont maintenant une icône Lucide (`map-pin`, `route`, trait de 2 comme toutes les icônes de l'app) en terracotta, `--pz-a700`, dans une pastille ronde `--pz-a100` sur une tuile `--pz-a50` : la même forme que les icônes du menu. L'arbre sur le canvas, l'aperçu dans la fiche et la fenêtre qui ouvre un souvenir la dessinent de la même façon. Dans cette fenêtre, la carte n'a plus de quadrillage : le trajet est tracé en `--pz-a700` sur `--pz-a50`, avec son départ (un rond vide) et son arrivée (un rond plein), et chaque lieu est la même pastille. Un lien de carte est en `--pz-a700` comme tout lien.

## Hors de cette décision

Remplacée par la [décision 0008](0008-canvas-annotations-and-exceptions.fr.md).

- Les couleurs qu'une personne choisit pour dessiner sur une photo (`annotations/`) et celles du logo d'un fournisseur de connexion sont du contenu et des marques, pas l'interface : elles restent telles quelles.

## Conséquences

`audit.mjs` ne dit plus « la même couleur » que pour un token de la même teinte et de la même opacité. Pour une couleur sans token de sa teinte, il le dit au lieu de proposer un terracotta.
