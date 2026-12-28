# Fillols'Covoit — prototype v16

Application de covoiturage pour le village de Fillols : une discussion façon WhatsApp, où l'on peut joindre des trajets, et la liste des annonces (propose / cherche).

## Contenu du dossier

| Élément | À quoi ça sert |
|---|---|
| `site/index.html` | L'application complète. C'est le seul fichier à mettre en ligne. |
| `supabase/01-installation.sql` | Crée la base de données et ses règles de sécurité. À exécuter une fois. |
| `supabase/02-premier-admin.sql` | Fait de vous le premier administrateur. |
| `supabase/03-mise-a-jour-v8.sql` | Uniquement pour une installation existante (voir l'étape 2). |
| `supabase/04-mise-a-jour-v9.sql` | Uniquement pour une installation existante (voir l'étape 2). |
| `supabase/05-mise-a-jour-v11.sql` | Uniquement pour une installation existante (voir l'étape 2). |
| `supabase/06-mise-a-jour-v12.sql` | Uniquement pour une installation existante (voir l'étape 2). |
| `supabase/07-mise-a-jour-v13.sql` | Uniquement pour une installation existante (voir l'étape 2). |
| `supabase/08-mise-a-jour-v15.sql` | Uniquement pour une installation existante (voir l'étape 2). |
| `supabase/09-mise-a-jour-v16.sql` | Uniquement pour une installation existante (voir l'étape 2). |
| `PRINCIPES.md` | Les choix faits pendant le développement, et pourquoi. |
| `PASSATION.md` | Où en est le projet et ce qui vient ensuite, pour reprendre dans une nouvelle conversation. |
| `A-CORRIGER-ET-TRANCHER.md` | Note pour le futur développeur : bugs connus, décisions à prendre, notifications, web app, stores. |
| `tests/` | Tests automatiques, pour le développeur. |

## Déployer, étape par étape

Comptez environ 30 minutes. Il faut un compte Supabase (gratuit) avec le projet existant, et un endroit où héberger un fichier web.

### 1. Régler Supabase

Dans le tableau de bord Supabase, ouvrez **Authentication**, puis **Sign In / Providers**, puis **Email** :

- laissez **Email** activé ;
- **désactivez « Confirm email »**. Les membres se connectent avec leur numéro et un code PIN, aucun email n'est jamais envoyé.

### 2. Créer la base

Ouvrez **SQL Editor**, collez le contenu de `supabase/01-installation.sql`, puis cliquez sur **Run**.

> ⚠ Ce script **efface toutes les données existantes** (membres, annonces, messages). Tout le monde devra se réinscrire.

**Une version précédente est déjà installée ?** N'exécutez surtout pas `01-installation.sql`, qui effacerait tout. Exécutez seulement les mises à jour, qui n'effacent rien :

- **depuis la v7** : `03-mise-a-jour-v8.sql`, puis `04-mise-a-jour-v9.sql`, puis `05-mise-a-jour-v11.sql`, puis `06-mise-a-jour-v12.sql`, puis `07-mise-a-jour-v13.sql`, puis `08-mise-a-jour-v15.sql`, puis `09-mise-a-jour-v16.sql` ;
- **depuis la v8** : `04-mise-a-jour-v9.sql`, puis `05-mise-a-jour-v11.sql`, puis `06-mise-a-jour-v12.sql`, puis `07-mise-a-jour-v13.sql`, puis `08-mise-a-jour-v15.sql`, puis `09-mise-a-jour-v16.sql` ;
- **depuis la v9 ou la v10** : `05-mise-a-jour-v11.sql`, puis `06-mise-a-jour-v12.sql`, puis `07-mise-a-jour-v13.sql`, puis `08-mise-a-jour-v15.sql`, puis `09-mise-a-jour-v16.sql` ;
- **depuis la v11** : `06-mise-a-jour-v12.sql`, puis `07-mise-a-jour-v13.sql`, puis `08-mise-a-jour-v15.sql`, puis `09-mise-a-jour-v16.sql` ;
- **depuis la v12** : `07-mise-a-jour-v13.sql`, puis `08-mise-a-jour-v15.sql`, puis `09-mise-a-jour-v16.sql` ;
- **depuis la v13 ou la v14** : `08-mise-a-jour-v15.sql`, puis `09-mise-a-jour-v16.sql` ;
- **depuis la v15** : `09-mise-a-jour-v16.sql` seulement.

Passez ensuite à l'étape 3 pour remettre l'app en ligne.

### 3. Mettre l'app en ligne

Le fichier `site/index.html` doit être servi en **HTTPS**. Trois possibilités, au choix :

- **Netlify** (gratuit) : créez un compte, puis glissez le dossier `site` dans la zone de dépôt. Netlify vous donne une adresse en `https://…netlify.app`.
- **GitHub Pages** (gratuit) : déposez `index.html` dans un dépôt et activez Pages dans les réglages.
- **L'hébergeur du site du village**, s'il existe : déposez `index.html` dans un sous-dossier, par exemple `/covoit/`.

Ne mettez en ligne **que** le dossier `site`, pas tout le dossier.

### 4. Vous inscrire

Ouvrez l'adresse de l'app, touchez **S'inscrire** et choisissez un pseudo et un code PIN. Vous arrivez sur l'écran « Demande en attente », c'est normal.

### 5. Devenir administrateur

Dans **SQL Editor**, ouvrez `supabase/02-premier-admin.sql`, **remplacez le numéro** par le vôtre, puis lancez **Run**. Le résultat doit afficher une ligne avec `role = admin`.

### 6. Entrer dans l'app

Revenez dans l'app et touchez **Vérifier à nouveau**. Un bouton **Administration** apparaît dans l'onglet **Profil**.

### 7. Prévenir le village

Envoyez le lien dans le groupe WhatsApp. Chacun s'inscrit, puis vous validez les demandes dans **Administration → En attente**.

## Administrer au quotidien

- **Valider une inscription** : seulement si vous savez qui est la personne. Il n'y a pas de vérification par SMS, donc votre validation est le vrai garde-fou.
- **Code PIN oublié** : allez dans **Administration → Membres → PIN**, choisissez un code provisoire et communiquez-le à la personne. Elle pourra le changer dans son profil.
- **Supprimer un membre** : cela supprime aussi ses annonces. Ses messages restent visibles dans la discussion.

## En cas de problème

| Message affiché | Cause et solution |
|---|---|
| « Identifiant refusé par Supabase » | Supabase n'accepte pas le nom de domaine qui sert à fabriquer l'identifiant technique. Dans `site/index.html`, remplacez la valeur de `EMAIL_DOMAIN` par un nom de domaine qui vous appartient, puis remettez le fichier en ligne. |
| « Désactivez Confirm email » | L'étape 1 n'a pas été faite. |
| « Ce numéro est déjà inscrit » | La personne a déjà un compte. Si elle a oublié son PIN, réinitialisez-le (voir ci-dessus). |
| « Trop de tentatives » | Supabase bloque temporairement après plusieurs codes erronés. Il suffit d'attendre quelques minutes. |
| L'app ne charge plus rien | Le projet Supabase gratuit a pu être **mis en pause** après une période sans activité. Relancez-le depuis le tableau de bord Supabase. |

## Bon à savoir

- **v16 : comment me contacter, et le choix de l'apparence.** Dans le Profil (et les Réglages du mode simplifié), « Apparence » : Comme le téléphone, Clair ou Sombre, propre à chaque appareil, appliqué dès l'ouverture.
  Comment me contacter : Dans le Profil, chacun choisit comment les membres peuvent le joindre : appel, SMS, WhatsApp, Signal (par exemple sans appel, pour une personne sourde ou qui entend mal au téléphone). Au moins un moyen ; avec un numéro fixe, l'appel reste obligatoire. Les annonces n'affichent que les moyens choisis, avec la mention « Seulement par message écrit » quand il n'y a pas d'appel. Telegram n'est plus proposé. Cette version demande la mise à jour `09-mise-a-jour-v16.sql`.
- **v15 : vos données (RGPD) et supprimer son compte.** Une page « Vos données » en langage clair, accessible dès l'inscription et depuis le Profil ; chacun peut supprimer son compte (code PIN redemandé), ce qui efface aussi ses annonces, ses messages et ses réglages. Le dernier administrateur ne peut pas supprimer son compte. Cette version demande la mise à jour `08-mise-a-jour-v15.sql` sur une installation existante.
  Elle contient aussi le **mode d'emploi « Comment ça marche »** : cinq étapes illustrées et « Bon à savoir », dans l'app (depuis l'écran de connexion, le Profil, les Réglages du mode simplifié, et proposé une fois après la validation) et sur une page A4 (bouton « Imprimer cette aide »). Le PDF prêt à imprimer est dans `documents/comment-ca-marche.pdf`.
  **À compléter avant la mise en ligne** : dans `site/index.html`, la constante `AIDE` (qui appeler en cas de besoin), puis réimprimer l'aide depuis l'app ; et la constante `RGPD` (nom de la personne responsable, contact, date de mise à jour, région exacte de l'hébergement). Tant qu'une valeur commence par « [ », elle s'affiche surlignée dans l'app.
- **v14 : le mode simplifié, et des erreurs qui restent affichées.** Une erreur de saisie s'affiche au-dessus du bouton touché et reste jusqu'à correction. La discussion n'affiche plus en permanence deux barres vides (réponse et suggestion).
  Le mode simplifié : Un réglage du Profil, « Affichage simplifié », propre à chaque téléphone : seulement les trajets, en grand, une question par écran. Aucune mise à jour de la base n'est nécessaire : il suffit de remettre `site/index.html` en ligne (après les mises à jour `06` et `07` si elles ne sont pas encore faites).
- **v13 : publier pour un proche.** Un interrupteur « Pour un proche », dans « Nouvelle annonce » comme dans la discussion. C'est l'auteur de l'annonce qu'on contacte ; rien n'est enregistré sur la personne aidée. Sur ordinateur, « Appeler » et « Écrire » affichent le numéro à composer ; un numéro fixe n'a pas de bouton « Écrire ». Cette version demande la mise à jour `07-mise-a-jour-v13.sql` sur une installation existante (après la `06`), puis de remettre `site/index.html` en ligne.
- **v12 : heure de Paris et mêmes règles partout.**
  - Les annonces passées sont grisées à la bonne heure, et « aujourd'hui » est juste aussi entre minuit et 2 h. On peut publier pour aujourd'hui sans préciser d'heure.
  - Un trajet ajouté dans la discussion suit les mêmes règles qu'une annonce publiée avec « Nouvelle annonce », et « Autre… » permet d'écrire un lieu.
  - Un trajet supprimé ne laisse plus de bulle vide dans la discussion, mais la mention « Ce trajet n'est plus en ligne. ».
  - Les critères des alertes sont enregistrés sur le serveur, et suivent chaque membre sur tous ses appareils. Ceux réglés sur un téléphone sont repris automatiquement.
  - La discussion affiche les 100 messages les plus récents (avant : les 100 plus anciens).
  
  Cette version demande la mise à jour `06-mise-a-jour-v12.sql` sur une installation existante, puis de remettre `site/index.html` en ligne.
- **v11 : « Annuler » et réseau de montagne.**
  - Une annonce supprimée par erreur peut être rétablie pendant 10 minutes avec « Annuler ».
  - Sans réseau, les messages attendent sur le téléphone et partent tout seuls au retour de la connexion, sans doublon.
  - Un message en cours d'écriture est gardé même si l'app se ferme.
  
  Cette version demande la mise à jour `05-mise-a-jour-v11.sql` sur une installation existante.
- **v10 : nouvelle apparence et accessibilité.** La mise à jour ne touche pas la base de données : il suffit de remettre `site/index.html` en ligne. L'app suit les règles d'accessibilité WCAG 2.2 : lisible au clavier, avec un lecteur d'écran et en contraste élevé.

- La clé Supabase visible dans le code est normale. La protection repose sur les règles de la base, qui ont été testées.
- Les annonces ponctuelles disparaissent automatiquement une heure après leur heure de départ.
- Chacun peut agrandir ou réduire le texte dans **Profil → Taille du texte**. Pensez à le signaler aux personnes qui lisent mal sur téléphone.
- On se déconnecte en bas de l'onglet **Profil**.
- Dans la discussion, l'app propose de joindre un trajet quand un message y ressemble. Ce n'est qu'une suggestion : on peut toujours l'ignorer et écrire librement.
- Ce prototype a des bugs connus, listés dans `A-CORRIGER-ET-TRANCHER.md`. Aucun n'est bloquant pour un premier usage.
