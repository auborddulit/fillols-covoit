-- ════════════════════════════════════════════════════════════════════
-- Fillols'Covoit — mise à jour v8 → v9 (bouton Répondre)
-- À exécuter UNIQUEMENT si une version v7 ou v8 est déjà installée
-- (depuis la v7 : exécutez d'abord 03-mise-a-jour-v8.sql).
-- N'efface aucune donnée. Une nouvelle installation n'en a pas besoin.
-- ════════════════════════════════════════════════════════════════════

alter table public.messages
  add column if not exists reponse_a uuid references public.messages(id) on delete set null;
