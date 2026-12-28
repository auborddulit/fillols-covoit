# Fillols'Covoit — note de passation

À déposer dans la base de connaissances du projet, avec `PRINCIPES.md` et `A-CORRIGER-ET-TRANCHER.md`. Cette note dit où en est le projet, comment on travaille, et ce qui vient ensuite. Le détail des choix est dans `PRINCIPES.md`.

## Le projet en bref

Application de covoiturage pour le village de Fillols (Pyrénées-Orientales). Elle remplace le groupe WhatsApp actuel sans perdre son esprit de « place du village » : une **discussion** où l'on peut joindre des trajets, et une liste d'**annonces** (Propose / Cherche) pour contacter l'auteur.

- **Version actuelle** : v16, dans le dépôt GitHub `auborddulit/fillols-covoit` (les tickets y listent ce qui reste à faire).
- **Application** : un seul fichier, `site/index.html` (HTML, CSS et JS, sans compilation), plus Supabase pour la base de données et la connexion.
- **Installation** : `supabase/01-installation.sql` pour une base neuve, `03` à `09` pour mettre à jour une base existante (voir `LISEZ-MOI.md`).
- **Pas encore testé contre le vrai projet Supabase** : à vérifier à la première mise en ligne, notamment l'acceptation de `EMAIL_DOMAIN`.

## Ce qui est en place (v16)

- **Connexion** par numéro de téléphone et code PIN à 6 chiffres. L'admin est un membre avec un rôle, et la sécurité repose sur les règles de la base (RLS). Les membres existants se sont réinscrits.
- **Discussion** :
  - bulles façon WhatsApp et bouton Répondre (une flèche à côté de chaque bulle) ;
  - « Joindre un trajet : Je propose · Je cherche » ;
  - repérage automatique d'un trajet dans un message, avec une suggestion pré-remplie ;
  - « Transformer en annonce » après coup.
- **Annonces** :
  - liste avec icônes Appeler et Écrire, mise en avant selon les critères de chacun, « Voir dans la discussion » ;
  - suppression avec « Annuler » : une corbeille de 10 minutes.
  - publier pour un proche, depuis « Nouvelle annonce » ou la discussion : c'est l'auteur qu'on contacte, rien n'est enregistré sur la personne aidée ;
  - sur ordinateur, « Appeler » et « Écrire » affichent le numéro ; pas d'« Écrire » pour un numéro fixe.
- **Apparence** (v16) : Comme le téléphone, Clair ou Sombre, dans le Profil et les Réglages du mode simplifié, propre à l'appareil.
- **Comment me contacter** (v16) : chacun choisit ses moyens (appel, SMS, WhatsApp, Signal) ; sans appel, l'annonce le dit (« Seulement par message écrit »). Telegram n'est plus proposé.
- **Mode d'emploi « Comment ça marche »** (v15) : cinq étapes illustrées et « Bon à savoir », dans l'app et sur une page A4 ; PDF dans `documents/comment-ca-marche.pdf`. **À compléter** : la constante `AIDE` (qui appeler en cas de besoin), puis réimprimer depuis l'app.
- **Vos données et suppression du compte** (v15) : une page « Vos données » en langage clair (RGPD), accessible dès l'inscription et depuis le Profil ; chacun peut supprimer son compte, avec son code PIN, ce qui efface aussi ses annonces, ses messages et ses réglages. **À compléter avant la mise en ligne** : la constante `RGPD` dans `site/index.html` (voir `LISEZ-MOI.md`).
- **Mode simplifié** (v14), à activer dans le Profil, pour un téléphone : un accueil à trois grands boutons, une publication en quatre questions puis un récapitulatif, une liste des trajets regroupée par jour, une phrase par annonce, avec « Appeler » et « Envoyer un SMS » écrits en toutes lettres.
- **Réseau de montagne** : brouillon gardé, file d'envoi hors réseau sans doublon, bandeau « Hors connexion ».
- **Apparence et accessibilité** :
  - palette Minéral, trois onglets (Discussion, Annonces, Profil), quatre tailles de texte ;
  - WCAG 2.2 niveau AA, et AAA pour tous les textes ;
  - clavier, lecteurs d'écran et réglages du téléphone pris en compte.
- **Tests**, à relancer après chaque modification (voir `A-CORRIGER-ET-TRANCHER.md`, section Tests) :
  - 121 tests de sécurité ;
  - 290 tests d'interface ;
  - contrastes (32 critères × 2 thèmes) ;
  - audit axe-core (0 problème) et 23 contrôles de clavier.

## En cours : les textes en langage clair

