# Design system de Parenthèse

[English version](README.md)

La direction artistique de Parenthèse (terracotta sur papier chaud, Newsreader et DM Sans) écrite une seule fois, en tokens, et générée dans le CSS que lit l'app. Humains et agents de code lisent la même source.

```
design-system/
├── tokens/
│   ├── primitives.tokens.json   valeurs brutes : gammes de couleurs, tailles, polices, courbes
│   ├── semantic.tokens.json     rôles : fond de page, texte, bordure, accent, danger…
│   └── components.tokens.json   quelques valeurs de composant : bouton, champ, feuille
├── build.mjs                    tokens → frontend/src/styles/tokens.css (Style Dictionary)
├── audit.mjs                    compte les valeurs encore écrites à la main dans frontend/src
├── inventaire/                  la planche d'inventaire (index.html) et ses données (audit.json)
└── decisions/                   une page par décision, pour ne pas la rediscuter
```

## Trois niveaux

- **Les primitives** disent ce qu'est une valeur (`color.terracotta.700`). Elles ne sortent jamais en CSS : l'app ne s'en sert pas directement.
- **Les tokens sémantiques** disent à quoi sert une valeur (`color.text.default`, `color.border.default`, `radius.large`). C'est ce qu'utilisent les styles.
- **Les tokens de composant** appartiennent à un composant (`button.height`). Peu nombreux, seulement quand une valeur est partagée par toutes les variantes d'un composant.

Les fichiers suivent le [format W3C Design Tokens 2025.10](https://www.w3.org/community/reports/design-tokens/CG-FINAL-format-20251028/) (`$value`, `$type`, `$description`).

## Utiliser les tokens

En CSS, par les variables : `color: var(--pz-ink); border-radius: var(--pz-r-l);`. La liste complète, avec le rôle de chacun, est dans `tokens/semantic.tokens.json` ; les valeurs générées dans `frontend/src/styles/tokens.css`.

Les mêmes tokens sont des valeurs du thème Tailwind : la classe est l'espace de noms Tailwind suivi du nom de la variable, `--pz-a700` donne `bg-pz-a700`, `text-pz-a700`, `border-pz-a700`. Rayons, ombres et courbes perdent leur préfixe répété : `rounded-pz-s`, `shadow-pz-lg`, `ease-pz-drawer`. Polices : `font-pz-serif`, `font-pz-sans`.

## Ajouter ou changer un token

1. Vérifier qu'un token existant ne fait pas déjà l'affaire. L'[inventaire](inventaire/index.html) montre les valeurs en usage et le token le plus proche de chacune.
2. Ajouter la valeur brute dans `primitives.tokens.json` si elle est nouvelle, puis le rôle dans `semantic.tokens.json` qui pointe vers elle (`"$value": "{color.terracotta.700}"`), avec une `$description` qui dit quand s'en servir.
3. Un nouveau token sémantique prend le nom de son chemin : `color.border.strong` devient `--pz-color-border-strong`. Les tokens d'avant ce système gardent leur nom historique par `$extensions["io.parenthese"].var` (voir [decisions/0002](decisions/0002-keep-pz-names.fr.md)).
4. Reconstruire, et commiter le JSON avec le `tokens.css` généré :

```bash
npm --prefix design-system ci
npm --prefix design-system run build
```

La CI lance `npm --prefix design-system run check` et échoue si `tokens.css` ne correspond pas au JSON. Ne jamais modifier `tokens.css` à la main.

Si le changement touche ce que voient les utilisateurs, dites pourquoi dans la pull request, et notez un choix durable dans `decisions/`.

## Mesurer

```bash
node design-system/audit.mjs            # résumé des valeurs en dur
node design-system/audit.mjs --json     # chaque occurrence, avec fichier et ligne
node design-system/audit.mjs --write    # met à jour inventaire/index.html et audit.json
```

Les couleurs sont comparées en OKLab : deux couleurs à moins de 0,03 l'une de l'autre sont regroupées, et chaque groupe reçoit le token `--pz-*` le plus proche. Les couleurs translucides sont comparées telles qu'elles apparaissent sur le fond de page.

## Décisions

- [0001, format DTCG et Style Dictionary](decisions/0001-dtcg-format.fr.md)
- [0002, les noms `--pz-*` restent](decisions/0002-keep-pz-names.fr.md)
- [0003, le code est la source de vérité](decisions/0003-code-is-source-of-truth.fr.md)
- [0004, les ombres : une question ouverte](decisions/0004-shadows.fr.md)
