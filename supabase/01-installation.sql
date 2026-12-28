-- ════════════════════════════════════════════════════════════════════
-- Fillols'Covoit — installation complète (v11)
-- À exécuter UNE SEULE FOIS dans Supabase > SQL Editor.
-- ATTENTION : supprime toutes les données existantes
-- (membres, annonces, messages). Tout le monde se réinscrit.
-- ════════════════════════════════════════════════════════════════════

begin;

-- ── 0. Repartir de zéro ─────────────────────────────────────────────
drop table if exists public.messages cascade;
drop table if exists public.annonces cascade;
drop table if exists public.membres  cascade;

-- ── 1. Tables ───────────────────────────────────────────────────────
-- Un membre = un compte Supabase Auth (même identifiant)
create table public.membres (
  id         uuid primary key references auth.users(id) on delete cascade,
  pseudo     text not null check (char_length(btrim(pseudo)) between 1 and 30),
  tel        text not null unique check (tel ~ '^\+[0-9]{8,15}$'),
  role       text not null default 'member'  check (role   in ('member','admin')),
  status     text not null default 'pending' check (status in ('pending','approved')),
  created_at timestamptz not null default now()
);

create table public.annonces (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.membres(id) on delete cascade,
  type        text not null check (type in ('propose','cherche')),
  pseudo      text not null,
  tel         text not null,
  origine     text not null check (char_length(btrim(origine)) between 1 and 60),
  dest        text not null check (char_length(btrim(dest))    between 1 and 60),
  date        date,
  heure       text check (heure is null or heure = '' or heure ~ '^[0-2][0-9]:[0-5][0-9]$'),
  recur       text[] not null default '{}',
  pour_proche boolean not null default false,   -- publiée pour un proche : on contacte l'auteur, rien n'est stocké sur la personne aidée
  source_chat boolean not null default false,   -- vrai si publiée depuis la discussion ; plus affichée, gardée pour les statistiques
  supprimee_le timestamptz,                    -- corbeille : non nul = supprimée, encore restaurable
  created_at  timestamptz not null default now()
);
create index annonces_created_at_idx on public.annonces (created_at);

create table public.messages (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid references public.membres(id) on delete cascade,   -- compte supprimé : ses messages aussi
  pseudo     text not null,
  texte      text check (texte is null or char_length(texte) <= 2000),
  annonce_id uuid references public.annonces(id) on delete set null,
  reponse_a  uuid references public.messages(id) on delete set null,  -- message cité (bouton Répondre)
  created_at timestamptz not null default now()
);
create index messages_created_at_idx on public.messages (created_at);

-- ── 2. Fonctions utilitaires (utilisées par les règles RLS) ─────────
create or replace function public.is_approved() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.membres
                 where id = auth.uid() and status = 'approved');
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.membres
                 where id = auth.uid() and status = 'approved' and role = 'admin');
$$;

-- ── 3. Inscription : création automatique de la fiche membre ────────
-- L'identifiant de connexion est "<chiffres du numéro>@<domaine>".
-- On vérifie que le numéro déclaré correspond bien à cet identifiant,
-- pour empêcher de s'approprier le numéro de quelqu'un d'autre.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_tel text := new.raw_user_meta_data->>'tel';
begin
  if v_tel is null
     or split_part(lower(new.email), '@', 1) <> regexp_replace(v_tel, '[^0-9]', '', 'g') then
    raise exception 'Numéro incohérent avec l''identifiant';
  end if;
  insert into public.membres (id, pseudo, tel)
  values (new.id, btrim(new.raw_user_meta_data->>'pseudo'), v_tel);
  return new;
end; $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ── 4. Auteur imposé par le serveur (pas par le navigateur) ─────────
-- Comment me contacter (v16)
alter table public.membres add column if not exists joignable text[] not null default '{appel,sms,whatsapp,signal}';
alter table public.membres drop constraint if exists membres_joignable_valide;
alter table public.membres add constraint membres_joignable_valide check (
  cardinality(joignable) >= 1 and joignable <@ array['appel','sms','whatsapp','signal']::text[]
  and (tel !~ '^\+33[1-59][0-9]{8}$' or 'appel' = any(joignable)));
alter table public.annonces add column if not exists joignable text[] not null default '{appel,sms,whatsapp,signal}';

