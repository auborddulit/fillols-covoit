# Fillols'Covoit — principes retenus

Ce document rassemble les choix faits pendant le développement du prototype : ce qui a été décidé, et pourquoi. Il sert de référence pour toute évolution. Un choix qui s'en écarte doit être discuté, pas improvisé.

Légende : ✅ en place dans le prototype · 🕓 décidé, pas encore réalisé · ⚠ en place mais imparfait (voir `A-CORRIGER-ET-TRANCHER.md`)

## 1. L'esprit de l'application

- ✅ **Garder l'esprit « place du village » du groupe WhatsApp.** La discussion reste au cœur de l'app. On y parle librement, et le covoiturage s'y greffe sans la remplacer.
- ✅ **La discussion est une autre façon de publier, pas un système à part.**
  - Joindre un trajet à un message, c'est **publier une annonce**, exactement comme avec « + Publier ».
  - La discussion n'a aucune donnée propre en dehors des messages : tout est enregistré dans la même base.
- ✅ **Encourager l'annonce, sans jamais l'imposer.** Quand quelqu'un propose ou cherche un trajet dans la discussion, l'app l'aide à en faire une vraie annonce, mais on peut toujours écrire librement.
  - **Pendant l'écriture**, si le message évoque un lieu et un départ (« je descends », « quelqu'un monte ? », « demain 8h »), une barre propose « Ça ressemble à un trajet ». Le bouton « Joindre » ouvre le formulaire **déjà rempli**. Ce qui a été **deviné**, et non lu dans le message, est encadré en **pointillés** pour être vérifié. Une croix ignore la suggestion.
  - **Après coup**, sous son propre message qui ressemblait à un trajet et partait sans carte, l'auteur seul voit « Transformer en annonce ». Le lien n'apparaît que si le trajet n'est pas encore passé.
  - **Le repérage repose sur des règles simples, sans IA** : rien ne quitte le téléphone. Il ne connaît que les lieux de la liste et se trompe parfois, d'où la croix.
  - **Règle de déclenchement** : la suggestion apparaît dès qu'il y a un lieu, et en plus une intention (« je descends », « quelqu'un monte ? ») ou un moment (« demain », « mardi », « 8h »). Elle se trompe parfois, par exemple sur « Le marché de Prades c'est mardi », mais elle est **gardée telle quelle par choix** : la croix suffit à l'écarter.
  - **Moments de la journée** : « matin » donne 8 h, « après-midi » 14 h, « soir » 18 h, en pointillés à vérifier. « Midi » donne 12 h. Une heure que les formulaires ne proposent pas reste vide, en pointillés.
  - Écartés : obliger à joindre un trajet, bloquer un message, et l'analyse par IA, jugée coûteuse et contraire à la discrétion attendue.
- ✅ **Pas de doublon.** Un résumé des trajets dans la discussion a été écarté, car il faisait double emploi avec l'onglet Annonces. La discussion n'a donc pas de sous-onglets.
- ✅ **Simplicité avant exhaustivité.** Le public est un village, dont une partie n'est pas à l'aise avec la technique. À chaque fois qu'une option alourdissait l'écran, on l'a retirée.

## 2. Organisation de l'app

- ✅ **Trois onglets, dans cet ordre** : Discussion · Annonces · Profil. La Discussion est en premier et c'est l'écran d'ouverture.
  - **Nouvelle annonce** : un bouton en tête de l'onglet Annonces ouvre le formulaire complet, celui qui permet les trajets réguliers.
  - **Se déconnecter** : en bas du Profil.
  - Écartés : un onglet « + Publier » séparé, qui chargeait la barre d'onglets, et le symbole ↩ de déconnexion dans l'en-tête, qu'on ne comprenait pas.
