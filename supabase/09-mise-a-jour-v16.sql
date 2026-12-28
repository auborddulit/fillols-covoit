-- ════════════════════════════════════════════════════════════════════
-- Fillols'Covoit — mise à jour v15 → v16 (comment me contacter)
-- À exécuter UNIQUEMENT si une version précédente est déjà installée,
-- APRÈS 06, 07 et 08. N'efface aucune donnée. Une nouvelle installation n'en a pas besoin.
-- Par défaut, tout le monde reste joignable par tous les moyens : rien ne change
-- tant que personne ne touche au réglage.
-- ════════════════════════════════════════════════════════════════════

begin;

alter table public.membres add column if not exists joignable text[] not null default '{appel,sms,whatsapp,signal}';
alter table public.membres drop constraint if exists membres_joignable_valide;
alter table public.membres add constraint membres_joignable_valide check (
  cardinality(joignable) >= 1 and joignable <@ array['appel','sms','whatsapp','signal']::text[]
  and (tel !~ '^\+33[1-59][0-9]{8}$' or 'appel' = any(joignable)));
alter table public.annonces add column if not exists joignable text[] not null default '{appel,sms,whatsapp,signal}';

-- La recopie de l'auteur dans une nouvelle annonce inclut désormais ses moyens de contact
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
  new.joignable  := m.joignable;
  new.created_at := now();
  return new;
end; $$;
revoke execute on function public.set_auteur_annonce() from public, anon, authenticated;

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

revoke execute on function public.modifier_contact(text[]) from public, anon;
grant  execute on function public.modifier_contact(text[]) to authenticated;

commit;