create or replace function public.set_auteur_annonce() returns trigger
language plpgsql security definer set search_path = public as $$
declare m public.membres;
begin
  select * into m from public.membres where id = auth.uid();
  if m.id is null or m.status <> 'approved' then
    raise exception 'Membre non validé';
  end if;
  new.user_id    := m.id;
  new.pseudo     := m.pseudo;
  new.tel        := m.tel;
  new.joignable  := m.joignable;   -- comment le joindre, recopié comme le numéro
  new.created_at := now();
  return new;
end; $$;

create trigger annonces_auteur before insert on public.annonces
  for each row execute function public.set_auteur_annonce();

-- Mêmes règles que l'app (fonction preparerAnnonce) : personne ne peut les contourner.
-- Les messages d'erreur sont des codes, traduits en français par l'app.
create or replace function public.verifier_annonce() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  -- Renvoi d'une annonce déjà reçue (réseau coupé) : on laisse la clé en double répondre
  if exists (select 1 from public.annonces where id = new.id) then return new; end if;
  if lower(btrim(new.origine)) = lower(btrim(new.dest)) then
    raise exception 'lieux_identiques' using errcode = '23514';
  end if;
  if cardinality(new.recur) = 0 then
    if new.date is null then
      raise exception 'date_manquante' using errcode = '23514';
    end if;
    if ((new.date + coalesce(nullif(new.heure, '')::time, time '23:59'))
        at time zone 'Europe/Paris') < now() - interval '5 minutes' then
      raise exception 'trajet_passe' using errcode = '23514';
    end if;
    if new.date > (now() at time zone 'Europe/Paris')::date + 15 then
      raise exception 'trajet_trop_loin' using errcode = '23514';
    end if;
  end if;
  return new;
end; $$;

create trigger annonces_verifier before insert on public.annonces
  for each row execute function public.verifier_annonce();

create or replace function public.set_auteur_message() returns trigger
language plpgsql security definer set search_path = public as $$
declare m public.membres;
begin
  select * into m from public.membres where id = auth.uid();
  if m.id is null or m.status <> 'approved' then
    raise exception 'Membre non validé';
  end if;
  new.user_id    := m.id;
  new.pseudo     := m.pseudo;
  new.created_at := now();
  return new;
end; $$;

create trigger messages_auteur before insert on public.messages
  for each row execute function public.set_auteur_message();

-- ── 5. Règles d'accès (RLS) ─────────────────────────────────────────
alter table public.membres  enable row level security;
alter table public.annonces enable row level security;
alter table public.messages enable row level security;

-- Les visiteurs non connectés n'ont accès à rien
revoke all on public.membres, public.annonces, public.messages from anon;

-- Membres : chacun voit sa fiche, l'admin voit tout.
-- Un membre ne peut modifier QUE son pseudo (ni son rôle, ni son statut).
revoke insert, update, delete on public.membres from authenticated;
grant select on public.membres to authenticated;
grant update (pseudo) on public.membres to authenticated;
create policy membres_lecture on public.membres for select to authenticated
  using (id = auth.uid() or public.is_admin());
create policy membres_modif_soi on public.membres for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- Annonces : lecture et publication réservées aux membres validés.
-- Suppression : l'auteur ou l'admin. Aucune modification.
revoke update on public.annonces from authenticated;
create policy annonces_lecture on public.annonces for select to authenticated
  using (public.is_approved() and supprimee_le is null);
create policy annonces_ajout on public.annonces for insert to authenticated
  with check (public.is_approved() and user_id = auth.uid());
create policy annonces_suppr on public.annonces for delete to authenticated
  using (user_id = auth.uid() or public.is_admin());

-- Messages : mêmes principes
revoke update on public.messages from authenticated;
create policy messages_lecture on public.messages for select to authenticated
  using (public.is_approved());
create policy messages_ajout on public.messages for insert to authenticated
  with check (public.is_approved() and user_id = auth.uid());
create policy messages_suppr on public.messages for delete to authenticated
  using (user_id = auth.uid() or public.is_admin());

