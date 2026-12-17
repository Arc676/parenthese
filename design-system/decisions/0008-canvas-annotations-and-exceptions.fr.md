# 0008. Des tokens pour le canevas, les annotations et la mise en page

[English version](0008-canvas-annotations-and-exceptions.md) · Décidée, décembre 2026

## Contexte

La décision 0007 laissait trois choses de côté : l'arbre dessiné sur le canevas, les couleurs qu'une personne choisit pour dessiner sur l'arbre, et le logo d'un fournisseur de connexion. Le canevas ne lit pas les variables CSS, ses couleurs restaient donc écrites à la main. Quelques valeurs de mise en page (hauteurs de contrôles, place laissée libre à côté de la fiche ou au-dessus de la barre d'actions, titres fluides) n'avaient pas de token non plus, et chaque écran les répétait.

## Décision

- **Le build écrit `frontend/src/styles/tokens.js`** à côté de `tokens.css`, depuis le même JSON. Il associe chaque nom de variable à sa valeur. Le code qui ne lit pas les variables CSS l'importe : le canevas de l'arbre (par `components/galaxy/colors.js`, qui ajoute `withAlpha(nom, opacité)` pour une couleur translucide), le favicon, les palettes d'annotation. Personne ne le modifie à la main.
- **Le canevas prend les tokens de l'interface.** Une couleur prend le token le plus proche de sa teinte (le cadre d'un nœud, #f2efea, devient `--pz-line-soft` ; un lieu ou un trajet est la pastille terracotta de l'amendement de 0007). Le gris d'une personne inconnue a ses propres tokens, `--pz-tree-canvas-unknown-border` et `--pz-tree-canvas-unknown-mark`.
- **Les couleurs d'annotation sont des tokens**, `--pz-annot-*`, avec leurs deux tailles (`--pz-annot-text-size`, `--pz-annot-sticker-size`). Ce sont des couleurs de contenu : elles gardent leurs valeurs, et la palette se lit dans `tokens.js`.
- **Une valeur qui ne peut pas être un token est une exception listée**, dans `design-system/exceptions.json`, avec sa raison. `audit.mjs` la sort de ses comptes, et `--check` échoue quand une exception n'est plus dans le code. Aujourd'hui, la liste contient les quatre couleurs du logo de Google.
- **Les valeurs de mise en page ont des tokens de composant** : `--pz-control-height-compact` (40), `--pz-button-height-large` (54), `--pz-row-height` (58), `--pz-person-card-width` et `-clearance`, `--pz-navbar-clearance` et `-compact`, `--pz-topbar-clearance-compact`, `--pz-font-size-title-fluid` et `--pz-font-size-display-fluid`. Une valeur à 2 px ou moins de l'un d'eux le prend.
- **Une fenêtre ouverte depuis une autre** utilise `Dialog` avec `nested`. Elle se place sur `--pz-z-index-modal-nested`, au-dessus de `--pz-z-index-modal` ; Échap et son voile ne ferment qu'elle, et le focus revient à la fenêtre du dessous.

## Conséquences

Cette décision remplace la section « Hors de cette décision » de 0007. `inventaire/alignement.md` décrit l'alignement terminé : aucune valeur en dur, l'exception Google et les tailles laissées en pixels.
