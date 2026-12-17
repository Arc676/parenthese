# 0005. Rayons par niveau d'emboîtement, et coins concentriques

[English version](0005-concentric-radii.md) · Décidée, décembre 2026

## Contexte

L'inventaire comptait 24 rayons différents. Les valeurs gardées sont celles sur lesquelles l'interface était déjà bâtie (4, 10, 14, 22 px, 26 px pour une feuille posée en bas), mais un nom comme « petit » ou « grand » ne dit pas où va un rayon : le même élément finissait avec des rayons différents d'un écran à l'autre.

## Décision

Un rayon porte le nom du niveau d'emboîtement de son élément :

| Token | Valeur | Niveau |
|---|---|---|
| `--pz-radius-sheet` | 22 px | la feuille, la surface la plus extérieure : fenêtres, panneaux, la fiche, les cartes d'écran |
| `--pz-radius-card` | 14 px | la carte, un bloc dans une feuille : lignes de liste, menus, notes, messages, états vides |
| `--pz-radius-control` | 10 px | le contrôle ou la vignette : champs, vignettes, entrées de menu |
| `--pz-radius-inner` | 4 px | l'élément dans un contrôle : touches de clavier, contour d'un lien dans le texte |
| `--pz-radius-pill` | 999 px | boutons, étiquettes, onglets, pastilles |
| `--pz-radius-round` | 50 % | avatars et points |
| `--pz-radius-portrait` | 24 % | le portrait carré d'une personne |

Une feuille posée en bas d'un téléphone prend `--pz-sheet-radius-docked` (26 px) sur ses coins du haut.

## Coins concentriques

Quand un élément est posé dans le coin d'un autre, son rayon vaut le rayon extérieur moins la marge qui les sépare :

```
rayon intérieur = rayon extérieur − marge
```

ainsi les deux courbes ont le même centre et l'écart reste égal tout du long. Quand ce n'est pas exactement un niveau de l'échelle, l'écrire tel quel, `calc(var(--pz-radius-card) - var(--pz-space-4))`, plutôt qu'un nombre.

- Un menu (`card`, 14 px) avec 4 px de marge contient des entrées de 10 px (`control`).
- Une ligne de liste avec une vignette (`card`, 14 px) a 4 px de marge : la vignette prend 10 px.
- Une pilule dans une pilule (les onglets dans leur rail, le bouton de lecture d'une voix) est concentrique par construction.
- Quand la marge dépasse le rayon extérieur, les deux coins ne se lisent plus ensemble et l'élément intérieur prend son propre niveau.
- Les avatars ronds et les portraits sont des formes, pas des coins : la règle ne s'applique pas à eux.
