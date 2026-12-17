# Design system de Parenthèse

[English version](README.md)

La direction artistique de Parenthèse (terracotta sur papier chaud, Newsreader et DM Sans) écrite une seule fois, en tokens, et générée dans le CSS que lit l'app. Humains et agents de code lisent la même source.

```
design-system/
├── tokens/
│   ├── primitives.tokens.json   valeurs brutes : gammes de couleurs, tailles, polices, courbes
│   ├── semantic.tokens.json     rôles : fond de page, texte, bordure, accent, danger…
│   └── components.tokens.json   quelques valeurs de composant : bouton, champ, feuille
├── build.mjs                    tokens → frontend/src/styles/tokens.css et tokens.js (Style Dictionary)
├── audit.mjs                    compte les valeurs encore écrites à la main dans frontend/src
├── exceptions.json              les valeurs qui ne peuvent pas être des tokens, chacune avec sa raison
├── inventaire/                  la planche d'inventaire (index.html) et ses données (audit.json)
├── fondations/                  les planches sur lesquelles les échelles ont été choisies (build.mjs les écrit)
└── decisions/                   une page par décision, pour ne pas la rediscuter
```

## Trois niveaux

- **Les primitives** disent ce qu'est une valeur (`color.terracotta.700`). Elles ne sortent jamais en CSS : l'app ne s'en sert pas directement.
- **Les tokens sémantiques** disent à quoi sert une valeur (`color.text.default`, `color.border.default`, `radius.large`). C'est ce qu'utilisent les styles.
- **Les tokens de composant** appartiennent à un composant (`button.height`). Peu nombreux, seulement quand une valeur est partagée par toutes les variantes d'un composant.

