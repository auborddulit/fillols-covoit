#!/bin/bash
# Teste les règles de sécurité de supabase/01-installation.sql sur une base
# PostgreSQL locale configurée comme Supabase. Prérequis : PostgreSQL 16 (Linux).
# Lancement : sudo bash tests/test-securite.sh
command -v pg_isready >/dev/null && pg_isready -q || { echo "PostgreSQL ne répond pas : démarrez-le (ex. sudo service postgresql start)"; exit 1; }
DIR="$(cd "$(dirname "$0")" && pwd)"
su postgres -c "psql -q -v ON_ERROR_STOP=1" < "$DIR/mock-supabase.sql" >/dev/null 2>&1 || { echo "Base de test impossible à créer"; exit 1; }
su postgres -c "psql -q -v ON_ERROR_STOP=1 -d t" < "$DIR/../supabase/01-installation.sql" >/dev/null 2>&1 || { echo "Échec du script 01-installation.sql"; exit 1; }
PASS=0; FAIL=0
q(){ # q ROLE UID SQL -> prints output, returns psql status
  local pre=""
  case "$1" in
    super) pre="";;
    anon) pre="set role anon;";;
    auth) pre="set role authenticated; set request.jwt.claim.sub = '$2';";;
  esac
  su postgres -c "psql -d t -tAq -v ON_ERROR_STOP=1 -c \"$pre $3\"" 2>&1
}
check(){ # check LABEL EXPECT(ok|err|=value) ROLE UID SQL
  local out; out=$(q "$3" "$4" "$5"); local st=$?
  local res="FAIL"
  case "$2" in
    ok)  [ $st -eq 0 ] && res="OK";;
    err) [ $st -ne 0 ] && res="OK";;
    =*)  [ "$(echo "$out" | tail -1)" == "${2#=}" ] && res="OK";;
  esac
  [ $res == OK ] && PASS=$((PASS+1)) || FAIL=$((FAIL+1))
  printf "%-4s %s  -> %s\n" "$res" "$1" "$(echo "$out" | tail -1 | head -c 90)"
}
U1=11111111-1111-1111-1111-111111111111
U2=22222222-2222-2222-2222-222222222222
AD=aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa
X=99999999-9999-9999-9999-999999999999
echo "== Inscription =="
check "inscription Marie"                 ok  super "" "insert into auth.users(id,email,raw_user_meta_data) values ('$U1','33611111111@x.fr','{\\\"pseudo\\\":\\\"Marie\\\",\\\"tel\\\":\\\"+33611111111\\\"}')"
check "fiche créée en attente"            =pending super "" "select status from membres where id='$U1'"
check "inscription Jean"                  ok  super "" "insert into auth.users(id,email,raw_user_meta_data) values ('$U2','33622222222@x.fr','{\\\"pseudo\\\":\\\"Jean\\\",\\\"tel\\\":\\\"+33622222222\\\"}')"
check "inscription admin"                 ok  super "" "insert into auth.users(id,email,raw_user_meta_data) values ('$AD','33633333333@x.fr','{\\\"pseudo\\\":\\\"Admin\\\",\\\"tel\\\":\\\"+33633333333\\\"}')"
check "usurper le numéro de Marie refusé" err super "" "insert into auth.users(id,email,raw_user_meta_data) values ('$X','33699999999@x.fr','{\\\"pseudo\\\":\\\"Pirate\\\",\\\"tel\\\":\\\"+33611111111\\\"}')"
check "numéro invalide refusé"            err super "" "insert into auth.users(id,email,raw_user_meta_data) values ('$X','abc@x.fr','{\\\"pseudo\\\":\\\"P\\\",\\\"tel\\\":\\\"abc\\\"}')"
check "aucun compte orphelin créé"        =0 super "" "select count(*) from auth.users where id='$X'"
su postgres -c "psql -d t -qc \"update membres set status='approved', role='admin' where id='$AD'\""
echo "== Visiteur non connecté =="
check "anon ne lit pas les membres"       err anon "" "select count(*) from membres"
check "anon ne lit pas les annonces"      err anon "" "select count(*) from annonces"
check "anon ne publie pas"                err anon "" "insert into annonces(type,origine,dest) values ('propose','A','B')"
echo "== Membre en attente =="
check "voit sa propre fiche"              =1 auth $U1 "select count(*) from membres"
check "ne voit pas les annonces"          =0 auth $U1 "select count(*) from annonces"
check "ne peut pas publier"               err auth $U1 "insert into annonces(type,origine,dest) values ('propose','Fillols','Prades')"
check "ne peut pas s'auto-valider"        err auth $U1 "update membres set status='approved' where id='$U1'"
check "ne peut pas se faire admin"        err auth $U1 "update membres set role='admin' where id='$U1'"
check "ne peut pas appeler valider"       err auth $U1 "select admin_valider_membre('$U1')"
echo "== Admin valide =="
check "admin voit tous les membres"       =3 auth $AD "select count(*) from membres"
check "admin valide Marie"                ok auth $AD "select admin_valider_membre('$U1')"
check "admin valide Jean"                 ok auth $AD "select admin_valider_membre('$U2')"
echo "== Membre validé =="
check "Marie publie (auteur usurpé ignoré)" ok auth $U1 "insert into annonces(type,origine,dest,date,heure,pseudo,tel,user_id) values ('propose','Fillols','Prades',current_date+1,'08:30','Jean','+33622222222','$U2')"
check "auteur forcé = Marie"              =Marie auth $U1 "select pseudo from annonces"
check "tel forcé = celui de Marie"        =+33611111111 auth $U1 "select tel from annonces"
check "Jean voit l'annonce"               =1 auth $U2 "select count(*) from annonces"
check "Jean ne voit pas la fiche de Marie" =1 auth $U2 "select count(*) from membres"
check "Jean ne supprime pas l'annonce de Marie" =0 auth $U2 "with d as (delete from annonces returning 1) select count(*) from d"
su postgres -c "psql -d t -tAqc \"select count(*) from annonces\"" | sed 's/^/     (annonces restantes: /;s/$/)/'
check "Jean ne modifie pas l'annonce"     err auth $U2 "update annonces set dest='Paris'"
check "Marie change son pseudo"           ok auth $U1 "update membres set pseudo='Marie B.' where id='$U1'"
check "Marie ne change pas son tel"       err auth $U1 "update membres set tel='+33600000000' where id='$U1'"
check "Jean ne change pas le pseudo de Marie" =0 auth $U2 "with d as (update membres set pseudo='X' where id='$U1' returning 1) select count(*) from d"
check "message : auteur forcé"            ok auth $U2 "insert into messages(texte,pseudo) values ('Salut','Marie')"
check "message signé Jean"                =Jean auth $U1 "select pseudo from messages"
check "Jean ne réinitialise pas un PIN"   err auth $U2 "select admin_reinit_pin('$U1','123456')"
echo "== Admin =="
check "admin réinitialise le PIN"         ok auth $AD "select admin_reinit_pin('$U1','482913')"
check "nouveau PIN vérifié (bcrypt)"      =t super "" "select encrypted_password = extensions.crypt('482913', encrypted_password) from auth.users where id='$U1'"
check "PIN non numérique refusé"          err auth $AD "select admin_reinit_pin('$U1','abc123')"
check "admin supprime l'annonce de Marie" =1 auth $AD "with d as (delete from annonces returning 1) select count(*) from d"
echo "== Mêmes règles que l'app pour toute annonce =="
P="(now() at time zone 'Europe/Paris')"
check "départ = arrivée refusé"              err auth $U1 "insert into annonces(type,origine,dest,date) values ('propose','Prades',' prades ',$P::date+1)"
check "sans date ni jours refusé"            err auth $U1 "insert into annonces(type,origine,dest) values ('propose','Fillols','Prades')"
check "trajet passé refusé"                  err auth $U1 "insert into annonces(type,origine,dest,date,heure) values ('propose','Fillols','Prades',$P::date-1,'08:00')"
check "code renvoyé : trajet_passe"          =trajet_passe auth $U1 "do \\\$\\\$ begin insert into annonces(type,origine,dest,date,heure) values ('propose','Fillols','Prades',(now() at time zone 'Europe/Paris')::date-1,'08:00'); exception when check_violation then perform set_config('t.code', sqlerrm, false); end \\\$\\\$; select current_setting('t.code', true)"
check "à plus de 15 jours refusé"            err auth $U1 "insert into annonces(type,origine,dest,date) values ('propose','Fillols','Prades',$P::date+16)"
check "à 15 jours accepté"                   ok  auth $U1 "insert into annonces(type,origine,dest,date) values ('propose','Fillols','Prades',$P::date+15)"
check "aujourd'hui sans heure accepté"       ok  auth $U1 "insert into annonces(type,origine,dest,date,heure) values ('propose','Fillols','Vinça',$P::date,'')"
check "trajet régulier sans date accepté"    ok  auth $U1 "insert into annonces(type,origine,dest,recur) values ('propose','Fillols','Prades','{Lun,Mar}')"
check "renvoi d'une annonce reçue : clé en double" =23505 auth $U1 "do \\\$\\\$ declare i uuid := gen_random_uuid(); begin insert into annonces(id,type,origine,dest,date) values (i,'propose','Fillols','Prades',(now() at time zone 'Europe/Paris')::date+1); insert into annonces(id,type,origine,dest,date) values (i,'propose','Fillols','Prades',(now() at time zone 'Europe/Paris')::date+1); exception when unique_violation then perform set_config('t.code', sqlstate, false); end \\\$\\\$; select current_setting('t.code', true)"
su postgres -c "psql -d t -qc \"delete from annonces\""
echo "== Critères des alertes : privés à chaque membre =="
check "Marie enregistre ses critères"             ok  auth $U1 "insert into preferences_notif(user_id,annonces,dests) values ('$U1',true,'{Prades}')"
check "Marie les met à jour (ajout ou mise à jour)" ok auth $U1 "insert into preferences_notif(user_id,annonces,dests) values ('$U1',true,'{Perpignan}') on conflict (user_id) do update set dests=excluded.dests"
check "Marie relit ses critères"                  =Perpignan auth $U1 "select array_to_string(dests,',') from preferences_notif"
check "Marie ne crée pas ceux de Jean"            err auth $U1 "insert into preferences_notif(user_id) values ('$U2')"
su postgres -c "psql -d t -qc \"insert into preferences_notif(user_id,email,email_adresse) values ('$U2',true,'jean@example.org')\""
check "Marie ne voit pas ceux de Jean"            =1  auth $U1 "select count(*) from preferences_notif"
check "Marie ne modifie pas ceux de Jean"         =0  auth $U1 "with u as (update preferences_notif set annonces=false where user_id='$U2' returning 1) select count(*) from u"
check "l'admin ne voit pas l'email de Jean"       =0  auth $AD "select count(*) from preferences_notif where user_id='$U2'"
check "visiteur : aucun accès"                    err anon "" "select count(*) from preferences_notif"
check "type inconnu refusé"                       err auth $U1 "update preferences_notif set types='{autre}' where user_id='$U1'"
check "pas de suppression par l'app"              err auth $U1 "delete from preferences_notif"
echo "== Publier pour un proche =="
check "annonce pour un proche acceptée"          ok  auth $U1 "insert into annonces(type,origine,dest,date,pour_proche) values ('cherche','Fillols','Perpignan',(now() at time zone 'Europe/Paris')::date+2,true)"
check "par défaut : pas pour un proche"           =f  auth $U1 "insert into annonces(type,origine,dest,date) values ('propose','Fillols','Prades',(now() at time zone 'Europe/Paris')::date+2) returning pour_proche"
check "aucune colonne sur la personne aidée"      =0  super "" "select count(*) from information_schema.columns where table_name='annonces' and column_name ~ '^pour_(nom|tel)'"
su postgres -c "psql -d t -qc \"delete from annonces\""
echo "== Comment me contacter (v16) =="
check "par défaut, tous les moyens"           =appel,sms,whatsapp,signal super "" "select array_to_string(joignable,',') from membres where id='$U1'"
q auth $U1 "insert into annonces(type,origine,dest,date) values ('propose','Fillols','Prades',(now() at time zone 'Europe/Paris')::date+2)" >/dev/null
check "Marie choisit : SMS seulement"         ok  auth $U1 "select modifier_contact('{sms}')"
check "sa fiche est à jour"                   =sms super "" "select array_to_string(joignable,',') from membres where id='$U1'"
check "ses annonces déjà publiées aussi"      =0  super "" "select count(*) from annonces where user_id='$U1' and joignable <> '{sms}'"
q auth $U1 "insert into annonces(type,origine,dest,date) values ('cherche','Fillols','Perpignan',(now() at time zone 'Europe/Paris')::date+3)" >/dev/null
check "une nouvelle annonce reprend son choix" =sms super "" "select array_to_string(joignable,',') from annonces where user_id='$U1' and dest='Perpignan'"
check "un client ne peut pas imposer autre chose" =sms auth $U1 "insert into annonces(type,origine,dest,date,joignable) values ('cherche','Fillols','Vinça',(now() at time zone 'Europe/Paris')::date+3,'{appel}') returning array_to_string(joignable,',')"
check "aucun moyen : refusé"                  err auth $U1 "select modifier_contact('{}')"
check "moyen inconnu (Telegram) : refusé"     err auth $U1 "select modifier_contact('{sms,telegram}')"
check "modification directe de la fiche : refusée" err auth $U1 "update membres set joignable='{signal}' where id='$U1'"
check "visiteur : refusé"                     err anon "" "select modifier_contact('{sms}')"
U5=55555555-5555-5555-5555-555555555555
check "inscription Paul, numéro fixe"         ok  super "" "insert into auth.users(id,email,raw_user_meta_data) values ('$U5','33468051234@x.fr','{\\\"pseudo\\\":\\\"Paul\\\",\\\"tel\\\":\\\"+33468051234\\\"}')"
check "fixe : SMS seul refusé"                err auth $U5 "select modifier_contact('{sms}')"
check "fixe : l'appel reste possible"         ok  auth $U5 "select modifier_contact('{appel}')"
check "la base refuse aussi un fixe sans appel" err super "" "update membres set joignable='{sms}' where id='$U5'"
q auth $U1 "select modifier_contact('{appel,sms,whatsapp,signal}')" >/dev/null
su postgres -c "psql -d t -qc \"delete from annonces\""
echo "== Purge (heure de Paris) =="
# annonces déjà passées : insérées en coupant le contrôle des dates, réservé ici au test de la purge.
# Date et heure viennent du même instant : juste après minuit, « il y a 2 heures » est la veille.
su postgres -c "psql -d t -qc \"alter table annonces disable trigger annonces_verifier; set role authenticated; set request.jwt.claim.sub='$U1';
 insert into annonces(type,origine,dest,date,heure) values
 ('propose','A','B',((now() at time zone 'Europe/Paris') - interval '2 hours')::date, to_char((now() at time zone 'Europe/Paris') - interval '2 hours','HH24:MI')),
 ('propose','A','C',((now() at time zone 'Europe/Paris') - interval '30 minutes')::date, to_char((now() at time zone 'Europe/Paris') - interval '30 minutes','HH24:MI')),
 ('propose','A','D',(now() at time zone 'Europe/Paris')::date + 1, '08:00'); reset role; alter table annonces enable trigger annonces_verifier;\"" 2>&1 | tail -1
