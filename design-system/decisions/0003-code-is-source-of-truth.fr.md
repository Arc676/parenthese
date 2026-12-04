# 0003. Le code est la source de vérité

[English version](0003-code-is-source-of-truth.md) · Adoptée, décembre 2026

## Contexte

Un design system peut se piloter depuis un outil de design (variables Figma exportées vers le code) ou depuis le dépôt (tokens dans le code, exportés vers l'outil de design). Parenthèse est en code ouvert : ses contributeurs travaillent sur GitHub, la plupart sans compte Figma, et les agents de code lisent des fichiers, pas des maquettes.

## Décision

Les fichiers JSON de `design-system/tokens/` sont la seule source. Une valeur change là, par une pull request, et tout le reste en est généré. Une bibliothèque Figma, s'il y en a une plus tard, est un miroir généré depuis ces fichiers, jamais modifié à la main pour changer une valeur.

## Conséquences

- Un changement de direction artistique se relit comme du code : un diff, une vérification en CI, une décision écrite dans `decisions/`.
- Tout le monde peut proposer un token sans outil de design.
- L'exploration visuelle de nouvelles pistes se fait hors du système, et y revient sous forme de changement de token.
