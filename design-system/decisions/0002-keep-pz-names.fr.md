# 0002. Les noms `--pz-*` restent

[English version](0002-keep-pz-names.md) · Adoptée, décembre 2026

## Contexte

Les 30 variables `--pz-*` servaient plus de 1 200 fois dans le front à l'arrivée des tokens. Les renommer d'après les nouveaux chemins sémantiques (`--pz-ink` en `--pz-color-text-default`) toucherait des dizaines de fichiers sans gain visible, et casserait toutes les branches ouvertes.

## Décision

Chaque variable existante garde exactement son nom et sa valeur. Les tokens sémantiques sont nommés d'après leur rôle dans le JSON (`color.text.default`), et le nom CSS historique leur est attaché par `"$extensions": { "io.parenthese": { "var": "--pz-ink" } }`.

Un token ajouté désormais n'a pas cette extension : son nom CSS est son chemin, `color.border.strong` donne `--pz-color-border-strong`.

Le nom dans le thème Tailwind est l'espace de noms suivi du nom de la variable sans ses tirets (`--color-pz-ink`, classe `text-pz-ink`) ; rayons, ombres et courbes perdent le préfixe qu'ils répètent (`--pz-r-s` donne `rounded-pz-s`, `--pz-shadow-lg` donne `shadow-pz-lg`). Le `pz` tient le thème à l'écart des noms de Tailwind : aucune classe existante ne change.

## Conséquences

- Rien ne casse : le CSS compilé est le même, à la place du bloc `:root` et aux nouvelles variables de composant près.
- Deux façons de nommer cohabitent. Le JSON est l'endroit où lire le rôle d'un token ; la `$description` de chacun dit quand s'en servir.
