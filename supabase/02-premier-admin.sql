-- À exécuter APRÈS vous être inscrit dans l'app.
-- Remplacez le numéro par le vôtre, au format international.
update public.membres
   set status = 'approved', role = 'admin'
 where tel = '+33600000000';

-- Vérification : doit afficher une ligne avec role = admin
select pseudo, tel, role, status from public.membres where role = 'admin';