-- ── Critères des alertes : une ligne par membre, visible de lui seul ──
-- (remplace l'ancien enregistrement dans le téléphone ; servira aux futures alertes)
create table if not exists public.preferences_notif (
  user_id       uuid primary key references public.membres(id) on delete cascade,
  messages      boolean not null default false,
  annonces      boolean not null default false,
  types         text[]  not null default '{propose,cherche}'
                check (types <@ array['propose','cherche']::text[]),
  dests         text[]  not null default '{Fillols,Prades}'   -- lieux de destination ; 'Autre' = hors liste
                check (cardinality(dests) <= 30),
  push          boolean not null default true,
  badge         boolean not null default true,
  email         boolean not null default false,
  email_adresse text    check (email_adresse is null or char_length(email_adresse) <= 254),
  modifie_le    timestamptz not null default now()
);
alter table public.preferences_notif enable row level security;
revoke all on public.preferences_notif from anon;
revoke delete on public.preferences_notif from authenticated;
grant select, insert, update on public.preferences_notif to authenticated;
drop policy if exists prefs_lecture on public.preferences_notif;
drop policy if exists prefs_ajout   on public.preferences_notif;
drop policy if exists prefs_modif   on public.preferences_notif;
create policy prefs_lecture on public.preferences_notif for select to authenticated
  using (user_id = auth.uid());
create policy prefs_ajout on public.preferences_notif for insert to authenticated
  with check (user_id = auth.uid());
create policy prefs_modif on public.preferences_notif for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ── 6. Actions d'administration (vérifient le rôle admin) ───────────
create or replace function public.admin_valider_membre(uid uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Réservé à l''admin'; end if;
  update public.membres set status = 'approved' where id = uid;
end; $$;

create or replace function public.admin_modifier_pseudo(uid uuid, nouveau text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Réservé à l''admin'; end if;
  update public.membres set pseudo = btrim(nouveau) where id = uid;
end; $$;

-- Supprime le compte (fiche, annonces ; les messages restent, sans auteur lié)
create or replace function public.admin_supprimer_membre(uid uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Réservé à l''admin'; end if;
  if uid = auth.uid() then raise exception 'Impossible de supprimer son propre compte'; end if;
  delete from auth.users where id = uid;
end; $$;

-- Supprimer son propre compte (RGPD, droit à l'effacement) : efface le compte,
-- et par cascade ses annonces, ses messages et ses réglages d'alertes.
-- Le dernier administrateur ne peut pas le faire : le groupe resterait sans
-- personne pour valider les inscriptions.
create or replace function public.supprimer_mon_compte() returns void
language plpgsql security definer set search_path = public as $$
declare moi uuid := auth.uid();
begin
  if moi is null then raise exception 'Action non autorisée.'; end if;
  if exists (select 1 from public.membres where id = moi and role = 'admin')
     and not exists (select 1 from public.membres where role = 'admin' and id <> moi) then
    raise exception 'dernier_admin';
  end if;
  delete from auth.users where id = moi;
end; $$;

-- Comment me contacter : chacun choisit ses moyens (appel, SMS, WhatsApp, Signal).
-- Au moins un ; avec un numéro fixe, l'appel reste obligatoire (un fixe ne reçoit pas les SMS).
-- Les choix sont recopiés dans ses annonces, comme le pseudo et le numéro.
create or replace function public.modifier_contact(moyens text[]) returns void
language plpgsql security definer set search_path = public as $$
declare moi uuid := auth.uid(); m public.membres; propres text[];
begin
  if moi is null then raise exception 'Action non autorisée.'; end if;
  select * into m from public.membres where id = moi;
  if m.id is null then raise exception 'Action non autorisée.'; end if;
  select coalesce(array_agg(distinct x order by x), '{}') into propres from unnest(moyens) x;
  if cardinality(propres) = 0 then raise exception 'contact_vide'; end if;
  if not propres <@ array['appel','sms','whatsapp','signal']::text[] then raise exception 'contact_inconnu'; end if;
  if m.tel ~ '^\+33[1-59][0-9]{8}$' and not ('appel' = any(propres)) then raise exception 'contact_fixe'; end if;
  update public.membres set joignable = propres where id = moi;
  update public.annonces set joignable = propres where user_id = moi;
end; $$;

-- Réinitialise le PIN d'un membre qui l'a oublié
create or replace function public.admin_reinit_pin(uid uuid, pin text) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not public.is_admin() then raise exception 'Réservé à l''admin'; end if;
  if pin !~ '^[0-9]{6}$' then raise exception 'Le PIN doit contenir 6 chiffres'; end if;
  update auth.users
     set encrypted_password = crypt(pin, gen_salt('bf')), updated_at = now()
   where id = uid;
end; $$;

-- Rattache une annonce à un message déjà envoyé (« Transformer en annonce »).
-- Uniquement son propre message, sans trajet, et sa propre annonce.
create or replace function public.lier_annonce_message(msg_id uuid, ann_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_approved() then raise exception 'Membre non validé'; end if;
  update public.messages set annonce_id = ann_id
   where id = msg_id and user_id = auth.uid() and annonce_id is null
     and exists (select 1 from public.annonces a where a.id = ann_id and a.user_id = auth.uid());
  if not found then raise exception 'Impossible de rattacher ce trajet à ce message'; end if;
end; $$;

-- Corbeille : une annonce supprimée par son auteur est mise de côté 10 minutes,
-- le temps de pouvoir « Annuler », puis effacée par la purge.
create or replace function public.mettre_annonce_a_la_corbeille(ann_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_approved() then raise exception 'Membre non validé'; end if;
  update public.annonces set supprimee_le = now()
   where id = ann_id and supprimee_le is null and (user_id = auth.uid() or public.is_admin());
  if not found then raise exception 'Annonce introuvable ou non autorisée'; end if;
end; $$;

create or replace function public.restaurer_annonce(ann_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_approved() then raise exception 'Membre non validé'; end if;
  update public.annonces set supprimee_le = null
   where id = ann_id and supprimee_le > now() - interval '10 minutes'
     and (user_id = auth.uid() or public.is_admin());
  if not found then raise exception 'Trop tard pour annuler : l''annonce a été supprimée définitivement'; end if;
end; $$;

-- ── 7. Purge des annonces passées (heure de Paris, côté serveur) ────
-- Supprime les annonces ponctuelles 1 h après leur heure de départ.
-- Sans heure précisée : considérée en fin de journée.
create or replace function public.purger_annonces_passees() returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_approved() then return; end if;
  delete from public.annonces
   where cardinality(recur) = 0
     and date is not null
     and ((date + coalesce(nullif(heure, '')::time, time '23:59'))
          at time zone 'Europe/Paris') < now() - interval '1 hour';
  -- corbeille vidée après 10 minutes
  delete from public.annonces where supprimee_le < now() - interval '10 minutes';
end; $$;

-- ── 8. Droits d'exécution des fonctions ─────────────────────────────
revoke execute on function public.handle_new_user()      from public, anon, authenticated;
revoke execute on function public.set_auteur_annonce()   from public, anon, authenticated;
revoke execute on function public.verifier_annonce()     from public, anon, authenticated;
revoke execute on function public.set_auteur_message()   from public, anon, authenticated;

revoke execute on function public.is_approved()                     from public, anon;
revoke execute on function public.is_admin()                        from public, anon;
revoke execute on function public.admin_valider_membre(uuid)        from public, anon;
revoke execute on function public.admin_modifier_pseudo(uuid, text) from public, anon;
revoke execute on function public.admin_supprimer_membre(uuid)      from public, anon;
revoke execute on function public.supprimer_mon_compte()            from public, anon;
grant  execute on function public.supprimer_mon_compte()            to authenticated;
revoke execute on function public.modifier_contact(text[])          from public, anon;
grant  execute on function public.modifier_contact(text[])          to authenticated;
revoke execute on function public.admin_reinit_pin(uuid, text)      from public, anon;
revoke execute on function public.purger_annonces_passees()         from public, anon;
revoke execute on function public.lier_annonce_message(uuid, uuid)   from public, anon;
revoke execute on function public.mettre_annonce_a_la_corbeille(uuid) from public, anon;
revoke execute on function public.restaurer_annonce(uuid)            from public, anon;

grant execute on function public.is_approved()                     to authenticated;
grant execute on function public.is_admin()                        to authenticated;
grant execute on function public.admin_valider_membre(uuid)        to authenticated;
grant execute on function public.admin_modifier_pseudo(uuid, text) to authenticated;
grant execute on function public.admin_supprimer_membre(uuid)      to authenticated;
grant execute on function public.admin_reinit_pin(uuid, text)      to authenticated;
grant execute on function public.purger_annonces_passees()         to authenticated;
grant execute on function public.lier_annonce_message(uuid, uuid)   to authenticated;
grant execute on function public.mettre_annonce_a_la_corbeille(uuid) to authenticated;
grant execute on function public.restaurer_annonce(uuid)            to authenticated;

commit;

-- ════════════════════════════════════════════════════════════════════
-- APRÈS votre propre inscription dans l'app, exécutez ceci
-- (en remplaçant le numéro) pour devenir le premier admin :
--
--   update public.membres
--      set status = 'approved', role = 'admin'
--    where tel = '+33600000000';
-- ════════════════════════════════════════════════════════════════════
