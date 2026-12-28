-- ════════════════════════════════════════════════════════════════════
-- Fillols'Covoit — mise à jour v14 → v15 (vos données, supprimer son compte)
-- À exécuter UNIQUEMENT si une version précédente est déjà installée,
-- APRÈS 06 et 07. Une nouvelle installation n'en a pas besoin.
-- ════════════════════════════════════════════════════════════════════

begin;

-- Un compte supprimé emporte ses messages (avant : ils restaient, avec le
-- pseudo et le numéro de l'auteur). Vaut aussi quand l'admin supprime un membre.
do $$
declare c text;
begin
  select conname into c from pg_constraint
   where conrelid = 'public.messages'::regclass and contype = 'f'
     and conkey = array[(select attnum from pg_attribute where attrelid = 'public.messages'::regclass and attname = 'user_id')];
  if c is not null then execute format('alter table public.messages drop constraint %I', c); end if;
end $$;
alter table public.messages add constraint messages_user_id_fkey
  foreign key (user_id) references public.membres(id) on delete cascade;

-- Messages déjà orphelins : leurs auteurs ont été supprimés avant la v15.
-- Ils gardaient leur pseudo et leur numéro : on les efface, comme le veut la nouvelle règle.
delete from public.messages where user_id is null;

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

revoke execute on function public.supprimer_mon_compte() from public, anon;
grant  execute on function public.supprimer_mon_compte() to authenticated;

commit;
