# Fillols'Covoit — note pour le développeur

Cette note est destinée à la personne qui reprendra le prototype. Elle décrit l'état réel du code, ce qui est à **corriger** (bugs avérés) et ce qui est à **trancher** (choix produit ou technique encore ouverts).

## 1. L'existant en bref

- **Front** : un seul fichier, `site/index.html`, de près de 3 000 lignes, en HTML, CSS et JS vanilla, sans étape de build. Il charge `@supabase/supabase-js@2.117.3` depuis jsDelivr.
- **Back** : Supabase, avec trois tables (`membres`, `annonces`, `messages`). La sécurité repose sur les règles RLS et sur des fonctions `security definer` (voir `supabase/01-installation.sql`, commenté).
- **Authentification** : Supabase Auth en email + mot de passe, déguisé en **téléphone + PIN à 6 chiffres**.
  - L'identifiant technique est `<chiffres du numéro>@EMAIL_DOMAIN`. Il n'est jamais affiché et aucun email n'est envoyé.
  - Un trigger sur `auth.users` crée la fiche `membres` et vérifie que le numéro correspond bien à l'identifiant.
- **Corbeille** : `annonces.supprimee_le`. Les RPC `mettre_annonce_a_la_corbeille` et `restaurer_annonce` sont limitées à l'auteur ou à l'admin, avec une fenêtre de 10 minutes. Une annonce dans la corbeille est invisible pour tous, et la purge l'efface ensuite.
- **Envoi résistant au réseau** :
  - les identifiants des messages et des annonces jointes sont créés sur le téléphone (`nouvelId()`) ;
  - un envoi sans réponse est mis dans une file locale (`localStorage`, par membre) et renvoyé au retour du réseau, ou lors du rafraîchissement régulier ;
  - un renvoi déjà reçu est refusé par la base (clé en double, code `23505`) et traité comme un succès, d'où l'absence de doublon ;
  - limite : la file est propre à l'appareil. L'app elle-même ne s'ouvre pas sans réseau tant qu'il n'y a pas de web app installable.
- **Réponses** : `messages.reponse_a` pointe vers le message cité, et passe à null si ce message est supprimé. Le client garde en mémoire les messages connus (`messagesParId`) et va chercher par leur id ceux qui sont cités sans avoir été chargés.
- **Taille du texte** : toutes les tailles sont en `rem`, avec un minimum de 12 px. Le réglage applique une classe sur `<html>` et est mémorisé dans le `localStorage`. C'est voulu : il s'agit d'une préférence d'affichage propre à l'appareil, pas d'une donnée.
- **Rôles** : `membres.status` vaut `pending` ou `approved`, et `membres.role` vaut `member` ou `admin`.
  - Les actions d'administration passent par des RPC qui revérifient le rôle à chaque appel : `admin_valider_membre`, `admin_supprimer_membre`, `admin_modifier_pseudo` et `admin_reinit_pin`.
  - « Transformer en annonce » passe par la RPC `lier_annonce_message`, qui n'autorise que l'auteur à rattacher sa propre annonce à son propre message, et une seule fois. Les messages restent non modifiables par ailleurs.
