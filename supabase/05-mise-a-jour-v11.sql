-- ════════════════════════════════════════════════════════════════════
-- Fillols'Covoit — mise à jour v9/v10 → v11 (corbeille et « Annuler »)
-- À exécuter UNIQUEMENT si une version précédente est déjà installée.
-- N'efface aucune donnée. Une nouvelle installation n'en a pas besoin.
-- ════════════════════════════════════════════════════════════════════

begin;

alter table public.annonces add column if not exists supprimee_le timestamptz;

drop policy if exists annonces_lecture on public.annonces;
create policy annonces_lecture on public.annonces for select to authenticated
  using (public.is_approved() and supprimee_le is null);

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

revoke execute on function public.mettre_annonce_a_la_corbeille(uuid) from public, anon;
revoke execute on function public.restaurer_annonce(uuid)            from public, anon;
grant  execute on function public.mettre_annonce_a_la_corbeille(uuid) to authenticated;
grant  execute on function public.restaurer_annonce(uuid)            to authenticated;

commit;