- **Document de relecture** : « Fillols'Covoit : les textes de l'app en langage clair », un document Claude partagé, qui reste la référence. Une copie en Markdown, à la date du 28 décembre 2026, est dans `documents/relecture-textes.md` ; elle ne se met pas à jour toute seule.
- **Contenu** : environ 125 textes « avant → après », avec une colonne Avis (À relire, OK, À revoir, À décider ensemble) et six choix de vocabulaire à trancher.
- **Relecture collective.** Le porteur du projet ne veut pas décider seul : les points ouverts passent par des sondages dans le groupe WhatsApp, et éventuellement une rencontre avec une version papier. La section « Relire à plusieurs » du document décrit la démarche.
- **Où en est la relecture** : une partie du premier tableau est validée. Un choix « enlever de fillols » a été ajouté à la colonne Avis par le porteur du projet ; son sens reste à confirmer (peut-être retirer « de Fillols » du sous-titre de l'accueil).
- **Suite** : intégrer dans l'app les textes validés une fois la relecture terminée.

## Réflexion sur le portage et le test (décembre 2026)

Deux documents Claude partagés, qui ne sont pas publics :

- **« Picholines et le covoiturage rural public : rapport et benchmark »** : Picholines (Cœur d'Hérault) et sept initiatives publiques comparées.
- **« Fillols'Covoit : pourquoi ça peut marcher, et à quelles conditions »** : les différences, les points faibles dits franchement, 14 propositions en quatre étapes (préparer, tester, consolider, ouvrir). Destiné à la communauté de communes Conflent Canigó et au porteur du projet.

## Prochaines étapes, dans l'ordre convenu

1. **Textes en langage clair** : finir la relecture collective, puis intégrer.
2. **Un chemin sans smartphone** :
   - ✅ « publier pour un proche » : fait en v13. C'est **l'aidant qui est contacté**, et rien n'est enregistré sur la personne aidée (choix de conformité au RGPD) ;
   - des **relais du village** désignés par l'admin ;
   - deux **documents à imprimer** : l'affiche du relais et la feuille des trajets de la semaine.
   - La conversation « Dossier » en a fait une démonstration à part, sur la v8 : un relais fixé dans le code et une feuille A4 des trajets. À reprendre sur la v13, mais **sans sa « procuration »**, qui enregistrait le nom et le numéro de la personne aidée.
   - **À approfondir plus tard** (noté le 10 décembre 2026, rien de décidé) :
     - **personnes concernées** : personnes âgées sans smartphone, personnes sans internet, personnes malvoyantes. Leur nombre et leurs besoins réels sont à demander aux habitants ;
     - **pistes jugées réalistes par le porteur** : un voisin qui publie pour la personne (« publier pour un proche »), et un **point d'arrêt au village**, sur le modèle de l'autostop organisé ;
     - **leçons du benchmark** : le transport solidaire et Éhop passent par un appel téléphonique, et il faut une personne identifiée pour répondre ; chez Éhop, trouver des conducteurs a été plus facile que faire venir les demandes.
3. ✅ **Mode simplifié** : fait en v14, sur la maquette validée et vérifiée selon le WCAG 2.2 (`maquettes/maquette-mode-simplifie.html`). « Je cherche » y demande une heure ; le choix « Quand ? » s'y ajoutera après les retours des habitants.
4. **Ensuite** : web app installable, puis notifications (push, pastille, email), dont l'architecture est proposée dans `A-CORRIGER-ET-TRANCHER.md`, section 4.
5. **Bugs connus** : tous ceux de `A-CORRIGER-ET-TRANCHER.md`, section 2, sont corrigés, dont le n° 13 (erreurs qui disparaissaient) et le n° 14 (barres vides toujours affichées dans la discussion), en v14 ; sauf le n° 7 (pastilles), reporté au chantier des notifications avec ses décisions déjà prises.
5 bis. **RGPD** : fait en v15, avec des passages à compléter par le porteur du projet (nom, contact, date, région de l'hébergement). Reste à décider avec les habitants la durée de conservation des messages. Une relecture par une personne compétente est souhaitable avant diffusion.
6. **Textes nouveaux de la v12** : ils sont dans le document de relecture, marqués « nouveau en v12 », avec une proposition et l'avis « À relire ». « Destination », titre choisi par le porteur du projet, y figure comme texte actuel. Les textes du mode simplifié (v14) ont leur propre tableau, « Mode simplifié », et l'écriture de l'heure (« 8 h 30 » ou « 08h30 ») est ajoutée aux points à trancher. La page « Vos données » et la suppression du compte (v15) ont aussi leur section : on peut en simplifier la forme, sans retirer d'information obligatoire. La durée de conservation des messages est ajoutée aux points à trancher.
7. **À établir avec les habitants** : la liste des lieux à ajouter (il suffit ensuite de les écrire dans `LIEUX_CONNUS`), et si possible une vingtaine de vraies phrases du groupe WhatsApp, sans noms ni numéros, pour vérifier le repérage de trajet.
8. **En essai auprès des habitants** : le choix « Quand ? » pour les annonces « Cherche » (moments de la journée et « arriver avant… »). Maquette et détails dans `A-CORRIGER-ET-TRANCHER.md`, section 3. Rien n'est intégré avant les retours. Autre question posée aux habitants : une annonce publiée avec « Nouvelle annonce » doit-elle aussi apparaître dans la discussion (voir `A-CORRIGER-ET-TRANCHER.md`, section 3) ?
9. ✅ **« Comment me contacter »** : fait en v16 (il remplace le réglage « Comment m'écrire » prévu).

## Comment on travaille

- **Questions avant de coder.** Le porteur du projet souhaite être interrogé avant toute réponse, de préférence avec des choix à toucher.
- **Maquette avant intégration** pour tout changement visible. Les maquettes sont des fichiers HTML interactifs.
- **Les décisions importantes se prennent à plusieurs**, avec les habitants : « rien sur nous sans nous ».
- **Chaque livraison** passe une vérification de syntaxe et les quatre séries de tests. Les modifications du code se font par remplacements stricts : une correspondance unique, et aucun fragment en double.
- **Honnêteté** : on dit ce qui n'a pas été vérifié, on corrige ses propres erreurs ouvertement, et on n'affirme pas un diagnostic sans l'avoir testé.
- **Style** :
  - pictogrammes SVG monochromes, jamais d'emojis ;
  - vert pour Propose, orangé pour Cherche ;
  - tournures neutres plutôt que point médian ;
  - l'app et les échanges sont en français.
