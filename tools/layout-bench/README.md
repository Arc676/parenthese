# layout-bench

Banc du placement de l'arbre, sur le code de production (`computeBlockLayout`), sans écran. Plus une sonde de performance et un scénario de bout en bout du parcours compte.

## Installation

`npm i`

## Ce qu'on mesure, et dans quel ordre

La beauté d'un arbre ne se score pas, ses défauts se comptent. Quatre étages, lus dans l'ordre, jamais additionnés.

1. **Invariants** (`invariants.mjs`), doivent valoir zéro sinon le placement est faux. Chevauchement, couple non adjacent ou sur deux rangées, fratrie coupée par un étranger ou hors de l'ordre choisi, rangée différente de la génération de parenté (recalculée ici depuis la personne de référence : conjoint 0, parent −1, enfant +1), médianes des années de naissance qui redescendent d'une rangée à l'autre. Les conflits de parenté (cousins de degrés différents, oncle et nièce) sont une propriété des données, pas un défaut du placement.
2. **Défauts sur le tracé réel** (`defects.mjs`), comptés sur la géométrie de `traceSibship` (descente de l'union, ligne de fratrie, descente sur l'enfant), pas sur des segments droits. Dans l'ordre : renvois (filiations en pastilles, et le degré de parenté à la référence du plus proche), lignes de fratrie au-dessus d'un portrait étranger, croisements, lignes plus larges qu'un écran, foyers plus larges qu'un écran, proches à deux degrés de la référence visibles dans un écran. Le rapport liste les foyers les plus étendus, jamais une moyenne.
3. **Archétypes** (`archetypes.mjs`, `ascii.mjs`), une douzaine de petits arbres, un par situation (ordre d'une fratrie, issue #67, branche courte, Marc et Nadia, petit conjoint, fratrie de douze, remariage, cousins, oncle et nièce, parent seul, adoption, deux familles, belle-famille, trois familles enchaînées, quatre grands-parents, grand-père paternel). Chacun a un rendu texte validé une fois à l'œil, dans `frontend/src/components/galaxy/__snapshots__/archetypes/`, qui sert de témoin en CI (`archetypes.test.js`). Un placement qui change un témoin doit être relu, puis `vitest -u`.
4. **Stabilité** (`perturb.mjs`), retirer une feuille ne devrait déplacer que son foyer. On compte les nœuds qui bougent de plus de 40 px.

La largeur totale ne départage qu'une égalité parfaite. Pas de score composite, pas de capture pendant le travail : l'app une fois, à la recette.

## Lancer

- `npm run bench` : tous les archétypes, `desc-3` et `asc-23` (arbres fictifs générés, `gen-fr.mjs`), et chaque `fixtures/*.json`. `npm run bench -- issue-67 desc-3` pour choisir.
- `ASCII=1` imprime le rendu texte des archétypes. `PERTURB=0` saute la stabilité (lente sur les gros arbres).
- `SRC=<dossier frontend/src> TAG=<nom>` mesure une autre version du code (un autre worktree) et nomme le rapport. `npm run diff -- <tag A> <tag B>` compare deux rapports, arbre par arbre.
- Sorties dans `out/` : `rapport-<tag>.json`, `<archétype>.txt`, `<arbre>.svg` pour les gros arbres.

## Voir une vue

`voir.mjs` dessine une vue lisible : noms, rangées, tracé de l'app, défauts numérotés. Il écrit aussi un texte qui nomme chaque défaut. Le trajet complet (export depuis l'app, rejeu sur une autre version du code) est dans `frontend/src/components/galaxy/PLACEMENT.md`.

- `node --import ./register.mjs voir.mjs <placement.json>` : un placement exporté par l'app (`Alt+Maj+P`, ou `window.parenthesePlacement()`). `--rejouer` le recalcule avec le code de `SRC`.
- `node --import ./register.mjs voir.mjs <arbre> --centre <prénom nom> --vue auto|lignee|tout|<n>` : une vue recalculée depuis un arbre du banc, sans sentiers.
- `node recevoir.mjs` écoute sur le port 5878 et écrit dans `out/` ce que la page lui envoie : `fetch('http://localhost:5878', { method: 'POST', body: JSON.stringify(window.parenthesePlacement()) })`. Utile pour exporter sans passer par le dossier des téléchargements.

## Arbres

- Archétypes : dans le dépôt, personnes fictives.
- Fictifs : `node gen-fr.mjs <asc|desc> <sortie.json> [graine]`, ou directement `asc-<graine>` et `desc-<graine>` dans le banc. `asc` imite ce qu'importe un généalogiste (12 générations, fratries d'ancêtres, mariages entre cousins réglables par `IMPLEX`), `desc` ce qu'une famille saisit à la main (un couple fondateur, sa descendance, une belle-famille sur trois).
- Réels : `TREE_PASSWORD='...' npm run fixture -- <slug> [nom]` récupère un arbre par le chemin visiteur dans `fixtures/<nom>-graph.json`. Le dossier `fixtures/` est ignoré par git : ce sont les données d'une famille, elles ne quittent pas votre machine.

## Performance, parcours compte

- `TREE_PASSWORD='...' node perf-probe.mjs <url d'un arbre>` : temps main thread par frame au repos, en drag et en zoom, appels canvas par frame, profil CPU. Brave ou Chrome headless piloté en CDP.
- `node --import ./register.mjs layout-time.mjs [arbre ...]` : temps du placement sans écran et une empreinte des positions, arêtes et couples. Avant toute optimisation du placement, relever les empreintes, puis vérifier qu'elles sortent identiques (`SRC=` pour mesurer l'autre version).
- `node load-probe.mjs <url> [nom] [répétitions]` : temps jusqu'à l'arbre utilisable, médiane des répétitions, fonctions les plus coûteuses au chargement. Sur un build (`vite build --minify false`, `vite preview`), pas en mode dev. `CPU=4` simule un téléphone moyen. Sur une machine occupée, les temps varient du simple au double : comparer deux versions en alternant les passes.
- `node e2e-account.mjs <front> <api>` : scénario complet sur un backend local (lien partagé, compte créé, rattachement, contributions). `CLEANUP=1` supprime l'arbre de test.
