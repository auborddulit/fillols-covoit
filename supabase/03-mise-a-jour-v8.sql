-- ════════════════════════════════════════════════════════════════════
-- Fillols'Covoit — mise à jour v7 → v8
-- À exécuter UNIQUEMENT si 01-installation.sql (version v7) a déjà été
-- exécuté. N'efface aucune donnée. Une nouvelle installation n'en a pas
-- besoin : 01-installation.sql contient déjà cette fonction.
-- ════════════════════════════════════════════════════════════════════

begin;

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

revoke execute on function public.lier_annonce_message(uuid, uuid) from public, anon;
grant  execute on function public.lier_annonce_message(uuid, uuid) to authenticated;

commit;