- ✅ **Deux types d'annonces** : **Propose** (je conduis, j'ai de la place) et **Cherche** (je cherche une place).
- ✅ **Lieux prédéfinis** : Fillols, Prades, Perpignan, plus « Autre » pour un lieu saisi librement, dans les deux formulaires. Ils sont dans **une seule liste** pour toute l'app (formulaires, repérage, critères). 🕓 La liste des lieux à ajouter est à établir avec les habitants.
- ✅ **Le contact se fait hors de l'app.** Chaque annonce propose deux icônes rondes, **Appeler** et **Écrire**. Écrire ouvre le choix entre SMS, WhatsApp et Signal. L'app ne gère pas de messagerie privée.
  - ✅ **Chacun choisit comment on le joint** (v16) : appel, SMS, WhatsApp, Signal, dans le Profil. On peut refuser les appels (personne sourde, ou qui entend mal au téléphone) ; l'annonce l'indique alors en toutes lettres, « Seulement par message écrit ». Au moins un moyen reste toujours possible ; un fixe garde l'appel. Telegram n'est plus proposé.
  - **Sur ordinateur**, « Appeler » et « Écrire » affichent le numéro en grand, à composer sur son téléphone : on peut publier et répondre depuis un ordinateur avec un simple portable ou un fixe. Un lien permet quand même d'appeler depuis l'ordinateur. L'ordinateur se reconnaît à sa souris ; téléphones et tablettes appellent directement.
  - **Pas d'« Écrire » pour un numéro fixe** (01 à 05, 09), qui ne reçoit pas les SMS. Les portables (06, 07) le gardent, même sans smartphone.

## 3. Les annonces

- ✅ **Mêmes règles pour toute annonce**, quelle que soit la façon de publier : horizon de 15 jours, pas de date passée, un lieu toujours rempli, un départ différent de l'arrivée. Les heures vont de 5 h à 22 h, au quart d'heure. La base refait ces contrôles.
- ✅ **Les trajets réguliers se publient seulement avec « Nouvelle annonce »**, pour garder le formulaire de la discussion simple.
- ✅ **Trajets récurrents** (jours de la semaine choisis) : ils n'expirent pas et s'affichent en tête de liste.
- ✅ **Cycle de vie d'une annonce ponctuelle** : elle reste affichée, puis passe en **grisé** une fois son heure de départ dépassée. Elle est **supprimée automatiquement 1 heure après**. Une annonce **sans heure** compte jusqu'à 23 h 59 : elle reste normale toute la journée, puis disparaît vers 1 h du matin.
- ✅ **L'heure de référence est celle de Paris**, quel que soit le téléphone.
- ✅ **Seul l'auteur supprime son annonce.** L'admin peut supprimer n'importe laquelle.
- ✅ **Liste des annonces : la présentation de départ, allégée.** Elle garde les mêmes cartes et le même ordre, avec trois changements :
  - **Mon annonce** : la carte porte cette mention, et **Supprimer** y est discret et demande une confirmation, à la place d'un gros bouton rouge ;
  - **« Voir dans la discussion »** ramène au message où l'annonce a été publiée, à la place de l'ancien badge « via chat » ;
  - les icônes Appeler et Écrire.
  
  Écarté : une présentation en « tableau des départs », regroupée par jour avec l'heure en gros.
- ✅ **De la discussion à l'annonce** : toucher la carte de trajet dans une bulle ouvre l'annonce correspondante dans l'onglet Annonces.
- ✅ **Mise en avant selon mes critères** : les annonces qui correspondent aux critères d'alerte du membre sont entourées d'un **anneau aux couleurs de l'annonce** (vert pour Propose, orangé pour Cherche), avec la mention « correspond à mes critères ». Les autres **ne sont pas grisées**. Seulement si « Nouvelles annonces » est activé ; jamais ses propres annonces, ni une annonce déjà partie.

## 4. Accès et sécurité

- ✅ **Groupe fermé.** Chacun s'inscrit, puis un administrateur valide. La validation par l'admin est le vrai garde-fou : on ne valide que des personnes qu'on connaît.
- ✅ **Vos données, en clair** (v15) : une phrase à l'inscription, et une page « Vos données » toujours accessible, en questions simples (qui, pourquoi, quoi, qui voit, combien de temps, vos droits), avec le recours à la CNIL. Pas de publicité, rien n'est vendu.
- ✅ **Chacun peut supprimer son compte** (v15), depuis le Profil, en retapant son code PIN : le compte, les annonces, les messages et les réglages sont effacés tout de suite. Le dernier administrateur ne le peut pas, pour que le groupe ne reste jamais sans personne pour valider les inscriptions.
- ✅ **Connexion par numéro de téléphone et code PIN à 6 chiffres.** C'est gratuit et proche des habitudes de chacun, et la session reste ouverte longtemps. Le code par SMS a été écarté à cause de son coût, et l'email parce que tout le monde n'en utilise pas.
- ✅ **Code PIN oublié** : l'admin le réinitialise, et chacun peut changer le sien dans son profil.
- ✅ **L'admin est un membre avec un rôle**, pas un code secret à part. Il accède à l'administration depuis son profil.
- ✅ **La sécurité est assurée par le serveur, jamais par le navigateur.** Les règles d'accès sont dans la base, et l'auteur d'une annonce ou d'un message est imposé par le serveur.
- ✅ **Le numéro de téléphone est visible des membres validés**, puisque c'est par lui qu'on se contacte. Les visiteurs non connectés ne voient rien.
- ✅ **Migration** : passage au code PIN en repartant de zéro. Tout le monde s'est réinscrit.