check "purge appelée"                     ok auth $U1 "select purger_annonces_passees()"
check "reste C (-30 min) et D (demain)"   =C,D auth $U1 "select string_agg(dest,',' order by dest) from annonces"
echo "== Transformer un message en annonce =="
q auth $U1 "insert into messages(texte) values ('Je descends à Prades demain')" >/dev/null
q auth $U2 "insert into annonces(type,origine,dest,date) values ('propose','Fillols','E',current_date+2)" >/dev/null
MSG="(select id from messages where user_id='$U1' and annonce_id is null limit 1)"
check "Jean ne rattache rien au message de Marie" err auth $U2 "select lier_annonce_message($MSG,(select id from annonces where dest='E'))"
check "Marie ne rattache pas l'annonce de Jean"   err auth $U1 "select lier_annonce_message($MSG,(select id from annonces where dest='E'))"
check "Marie rattache sa propre annonce"          ok  auth $U1 "select lier_annonce_message($MSG,(select id from annonces where dest='D'))"
check "le message porte bien l'annonce"           =D  auth $U1 "select a.dest from messages m join annonces a on a.id=m.annonce_id where m.user_id='$U1'"
check "pas de second rattachement"                err auth $U1 "select lier_annonce_message((select id from messages where user_id='$U1' limit 1),(select id from annonces where dest='C'))"
check "toujours pas de modification directe"      err auth $U1 "update messages set annonce_id=null where user_id='$U1'"
echo "== Répondre à un message =="
check "Jean répond au message de Marie"      ok  auth $U2 "insert into messages(texte,reponse_a) values ('Oui !',(select id from messages where user_id='$U1' and texte like 'Je descends%'))"
check "la réponse pointe vers le message"    =Je\ descends\ à\ Prades\ demain auth $U2 "select o.texte from messages r join messages o on o.id=r.reponse_a where r.texte='Oui !'"
check "répondre à un message inexistant"     err auth $U2 "insert into messages(texte,reponse_a) values ('?', gen_random_uuid())"
check "Marie supprime son message cité"      =1  auth $U1 "with d as (delete from messages where user_id='$U1' and texte like 'Je descends%' returning 1) select count(*) from d"
check "la réponse reste, sans citation"      =t  auth $U2 "select reponse_a is null from messages where texte='Oui !'"
echo "== Corbeille et « Annuler » =="
q auth $U1 "insert into annonces(type,origine,dest,date) values ('propose','Fillols','Z',current_date+3)" >/dev/null
Z="(select id from annonces where dest='Z')"
ZS="(select id from annonces where dest='Z')"
ZID=$(su postgres -c "psql -d t -tAc \"select id from annonces where dest='Z'\"")
check "Jean voit l'annonce de Marie"             =1  auth $U2 "select count(*) from annonces where dest='Z'"
check "Jean ne peut pas la mettre à la corbeille" err auth $U2 "select mettre_annonce_a_la_corbeille('$ZID')"
check "Marie la met à la corbeille"              ok  auth $U1 "select mettre_annonce_a_la_corbeille('$ZID')"
check "elle disparaît pour Jean"                 =0  auth $U2 "select count(*) from annonces where dest='Z'"
check "elle disparaît aussi pour Marie"          =0  auth $U1 "select count(*) from annonces where dest='Z'"
check "Jean ne peut pas l'annuler"               err auth $U2 "select restaurer_annonce('$ZID')"
check "Marie annule : l'annonce revient"         ok  auth $U1 "select restaurer_annonce('$ZID')"
check "Jean la revoit"                           =1  auth $U2 "select count(*) from annonces where dest='Z'"
q auth $U1 "select mettre_annonce_a_la_corbeille('$ZID')" >/dev/null
su postgres -c "psql -d t -qc \"update annonces set supprimee_le = now() - interval '11 minutes' where id='$ZID'\""
check "après 10 minutes, trop tard pour annuler" err auth $U1 "select restaurer_annonce('$ZID')"
check "la purge vide la corbeille"               ok  auth $U1 "select purger_annonces_passees()"
check "l'annonce est effacée pour de bon"        =0  super "" "select count(*) from annonces where id='$ZID'"
echo "== Renvoi sans doublon après une coupure =="
MID=cccccccc-cccc-4ccc-8ccc-cccccccccccc
check "message avec un identifiant choisi par l'app" ok  auth $U1 "insert into messages(id,texte) values ('$MID','Envoyé hors réseau')"
check "renvoi du même message : refusé (doublon)"    err auth $U1 "insert into messages(id,texte) values ('$MID','Envoyé hors réseau')"
check "un seul exemplaire en base"                   =1  super "" "select count(*) from messages where id='$MID'"
echo "== Suppression de membre =="
check "admin ne se supprime pas lui-même" err auth $AD "select admin_supprimer_membre('$AD')"
check "Marie a des messages avant suppression" =t super "" "select count(*) > 0 from messages where user_id='$U1'"
check "admin supprime Marie"              ok auth $AD "select admin_supprimer_membre('$U1')"
check "compte Auth de Marie supprimé"     =0 super "" "select count(*) from auth.users where id='$U1'"
check "ses annonces supprimées"           =0 super "" "select count(*) from annonces where user_id='$U1'"
check "l'annonce de Jean est conservée"   =1 super "" "select count(*) from annonces where user_id='$U2'"
check "ses messages aussi, sans reste anonyme (v15)" =0 super "" "select count(*) from messages where user_id is null"
echo "== Supprimer son propre compte (v15) =="
U3=33333333-3333-3333-3333-333333333333
check "inscription Lucie"                   ok  super "" "insert into auth.users(id,email,raw_user_meta_data) values ('$U3','33644444441@x.fr','{\\\"pseudo\\\":\\\"Lucie\\\",\\\"tel\\\":\\\"+33644444441\\\"}')"
su postgres -c "psql -d t -qc \"update membres set status='approved' where id='$U3'\""
q auth $U3 "insert into annonces(type,origine,dest,date) values ('cherche','Fillols','Prades',(now() at time zone 'Europe/Paris')::date+1)" >/dev/null
q auth $U3 "insert into messages(texte) values ('Quelqu''un descend demain ?')" >/dev/null
q auth $U3 "insert into preferences_notif(user_id,email,email_adresse) values ('$U3',true,'lucie@example.org')" >/dev/null
q auth $U2 "insert into messages(texte,reponse_a) values ('Moi, à 8 h', (select id from messages where texte like 'Quelqu%descend demain ?'))" >/dev/null
check "Lucie a une annonce, un message, des réglages" =3 super "" "select (select count(*) from annonces where user_id='$U3')+(select count(*) from messages where user_id='$U3')+(select count(*) from preferences_notif where user_id='$U3')"
check "un visiteur ne peut pas l'appeler"   err anon "" "select supprimer_mon_compte()"
check "Lucie supprime son compte"           ok  auth $U3 "select supprimer_mon_compte()"
check "son compte Auth est effacé"          =0  super "" "select count(*) from auth.users where id='$U3'"
check "sa fiche de membre aussi"            =0  super "" "select count(*) from membres where id='$U3'"
check "ses annonces aussi"                  =0  super "" "select count(*) from annonces where user_id='$U3'"
check "ses messages aussi"                  =0  super "" "select count(*) from messages where user_id='$U3'"
check "ses réglages et son email aussi"     =0  super "" "select count(*) from preferences_notif where user_id='$U3'"
check "la réponse de Jean reste, sans citation" =1 super "" "select count(*) from messages where texte='Moi, à 8 h' and reponse_a is null"
check "aucun message sans auteur"           =0  super "" "select count(*) from messages where user_id is null"
check "le dernier admin ne peut pas"        err auth $AD "select supprimer_mon_compte()"
check "l'admin est toujours là"             =1  super "" "select count(*) from membres where id='$AD'"
su postgres -c "psql -d t -qc \"update membres set role='admin' where id='$U2'\""
check "avec un second admin, il peut"       ok  auth $AD "select supprimer_mon_compte()"
check "l'ancien admin est effacé"           =0  super "" "select count(*) from membres where id='$AD'"
echo; echo "RÉSULTAT : $PASS OK, $FAIL échec(s)"