- **Aides à la saisie d'un trajet** : `detecterTrajet()` repère un trajet dans un message libre, par des règles simples exécutées dans le navigateur. Elle sert à la suggestion pendant l'écriture et au lien « Transformer en annonce ».
- **Règles d'une annonce vérifiées par le serveur** : le trigger `verifier_annonce` refuse un départ égal à l'arrivée, une annonce ponctuelle sans date, passée de plus de 5 minutes ou à plus de 15 jours. Il renvoie un code (`trajet_passe`…) que l'app traduit avec les mêmes textes que ses propres contrôles.
- **Apparence** (v16) : attribut `data-theme` (`light` ou `dark`) sur `<html>`, posé par un petit script en tête de page avant tout affichage, à partir de `fc_theme` dans le `localStorage` ; absent, l'app suit le téléphone. Les blocs `:root[data-theme=…]` recopient exactement les couleurs des deux thèmes et l'emportent sur `prefers-color-scheme`. Le sélecteur de taille du texte est limité à ses boutons `[data-t]`. Vérifié dans un vrai navigateur sur 12 écrans, dans les 6 combinaisons téléphone × choix.
- **Comment me contacter** (v16) : colonne `joignable` (tableau parmi appel, sms, whatsapp, signal) sur `membres`, recopiée dans `annonces` par le trigger `set_auteur_annonce`, comme le pseudo et le numéro, car un membre ne peut pas lire la fiche des autres. La RPC `modifier_contact(moyens)` vérifie (au moins un moyen, pas de moyen inconnu, appel obligatoire pour un fixe) et met aussi à jour les annonces déjà publiées ; une contrainte sur `membres` refait ces contrôles. Côté app : `joignable()`, `contactsCarte()`, `boutonsContactSimples()` ; avec un seul moyen écrit, « Écrire » l'ouvre directement sur téléphone.
- **Mode d'emploi** (v15) : textes et dessins dans `AIDE_CONTENU`, une seule source pour la fenêtre `#aide-overlay` (un écran par étape, `ouvrirAide()`) et la page A4 `#aide-impression`, affichée seulement à l'impression (`imprimerAide()`, style `@media print`). En affichage simplifié, l'étape de la discussion est sautée. Invitation unique par membre et par appareil (`fc_aide_vue_<id>` dans le `localStorage`). Les dessins sont décoratifs (ignorés des lecteurs d'écran), le titre de chaque étape portant l'information.
- **Vos données et suppression du compte** (v15) : page `#donnees-overlay` remplie depuis la constante `RGPD` ; `supprimerMonCompte()` vérifie le code PIN (nouvelle connexion), appelle la RPC `supprimer_mon_compte` puis efface du téléphone le brouillon et la file d'envoi. La RPC refuse le dernier administrateur (`dernier_admin`). Depuis la mise à jour `08`, `messages.user_id` est en `on delete cascade` : supprimer un compte, par soi-même ou par l'admin, efface ses messages (avant : ils restaient, avec le pseudo et le numéro). La `08` efface aussi les messages déjà orphelins.
- **Mode simplifié** (v14) : un bloc `#vue-simple` remplace l'en-tête et les onglets quand le réglage `fc_mode_simple` est présent dans le `localStorage` (propre à l'appareil, comme la taille du texte). Navigation `sAller()`, publication `sPublier()` via la même `preparerAnnonce()`, liste `sListe()`, corbeille et « Annuler » comme ailleurs. La discussion n'est pas interrogée pendant ce mode.
- **Contact depuis un ordinateur** (v13) : `appeler()` et `openMsgMenu()` affichent le numéro dans la fenêtre du menu « Écrire » quand `surOrdinateur()` est vrai (`hover: hover` et `pointer: fine`). `estFixe()` retire « Écrire » des numéros fixes français.
- **Publier pour un proche** (v13) : `annonces.pour_proche` (oui ou non), et rien d'autre. On contacte l'auteur ; aucune donnée n'est enregistrée sur la personne aidée, par choix de conformité au RGPD (décision du 7 novembre 2026).
- **Auteur imposé par le serveur** : des triggers `before insert` remplacent `user_id`, `pseudo` et `tel` par les valeurs du compte connecté, quoi qu'envoie le client.
- **Rafraîchissement** :
  - Pas de temps réel pour l'instant : la discussion interroge le serveur toutes les 15 s, les annonces toutes les 90 s.
  - La purge des annonces passées se fait côté serveur, en heure de Paris (RPC `purger_annonces_passees`), à chaque affichage de la liste.
- **Principe produit** : la discussion n'est qu'une surcouche de saisie. Un trajet joint à un message **est** une annonce, enregistrée dans la même table que celles publiées via « + Publier ».

## 2. À corriger

Tous ces bugs ont été vérifiés dans le code livré. Ils sont classés par priorité.

