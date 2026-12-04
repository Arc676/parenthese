# 0004. Les ombres : une question ouverte

[English version](0004-shadows.md) · Ouverte, décembre 2026

## Contexte

La direction artistique préfère des surfaces à plat séparées par un filet (`--pz-line`) aux ombres portées. Deux ombres existent pourtant, et servent :

- `--pz-shadow` (`shadow.raised`) : les cartes (`.pz-card`).
- `--pz-shadow-lg` (`shadow.overlay`) : fenêtres, menus et bulles au-dessus de la page.

L'inventaire compte aussi 76 ombres écrites à la main dans les composants (décembre 2026) : environ deux tiers sont des anneaux tracés par l'étalement sans flou (`0 0 0 3px`, contours de focus et de sélection), le reste des ombres portées.

## Décision pour l'instant

Les deux tokens sont gardés tels quels, pour que l'arrivée des tokens ne change rien à l'écran. Aucune nouvelle ombre portée n'entre dans le système d'ici là.

## Question ouverte

Les cartes doivent-elles perdre leur ombre et ne garder que leur filet, et les fenêtres garder une ombre (elle les détache de la page sous le voile) ou passer à un voile plus marqué ? À trancher sur des planches visuelles des écrans concernés, puis à noter ici.
