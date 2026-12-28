# Fillols'Covoit

Le covoiturage du village de Fillols (Pyrénées-Orientales) : une discussion façon WhatsApp, où l'on peut joindre un trajet, et la liste des annonces « Je propose » et « Je cherche ».

L'app est pensée pour tout le village, y compris les personnes âgées ou peu à l'aise avec le téléphone : affichage simplifié, taille du texte réglable, publication pour un proche, contact sans appel possible, mode d'emploi illustré à imprimer.

## Par où commencer

| Pour… | Lire |
|---|---|
| Installer ou mettre à jour l'app | [`LISEZ-MOI.md`](LISEZ-MOI.md) |
| Reprendre le projet | [`PASSATION.md`](PASSATION.md) |
| Comprendre les choix et les règles | [`PRINCIPES.md`](PRINCIPES.md) |
| Le détail technique, les bugs corrigés et les points ouverts | [`A-CORRIGER-ET-TRANCHER.md`](A-CORRIGER-ET-TRANCHER.md) |
| Ce qui reste à faire | les [tickets](../../issues) du dépôt |

## Contenu

- `site/index.html` : l'application, en un seul fichier (HTML, CSS et JavaScript, sans compilation).
- `supabase/` : la base de données (installation, puis mises à jour `03` à `09`).
- `tests/` : les quatre séries de tests (interface, accessibilité, contrastes, sécurité de la base).
- `maquettes/` : les maquettes HTML qui ont servi à valider chaque changement visible avant de l'intégrer.
- `documents/` : le mode d'emploi à imprimer (version de travail, à compléter) et une copie du document de relecture des textes.

## Comment on travaille

- **Maquette avant toute intégration**, tests avant chaque livraison.
- **Les décisions importantes se prennent avec les habitants** : « rien sur nous sans nous ».
- **Accessibilité** : WCAG 2.2 niveau AA visé, vérifié à chaque version (voir la section Tests de `A-CORRIGER-ET-TRANCHER.md`).

## Licence

Ce projet est sous licence [GNU AGPL-3.0](LICENSE).
