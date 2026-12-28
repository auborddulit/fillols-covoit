-- ════════════════════════════════════════════════════════════════════
-- Fillols'Covoit — mise à jour v11 → v12
-- (mêmes règles pour toute annonce, critères des alertes sur le serveur)
-- À exécuter UNIQUEMENT si une version précédente est déjà installée.
-- N'efface aucune donnée. Une nouvelle installation n'en a pas besoin.
-- ════════════════════════════════════════════════════════════════════

begin;

drop trigger if exists annonces_verifier on public.annonces;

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

revoke execute on function public.verifier_annonce() from public, anon, authenticated;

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

commit;
