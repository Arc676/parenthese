# 0001. Des tokens au format DTCG, générés par Style Dictionary

[English version](0001-dtcg-format.md) · Adoptée, décembre 2026

## Contexte

La direction artistique vivait dans 30 variables CSS en tête de `frontend/src/styles/pz.css`. Rien d'autre ne pouvait les lire : ni Tailwind, ni un outil de documentation, ni un outil de design, ni un agent qui veut savoir quelles valeurs existent et à quoi sert chacune.

## Décision

Les tokens sont des fichiers JSON au [format W3C Design Tokens 2025.10](https://www.w3.org/community/reports/design-tokens/CG-FINAL-format-20251028/), première version stable du standard (octobre 2025). [Style Dictionary](https://styledictionary.com/) v5, son implémentation de référence, génère `frontend/src/styles/tokens.css` : les variables `--pz-*` dans `:root` et un bloc `@theme inline` de Tailwind v4 qui pointe vers elles.

Style Dictionary est une dépendance de développement de `design-system/` seulement. L'app n'a aucune nouvelle dépendance à l'exécution, et le CSS généré est commité : construire l'app n'en a pas besoin.

## Conséquences

- Une source, plusieurs sorties : le CSS aujourd'hui, la documentation et les variables Figma plus tard, depuis les mêmes fichiers.
- Les types composites (ombres, typographie) sont moins bien suivis par les outils que les valeurs simples. Le build les met en forme lui-même.
- Changer un token, c'est changer le JSON puis reconstruire. La CI vérifie que `tokens.css` correspond au JSON.
