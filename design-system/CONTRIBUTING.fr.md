# Contribuer au design system

[English version](CONTRIBUTING.md)

Le design system, ce sont les tokens de `tokens/`, les composants de `frontend/src/ui/` et les règles de `decisions/`. Tout le monde peut l'améliorer. Cette page dit comment un changement y entre et qui décide. Pour le projet en général, voir le [guide de contribution](../CONTRIBUTING.fr.md).

## Deux sortes de changement

**Mieux utiliser le système** ne demande pas de proposition. Remplacer une valeur en dur par son token, utiliser un composant là où un écran le refaisait à la main, corriger un contraste : ouvrez directement une pull request. [MIGRATION.fr.md](MIGRATION.fr.md) dit comment les valeurs existantes ont été remplacées ; le nouveau code suit les mêmes règles.

**Changer le système** commence par une issue, avec le modèle [Design system proposal](https://github.com/IliesAllali/parenthese/issues/new?template=design-system.md) : un nouveau token, un nouveau composant ou une variante, une valeur qui change, une nouvelle règle. Discutez-en là avant d'écrire du code, pour qu'une pull request soignée ne soit pas refusée pour une raison qu'on aurait pu dire plus tôt.

## Ce qu'il faut à une proposition

Une proposition entre dans le système si :

1. **elle sert au moins deux écrans.** Ce dont un seul écran a besoin reste local à cet écran.
2. **elle ne crée pas de valeur.** Elle utilise des tokens existants, ou elle explique dans la proposition pourquoi il en faut un nouveau. Un nouveau token a une `$description` qui dit quand l'utiliser.
3. **elle est accessible.** Contraste du texte de 4,5:1 ou plus, 3:1 pour le contour d'un contrôle, cible tactile de 44 px, focus visible.
4. **elle respecte la direction artistique.** Terracotta sur papier chaud, Newsreader pour les noms et les titres, DM Sans pour l'interface, pas de nouvelle ombre portée, pas d'animation sur un geste fréquent.
5. **elle a sa story et sa doc.** Un composant arrive avec une story par état (survol, focus, désactivé, erreur, chargement, selon le cas) et une ligne de JSDoc par prop. Ses textes passent par `t()`.

## Qui décide

- **Le contributeur** propose, d'abord dans une issue pour toute nouveauté.
- **La CI** juge ce qui se mesure :
  - le cliquet des valeurs en dur (`npm --prefix frontend run lint`) ;
  - `tokens.css` en phase avec les tokens ;
  - une capture et un contrôle axe sur chaque story.
- **Le mainteneur** décide du reste, la direction artistique avant tout, dans l'issue.

## Où les décisions sont écrites

Chaque choix durable a sa page dans [`decisions/`](decisions/), en anglais et en français : le contexte, la décision, ce qu'elle laisse de côté. Une décision écrite ne se rediscute pas ; la changer demande une nouvelle proposition qui nomme la page qu'elle remplace.

## Vérifier son changement

```bash
npm --prefix frontend run lint
npm --prefix frontend run build-storybook && npm --prefix frontend run test:stories
npm --prefix design-system run check
```

- **`audit.mjs --replacements`.** `node design-system/audit.mjs --replacements <fichier>` liste chaque valeur encore écrite à la main, avec le token qui la remplace.
  - « the same colour » : rien ne change à l'écran.
  - « closest token » : il faut vérifier à l'écran.
  - « no token of this hue yet » : la couleur demande une proposition, pas un remplacement.
- **Mettre à jour la référence.** Quand votre changement retire des valeurs en dur, lancez `npm --prefix design-system run baseline` et commitez `design-system/baseline.json`.
- **Nouvelles captures de référence.** Une story nouvelle ou modifiée fait échouer une fois la tâche `Storybook` de la CI, qui dépose l'artefact `storybook-captures`. Ses nouvelles images vont dans `frontend/tests/storybook/__screenshots__/linux/`.