## 5. Notifications (🕓 réglages présents dans le Profil, envoi pas encore réalisé)

- **Un seul réglage général par membre.** On ne crée pas plusieurs « alertes » : il n'y a qu'une configuration, toujours active. Pour ne plus être notifié, on décoche ; il n'y a pas de mode pause.
- **En haut du réglage, deux interrupteurs** :
  - **Nouveaux messages** : notification push à chaque message.
  - **Nouvelles annonces** : active les critères qui suivent.
- **Critères des annonces** :
  - **Type** : Propose et Cherche, deux boutons indépendants, actifs tous les deux par défaut. Il n'y a pas de bouton « les deux ».
  - **Destination** : on coche les lieux où vont les trajets qui intéressent. Un lieu coché désigne toujours l'arrivée, jamais le départ : cocher Fillols, c'est suivre les trajets qui montent au village. « Autre lieu » vaut pour tout lieu hors de la liste. Aucun lieu coché, aucune annonce.
  - Quand « Nouvelles annonces » est éteint, les critères sont **masqués**, jamais pâlis.
  - ✅ Les critères sont **enregistrés sur le serveur**, visibles du seul membre : ils le suivent sur tous ses appareils.
  - **Canaux** : trois petites cases, Push · Badge · Email. Une adresse email n'est demandée que si la case Email est cochée.
- **Écartés parce que trop chargés** : les créneaux horaires et les jours de la semaine.
- **Pastilles de notification** : une pastille rouge avec un nombre, placée sur la même ligne que le nom de l'onglet. Elles comptent ce qui est arrivé depuis la dernière visite de l'onglet, enregistrée sur le serveur pour être la même sur tous les appareils.
  - **Discussion** : toujours active, elle compte les nouveaux messages des autres.
  - **Annonces** : elle compte seulement les nouvelles annonces des autres qui correspondent aux critères, si la case « Badge » est cochée. Elle reste donc éteinte tant que « Nouvelles annonces » n'est pas activé.

## 6. Interface

- ✅ **Pensée d'abord pour le téléphone**, avec une largeur maximale de 480 px. Les polices sont DM Sans pour le texte et DM Serif Display pour le logo.
- ✅ **Lisibilité d'abord**, pour un public qui compte des personnes âgées.
  - **Taille du texte réglable** dans le Profil, avec quatre choix : Petite (14 px), Normale (16 px, par défaut), Grande (18 px) et Très grande (20 px). Le réglage tient compte de la taille de texte du téléphone et reste propre à chaque appareil.
  - **Aucun texte sous 12 px**, quelle que soit la taille choisie.
  - **Étiquettes en minuscules**, plus lisibles que les petites capitales.
  - **Chaque zone à toucher fait au moins 44 px**, même quand l'élément paraît plus fin.
- ✅ **Thème clair ou sombre**, qui suit le réglage du téléphone, ou imposé dans le Profil (« Apparence » : Comme le téléphone, Clair, Sombre ; v16). Le choix est propre à chaque appareil, comme la taille du texte.
- ✅ **Code couleur constant partout** : **vert = Propose**, **orangé = Cherche**. Il s'applique aux cartes, aux pastilles, aux cartes de trajet dans les bulles et aux réglages.
- ✅ **Pictogrammes SVG monochromes**, dans le style Material, qui suivent la couleur du thème. On n'utilise pas d'emojis, que les lecteurs d'écran liraient à voix haute.
- ✅ **Discussion façon WhatsApp** : bulles, heure sous chaque message, séparateurs de date, nom de l'auteur sur les messages reçus.
- ✅ **Un trajet qui n'existe plus** (supprimé, passé ou dans la corbeille) laisse à sa place une bulle neutre, en pointillés et texte gris : « Ce trajet n'est plus en ligne. ». L'auteur et l'heure restent ; il n'y a pas de flèche Répondre, puisqu'il n'y a plus rien à quoi répondre.
- ✅ **Bouton Répondre** : une petite flèche ronde, **toujours visible** à côté de chaque bulle, à droite des bulles des autres et à gauche des siennes, comme dans WhatsApp et Signal.
  - Elle cite le message, ou le trajet s'il y en a un, au-dessus du champ. La réponse s'écrit librement.
  - Toucher une citation ramène au message d'origine.
  - Écartés : des boutons « Ça m'intéresse » ou « Je peux l'emmener » qui imposaient un texte, et l'appui long, qui empêcherait de copier le texte d'un message.