| # | Problème | Où | Piste |
|---|---|---|---|
| 1 | ✅ **Corrigé (v12)** : le grisé des annonces passées n'est plus décalé (le retard valait 2 h l'hiver et 4 h l'été). Toute l'app compte en heure de Paris, quel que soit le réglage du téléphone, avec le même résultat que le serveur, vérifié jusqu'aux jours de changement d'heure. Une annonce sans heure compte jusqu'à 23 h 59, comme côté serveur. Corrigé au passage : on ne pouvait pas publier pour aujourd'hui sans heure. | `msParis()`, `annonceDateMs()` | — |
| 2 | ✅ **Corrigé (v12)** : une seule vérification, `preparerAnnonce()`, sert à « + Publier », au trajet ajouté à un message et à « Transformer en annonce » : date passée, 15 jours, lieu rempli, départ différent de l'arrivée. La base refait les mêmes contrôles (trigger `verifier_annonce`, mise à jour `06`). Les deux formulaires proposent les heures de 5 h à 22 h, au quart d'heure. « Autre… » ouvre un champ libre dans la discussion, et un lieu libre vide n'est plus publié sous le nom « ? ». Les trajets réguliers restent réservés à « + Publier », par choix. Si un trajet devient passé pendant l'attente du réseau, le message part sans lui, avec une mention. | `preparerAnnonce()`, `verifier_annonce()`, `transmettre()` | — |
| 3 | ✅ **Corrigé (v12)** : « aujourd'hui » et « demain » sont calculés en heure de Paris partout (formulaires, cartes, repérage de trajet, « Transformer en annonce »). Testé avec un téléphone réglé sur Paris, New York et Tokyo. | `jourParis()`, `maintenantParis()` | — |
| 4 | ✅ **Corrigé (v12)** : la discussion charge les 100 messages les plus récents, remis dans l'ordre chronologique. Les plus anciens restent accessibles quand ils sont cités : toucher la citation les fait apparaître. Pas de bouton « messages plus anciens », par choix (décision du 7 novembre 2026). | `loadChatMessages()` | — |
| 5 | ✅ **Corrigé (v12)** : un message qui ne contenait qu'un trajet disparu (supprimé, passé ou dans la corbeille) affiche une bulle neutre « Ce trajet n'est plus en ligne. », sans flèche Répondre. Une réponse à ce message cite la même phrase. | `buildChatBubble()`, `resumeMessage()` | — |
| 6 | ✅ **Corrigé (v12)** : les critères sont **enregistrés sur le serveur**, dans la table `preferences_notif` (mise à jour `06`), visible de chaque membre seul, pas même de l'admin. Les réglages déjà faits sur un téléphone sont repris une fois, puis effacés de l'appareil. Correspondance revue : un lieu coché désigne la **destination** du trajet (décision du 7 novembre 2026), « Autre lieu » vaut pour tout lieu hors de la liste, aucun lieu coché ne donne rien, et ses propres annonces comme les annonces déjà parties ne sont jamais mises en avant. La mise en avant reste liée à l'interrupteur « Nouvelles annonces ». L'anneau et la mention prennent la couleur de l'annonce, et les critères inactifs sont masqués au lieu d'être pâlis. | `chargerPrefsNotif()`, `annonceMatchesPrefs()` | — |
| 7 | 🕓 **Badges, reporté au chantier des notifications** (décision du 7 novembre 2026). Problèmes relevés :<br>• celui de « Discussion » n'est jamais allumé, et la discussion n'est plus interrogée quand on est sur un autre onglet ;<br>• celui d'« Annonces » ne regarde que la dernière annonce publiée : plusieurs annonces arrivées entre deux passages comptent pour une, les siennes comptent aussi, le compte se perd à la fermeture de l'app, et il met jusqu'à 90 s à apparaître ;<br>• les critères et la case « Badge » sont ignorés. | `pollNewAnnonces()`, `startChatPolling()` | Décisions prises : voir la section 4, « Gérer le badge dans l'app ». |
| 8 | ✅ **Corrigé (v9)** : toucher un trajet dans la discussion attend désormais le chargement réel de la liste avant de défiler, retire un filtre qui cacherait l'annonce et prévient si elle a disparu. Les requêtes de la liste partent en parallèle. Testé avec un réseau lent simulé. | `goToAnnonce()`, `renderCards()` | — |
| 9 | ✅ **Corrigé (v10)** : les règles `!important` qui écrasaient le liseré des cartes de trajet sont supprimées. Les cartes utilisent désormais une bande de couleur. | — | — |
| 10 | ✅ **Corrigé (v10)** : plus aucun emoji. Le menu « Écrire » utilise des icônes SVG, et les messages ont été réécrits sans emoji. | — | — |
| 11 | ✅ **Corrigé (v12)** : code mort retiré (33 lignes) : `switchChatTab`, `curChatTab`, la fonction `delAnnonce()` (jamais appelée, elle effaçait sans passer par la corbeille), et les styles `.resume-*`, `.rc-*`, `.btn-contact`, `.card-btns`, `.btn-action`, `.btn-del-full`, `.btn-logout` et `.tab.tadmin`. La colonne `annonces.source_chat` est **gardée pour les statistiques** : elle dit si une annonce a été publiée depuis la discussion. | — | — |
| 12 | ✅ **Corrigé (v12), sauf un point gardé par choix** :<br>• les lieux sont dans **une seule liste**, `LIEUX_CONNUS`, qui remplit les deux formulaires, le repérage et les critères ; ajouter un lieu, c'est l'ajouter là ;<br>• « matin », « après-midi » et « soir » pré-remplissent 8 h, 14 h et 18 h, en pointillés à vérifier ;<br>• une heure que les formulaires ne proposent pas (avant 5 h, après 22 h 45) reste vide, en pointillés ;<br>• **faux positifs gardés** (décision du 7 novembre 2026) : un lieu et un moment suffisent toujours à proposer la suggestion, qui se ferme d'une croix. | `detecterTrajet()`, `LIEUX_CONNUS` | Établir avec les habitants la liste des lieux à ajouter. Relever de vraies phrases du groupe, sans noms ni numéros, pour en faire des tests. |
| 13 | ✅ **Corrigé (v14)** : dans « Nouvelle annonce », la discussion, « Transformer en annonce », le Profil et les alertes, une erreur de saisie reste affichée juste au-dessus du bouton touché, dans un encadré blanc à bord rouge, annoncée comme une alerte, jusqu'à ce qu'on corrige. Un seul message à la fois ; les confirmations restent dans le bandeau. | `erreurForm()`, `effacerErreur()` | — |
| 14 | ✅ **Corrigé (v14), trouvé lors d'un audit en vrai navigateur** : depuis la v11 au moins, la barre de réponse et la barre de suggestion restaient affichées en permanence dans la discussion, vides, avec un bouton « Joindre » gris, et étaient lues par les lecteurs d'écran. Leur style l'emportait sur l'attribut `hidden`. Une règle générale `[hidden] { display: none !important; }` garantit désormais qu'un élément caché l'est vraiment. Les tests automatiques ne pouvaient pas le voir : ils ne calculent pas l'affichage. | CSS | — |

