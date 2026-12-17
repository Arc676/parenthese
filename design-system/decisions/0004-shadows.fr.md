# 0004. Pas d'ombres portées

[English version](0004-shadows.md) · Décidée, décembre 2026

## Contexte

La direction artistique préfère des surfaces plates séparées par un filet fin aux ombres portées. Avant cette décision, deux tokens d'ombre existaient, `--pz-shadow` (cartes) et `--pz-shadow-lg` (fenêtres, menus), et l'inventaire comptait 76 ombres écrites à la main : environ deux tiers étaient des anneaux dessinés par un étalement sans flou (contours de focus et de sélection), le reste des ombres portées.

Trois pistes ont été comparées sur une planche : aucune ombre, une ombre douce gardée pour ce qui flotte, et les ombres d'aujourd'hui.

## Décision

Pas d'ombres portées.

- **Les surfaces** (cartes, menus, fiche, champs) se détachent par leur filet, `--pz-line`, et leur fond blanc sur le papier.
- **Les fenêtres** se détachent par un voile plus sombre derrière elles, `--pz-scrim` (encre à 40 %), et par leur propre filet, `--pz-modal-border` (1 px de `--pz-line`), jamais par une ombre. (Amendée en décembre 2026 : le filet est gardé.)
- **Les anneaux** sont des contours, pas des ombres, et restent : `--pz-ring-focus` autour d'un champ actif, `--pz-ring-selected` autour d'une vignette survolée ou choisie.
- `--pz-shadow` et `--pz-shadow-lg` sont retirés. Ils restent définis seulement pour les écrans pas encore migrés ; le code neuf ne s'en sert pas, et le cliquet compte chaque ombre écrite à la main.

`--pz-sheet-underlay` n'est pas une ombre : c'est une bande de surface sous une feuille posée en bas d'un téléphone, pour que l'arbre ne se voie pas quand on tire la feuille vers le haut.