- ✅ **Palette « Minéral »**, choisie parmi trois propositions comparées : une base neutre et sobre, comme les messageries actuelles. La couleur ne sert qu'à distinguer Propose et Cherche.

  | Rôle | Thème clair | Thème sombre |
  |---|---|---|
  | Fond | `#F3F3F1` | `#0F1012` |
  | Cartes | `#FFFFFF` | `#1A1C1F` |
  | Texte | `#17191B` | `#F3F4F5` |
  | Texte secondaire | `#474E54` | `#A9AFB5` |
  | Boutons principaux | `#17191B`, texte `#FFFFFF` | `#F3F4F5`, texte `#17191B` |
  | Propose (et liens) | `#005845` sur `#D4F1E6` | `#7FE0C1` sur `#0D3329` |
  | Cherche | `#842E00` sur `#FFE2D0` | `#FFB48A` sur `#40210F` |
  | Bord des champs | `#80878E` | `#6F757C` |
  | Fond de discussion | `#EAEBEC` | `#0B0C0D` |
  | Bulles reçues | `#FFFFFF` | `#23262A` |
  | Bulles envoyées | `#17191B`, texte `#F3F3F1` | `#F3F4F5`, texte `#17191B` (inversées) |

  - **Les boutons pleins prennent la couleur principale** : noirs en thème clair, blancs en thème sombre. Le vert est réservé à Propose et aux liens, et ne porte jamais de texte blanc.
  - **Les cartes sont des surfaces douces**, avec une bande de couleur à gauche plutôt qu'un cadre.
  - Écartées après comparaison : « Encre et parchemin, affinée » (l'ancienne identité) et « Ardoise et Canigou » (inspirée du paysage).

- ✅ **Accessibilité : référentiel WCAG 2.2.**
  - **Niveau visé** : le niveau AA partout, qui est la norme imposée en pratique par la réglementation européenne (EN 301 549) et dont s'inspire le RGAA français. Le niveau AAA est appliqué là où c'est possible.
  - **Contrastes** : **tous les textes atteignent 7:1 (niveau AAA)**, et tous les composants au moins 3:1 (bords de champs, interrupteurs, contour de focus), dans les deux thèmes. Aucun texte n'est pâli par transparence.
  - **Clavier** :
    - un contour de focus épais et contrasté apparaît partout ;
    - les onglets se parcourent avec les flèches ;
    - la boîte de dialogue « Écrire » garde le focus tant qu'elle est ouverte, se ferme avec Échap et rend le focus au bouton qui l'a ouverte ;
    - la carte de trajet s'ouvre avec Entrée.
  - **Lecteurs d'écran** :
    - chaque champ a une étiquette reliée ;
    - chaque bouton-icône a un nom ;
    - les interrupteurs et les cases annoncent leur état ;
    - la page a des titres et une zone principale ;
    - la discussion est annoncée comme un journal, et les erreurs comme des alertes ;
    - les icônes décoratives sont ignorées.
  - **Réglages du téléphone respectés** : taille du texte, « réduire les animations », « augmenter le contraste », et le mode contraste forcé de Windows.
  - **Connexion par code PIN** : elle reste compatible avec les gestionnaires de mots de passe et le copier-coller, comme le demande le critère WCAG 2.2 sur l'authentification accessible.
  - **Jamais la couleur seule** : « Propose » et « Cherche » sont toujours écrits en toutes lettres.
  - ✅ **Les erreurs restent affichées** juste au-dessus du bouton touché, jusqu'à correction, et sont annoncées comme des alertes. Elles ne passent jamais par un bandeau qui disparaît ; seules les confirmations y vont.

## 7. Technique

- ✅ **Un seul fichier HTML, sans outil de compilation**, ce qui suffit pour un prototype. À revoir lors du passage à la web app (voir la note développeur).
- ✅ **Supabase** pour la base de données et la connexion. L'app interroge le serveur à intervalles réguliers (15 s pour la discussion, 90 s pour les annonces), sans temps réel pour l'instant.
- 🕓 **Feuille de route** :
  1. corriger les bugs connus ;
  2. faire une web app installable, prérequis du push ;
  3. réaliser les notifications ;
  4. éventuellement publier sur Google Play ;
  5. l'App Store seulement en dernier recours.

## 7 bis. Inclusion, au-delà des normes

Ces principes viennent des recommandations du milieu associatif (« rien sur nous sans nous », FALC, médiation numérique) et de la recherche, en particulier les travaux du W3C sur l'accessibilité cognitive et ceux sur les personnes âgées.

- ✅ **« Annuler » plutôt que « Confirmer ? ».** On confirme machinalement, alors qu'on peut toujours annuler. Une annonce supprimée part dans une corbeille et peut être rétablie pendant 10 minutes. « Annuler » reste affiché sans limite de temps à l'écran et reçoit le focus. Les actions lourdes de l'admin, comme supprimer un compte, gardent une confirmation.
- ✅ **Résister au réseau de montagne.**
  - Le message en cours d'écriture est gardé, même si l'app se ferme.
  - Sans réseau, un message attend sur le téléphone (« En attente du réseau ») et part tout seul au retour de la connexion.
  - Si son trajet est passé entre-temps, le message part quand même, sans le trajet, avec la mention « Trajet non publié ». Rien n'est perdu et il n'y a rien à faire.
  - Chaque message reçoit son identifiant dès sa création sur le téléphone, ce qui exclut tout doublon lors d'un renvoi.
  - Un bandeau signale « Hors connexion ».
- 🕓 **Un chemin sans smartphone.**
  - ✅ Tout membre peut **publier pour un proche**, depuis « Nouvelle annonce » comme depuis la discussion, avec l'interrupteur « Pour un proche ». C'est **l'aidant qui est contacté**, avec son propre numéro. L'annonce indique seulement « pour un proche » : aucun nom ni numéro de la personne aidée n'est enregistré (choix de conformité au RGPD, 7 novembre 2026). Écartée : la « procuration » de la démonstration du dossier, qui enregistrait ces données.
  - Un ou deux **relais du village**, désignés par l'admin, publient les demandes reçues par téléphone.
  - Deux **documents à imprimer** pour la mairie et l'épicerie : l'affiche du relais et la feuille des trajets de la semaine.
- 🕓 **Langage clair** : tous les textes de l'app relus selon les principes du langage clair et du FALC, avec des formulations épicènes plutôt que le point médian, qui gêne les lecteurs d'écran et la lecture.
- ✅ **Une aide illustrée « Comment ça marche »** (v15) : cinq étapes, chacune avec un dessin simple, puis « Bon à savoir » ; un écran par étape dans l'app, accessible avant même d'avoir un compte ; la même aide sur une page A4 à imprimer pour la mairie et l'épicerie.
- ✅ **Mode simplifié** (v14) : un réglage du Profil, propre à chaque téléphone, limité aux **trajets** (voir, chercher, proposer), **sans la discussion**. Un accueil à trois grands boutons ; la publication pas à pas, une question par écran (d'où, où, quel jour, à quelle heure), puis un récapitulatif où chaque ligne se modifie ; rien ne change d'écran tout seul. La liste des trajets est regroupée par jour, chaque annonce en une phrase, avec des boutons écrits « Appeler… » et « Envoyer un SMS ». Les erreurs restent affichées sous la question jusqu'à correction.
- 🕓 **Tester avec les personnes concernées** avant de diffuser : quelques habitants, dont des personnes âgées ou malvoyantes, et si possible avec un lecteur d'écran.

## 8. Méthode de travail

- **Questions avant de coder.** On clarifie le besoin avant de construire, et on pose une question plutôt que de supposer.
- **Maquette avant intégration** pour tout changement visible.
- **Tests avant chaque livraison** : vérification de la syntaxe et tests automatiques (voir `tests/`), en relançant ceux qui existent.
- **Honnêteté sur ce qui n'est pas vérifié.** Toute limite connue est écrite, pas passée sous silence.
