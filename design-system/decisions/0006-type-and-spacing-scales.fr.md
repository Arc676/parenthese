# 0006. Échelles de texte et d'espacement

[English version](0006-type-and-spacing-scales.md) · Décidée, décembre 2026

## Texte

L'inventaire comptait 26 tailles de texte. Parenthèse est lue par des généalogistes souvent âgés : l'échelle est celle de Tailwind, connue des contributeurs et des agents de code, avec le texte courant à 16 px : 12 · 14 · 16 · 18 · 20 · 24 · 30 · 36 (`xs` à `4xl`), en rem pour suivre la taille que le lecteur a choisie dans son navigateur.

Les styles utilisent un rôle, jamais un pas :

| Token | Taille | Pour |
|---|---|---|
| `--pz-text-badge` | 12 px | petits badges que personne n'a besoin de lire : un compte sur une photo, une touche de clavier |
| `--pz-text-meta` | 14 px | dates, lieux, aides, légendes, détails secondaires |
| `--pz-text-label` | 14 px | libellés de champ, onglets, étiquettes, surtitres, petits boutons |
| `--pz-text-body` | 16 px | texte courant, champs, entrées de menu |
| `--pz-text-button` | 16 px | boutons |
| `--pz-text-name` | 18 px | noms de personnes et d'arbres dans une liste |
| `--pz-text-heading` | 20 px | titres de section, citations, grands repères |
| `--pz-text-title-compact` | 24 px | un titre au téléphone |
| `--pz-text-title` | 30 px | titres de fenêtres et d'écrans, le nom sur la fiche |

**14 px au minimum pour tout ce qui se lit.** 12 px seulement pour de petits badges qui ne portent rien d'essentiel.

## Espacement

Base 4 : 2 · 4 · 8 · 12 · 16 · 20 · 24 · 32 · 40 · 48 · 64 px, en `--pz-space-2` à `--pz-space-64` (le nombre est la taille en pixels). Le 2 px reste pour l'écart d'un filet. Les valeurs hors échelle (décalages négatifs, pourcentages, largeurs de mise en page au-delà de 64 px) relèvent de la mise en page, pas de l'espacement.

`node design-system/audit.mjs --replacements <fichier>` donne, pour chaque valeur encore écrite à la main, son remplaçant sur ces échelles.