## 3. À trancher

Ces points ne sont pas des bugs. Ce sont des choix qui n'ont pas encore été faits. Chacun a son ticket dans le dépôt GitHub `auborddulit/fillols-covoit`.

- ✅ **Suppression de son propre compte et mention RGPD : faites en v15** (décision du 7 novembre 2026). Page « Vos données » en deux niveaux (une phrase à l'inscription, le détail sur une page), passages à compléter dans la constante `RGPD`. Suppression par soi-même avec le code PIN ; elle efface le compte, ses annonces, ses messages et ses réglages. Reste ouvert : **la durée de conservation des messages**, à décider avec les habitants (aujourd'hui : tant que le compte existe).
- **Quand partir, pour une annonce « Cherche ».** Maquette en essai auprès des habitants (7 novembre 2026) : `maquettes/maquette-quand-partir-cherche.html`. Un choix « Quand ? » remplace l'heure précise : Peu importe (présélectionné), Le matin (5 h–12 h), L'après-midi (12 h–18 h), Le soir (18 h–22 h), À une heure précise, Arriver avant…, dans les deux formulaires. Sur les cartes : « le matin », « arriver avant 10h00 », « toute la journée ». À intégrer après les retours ; il faudra alors une colonne en base et revoir le grisé et la purge.
- **Une annonce publiée avec « Nouvelle annonce » doit-elle aussi apparaître dans la discussion ?** Question posée aux habitants (8 novembre 2026). Aujourd'hui, seuls les trajets ajoutés dans la discussion y apparaissent. Options : toujours ; au choix, avec une case « Annoncer aussi dans la discussion » cochée par défaut (recommandé) ; ou non. Si oui : un message ne contenant que la carte de trajet (l'app sait déjà l'afficher), publié une seule fois, y compris pour un trajet régulier. À rapprocher de la décision qui avait écarté un « résumé des trajets » dans la discussion.
- ✅ **« Comment me contacter » : fait en v16** (décision du 8 novembre 2026). Il élargit le réglage « Comment m'écrire » prévu : on peut aussi refuser les appels, par exemple pour une personne sourde ou qui entend mal. Telegram est retiré.
- **Modération de la discussion.** Les règles de la base autorisent l'auteur et l'admin à supprimer un message, mais l'interface ne le propose pas.
- **Changement de pseudo.** Les anciennes annonces et les anciens messages gardent l'ancien pseudo, qui est copié au moment de la publication. Faut-il le garder ainsi ou le relire depuis `membres` ?
- **Annonces récurrentes.** Elles n'expirent jamais. Faut-il une date de fin ?
- **Sécurité du PIN.** Un code à 6 chiffres n'est protégé que par la limitation des tentatives de Supabase, et l'inscription n'a pas de vérification SMS : c'est la validation par l'admin qui fait office de garde-fou. C'est acceptable pour un village. Un passage au code par SMS (payant, environ 0,07 € l'envoi) reste possible.
- **`EMAIL_DOMAIN`.** Il n'a pas été vérifié que Supabase accepte `fillols-covoit.fr`. Le plus sûr est d'utiliser un domaine appartenant au projet.
- **Hébergement de Supabase.** Le projet gratuit est mis en pause après une période d'inactivité. Il faudra décider d'un plan payant si l'app devient indispensable au village.
- **Hébergement hors GAFAM** (piste notée le 2 décembre 2026, rien de décidé). L'app quitte WhatsApp (Meta), mais une base Supabase hébergée tourne sur les serveurs d'Amazon (AWS), dans la région choisie à la création du projet. On ne peut donc pas encore écrire « on sort des GAFAM » : le message de recrutement des testeurs dit seulement « on ne dépend plus de WhatsApp ».
  - **Piste : Clever Cloud**, entreprise française (siège à Nantes), soumise au droit européen, qui propose un PostgreSQL géré hébergé en France.
  - **Travail à prévoir** : Clever Cloud ne propose pas Supabase clé en main. Il faudrait héberger soi-même la suite Supabase (connexion, API) dans des conteneurs, ou réécrire cette partie de l'app. Les règles RLS se reprennent telles quelles ; toutes les séries de tests seront à repasser.
  - **Coût** : non chiffré. La formule gratuite de base de données est très petite, et faire tourner des conteneurs sera probablement payant, ce qui va contre la priorité « n'engager aucun frais ».
  - **Zone** : Clever Cloud s'appuie aussi sur des partenaires, dont Oracle Cloud (américain). Choisir explicitement une zone hébergée en France.
  - **À comparer** avec un autre hébergeur français, par exemple OVHcloud, et à décider en même temps que la question de qui porte l'app (le porteur du projet, une association ou la communauté de communes).
- **Organisation du code.** Le fichier unique est pratique pour un prototype, mais montre ses limites. Les notifications et la web app imposeront de toute façon des fichiers séparés (service worker, manifeste, fonctions serveur). C'est le bon moment pour passer à un vrai projet, avec des modules ES ou un outil comme Vite.

## 4. Notifications

**Ce que le client attend**

Ce sont des réglages globaux par membre, déjà maquettés et présents dans le Profil :
- un interrupteur « Nouveaux messages », en notification push ;
- un interrupteur « Nouvelles annonces », filtré par type (propose / cherche) et par destinations, avec trois canaux au choix : **push**, **badge** et **email**.

Dans l'onglet Annonces, celles qui correspondent aux critères sont entourées d'un anneau aux couleurs de l'annonce (vert pour Propose, orangé pour Cherche), avec la mention « correspond à mes critères ». Les autres ne sont pas grisées.

**Architecture proposée**

1. **Stocker les préférences dans Supabase** : ✅ fait en v12, table `preferences_notif` (une ligne par membre, protégée par RLS). Il faut aussi une table `abonnements_push` (`user_id`, `endpoint`, `p256dh`, `auth`), car un membre peut avoir plusieurs appareils.
2. **Déclencher l'envoi côté serveur** : un webhook de base de données sur l'insertion dans `annonces` et `messages` appelle une Edge Function `notifier`. Celle-ci calcule les destinataires (sans jamais notifier l'auteur) et envoie :
   - le **push** via le protocole Web Push, avec des clés VAPID rangées dans les secrets Supabase ;
   - l'**email** via un service d'envoi comme Resend. Le service d'emails fourni par défaut par Supabase est trop limité pour cet usage.
3. **Gérer le badge dans l'app**, sans service externe : il suffit d'enregistrer la date de dernière visite de chaque membre et de compter ce qui est arrivé depuis. Décisions prises le 7 novembre 2026 :
   - la **date de dernière visite est enregistrée sur le serveur**, une par onglet (Discussion, Annonces), pour être la même sur tous les appareils du membre, par exemple dans `preferences_notif` ;
   - la **pastille Discussion est toujours active** : elle compte les nouveaux messages des autres, comme WhatsApp, quel que soit l'interrupteur « Nouveaux messages » (qui ne commande que le push) ;
   - la **pastille Annonces compte seulement les nouvelles annonces des autres qui correspondent aux critères**, et seulement si la case « Badge » est cochée. Conséquence acceptée : elle reste éteinte tant que « Nouvelles annonces » n'est pas activé, ce qui est le réglage par défaut. Elle dépend donc de la correction du bug n° 6 (critères stockés sur le serveur et cohérents).

**Prérequis et limites**
- Le push web impose que l'app soit une **web app installable** (section 5).
- Sur iPhone, le push web ne fonctionne qu'à partir d'iOS 16.4, et **seulement si l'app a été ajoutée à l'écran d'accueil**.

**Questions à trancher avec le client**
- Le push à chaque message risque d'être trop bavard sur un groupe actif. Faut-il des heures de silence, ou regrouper les messages ?
- ✅ Tranché le 7 novembre 2026 : un lieu coché désigne la **destination** du trajet, jamais le départ.
- Quel rythme pour les emails : immédiat ou un récapitulatif quotidien ?

## 5. Web app, puis applications sur les stores

**Étape 1 : la web app installable (PWA).**
- **Ce qu'il faut ajouter** : un manifeste, un service worker, des icônes et un hébergement en HTTPS.
- **Ce qu'on y gagne** : l'icône sur l'écran d'accueil, l'ouverture en plein écran, et surtout le **push** (prérequis de la section 4).
- **Coût** : faible et gratuit. C'est la prochaine étape logique.

**Étape 2, si l'adoption le justifie : les stores.**

| Option | Principe | Coût | Points d'attention |
|---|---|---|---|
| **Google Play via TWA** (outils Bubblewrap ou PWABuilder) | Emballe la PWA telle quelle | 25 $, payés une fois | Simple. Exige une politique de confidentialité et le formulaire « sécurité des données ». |
| **Capacitor**, pour iOS et Android | Emballe le code web dans une app native et permet le push natif (FCM / APNs) | 99 $ par an pour Apple, plus 25 $ pour Google | Apple refuse les applications qui ne sont qu'un site web emballé (règle 4.2, « fonctionnalité minimale ») et exige la suppression du compte depuis l'app (règle 5.1.1). Le passage en revue est plus exigeant. |
| **App native** (Flutter, React Native…) | Réécriture | Élevé | Disproportionné pour un usage de village. |

**Recommandation** : faire la PWA et le push d'abord, mesurer l'usage, puis envisager Google Play via TWA, qui est peu coûteux. Ne viser l'App Store que si des habitants sur iPhone ne parviennent vraiment pas à utiliser la PWA.

## 6. Tests

Toute modification de la base ou des écrans de connexion devrait repasser ces tests.

- **`tests/test-securite.sh`** : 121 tests des règles RLS et des fonctions, sur une base PostgreSQL 16 locale configurée comme Supabase (`tests/mock-supabase.sql`). Lancement : `sudo bash tests/test-securite.sh`. Le test de la purge est juste à toute heure depuis la v14 (avant, il échouait entre minuit et 2 h).
- **`tests/test-contrastes.py`** : lit les couleurs directement dans `site/index.html` et vérifie 32 combinaisons texte/fond et composant/fond, dans les deux thèmes (WCAG 2.2). Aujourd'hui, tous les textes sont au niveau AAA et tous les composants au niveau AA. Lancement : `python3 tests/test-contrastes.py`.
- **`tests/test-accessibilite.js`** : audit **axe-core** (règles WCAG 2.0 à 2.2, niveaux A et AA) sur 39 écrans, avec 0 problème aujourd'hui, complété par 23 contrôles de clavier et d'états que axe-core ne couvre pas. Lancement : `npm i jsdom@24.1.3 axe-core@4.14.0`, puis `node tests/test-accessibilite.js`.
- **`tests/test-interface.js`** : 290 tests des parcours de l'app (apparence, comment me contacter, mode d'emploi, vos données et suppression du compte, erreurs qui restent affichées, mode simplifié, contact depuis un ordinateur et numéros fixes, publier pour un proche, heure de Paris et changement d'heure, 100 messages les plus récents, critères des alertes, repérage de trajet, trajet qui n'est plus en ligne, mêmes règles pour toute annonce, corbeille et « Annuler », brouillon, coupure et reprise du réseau, inscription, attente, connexion, joindre un trajet, transformer un message, lisibilité et tailles de texte, trois onglets, annonces, bouton Répondre, saut vers une annonce sur réseau lent, admin, tentative d'injection, déconnexion) dans un navigateur simulé, avec un faux serveur Supabase. Lancement : `npm i jsdom@24.1.3`, puis `node tests/test-interface.js`. Pour vérifier l'heure de Paris depuis un autre fuseau : `TZ=America/New_York node tests/test-interface.js`.

**Ce qui n'a pas été testé** :
- le fonctionnement contre le **vrai** projet Supabase, notamment l'acceptation de `EMAIL_DOMAIN` ;
- l'affichage sur de vrais téléphones. Depuis la v14, le mode simplifié et les messages d'erreur ont été vérifiés dans un vrai navigateur (Chromium), en clair et en sombre, à 390 et 320 px, ce qui a révélé le défaut n° 14 ;
- **l'usage réel avec un lecteur d'écran**, VoiceOver sur iPhone et TalkBack sur Android. Les tests automatiques ne remplacent pas ce test manuel : il faudrait le faire, idéalement avec une personne qui utilise un lecteur d'écran au quotidien ;
- l'agrandissement à 200 %. Il est prévu par la mise en page, mais n'a pas été vérifié visuellement. L'affichage sur un écran de 320 px de large a été vérifié dans un vrai navigateur depuis la v14, pas sur un vrai téléphone.
