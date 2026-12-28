-- ════════════════════════════════════════════════════════════════════
-- Fillols'Covoit — mise à jour v12 → v13 (publier pour un proche)
-- À exécuter UNIQUEMENT si une version précédente est déjà installée,
-- APRÈS 06-mise-a-jour-v12.sql. N'efface aucune donnée.
-- Une nouvelle installation n'en a pas besoin.
-- ════════════════════════════════════════════════════════════════════

begin;

-- Publier pour un proche : un simple oui ou non.
-- On contacte l'auteur de l'annonce ; rien n'est enregistré sur la personne aidée.
alter table public.annonces add column if not exists pour_proche boolean not null default false;

commit;