Les fichiers suivent le [format W3C Design Tokens 2025.10](https://www.w3.org/community/reports/design-tokens/CG-FINAL-format-20251028/) (`$value`, `$type`, `$description`).

## Utiliser les tokens

En CSS, par les variables : `color: var(--pz-ink); font-size: var(--pz-text-meta); padding: var(--pz-space-16); border-radius: var(--pz-radius-card);`. La liste complète, avec le rôle de chacun, est dans `tokens/semantic.tokens.json` ; les valeurs générées dans `frontend/src/styles/tokens.css`. Le code qui ne lit pas les variables CSS (le canevas de l'arbre, le favicon) importe les mêmes valeurs depuis `frontend/src/styles/tokens.js` (decisions/0008).

Les mêmes tokens sont des valeurs du thème Tailwind : la classe est l'espace de noms Tailwind suivi du nom de la variable, `--pz-a700` donne `bg-pz-a700`, `text-pz-a700`, `border-pz-a700`. Tailles de texte, espacements, rayons et courbes perdent leur préfixe répété : `text-pz-meta`, `p-pz-16`, `rounded-pz-card`, `shadow-pz-ring-focus`, `ease-pz-drawer`. Polices : `font-pz-serif`, `font-pz-sans`.

## Les échelles

- **Texte** : l'échelle de Tailwind, de 12 à 36 px, utilisée par rôles : `--pz-text-meta`, `--pz-text-body`, `--pz-text-title`… Tout ce qui se lit fait 14 px ou plus ; 12 px (`--pz-text-badge`) seulement pour un petit badge que personne n'a besoin de lire. Voir [decisions/0006](decisions/0006-type-and-spacing-scales.fr.md).
- **Espacement** : base 4, `--pz-space-2` à `--pz-space-64`, le nombre étant la taille en pixels.
- **Rayons** : nommés par niveau d'emboîtement, `--pz-radius-sheet` (22), `--pz-radius-card` (14), `--pz-radius-control` (10), `--pz-radius-inner` (4), plus `pill`, `round` et `portrait`. Voir [decisions/0005](decisions/0005-concentric-radii.fr.md).
- **Ombres** : aucune. Un filet détache une surface, `--pz-scrim` une fenêtre ; `--pz-ring-focus` et `--pz-ring-selected` sont des contours. Voir [decisions/0004](decisions/0004-shadows.fr.md).
- **Autres teintes** : les alertes et les pastilles qui notent un résultat ont leurs propres tokens (`--pz-warning*`, `--pz-success-mark`), aux valeurs déjà à l'écran. Les lieux et les trajets sont en terracotta, comme le reste de la palette. Une variante transparente s'écrit à partir de son token avec `color-mix()`. Voir [decisions/0007](decisions/0007-map-and-status-colours.fr.md).

### Coins concentriques

Quand un élément est posé dans le coin d'un autre, son rayon vaut le rayon extérieur moins la marge qui les sépare, pour que les deux courbes aient le même centre :

```css
.menu      { border-radius: var(--pz-radius-card); padding: var(--pz-space-4); }
.menu-item { border-radius: calc(var(--pz-radius-card) - var(--pz-space-4)); }
```

Quand la marge dépasse le rayon extérieur, l'élément intérieur prend son propre niveau. Les avatars ronds et les portraits ne sont pas tenus par la règle.

## Ajouter ou changer un token

1. Vérifier qu'un token existant ne fait pas déjà l'affaire. L'[inventaire](inventaire/index.html) montre les valeurs en usage et le token le plus proche de chacune.
2. Ajouter la valeur brute dans `primitives.tokens.json` si elle est nouvelle, puis le rôle dans `semantic.tokens.json` qui pointe vers elle (`"$value": "{color.terracotta.700}"`), avec une `$description` qui dit quand s'en servir.
3. Un nouveau token sémantique prend le nom de son chemin : `color.border.strong` devient `--pz-color-border-strong`. Les tokens d'avant ce système gardent leur nom historique par `$extensions["io.parenthese"].var` (voir [decisions/0002](decisions/0002-keep-pz-names.fr.md)).
4. Reconstruire, et commiter le JSON avec les `tokens.css` et `tokens.js` générés :

```bash
npm --prefix design-system ci
npm --prefix design-system run build
```

La CI lance `npm --prefix design-system run check` et échoue si `tokens.css` ou `tokens.js` ne correspond pas au JSON. Ne jamais les modifier à la main.

Si le changement touche ce que voient les utilisateurs, dites pourquoi dans la pull request, et notez un choix durable dans `decisions/`.

## Valeurs en dur : le cliquet

Le front garde des valeurs écrites à la main d'avant les tokens. Elles ne sont pas migrées d'un coup : leur nombre ne peut que baisser.

<!-- counter:start -->
| Catégorie | Valeurs en dur restantes |
|---|---|
| Couleurs | 0 |
| Tailles de texte | 0 |
| Rayons | 0 |
| Espacements | 0 |
| Ombres | 0 |
<!-- counter:end -->

`design-system/baseline.json` garde le compte par fichier et par catégorie (couleurs, tailles de texte, rayons, espacements, ombres). `npm --prefix frontend run lint` lance ESLint puis `node design-system/audit.mjs --check`, qui échoue dès qu'un fichier a plus de valeurs en dur que dans la référence, et donne à chaque nouvelle valeur son remplaçant sur les échelles. Un fichier neuf part de zéro. Rien n'échoue à cause des valeurs déjà là.

Pour migrer un fichier, la liste de chaque valeur encore écrite à la main, avec son remplaçant :

```bash
node design-system/audit.mjs --replacements src/components/PersonCard.css
```

Quand vous retirez des valeurs en dur, enregistrez le progrès dans la même pull request :

```bash
npm --prefix design-system run baseline
```

La commande réécrit `baseline.json` et le compteur ci-dessus. Monter un compte demande une raison dans la pull request.

Dans l'éditeur, [Stylelint](https://stylelint.io/) (`frontend/stylelint.config.mjs`) souligne en avertissement les couleurs, tailles de texte, rayons et ombres écrits en dur dans les fichiers CSS ; `npm --prefix frontend run lint:styles -- src/chemin/du/fichier.css` vérifie un fichier. `currentColor`, `transparent`, `inherit` et `0` sont permis. Les couleurs et tailles en JavaScript (styles en ligne, dessin du canvas) ne sont comptées que par le cliquet.

## Mesurer

```bash
node design-system/audit.mjs            # résumé des valeurs en dur
node design-system/audit.mjs --json     # chaque occurrence, avec fichier et ligne
node design-system/audit.mjs --write    # met à jour inventaire/index.html et audit.json
```

Les couleurs sont comparées en OKLab : deux couleurs à moins de 0,03 l'une de l'autre sont regroupées, et chaque groupe reçoit le token `--pz-*` le plus proche. Les couleurs translucides sont comparées telles qu'elles apparaissent sur le fond de page.

## Contribuer

Pour proposer un token, un composant ou une règle, lisez [CONTRIBUTING.fr.md](CONTRIBUTING.fr.md).

## Décisions

- [0001, format DTCG et Style Dictionary](decisions/0001-dtcg-format.fr.md)
- [0002, les noms `--pz-*` restent](decisions/0002-keep-pz-names.fr.md)
- [0003, le code est la source de vérité](decisions/0003-code-is-source-of-truth.fr.md)
- [0004, pas d'ombres portées](decisions/0004-shadows.fr.md)
- [0005, rayons par niveau d'emboîtement, et coins concentriques](decisions/0005-concentric-radii.fr.md)
- [0006, échelles de texte et d'espacement](decisions/0006-type-and-spacing-scales.fr.md)
- [0007, couleurs des cartes, des lieux et des alertes](decisions/0007-map-and-status-colours.fr.md)
- [0008, des tokens pour le canevas, les annotations et la mise en page](decisions/0008-canvas-annotations-and-exceptions.fr.md)
