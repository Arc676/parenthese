# Migrer les valeurs en dur

[English version](MIGRATION.md)

En décembre 2026, le CSS et le canevas de Parenthèse sont passés des valeurs écrites à la main aux tokens du design system. Cette page dit comment chaque valeur a été remplacée, ce qui reste et pourquoi.

## Comment une valeur a été remplacée

- Une valeur égale à un token prend ce token : `#2a2622` devient `var(--pz-ink)`.
- Une valeur sans token exact prend le pas le plus proche de l'échelle : texte de 12 à 30 px, et jamais sous 14 px pour un texte qu'on lit ; espacement sur une grille de 4 px ; rayons par emboîtement (`sheet` > `card` > `control` > `inner`) ; couleurs de la palette, à ΔE 0,05 ou moins (Oklab) et de même teinte. L'écran bouge de l'arrondi, 2 px au plus.
- Une couleur transparente s'écrit depuis son token avec `color-mix(in srgb, var(--pz-ink) 55%, transparent)`, qui donne la même couleur que le `rgba()` remplacé.
- Une ombre portée a laissé la place à une bordure de 1 px ; un contour à `--pz-ring-*` ou à un `outline` de même largeur.
- Les positions (un décalage sous une barre, 50 % pour centrer) ne sont pas des tailles et restent telles quelles.

## Pull requests

| Pull request | Ce qui a changé |
|---|---|
| #335 | Arbre et barre : valeurs à portée d'un token |
| #336 | Fenêtres des médias |
| #337 | Réglages et écran d'erreur |
| #338 | Canevas et favicon, par le `tokens.js` généré |
| #339 | Les lieux et les trajets deviennent une pastille terracotta, voir [decisions/0007](decisions/0007-map-and-status-colours.md) |
| #340 | Les couleurs, transparences et longueurs restantes de la planche ; `withAlpha` pour le canevas |
| #341 | Les seize petits fichiers qui étaient laissés aux nouveaux venus |
| #342 | Les autres feuilles de style : réglages, fenêtres des médias, recherche, menus, annotations |
| #343 | Les anneaux et contours écrits en box-shadow deviennent des outline ou --pz-ring-focus ; les dernières ombres portées laissent la place à un trait |

Le compteur de `node design-system/audit.mjs` est passé de 349 couleurs, 216 tailles de texte, 154 rayons et 62 ombres à 30, 3, 0 et 0.

## Ce qui reste écrit à la main

- Les quatre couleurs du logo Google sur le bouton de connexion (`ProviderButton.jsx`) : elles appartiennent à la marque. Elles sont listées dans `exceptions.json`.

Les couleurs avec lesquelles on dessine et écrit sur une photo, et la taille d'un autocollant ou d'un texte posé dessus, sont des tokens de contenu, `--pz-annot-*` : elles gardent leurs valeurs, voir [decisions/0008](decisions/0008-canvas-annotations-and-exceptions.fr.md).

Une valeur de cette liste ne passe à un token qu'après une [proposition Design system](https://github.com/IliesAllali/parenthese/issues/new?template=design-system.md).

## Le canevas

L'arbre dessiné sur un canevas ne lit pas les variables CSS. Il lit les valeurs de `frontend/src/styles/tokens.js`, généré avec `tokens.css`, par `components/galaxy/colors.js` : `ctx.fillStyle = token('ink')`. Une couleur avec transparence s'écrit depuis son token avec `withAlpha`, du même fichier : `withAlpha('ink', 0.08)`.

## Le nouveau code

`npm --prefix frontend run lint` lance `audit.mjs --check` : un fichier qui gagne une couleur, une taille, un rayon ou une ombre en dur échoue, avec le token à utiliser à la place. Une valeur qu'aucun token ne donne demande d'abord une proposition, voir [CONTRIBUTING.fr.md](CONTRIBUTING.fr.md).
