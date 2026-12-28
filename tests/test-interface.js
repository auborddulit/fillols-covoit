// Teste les parcours de l'app (site/index.html) dans un navigateur simulé,
// avec un faux serveur Supabase. Prérequis : Node 18+ et `npm i jsdom@24.1.3`.
// Lancement : node tests/test-interface.js
const { JSDOM } = require('jsdom');
const fs = require('fs');
let html = fs.readFileSync(require('path').join(__dirname, '..', 'site', 'index.html'), 'utf8');
html = html.replace(/<script src="https:\/\/cdn\.jsdelivr[^>]*><\/script>/, ''); // CDN remplacé par un faux client
html = html.replace(/<link[^>]*fonts\.googleapis[^>]*>/, '');

let pass = 0, fail = 0;
const ok = (cond, label) => { cond ? pass++ : fail++; console.log((cond ? 'OK  ' : 'FAIL') + ' ' + label); };
const sleep = ms => new Promise(r => setTimeout(r, ms));

// ── faux backend ─────────────────────────────────────────────
const XSS = '<img src=x onerror="window.__pwned=1">';
const db = {
  membres: [], annonces: [], messages: [], preferences_notif: [],
  users: {}, // email -> {id,pin}
};
let current = null; // session courante
const calls = [];
function fakeSupabase() {
  return { createClient: () => ({ auth: {
    getSession: async () => ({ data: { session: current } }),
    signInWithPassword: async ({ email, password }) => {
      const u = db.users[email];
      if (!u || u.pin !== password) return { error: { message: 'Invalid login credentials' } };
      current = { access_token: 'tok-' + u.id, user: { id: u.id } }; return { data: { session: current }, error: null };
    },
    signUp: async ({ email, password, options }) => {
      if (db.users[email]) return { data: {}, error: { message: 'User already registered' } };
      const id = 'id-' + Object.keys(db.users).length;
      db.users[email] = { id, pin: password };
      db.membres.push({ id, pseudo: options.data.pseudo, tel: options.data.tel, role: 'member', status: 'pending' });
      current = { access_token: 'tok-' + id, user: { id } };
      return { data: { session: current, user: { id } }, error: null };
    },
    signOut: async () => { calls.push('signOut'); current = null; return {}; },
    updateUser: async () => ({ error: null }),
    onAuthStateChange: () => {},
  }})};
}
let latence = 0;   // délai simulé de chaque requête (réseau lent)
let reseauCoupe = false;   // coupure réseau simulée
let refusAnnonce = null;
let refusRpc = null;      // { path, message } : refus simulé d'une fonction serveur  // code d'erreur renvoyé par la base pour une nouvelle annonce
async function fakeFetch(url, opt) {
  if (latence) await sleep(latence);
  if (reseauCoupe) throw new TypeError('Failed to fetch');
  const u = new URL(url); const path = u.pathname.replace('/rest/v1/', ''); const method = opt.method;
  const body = opt.body ? JSON.parse(opt.body) : null;
  calls.push({ method, path, body, q: decodeURIComponent(u.search), auth: opt.headers.Authorization });
  const res = (code, data) => ({ ok: code < 400, status: code, text: async () => data === undefined ? '' : JSON.stringify(data) });
  if (path.startsWith('rpc/') && refusRpc && path === refusRpc.path) return res(400, { message: refusRpc.message });
  if (path.startsWith('rpc/')) return res(200, null);
  const t = db[path] || [];
  if (method === 'GET') {
    const idf = u.searchParams.get('id'); const st = u.searchParams.get('status');
    let rows = t.slice();
    if (idf && idf.startsWith('in.(')) { const ids = idf.slice(4, -1).split(','); rows = rows.filter(r => ids.includes(r.id)); }
    else if (idf) rows = rows.filter(r => 'eq.' + r.id === idf);
    else rows = rows.filter(r => !r.ancien);   // un message « ancien » n'arrive que si on le demande par son id
    if (u.searchParams.get('annonce_id') === 'not.is.null') rows = rows.filter(r => r.annonce_id);
    if (st) rows = rows.filter(r => 'eq.' + r.status === st);
    const uidf = u.searchParams.get('user_id'); if (uidf) rows = rows.filter(r => 'eq.' + r.user_id === uidf);
    if (path === 'messages' && u.searchParams.get('order') === 'created_at.desc') rows.sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
    const lim = u.searchParams.get('limit'); if (path === 'messages' && lim) rows = rows.slice(0, +lim);
    return res(200, rows);
  }
  if (method === 'POST') {
    if (path === 'annonces' && refusAnnonce) return res(400, { code: '23514', message: refusAnnonce });
    if (path === 'preferences_notif') {   // « ajout ou mise à jour » sur user_id, comme PostgREST
      const i = t.findIndex(r => r.user_id === body.user_id); if (i >= 0) t[i] = { ...t[i], ...body }; else t.push({ ...body });
      return res(201, [body]);
    }
    if (body && body.id && t.some(r => r.id === body.id)) return res(409, { code: '23505', message: 'duplicate key value violates unique constraint' });
    const row = { id: 'n' + t.length, created_at: new Date().toISOString(), ...body }; t.push(row); return res(201, [row]);
  }
  return res(200, []);
}

(async () => {
  const dom = new JSDOM(html, { url: 'https://fillols.test/', runScripts: 'dangerously', pretendToBeVisual: true,
    beforeParse(w) { w.supabase = fakeSupabase(); w.fetch = fakeFetch; w.alert = () => {}; w.confirm = () => true; w.prompt = () => '482913';
      w.HTMLElement.prototype.scrollTo = function(){}; w.HTMLElement.prototype.scrollIntoView = function(){ this.__vu = true; }; } });
  const w = dom.window, d = w.document;
  const vis = id => d.getElementById(id).classList.contains('active');
  const set = (id, v) => d.getElementById(id).value = v;
  await sleep(100);

  console.log('== Démarrage ==');
  ok(vis('screen-login'), 'sans session : écran de connexion');
  ok(!d.getElementById('screen-admin-login'), "l'écran « code admin » n'existe plus");

  console.log('== Inscription ==');
  w.goRegister();
  set('r-pseudo', XSS); set('r-tel', '06 11 11 11 11'); set('r-pin', '482913'); set('r-pin2', '482914');
  await w.doRegister();
  ok(/correspondent pas/.test(d.getElementById('r-err').textContent), 'PIN différents refusés');
  set('r-pin', '111111'); set('r-pin2', '111111'); await w.doRegister();
  ok(/trop simple/.test(d.getElementById('r-err').textContent), 'PIN trop simple refusé');
  set('r-pin', '482913'); set('r-pin2', '482913'); await w.doRegister(); await sleep(50);
  ok(db.users['33611111111@fillols-covoit.fr'], 'numéro 06… converti en identifiant 33611111111@…');
  ok(db.membres[0].tel === '+33611111111', 'numéro enregistré au format +33');
  ok(vis('screen-pending'), 'après inscription : écran « en attente »');

  console.log('== Validation par l\'admin, puis retour ==');
  db.membres[0].status = 'approved';
  await w.route(); await sleep(100);
  ok(vis('screen-app'), 'membre validé : app affichée');
  ok(d.getElementById('btn-admin-access').style.display === 'none', 'bouton Administration caché pour un membre');
  ok(calls.some(c => c.auth === 'Bearer tok-id-0'), 'les requêtes portent le jeton de session (plus la clé anonyme)');

  console.log('== Injection de code ==');
  db.annonces.push({ id: 'a1', type: 'propose', user_id: 'id-x', pseudo: XSS, tel: '+33622222222"onclick="x', origine: XSS, dest: 'Prades', date: null, heure: '', recur: [] });
  await w.renderCards(); await sleep(50);
  const cards = d.getElementById('cards-list');
  ok(cards.querySelectorAll('img').length === 0, 'aucune balise injectée dans la liste des annonces');
  ok(cards.textContent.includes('<img src=x'), 'le texte malveillant est affiché comme du texte inerte');
  ok(!w.__pwned, 'aucun code exécuté');
  ok(calls.some(c => c.path === 'rpc/purger_annonces_passees'), 'la purge passe par le serveur');

  console.log('== Publication ==');
  w.showTab('publier'); set('f-dest-sel', 'Prades'); set('f-orig-sel', 'Fillols');
  const tm = new Date(Date.now() + 86400000); set('f-date', tm.toISOString().slice(0,10));
  await w.publier(); await sleep(50);
  const post = calls.filter(c => c.method === 'POST' && c.path === 'annonces').pop();
  ok(post && !('pseudo' in post.body) && !('tel' in post.body), "l'app n'envoie plus pseudo ni téléphone (imposés par le serveur)");

  console.log('== Discussion : joindre un trajet ==');
  w.showTab('chat'); await sleep(50);
  ok(!d.getElementById('btn-trajet'), 'le bouton rond « + voiture » a disparu');
  ok(!d.getElementById('rapide').hidden, 'rangée « Joindre un trajet : Je propose / Je cherche » visible');
  set('msg-input', 'On se retrouve où ?'); w.majAidesSaisie();
  ok(!d.getElementById('rapide').hidden && d.getElementById('sugg').hidden, 'pendant l\'écriture sans trajet : rangée visible, pas de suggestion');
  set('msg-input', 'Je monte à Perpignan jeudi 8h30, 2 places'); w.majAidesSaisie();
  ok(!d.getElementById('sugg').hidden && d.getElementById('sugg').classList.contains('propose'), 'message qui ressemble à un trajet : suggestion « propose »');
  ok(d.getElementById('rapide').hidden, 'la rangée se cache quand la suggestion est là');
  w.joindreSuggestion();
  ok(d.getElementById('trajet-form').classList.contains('open') && d.getElementById('tf-dest').value === 'Perpignan' && d.getElementById('tf-heure').value === '08' && d.getElementById('tf-min').value === '30', 'Joindre : formulaire pré-rempli');
  ok(d.getElementById('tf-orig').classList.contains('devine') && !d.getElementById('tf-aide').hidden, 'départ deviné en pointillés, avec l\'aide');
  ok(d.getElementById('tf-publier').hidden, 'pas de bouton « Publier l\'annonce » en saisie normale');
  await w.sendMessage(); await sleep(50);
  const pa = calls.filter(c => c.method === 'POST' && c.path === 'annonces').pop();
  ok(pa && pa.body.dest === 'Perpignan' && pa.body.source_chat === true && pa.body.heure === '08:30', 'envoi : annonce publiée avec les bonnes valeurs');
  const pm = calls.filter(c => c.method === 'POST' && c.path === 'messages').pop();
  ok(pm && pm.body.annonce_id, 'le message est lié à l\'annonce');
  ok(!d.getElementById('trajet-form').classList.contains('open') && !d.getElementById('rapide').hidden, 'après envoi : formulaire fermé, rangée de retour');

  set('msg-input', "Le marché de Prades c'est mardi"); w.majAidesSaisie(); w.ignorerSuggestion();
  ok(d.getElementById('sugg').hidden, 'la croix ignore la suggestion');
  set('msg-input', ''); w.majAidesSaisie();

  console.log('== Discussion : transformer après coup ==');
  const ilYa = h => new Date(Date.now() - h * 3600e3).toISOString();
  db.messages.push(
    { id: 'm-moi', user_id: 'id-0', pseudo: 'Marie', texte: 'Je descends à Prades demain à 14h', annonce_id: null, annonces: null, created_at: ilYa(1) },
    { id: 'm-autre', user_id: 'id-x', pseudo: 'Jean', texte: 'Je descends à Prades demain à 14h', annonce_id: null, annonces: null, created_at: ilYa(1) },
    { id: 'm-vieux', user_id: 'id-0', pseudo: 'Marie', texte: 'Je descends à Prades demain à 14h', annonce_id: null, annonces: null, created_at: ilYa(72) },
    { id: 'm-banal', user_id: 'id-0', pseudo: 'Marie', texte: 'Merci à tous !', annonce_id: null, annonces: null, created_at: ilYa(1) });
  await w.loadChatMessages(); await sleep(50);
  const lien = id => !!d.querySelector('#msg-' + id + ' .transfo');
  ok(lien('m-moi'), 'mon message trajet sans carte : lien « Transformer en annonce »');
  ok(!lien('m-autre'), 'pas de lien sous le message de quelqu\'un d\'autre');
  ok(!lien('m-vieux'), 'pas de lien pour un trajet déjà passé (« demain » relu à la date du message)');
  ok(!lien('m-banal'), 'pas de lien pour un message ordinaire');
  d.querySelector('#msg-m-moi .transfo').click();
  ok(!d.getElementById('tf-titre').hidden && !d.getElementById('tf-publier').hidden && d.getElementById('tf-dest').value === 'Prades' && d.getElementById('tf-heure').value === '14', 'formulaire en mode transformation, pré-rempli');
  await w.publierTransfo(); await sleep(50);
  ok(calls.some(c => c.path === 'rpc/lier_annonce_message' && c.body.msg_id === 'm-moi'), 'rattachement via la fonction serveur');
  ok(!d.getElementById('trajet-form').classList.contains('open'), 'formulaire refermé après publication');

  console.log('== Lisibilité et navigation ==');
  const onglets = [...d.querySelectorAll('.tabs .tab')].map(x => x.id);
  ok(onglets.join(',') === 'tab-chat,tab-annonces,tab-profil', 'trois onglets : Discussion, Annonces, Profil');
  ok(!d.querySelector('.app-header').textContent.includes('↩'), "plus de ↩ dans l'en-tête");
  w.showTab('annonces'); d.querySelector('.btn-nouvelle').click();
  ok(d.getElementById('section-publier').classList.contains('active') && d.getElementById('tab-annonces').classList.contains('active'), '« Nouvelle annonce » ouvre le formulaire, onglet Annonces toujours actif');
  d.querySelector('.btn-retour').click();
  ok(d.getElementById('section-annonces').classList.contains('active'), '« Retour aux annonces »');
  ok(/Se déconnecter/.test(d.getElementById('section-profil').textContent), 'déconnexion dans le Profil');
  const html_ = d.documentElement;
  ok(!/t-petite|t-grande|t-tres/.test(html_.className), 'taille par défaut : Normale');
  w.choisirTaille('tres');
  ok(html_.classList.contains('t-tres') && w.localStorage.getItem('fc_taille_texte') === 'tres' && d.querySelector('.seg-taille .on').dataset.t === 'tres', 'Très grande : appliquée et mémorisée');
  w.choisirTaille('petite');
  ok(html_.classList.contains('t-petite') && !html_.classList.contains('t-tres'), 'Petite : une seule taille active');
  w.choisirTaille('normale');
  const css = [...d.querySelectorAll('style')].map(s => s.textContent).join('');
  ok(!/font-size:\s*(?:[0-9]|1[01])(?:\.\d+)?px/.test(css) && !/uppercase/.test(css), 'aucun texte fixe sous 12 px, aucune étiquette en capitales');
  ok(/html\.t-petite \{ font-size: 87\.5%/.test(css) && /html\.t-tres\s+\{ font-size: 125%/.test(css), 'quatre tailles : 14, 16, 18, 20 px (en % du réglage du téléphone)');

  console.log('== Annonces allégées ==');
  const demain = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  db.annonces.push({ id: 'a-jp', type: 'propose', user_id: 'id-jp', pseudo: 'Jean-Pierre', tel: '+33644444444', origine: 'Fillols', dest: 'Prades', date: demain, heure: '10:00', recur: [] },
                   { id: 'a-moi', type: 'cherche', user_id: 'id-0', pseudo: 'Marie', tel: '+33611111111', origine: 'Fillols', dest: 'Perpignan', date: demain, heure: '11:00', recur: [] });
  db.messages.push({ id: 'm-ann', user_id: 'id-jp', pseudo: 'Jean-Pierre', texte: 'Je descends demain', annonce_id: 'a-jp', annonces: null, created_at: new Date().toISOString() });
  w.showTab('annonces'); await sleep(80);
  const cJP = d.getElementById('annonce-a-jp'), cMoi = d.getElementById('annonce-a-moi');
  ok(cJP && cJP.querySelectorAll('.ico').length === 2 && !cJP.querySelector('.btn-action'), 'Appeler / Écrire en deux icônes');
  ok(cJP.querySelector('.lien') && !/via chat/.test(d.getElementById('cards-list').textContent), '« Voir dans la discussion » à la place de « via chat »');
  ok(cMoi.querySelector('.mien') && !cMoi.querySelector('.ico') && !cMoi.querySelector('.btn-del-full'), 'Mon annonce : mention, pas d\'icônes, plus de gros bouton rouge');
  cMoi.querySelector('.suppr').click(); await sleep(50);
  ok(calls.some(c => c.path === 'rpc/mettre_annonce_a_la_corbeille' && c.body.ann_id === 'a-moi'), 'Supprimer : effet immédiat (corbeille), sans « Confirmer ? »');
  const bloc = d.getElementById('annonce-a-moi');
  ok(bloc && bloc.classList.contains('card-supprimee') && /Annonce supprimée/.test(bloc.textContent) && d.activeElement && d.activeElement.textContent === 'Annuler', '« Annonce supprimée. Annuler » à la place de la carte, le focus va sur Annuler');
  d.activeElement.click(); await sleep(50);
  ok(calls.some(c => c.path === 'rpc/restaurer_annonce' && c.body.ann_id === 'a-moi'), 'Annuler : l\'annonce est rétablie');
  await w.loadChatMessages(); w.voirDansDiscussion('m-ann'); await sleep(50);
  ok(d.getElementById('section-chat').classList.contains('active') && d.getElementById('msg-m-ann'), '« Voir dans la discussion » : retour au message');

  console.log('== Bouton Répondre ==');
  db.messages.push(
    { id: 'm-ancien', ancien: true, user_id: 'id-jp', pseudo: 'Jean-Pierre', texte: 'Message de la semaine dernière', annonce_id: null, annonces: null, created_at: new Date(Date.now() - 7 * 864e5).toISOString() },
    { id: 'm-rep', user_id: 'id-jp', pseudo: 'Jean-Pierre', texte: 'Je reprécise', reponse_a: 'm-ancien', annonce_id: null, annonces: null, created_at: new Date().toISOString() },
    { id: 'm-orph', user_id: 'id-jp', pseudo: 'Jean-Pierre', texte: 'Réponse à un message effacé', reponse_a: 'm-efface', annonce_id: null, annonces: null, created_at: new Date().toISOString() });
  await w.loadChatMessages(); await sleep(50);
  const lignes = [...d.querySelectorAll('#chat-body .msg-row')];
  ok(lignes.length > 0 && lignes.every(r => r.querySelector('.rep')), `flèche Répondre à côté de toutes les bulles (${lignes.length})`);
  ok(calls.some(c => c.method === 'GET' && c.path === 'messages' && /id=in\.\([^)]*\bm-ancien\b/.test(c.q)), 'message cité plus ancien : demandé au serveur par son id');
  ok(d.querySelector('#msg-m-rep .quote').textContent.includes('semaine dernière'), 'citation affichée : « ' + d.querySelector('#msg-m-rep .quote span').textContent + ' »');
  ok(d.querySelector('#msg-m-orph .quote').textContent.includes('supprimé ou trop ancien'), 'message cité effacé : mention claire');
  d.querySelector('#msg-m-ann .rep').click();
  ok(!d.getElementById('reponse').hidden && /Jean-Pierre/.test(d.getElementById('reponse-qui').textContent), 'Répondre : barre de citation au-dessus du champ');
  set('msg-input', 'Je veux bien une place'); await w.sendMessage(); await sleep(50);
  const env = calls.filter(c => c.method === 'POST' && c.path === 'messages').pop();
  ok(env && env.body.reponse_a === 'm-ann', 'message envoyé avec la référence du message cité');
  const derniere = [...d.querySelectorAll('#chat-body .msg-row')].pop();
  ok(derniere.querySelector('.quote') && d.getElementById('reponse').hidden, 'la bulle affiche la citation, la barre se ferme');
  set('msg-input', 'Sans réponse'); await w.sendMessage(); await sleep(50);
  ok(!('reponse_a' in calls.filter(c => c.method === 'POST' && c.path === 'messages').pop().body), 'message ordinaire : pas de référence envoyée');

  console.log('== Toucher un trajet dans la discussion ==');
  const ann = db.annonces.find(a => a.id === 'a-jp');
  db.messages.push(
    { id: 'm-saut', user_id: 'id-jp', pseudo: 'Jean-Pierre', texte: 'Qui descend ?', annonce_id: 'a-jp', annonces: ann, created_at: new Date().toISOString() },
    { id: 'm-dispa', user_id: 'id-jp', pseudo: 'Jean-Pierre', texte: 'Trajet annulé depuis', annonce_id: 'a-dispa', annonces: { id: 'a-dispa', type: 'cherche', origine: 'Fillols', dest: 'Perpignan', date: ann.date, heure: '09:00' }, created_at: new Date().toISOString() });
  await w.loadChatMessages(); w.showTab('chat');
  latence = 300;                                   // réseau lent : chaque requête met 0,3 s
  const t0 = Date.now(); await w.renderCards(); const duree = Date.now() - t0;
  ok(duree < 700, `liste chargée en ${duree} ms avec 0,3 s par requête : requêtes en parallèle`);
  w.setFilter('cherche'); await w.renderCards();   // un filtre qui cacherait l'annonce
  w.showTab('chat');
  d.querySelector('#msg-m-saut .bubble-annonce').click();
  await sleep(1500);
  const cible = d.getElementById('annonce-a-jp');
  ok(d.getElementById('section-annonces').classList.contains('active'), 'onglet Annonces ouvert');
  ok(cible && cible.__vu, 'réseau lent : la page défile jusqu\'à l\'annonce');
  ok(cible && cible.querySelectorAll('.ico').length === 2, 'Appeler / Écrire à portée de doigt');
  ok(w.curFilter === 'tout' || d.querySelector('.filter-btn.fa'), 'le filtre « Cherche » est retiré pour montrer l\'annonce');
  w.showTab('chat');
  d.querySelector('#msg-m-dispa .bubble-annonce').click();
  await sleep(1500);
  ok(/plus disponible/.test(d.getElementById('toast').textContent), 'annonce disparue : « Cette annonce n\'est plus disponible »');
  latence = 0;

  console.log('== Réseau de montagne ==');
  w.showTab('chat'); await sleep(50);
  const cleB = 'fc_brouillon_' + 'id-0', cleF = 'fc_file_envoi_' + 'id-0';
  const inp = d.getElementById('msg-input');
  inp.value = 'Brouillon en cours'; inp.dispatchEvent(new w.Event('input'));
  ok(w.localStorage.getItem(cleB) === 'Brouillon en cours', 'le message en cours d\'écriture est gardé à chaque frappe');
  inp.value = ''; w.restaurerBrouillon();
  ok(inp.value === 'Brouillon en cours', 'il est restauré à la réouverture de la discussion');
  reseauCoupe = true;
  set('msg-input', 'Envoyé dans la montagne'); await w.sendMessage(); await sleep(50);
  const file = JSON.parse(w.localStorage.getItem(cleF) || '[]');
  const enAttente = file[0] && d.getElementById('msg-' + file[0].id);
  ok(file.length === 1 && file[0].texte === 'Envoyé dans la montagne', 'sans réseau : le message attend dans la file');
  ok(enAttente && /En attente du réseau/.test(enAttente.querySelector('.msg-etat').textContent), 'sa bulle s\'affiche avec « En attente du réseau »');
  ok(d.getElementById('msg-input').value === '' && !w.localStorage.getItem(cleB), 'la saisie est libérée, le brouillon effacé');
  ok(!d.getElementById('hors-ligne').hidden, 'bandeau « Hors connexion » affiché');
  reseauCoupe = false;
  w.dispatchEvent(new w.Event('online')); await sleep(150);
  const partis = calls.filter(c => c.method === 'POST' && c.path === 'messages' && c.body.id === file[0].id).length;
  ok(partis === 1 && !JSON.parse(w.localStorage.getItem(cleF) || '[]').length, 'retour du réseau : le message part tout seul, la file se vide');
  ok(d.getElementById('msg-' + file[0].id) && !d.getElementById('msg-' + file[0].id).querySelector('.msg-etat'), 'la bulle devient un message normal');
  ok(d.getElementById('hors-ligne').hidden, 'bandeau masqué');
  // réponse perdue : le serveur a reçu le message mais le téléphone ne le sait pas
  const dejaRecu = { id: 'ffffffff-ffff-4fff-8fff-ffffffffffff', texte: 'Déjà reçu par le serveur', annonce: null, reponse_a: null, cree: new Date().toISOString() };
  db.messages.push({ id: dejaRecu.id, user_id: 'id-0', pseudo: 'Marie', texte: dejaRecu.texte, annonce_id: null, annonces: null, created_at: dejaRecu.cree });
  w.localStorage.setItem(cleF, JSON.stringify([dejaRecu]));
  await w.viderFileEnvoi(); await sleep(50);
  ok(db.messages.filter(m => m.id === dejaRecu.id).length === 1 && !JSON.parse(w.localStorage.getItem(cleF) || '[]').length, 'renvoi d\'un message déjà reçu : aucun doublon, file vidée');
  // trajet joint hors réseau : l'annonce et le message partent ensemble au retour
  reseauCoupe = true;
  w.ouvrirTF({ type: 'propose', orig: 'Fillols', dest: 'Prades' }); set('msg-input', 'Je descends'); await w.sendMessage(); await sleep(50);
  const env2 = JSON.parse(w.localStorage.getItem(cleF) || '[]')[0];
  ok(env2 && env2.annonce && env2.annonce.dest === 'Prades', 'trajet joint hors réseau : gardé avec le message');
  reseauCoupe = false; await w.viderFileEnvoi(); await sleep(50);
  ok(db.annonces.some(a => a.id === env2.annonce.id) && db.messages.some(m => m.id === env2.id && m.annonce_id === env2.annonce.id), 'au retour : annonce publiée et message lié');
  w.dispatchEvent(new w.Event('offline')); ok(!d.getElementById('hors-ligne').hidden, 'perte du réseau signalée par le téléphone : bandeau');
  w.dispatchEvent(new w.Event('online')); ok(d.getElementById('hors-ligne').hidden, 'retour signalé : bandeau masqué');

  console.log('== Heure de Paris (bugs n° 1 et n° 3) ==');
  // Ces tests passent quel que soit le fuseau du téléphone (voir TZ=… dans la note)
  const utc = s => Date.parse(s);
  const dms = (date, heure) => w.annonceDateMs({ date, heure });
  ok(dms('2026-11-07', '08:00') === utc('2026-11-07T07:00:00Z'), 'hiver : départ 8 h à Paris = 7 h en temps universel');
  ok(dms('2026-07-07', '08:00') === utc('2026-07-07T06:00:00Z'), 'été : départ 8 h à Paris = 6 h en temps universel');
  ok(dms('2026-03-29', '08:00') === utc('2026-03-29T06:00:00Z') && dms('2026-10-25', '08:00') === utc('2026-10-25T07:00:00Z'), "jours de changement d'heure : calcul juste");
  ok(dms('2026-11-07', '') === utc('2026-11-07T22:59:00Z'), 'sans heure : comptée jusqu\'à 23 h 59, comme le serveur');
  const minuitTrente = utc('2026-11-06T23:30:00Z');           // 0 h 30 le 7 novembre à Paris
  ok(typeof w.jourParis === 'function' && w.jourParis(0, minuitTrente) === '2026-11-07' && w.jourParis(1, minuitTrente) === '2026-11-08', "0 h 30 : « aujourd'hui » est bien le 7, « demain » le 8");
  ok(typeof w.jourParis === 'function' && w.jourParis(0, utc('2026-07-06T22:30:00Z')) === '2026-07-07', "0 h 30 en été : bonne date");
  const det = w.detecterTrajet('Je descends à Prades demain 8h', new Date(minuitTrente));
  ok(det && det.date === '2026-11-08', 'message de 0 h 30 « demain » : le 8 (trouvé : ' + (det && det.date) + ')');
  // Cartes : grisée seulement une fois l'heure passée
  const pp = ms => { const f = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(ms)); return { date: f.slice(0, 10), heure: f.slice(11, 16) }; };
  const ilYa30 = pp(Date.now() - 30 * 60e3), dans30 = pp(Date.now() + 30 * 60e3), auj = pp(Date.now());
  db.annonces.push({ id: 'h-passe', type: 'propose', user_id: 'id-jp', pseudo: 'JP', tel: '+33644444444', origine: 'Fillols', dest: 'Prades', ...ilYa30, recur: [] },
                   { id: 'h-futur', type: 'propose', user_id: 'id-jp', pseudo: 'JP', tel: '+33644444444', origine: 'Fillols', dest: 'Prades', ...dans30, recur: [] },
                   { id: 'h-sans', type: 'cherche', user_id: 'id-jp', pseudo: 'JP', tel: '+33644444444', origine: 'Fillols', dest: 'Prades', date: auj.date, heure: '', recur: [] });
  w.setFilter('tout'); await w.renderCards(); await sleep(50);
  const carte = id => d.getElementById('annonce-' + id);
  ok(carte('h-passe') && carte('h-passe').classList.contains('parti'), 'départ il y a 30 min : carte grisée');
  ok(carte('h-futur') && !carte('h-futur').classList.contains('parti'), 'départ dans 30 min : carte normale');
  ok(carte('h-sans') && !carte('h-sans').classList.contains('parti'), "sans heure, aujourd'hui : visible et normale toute la journée");
  db.annonces = db.annonces.filter(a => !a.id.startsWith('h-'));
  // Publier pour aujourd'hui sans heure : accepté
  w.showTab('publier'); set('f-dest-sel', 'Prades'); set('f-orig-sel', 'Fillols'); set('f-date', auj.date);
  d.getElementById('f-heure-h').value = ''; d.getElementById('f-heure-m').value = '';
  const avantPub = calls.filter(c => c.method === 'POST' && c.path === 'annonces').length;
  await w.publier(); await sleep(50);
  ok(calls.filter(c => c.method === 'POST' && c.path === 'annonces').length === avantPub + 1, "publier pour aujourd'hui sans heure : accepté");
  ok(d.getElementById('f-date').min === w.jourParis(0) && d.getElementById('f-date').max === w.jourParis(15), 'calendrier : de aujourd\'hui (Paris) à 15 jours');

  console.log('== Mêmes règles pour toute annonce (bug n° 2) ==');
  const nbPost = () => calls.filter(c => c.method === 'POST' && c.path === 'annonces').length;
  const msgToast = () => d.getElementById('toast').textContent;
  // Depuis la v14, une erreur de saisie reste affichée au-dessus du bouton du formulaire
  const msgErr = k => { const e = d.getElementById('err-' + k); return e && !e.hidden ? e.textContent : ''; };
  const opts = id => [...d.getElementById(id).options].map(o => o.value).filter(Boolean);
  ok(opts('tf-heure')[0] === '05' && opts('tf-heure').pop() === '22' && opts('f-heure-h')[0] === '05', 'heures de 5 h à 22 h dans les deux formulaires');
  ok(opts('tf-min').join() === '00,15,30,45' && opts('f-heure-m').join() === '00,15,30,45', 'minutes au quart d\'heure dans les deux formulaires');
  w.showTab('chat'); w.clearTrajet(); w.ouvrirTF({ type: 'propose' });
  ok(d.getElementById('tf-date').min === w.jourParis(0) && d.getElementById('tf-date').max === w.jourParis(15), 'discussion : calendrier de aujourd\'hui à 15 jours');
  const libreDest = d.getElementById('tf-dest-libre');
  ok(libreDest.hidden, '« Autre lieu » : champ caché au départ');
  set('tf-dest', 'Autre'); d.getElementById('tf-dest').dispatchEvent(new w.Event('change'));
  ok(!libreDest.hidden && d.activeElement === libreDest, '« Autre… » choisi : le champ apparaît et reçoit le focus');
  set('msg-input', 'Je descends'); let n0 = nbPost(); await w.sendMessage(); await sleep(30);
  ok(nbPost() === n0 && msgErr('chat') === 'Écrivez le nom du lieu.' && d.getElementById('msg-input').value === 'Je descends', 'lieu vide : refusé, le message reste dans le champ');
  libreDest.value = '  Vinça '; n0 = nbPost(); await w.sendMessage(); await sleep(50);
  const pv = calls.filter(c => c.method === 'POST' && c.path === 'annonces').pop();
  ok(nbPost() === n0 + 1 && pv.body.dest === 'Vinça' && pv.body.source_chat === true, 'lieu écrit librement : publié tel quel (« Vinça »), plus jamais « Autre »');
  const essaiChat = async (reglage, attendu, label) => {
    w.ouvrirTF({ type: 'cherche' }); reglage(); set('msg-input', 'Essai'); const n = nbPost(); await w.sendMessage(); await sleep(30);
    ok(nbPost() === n && msgErr('chat') === attendu, label + ' : « ' + msgErr('chat') + ' »');
  };
  await essaiChat(() => set('tf-date', w.jourParis(16)), 'Choisissez une date dans les 15 prochains jours.', 'discussion, dans 16 jours');
  await essaiChat(() => { set('tf-date', w.jourParis(-1)); }, "La date et l'heure sont déjà passées.", 'discussion, date passée');
  await essaiChat(() => set('tf-dest', 'Fillols'), 'Départ et arrivée identiques.', 'discussion, même lieu');
  await essaiChat(() => { set('tf-orig', 'Autre'); w.libreTF('orig'); d.getElementById('tf-orig-libre').value = 'prades'; }, 'Départ et arrivée identiques.', 'discussion, même lieu écrit en minuscules');
  w.clearTrajet(); set('msg-input', '');
  w.ouvrirTF({ type: 'propose', orig: 'Fillols', dest: 'Prades' }); set('tf-orig', 'Autre'); w.libreTF('orig'); d.getElementById('tf-orig-libre').value = 'Vinça';
  w.swapTrajet();
  ok(d.getElementById('tf-dest').value === 'Autre' && d.getElementById('tf-dest-libre').value === 'Vinça' && d.getElementById('tf-orig').value === 'Prades' && d.getElementById('tf-orig-libre').hidden, 'inverser : le lieu écrit change de côté');
  w.clearTrajet();
  // « + Publier »
  w.showTab('publier'); set('f-orig-sel', 'Fillols'); set('f-dest-sel', '__free__'); w.toggleFree('dest'); set('f-dest-free', ''); set('f-date', w.jourParis(1));
  n0 = nbPost(); await w.publier(); await sleep(30);
  ok(nbPost() === n0 && msgErr('publier') === 'Écrivez le nom du lieu.', '« + Publier », lieu vide : refusé (avant : publié sous le nom « ? »)');
  set('f-dest-sel', 'Prades'); w.toggleFree('dest'); set('f-date', w.jourParis(16));
  n0 = nbPost(); await w.publier(); await sleep(30);
  ok(nbPost() === n0 && msgErr('publier') === 'Choisissez une date dans les 15 prochains jours.', '« + Publier », dans 16 jours : refusé');
  // « Transformer en annonce »
  const rowT = { id: 'm-transfo2', user_id: 'id-0', texte: 'Je descends à Prades à 14h', created_at: new Date().toISOString() };
  w.ouvrirTF({ type: 'propose', orig: 'Fillols', dest: 'Prades' }, {}, rowT); set('tf-date', w.jourParis(-1));
  n0 = nbPost(); await w.publierTransfo(); await sleep(30);
  ok(nbPost() === n0 && msgErr('transfo') === "La date et l'heure sont déjà passées.", '« Transformer en annonce », date passée : refusé');
  w.clearTrajet();
  // La base refuse (trajet devenu passé pendant l'attente du réseau) : choix A
  w.showTab('chat'); refusAnnonce = 'trajet_passe';
  w.ouvrirTF({ type: 'propose', orig: 'Fillols', dest: 'Prades' }); set('msg-input', 'Qui veut venir ?');
  await w.sendMessage(); await sleep(80);
  const envA = calls.filter(c => c.method === 'POST' && c.path === 'messages').pop();
  ok(envA && envA.body.texte === 'Qui veut venir ?' && envA.body.annonce_id === null, 'trajet refusé par la base : le message part quand même, sans trajet');
  const etatA = d.querySelector('#msg-' + envA.body.id + ' .msg-etat');
  ok(etatA && /Trajet non publié/.test(etatA.textContent) && !etatA.classList.contains('echec'), 'mention « Trajet non publié… » sous le message');
  w.ouvrirTF({ type: 'propose', orig: 'Fillols', dest: 'Prades' }); set('msg-input', '');
  const nMsg = calls.filter(c => c.method === 'POST' && c.path === 'messages').length;
  await w.sendMessage(); await sleep(80);
  const etatB = [...d.querySelectorAll('#chat-body .msg-etat.echec')].pop();
  ok(calls.filter(c => c.method === 'POST' && c.path === 'messages').length === nMsg && etatB && /Non envoyé/.test(etatB.textContent) && !etatB.querySelector('button'), 'trajet seul refusé : « Non envoyé », sans bouton Réessayer inutile');
  refusAnnonce = 'lieux_identiques'; w.ouvrirTF({ type: 'propose', orig: 'Fillols', dest: 'Prades' }); set('msg-input', 'Autre refus');
  await w.sendMessage(); await sleep(80);
  ok(/Départ et arrivée identiques/.test([...d.querySelectorAll('#chat-body .msg-etat.echec')].pop().textContent), 'autre refus de la base : traduit en français, pas de code brut');
  refusAnnonce = null;

  console.log('== Trajet qui n\'existe plus (bug n° 5) ==');
  const maintenantIso = new Date().toISOString();
  db.messages.push(
    { id: 'm-vide', user_id: 'id-jp', pseudo: 'Jean-Pierre', texte: null, annonce_id: null, annonces: null, created_at: maintenantIso },
    { id: 'm-corb', user_id: 'id-0', pseudo: 'Marie', texte: null, annonce_id: 'a-corbeille', annonces: null, created_at: maintenantIso },
    { id: 'm-cite', user_id: 'id-jp', pseudo: 'Jean-Pierre', texte: 'Tu pars toujours ?', reponse_a: 'm-vide', annonce_id: null, annonces: null, created_at: maintenantIso });
  await w.loadChatMessages(); await sleep(50);
  const bulle = id => d.querySelector('#msg-' + id + ' .bubble');
  const PLUS_EN_LIGNE = "Ce trajet n'est plus en ligne.";
  ok(bulle('m-vide') && bulle('m-vide').textContent.trim() === PLUS_EN_LIGNE, 'trajet supprimé : « ' + PLUS_EN_LIGNE + ' » au lieu d\'une bulle vide');
  ok(bulle('m-corb') && bulle('m-corb').textContent.trim() === PLUS_EN_LIGNE, 'trajet dans la corbeille : même mention');
  ok(!d.querySelector('#msg-m-vide .rep') && !d.querySelector('#msg-m-corb .rep'), 'pas de flèche Répondre sur ces bulles');
  ok(d.querySelector('#msg-m-vide .msg-author') && d.querySelector('#msg-m-vide .msg-time'), 'auteur et heure restent affichés');
  ok(d.querySelector('#msg-m-cite .quote span').textContent === PLUS_EN_LIGNE, 'une réponse à ce message cite « ' + PLUS_EN_LIGNE + ' »');
  ok(d.querySelector('#msg-m-cite .rep'), 'les autres messages gardent leur flèche');
  d.querySelector('#msg-m-cite .quote').click(); await sleep(150);
  ok(/solid/.test(d.querySelector('#msg-m-vide .bubble').style.outline), 'toucher une citation ramène au message cité et le met en évidence');
  db.messages = db.messages.filter(m => !['m-vide', 'm-corb', 'm-cite'].includes(m.id));

  console.log('== Repérage de trajet (bug n° 12) ==');
  const vendredi10h = new Date('2026-11-06T09:00:00Z');   // vendredi 6 novembre, 10 h à Paris
  const rep = s => w.detecterTrajet(s, vendredi10h);
  let r = rep('Je descends à Prades demain soir');
  ok(r && r.heure === '18' && r.min === '00' && r.devine.heure, '« demain soir » : 18 h, à vérifier');
  r = rep('Je monte de Perpignan cet après-midi');
  ok(r && r.heure === '14' && r.devine.heure, '« cet après-midi » : 14 h, à vérifier');
  r = rep('Je descends à Prades demain matin');
  ok(r && r.heure === '08' && r.devine.heure, '« demain matin » : 8 h, à vérifier');
  r = rep('Je descends à Prades demain midi');
  ok(r && r.heure === '12' && !r.devine.heure, '« midi » : 12 h, lue dans le message');
  r = rep('Je descends à Prades demain matin à 7h15');
  ok(r && r.heure === '07' && r.min === '15' && !r.devine.heure, 'une heure écrite l\'emporte sur « matin »');
  r = rep('Je pars pour Perpignan à 23h');
  ok(r && r.heure === null && r.heureHorsPlage && r.devine.heure, '« 23h » : heure laissée vide, à vérifier');
  r = rep('Je pars à Perpignan à 4h30');
  ok(r && r.heure === null && r.date === '2026-11-07', '« 4h30 » à 10 h : vide, et le jour deviné reste demain');
  ok(rep('Le marché de Prades le matin') === null, 'règle de déclenchement inchangée : « le matin » seul ne suffit pas');
  ok(rep("Le marché de Prades c'est mardi") !== null, 'règle de déclenchement inchangée : lieu + jour suffit toujours (choix maintenu)');
  w.showTab('chat');
  w.ouvrirTF(rep('Je pars pour Perpignan à 23h'), rep('Je pars pour Perpignan à 23h').devine);
  ok(d.getElementById('tf-heure').value === '' && d.getElementById('tf-heure').classList.contains('devine'), 'formulaire : heure hors plage vide et en pointillés');
  r = rep('Je descends à Prades demain soir'); w.ouvrirTF(r, r.devine);
  ok(d.getElementById('tf-heure').value === '18' && d.getElementById('tf-heure').classList.contains('devine'), 'formulaire : 18 h pré-remplie, en pointillés');
  w.clearTrajet();
  // Une seule liste de lieux
  const vals = id => [...d.getElementById(id).options].map(o => o.value).join();
  ok(vals('tf-orig') === 'Fillols,Prades,Perpignan,Autre' && vals('tf-dest') === vals('tf-orig'), 'discussion : lieux tirés de la liste unique');
  ok(vals('f-orig-sel') === 'Fillols,Prades,Perpignan,__free__' && vals('f-dest-sel') === vals('f-orig-sel'), '« Nouvelle annonce » : mêmes lieux');
  ok([...d.querySelectorAll('.notif-chip')].map(b => b.dataset.dest).join() === 'Fillols,Prades,Perpignan,Autre', 'critères : mêmes lieux, plus « Autre »');

  console.log('== Critères des alertes (bug n° 6) ==');
  const P6 = o => Object.assign({ annonces: true, types: ['propose', 'cherche'], dests: ['Prades'] }, o);
  const A6 = o => Object.assign({ type: 'propose', user_id: 'id-autre', origine: 'Fillols', dest: 'Prades' }, o);
  const m6 = w.annonceMatchesPrefs;
  ok(m6(A6(), P6()), 'lieu coché = destination : « Fillols → Prades » correspond à Prades');
  ok(!m6(A6({ origine: 'Prades', dest: 'Fillols' }), P6()), 'le départ ne compte pas : « Prades → Fillols » ne correspond pas à Prades');
  ok(m6(A6({ dest: ' prades ' }), P6()), 'destination écrite à la main « prades » : reconnue comme Prades');
  ok(!m6(A6({ dest: 'Vinça' }), P6()) && m6(A6({ dest: 'Vinça' }), P6({ dests: ['Prades', 'Autre'] })), '« Autre lieu » = tout lieu hors de la liste');
  ok(!m6(A6(), P6({ dests: ['Autre'] })), '« Autre lieu » ne prend pas les lieux de la liste');
  ok(!m6(A6(), P6({ dests: [] })), 'aucun lieu coché : aucune annonce (avant : toutes)');
  ok(!m6(A6(), P6({ annonces: false })), '« Nouvelles annonces » éteint : rien');
  ok(!m6(A6({ type: 'cherche' }), P6({ types: ['propose'] })), 'type non coché : rien');
  ok(!m6(A6({ user_id: 'id-0' }), P6()), 'ses propres annonces : jamais');
  // Sur le serveur, avec reprise unique des réglages du téléphone
  db.preferences_notif = [];
  w.localStorage.setItem('fc_notif_prefs', JSON.stringify({ annonces: true, dests: ['Perpignan'], types: ['cherche'] }));
  let p6 = await w.chargerPrefsNotif();
  const ligne6 = db.preferences_notif.find(r => r.user_id === 'id-0');
  ok(ligne6 && ligne6.annonces === true && ligne6.dests.join() === 'Perpignan' && ligne6.types.join() === 'cherche', 'première fois : réglages du téléphone repris et envoyés au serveur');
  ok(w.localStorage.getItem('fc_notif_prefs') === null, 'puis effacés du téléphone');
  w.localStorage.setItem('fc_notif_prefs', JSON.stringify({ dests: ['Fillols'] }));
  p6 = await w.chargerPrefsNotif();
  ok(p6.dests.join() === 'Perpignan', 'ensuite, le serveur fait foi : le téléphone est ignoré');
  w.localStorage.removeItem('fc_notif_prefs');
  // Profil
  w.showTab('profil'); await sleep(60);
  ok(!d.getElementById('notif-criteres').hidden, 'critères affichés : « Nouvelles annonces » activé sur le serveur');
  ok(d.querySelector('.notif-chip[data-dest="Perpignan"]').classList.contains('on') && !d.querySelector('.notif-chip[data-dest="Prades"]').classList.contains('on'), 'les puces reflètent le serveur');
  w.toggleNotif('annonces');
  ok(d.getElementById('notif-criteres').hidden, '« Nouvelles annonces » éteint : critères masqués, et non pâlis');
  w.toggleNotif('annonces');
  d.querySelector('.notif-chip[data-dest="Prades"]').click();
  await w.saveNotifPrefs(); await sleep(30);
  const env6 = calls.filter(c => c.method === 'POST' && c.path === 'preferences_notif').pop();
  ok(env6 && /on_conflict=user_id/.test(env6.q) && env6.body.user_id === 'id-0' && env6.body.dests.includes('Prades'), 'Enregistrer : envoyé au serveur, en ajout ou mise à jour');
  ok(w.localStorage.getItem('fc_notif_prefs') === null, 'Enregistrer : rien écrit dans le téléphone');
  ok(d.getElementById('lbl-destination').textContent === 'Destination' && /Autre lieu/.test(d.querySelector('.notif-chip[data-dest="Autre"]').textContent), 'textes : « Destination » et « Autre lieu »');
  // Liste des annonces
  const passe6 = pp(Date.now() - 30 * 60e3);
  db.annonces.push(
    { id: 'c6-ok', type: 'cherche', user_id: 'id-jp', pseudo: 'JP', tel: '+33644444444', origine: 'Fillols', dest: 'Prades', date: w.jourParis(1), heure: '08:00', recur: [] },
    { id: 'c6-mien', type: 'cherche', user_id: 'id-0', pseudo: 'Moi', tel: '+33611111111', origine: 'Fillols', dest: 'Prades', date: w.jourParis(1), heure: '08:00', recur: [] },
    { id: 'c6-parti', type: 'cherche', user_id: 'id-jp', pseudo: 'JP', tel: '+33644444444', origine: 'Fillols', dest: 'Prades', ...passe6, recur: [] });
  w.showTab('annonces'); w.setFilter('tout'); await w.renderCards(); await sleep(60);
  const carte6 = id => d.getElementById('annonce-' + id);
  ok(carte6('c6-ok') && carte6('c6-ok').classList.contains('match'), 'annonce « Cherche » d\'un autre vers Prades : mise en avant');
  ok(carte6('c6-mien') && !carte6('c6-mien').classList.contains('match'), 'sa propre annonce : pas mise en avant');
  ok(carte6('c6-parti') && !carte6('c6-parti').classList.contains('match'), 'annonce déjà partie : pas mise en avant');
  db.annonces = db.annonces.filter(a => !a.id.startsWith('c6-'));

  console.log('== Les 100 messages les plus récents (bug n° 4) ==');
  const base4 = Date.now() + 60e3;
  for (let i = 1; i <= 120; i++) db.messages.push({ id: 'm4-' + String(i).padStart(3, '0'), user_id: 'id-jp', pseudo: 'Jean-Pierre',
    texte: 'Message ' + i, annonce_id: null, annonces: null, created_at: new Date(base4 + i * 60e3).toISOString() });
  w.showTab('chat'); await w.loadChatMessages(); await sleep(60);
  const lignes4 = [...d.querySelectorAll('#chat-body .msg-row')].map(e => e.id).filter(id => id.startsWith('msg-m4-'));
  ok(lignes4.length === 100, '120 messages : 100 affichés (trouvé : ' + lignes4.length + ')');
  ok(!d.getElementById('msg-m4-020') && d.getElementById('msg-m4-021'), 'les 20 plus anciens ne sont pas chargés');
  ok(lignes4[lignes4.length - 1] === 'msg-m4-120', 'le plus récent est bien chargé, en bas de la discussion');
  ok(lignes4.every((id, i) => i === 0 || id > lignes4[i - 1]), 'ordre chronologique conservé, du plus ancien au plus récent');
  const req4 = calls.filter(c => c.method === 'GET' && c.path === 'messages' && /limit=100/.test(c.q)).pop();
  ok(req4 && /order=created_at\.desc/.test(req4.q), 'requête : les 100 plus récents');
  db.messages = db.messages.filter(m => !m.id.startsWith('m4-'));
  await w.loadChatMessages(); await sleep(30);

  console.log('== Publier pour un proche ==');
  const dernierPost = () => calls.filter(c => c.method === 'POST' && c.path === 'annonces').pop();
  const sw = id => d.getElementById(id + '-proche').parentElement;
  w.showTab('publier'); set('f-orig-sel', 'Fillols'); set('f-dest-sel', 'Prades'); w.toggleFree('dest'); set('f-date', w.jourParis(1));
  ok(d.getElementById('pub-proche-aide').hidden && sw('pub').getAttribute('aria-checked') === 'false', '« Nouvelle annonce » : interrupteur éteint au départ, aide cachée');
  await w.publier(); await sleep(30);
  ok(dernierPost().body.pour_proche === false, 'sans l\'interrupteur : pour_proche = non');
  w.showTab('publier'); set('f-dest-sel', 'Prades'); w.toggleFree('dest'); set('f-date', w.jourParis(1));
  sw('pub').click(); w.majEtatsAria && w.majEtatsAria();
  ok(!d.getElementById('pub-proche-aide').hidden && sw('pub').getAttribute('aria-checked') === 'true', 'interrupteur activé : aide affichée, état annoncé aux lecteurs d\'écran');
  ok(d.querySelector('.recurrence-toggle:not(.proche-toggle)').getAttribute('aria-checked') === 'false', '« Trajet récurrent » garde son propre état');
  await w.publier(); await sleep(30);
  const pp1 = dernierPost().body;
  ok(pp1.pour_proche === true && Object.keys(pp1).every(k => !/nom|tel|pour_(?!proche)/.test(k)), '« Nouvelle annonce » : pour_proche = oui, aucun champ sur la personne aidée');
  w.showTab('publier'); await sleep(10);
  ok(d.getElementById('pub-proche-aide').hidden, 'après publication : interrupteur remis à zéro');
  // Discussion
  w.showTab('chat'); w.ouvrirTF({ type: 'cherche', orig: 'Fillols', dest: 'Prades' }); set('tf-date', w.jourParis(1));
  ok(d.getElementById('tf-proche-aide').hidden, 'discussion : interrupteur éteint à l\'ouverture');
  sw('tf').click(); set('msg-input', 'Pour ma voisine');
  await w.sendMessage(); await sleep(60);
  ok(dernierPost().body.pour_proche === true, 'trajet ajouté dans la discussion : pour_proche = oui');
  w.ouvrirTF({ type: 'cherche' });
  ok(d.getElementById('tf-proche-aide').hidden && !d.getElementById('tf-proche').classList.contains('on'), 'formulaire rouvert : interrupteur remis à zéro');
  w.clearTrajet();
  // Affichage
  db.annonces.push({ id: 'pr-1', type: 'cherche', user_id: 'id-jp', pseudo: 'Marie', tel: '+33644444444', origine: 'Fillols', dest: 'Perpignan', date: w.jourParis(2), heure: '09:00', recur: [], pour_proche: true },
                   { id: 'pr-2', type: 'propose', user_id: 'id-0', pseudo: 'Moi', tel: '+33611111111', origine: 'Fillols', dest: 'Prades', date: w.jourParis(2), heure: '10:00', recur: [], pour_proche: true });
  w.showTab('annonces'); w.setFilter('tout'); await w.renderCards(); await sleep(60);
  ok(/^Marie, pour un proche$/.test(d.querySelector('#annonce-pr-1 .card-author').textContent.trim()), 'carte : « Marie, pour un proche »');
  ok(/^Mon annonce, pour un proche$/.test(d.querySelector('#annonce-pr-2 .card-author').textContent.trim()), 'sa propre carte : « Mon annonce, pour un proche »');
  const ba = w.buildBubbleAnnonce(db.annonces.find(a => a.id === 'pr-1'));
  ok(/pour un proche/.test(ba.querySelector('.ba-details').textContent) && /pour un proche/.test(ba.getAttribute('aria-label')), 'carte de trajet dans une bulle : mention affichée et lue');
  db.annonces = db.annonces.filter(a => !a.id.startsWith('pr-'));
  // Mise en page validée : sur la même ligne que « Retirer le trajet », à sa gauche
  w.showTab('chat'); w.ouvrirTF({ type: 'propose' });
  const rangee13 = d.querySelector('#trajet-form .tf-actions');
  ok(rangee13.querySelector('.proche-toggle') && rangee13.querySelector('.tf-clear'), 'discussion : « Pour un proche » sur la ligne de « Retirer le trajet »');
  ok(rangee13.firstElementChild.classList.contains('proche-toggle') && rangee13.querySelector('.proche-toggle').compareDocumentPosition(rangee13.querySelector('.tf-clear')) & 4, '« Pour un proche » à gauche, « Retirer le trajet » à droite');
  w.clearTrajet();

  console.log('== Contacter depuis un ordinateur, numéros fixes ==');
  db.annonces.push(
    { id: 'c13-m', type: 'propose', user_id: 'id-jp', pseudo: 'Marie', tel: '+33612345678', origine: 'Fillols', dest: 'Prades', date: w.jourParis(1), heure: '08:30', recur: [] },
    { id: 'c13-f', type: 'cherche', user_id: 'id-jp', pseudo: 'Jean-Pierre', tel: '+33468051234', origine: 'Fillols', dest: 'Perpignan', date: w.jourParis(2), heure: '09:00', recur: [] },
    { id: 'c13-x', type: 'propose', user_id: 'id-jp', pseudo: XSS, tel: '+33622222222', origine: 'Fillols', dest: 'Prades', date: w.jourParis(1), heure: '10:00', recur: [] });
  w.showTab('annonces'); w.setFilter('tout'); await w.renderCards(); await sleep(60);
  const c13 = id => d.getElementById('annonce-' + id);
  const ouvert13 = () => d.getElementById('msg-overlay').classList.contains('open');
  ok(c13('c13-m').querySelector('button.ico[aria-label^="Écrire"]'), 'portable (06) : « Écrire » présent');
  ok(c13('c13-f').querySelector('a.ico') && !c13('c13-f').querySelector('button.ico[aria-label^="Écrire"]'), 'fixe (04) : « Appeler » seul, pas d\'« Écrire »');
  // Téléphone (pas de souris) : l'appel part directement
  const ev13 = { prevented: false, preventDefault() { this.prevented = true; } };
  ok(w.appeler(ev13, c13('c13-m').querySelector('a.ico')) === true && !ev13.prevented && !ouvert13(), 'sur téléphone : « Appeler » lance l\'appel, sans fenêtre');
  c13('c13-m').querySelector('button.ico[aria-label^="Écrire"]').click(); await sleep(20);
  ok(ouvert13() && d.getElementById('msg-num-bloc').hidden && d.querySelectorAll('#msg-options .msg-opt').length === 3, 'sur téléphone : « Écrire » propose SMS, WhatsApp et Signal (plus de Telegram), sans numéro affiché');
  w.closeMsgMenuForce();
  // Ordinateur (souris)
  w.matchMedia = () => ({ matches: true });
  const appel13 = c13('c13-m').querySelector('a.ico'); appel13.focus(); appel13.click(); await sleep(20);
  ok(ouvert13() && d.getElementById('msg-titre').textContent === 'Appeler Marie', 'sur ordinateur : « Appeler » ouvre la fenêtre « Appeler Marie »');
  ok(d.getElementById('msg-num').textContent === '06 12 34 56 78' && /Composez ce numéro/.test(d.getElementById('msg-num-aide').textContent), 'le numéro est écrit en grand : 06 12 34 56 78');
  const lien13 = d.getElementById('msg-appeler');
  ok(!lien13.hidden && lien13.getAttribute('href') === 'tel:+33612345678' && d.activeElement === lien13 && d.getElementById('msg-fermer').textContent === 'Fermer', 'lien « Appeler depuis cet ordinateur », qui reçoit le focus ; bouton « Fermer »');
  d.getElementById('msg-fermer').focus(); d.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
  ok(d.activeElement === lien13, 'Tab reste dans la fenêtre et ignore les éléments masqués');
  d.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  ok(!ouvert13() && d.activeElement === appel13, 'Échap ferme la fenêtre, le focus revient sur « Appeler »');
  c13('c13-m').querySelector('button.ico[aria-label^="Écrire"]').click(); await sleep(20);
  ok(!d.getElementById('msg-num-bloc').hidden && d.getElementById('msg-num').textContent === '06 12 34 56 78' && d.getElementById('msg-titre').textContent === 'Envoyer un message via', 'sur ordinateur : « Écrire » affiche aussi le numéro');
  ok(d.querySelectorAll('#msg-options .msg-opt').length === 3 && d.getElementById('msg-appeler').hidden && d.getElementById('msg-fermer').textContent === 'Annuler', '« Écrire » : les trois choix, sans le lien d\'appel, bouton « Annuler »');
  w.closeMsgMenuForce();
  c13('c13-x').querySelector('a.ico').click(); await sleep(20);
  ok(d.getElementById('msg-titre').textContent === 'Appeler ' + XSS && !d.querySelector('#msg-overlay img'), 'nom piégé : affiché comme du texte, rien d\'injecté');
  w.closeMsgMenuForce(); delete w.matchMedia;
  db.annonces = db.annonces.filter(a => !a.id.startsWith('c13-'));

  console.log('== Mode simplifié ==');
  const vue = () => d.getElementById('vue-simple');
  const titreS = () => (d.querySelector('#s-ecran h2') || {}).textContent || '';
  const coche = (nom, v) => { const r = d.querySelector(`#s-ecran input[name="s-${nom}"][value="${v}"]`); r.checked = true; r.dispatchEvent(new w.Event('change')); };
  db.annonces = db.annonces.filter(a => !a.id.startsWith('s14-'));
  w.showTab('profil'); await sleep(40);
  ok(vue().hidden && d.querySelector('#screen-app > .app-header') && !d.querySelector('#screen-app > .app-header').hidden, 'par défaut : affichage complet');
  d.getElementById('simple-switch').parentElement.click(); await sleep(20);
  ok(!vue().hidden && d.querySelector('#screen-app > .app-header').hidden && d.querySelector('#screen-app > .app-body').hidden, 'Profil > « Affichage simplifié » : onglets et discussion masqués');
  ok(w.localStorage.getItem('fc_mode_simple') === '1', 'réglage gardé dans cet appareil seulement (rien envoyé au serveur)');
  ok(/^Bonjour /.test(titreS()) && d.activeElement === d.querySelector('#s-ecran h2'), 'accueil : « Bonjour… », le focus va sur le titre');
  ok([...d.querySelectorAll('#s-ecran .gros-btn')].map(b => b.textContent.trim()).join(' | ') === 'Voir les trajets | Je cherche une place | Je propose une place', 'trois grands boutons');
  // Publier une demande, pas à pas
  w.sCommencer('cherche'); await sleep(10);
  ok(titreS() === 'Étape 1 sur 4D’où partez-vous ?' && d.querySelector('#s-ecran input[name="s-orig"][value="Fillols"]').checked, 'étape 1 : Fillols déjà choisi');
  w.sSuivant(); await sleep(10);
  ok(!d.querySelector('#s-ecran input[name="s-dest"][value="Fillols"]'), 'étape 2 : le lieu de départ n\'est plus proposé');
  w.sSuivant(); await sleep(10);
  const err14 = d.getElementById('s-erreur');
  ok(!err14.hidden && err14.getAttribute('role') === 'alert' && /Choisissez un lieu/.test(err14.textContent), 'sans choix : message qui reste, annoncé comme une alerte');
  coche('dest', 'Prades');
  ok(d.getElementById('s-erreur').hidden, 'un choix fait disparaître le message');
  w.sSuivant(); await sleep(10); coche('jour', w.jourParis(1)); w.sSuivant(); await sleep(10);
  ok(/À quelle heure voulez-vous partir/.test(titreS()), 'étape 4 (Je cherche) : une heure, en attendant « Quand ? »');
  d.getElementById('s-h').value = '08'; d.getElementById('s-m').value = '30'; w.sSuivant(); await sleep(10);
  ok(/Vous cherchez une place de Fillols à Prades, .+, à 8\u00a0h\u00a030\./.test(d.querySelector('.s-phrase').textContent), 'récapitulatif en une phrase');
  d.querySelector('#s-ecran [aria-label="Modifier : Jour"]').click(); await sleep(10);
  coche('jour', w.jourParis(2)); w.sSuivant(); await sleep(10);
  ok(/Dernière étape/.test(titreS()), '« Modifier » ramène au récapitulatif');
  let n14 = calls.filter(c => c.method === 'POST' && c.path === 'annonces').length;
  await w.sPublier(d.querySelector('#s-ecran .btn-main')); await sleep(30);
  const pub14 = calls.filter(c => c.method === 'POST' && c.path === 'annonces').pop();
  ok(calls.filter(c => c.method === 'POST' && c.path === 'annonces').length === n14 + 1 && pub14.body.type === 'cherche' && pub14.body.origine === 'Fillols' && pub14.body.dest === 'Prades' && pub14.body.date === w.jourParis(2) && pub14.body.heure === '08:30', 'publié : mêmes données qu\'une annonce ordinaire');
  ok(titreS() === 'C’est publié', 'écran de confirmation');
  // Proposer, vers un autre lieu, trop loin
  w.sCommencer('propose'); w.sSuivant(); await sleep(5); coche('dest', 'Autre'); d.getElementById('s-lieu').value = 'Vinça'; w.sSuivant(); await sleep(5);
  coche('jour', 'autre'); d.getElementById('s-date').value = w.jourParis(20); w.sSuivant(); await sleep(5);
  d.getElementById('s-h').value = '09'; w.sSuivant(); await sleep(5);
  n14 = calls.filter(c => c.method === 'POST' && c.path === 'annonces').length;
  await w.sPublier(d.querySelector('#s-ecran .btn-main')); await sleep(20);
  ok(calls.filter(c => c.method === 'POST' && c.path === 'annonces').length === n14 && /15 prochains jours/.test(d.getElementById('s-erreur').textContent), 'mêmes règles que partout : 16 jours ou plus refusé, message clair');
  // La liste des trajets
  const dem14 = w.jourParis(1);
  db.annonces.push(
    { id: 's14-r', type: 'propose', user_id: 'id-jp', pseudo: 'Jean-Pierre', tel: '+33644444444', origine: 'Fillols', dest: 'Prades', date: null, heure: '07:45', recur: ['Lun', 'Mar', 'Jeu'] },
    { id: 's14-m', type: 'propose', user_id: 'id-jp', pseudo: 'Marie', tel: '+33612345678', origine: 'Fillols', dest: 'Prades', date: dem14, heure: '08:30', recur: [] },
    { id: 's14-f', type: 'cherche', user_id: 'id-jp', pseudo: 'Claire', tel: '+33468051234', origine: 'Fillols', dest: 'Prades', date: dem14, heure: '', recur: [], pour_proche: true },
    { id: 's14-moi', type: 'cherche', user_id: 'id-0', pseudo: 'Moi', tel: '+33611111111', origine: 'Fillols', dest: 'Perpignan', date: dem14, heure: '10:00', recur: [] },
    { id: 's14-x', type: 'cherche', user_id: 'id-jp', pseudo: XSS, tel: '+33622222222', origine: 'Fillols', dest: 'Prades', date: dem14, heure: '11:00', recur: [] },
    { id: 's14-passe', type: 'propose', user_id: 'id-jp', pseudo: 'JP', tel: '+33644444444', origine: 'Fillols', dest: 'Prades', date: w.jourParis(-1), heure: '08:00', recur: [] });
  w.sAller('liste'); await sleep(60);
  const groupes14 = [...d.querySelectorAll('#s-ecran .s-jour')].map(e => e.textContent);
  ok(groupes14[0] === 'Chaque semaine' && groupes14.includes('Demain'), 'liste regroupée : « Chaque semaine » d\'abord, puis par jour');
  const art = id => d.getElementById('s-annonce-' + id);
  ok(art('s14-r').querySelector('.s-quand').textContent === 'Lundi, mardi et jeudi, 7\u00a0h\u00a045', 'trajet régulier : « Lundi, mardi et jeudi, 7 h 45 »');
  ok(art('s14-m').querySelector('.s-texte-annonce').textContent === 'Marie va de Fillols à Prades et propose une place.' && art('s14-m').querySelector('.s-quand').textContent === '8\u00a0h\u00a030', 'une phrase en clair, l\'heure en gros');
  ok(/^Appeler Marie$/.test(art('s14-m').querySelector('.s-btn-prim').textContent) && art('s14-m').querySelector('.s-btn-sec').textContent === 'Écrire à Marie' && art('s14-m').querySelector('.s-btn-sec').dataset.moyens === 'sms,whatsapp,signal', 'boutons écrits : « Appeler Marie », « Écrire à Marie » (tous ses moyens)');
  ok(art('s14-f').querySelector('.s-quand').textContent === 'Toute la journée' && /pour un proche/.test(art('s14-f').textContent) && !art('s14-f').querySelector('a.s-btn-sec'), 'sans heure : « Toute la journée » ; pour un proche ; fixe : pas de SMS');
  ok(art('s14-moi').querySelector('.s-texte-annonce').textContent === 'Vous cherchez une place de Fillols à Perpignan.' && /Retirer mon annonce/.test(art('s14-moi').textContent), 'sa propre annonce : « Vous cherchez… », « Retirer mon annonce »');
  ok(!art('s14-passe'), 'les trajets déjà partis ne sont pas affichés');
  ok(!d.querySelector('#s-ecran img') && art('s14-x').textContent.includes('<img'), 'nom piégé : affiché comme du texte');
  art('s14-moi').querySelector('button').click(); await sleep(30);
  ok(calls.some(c => c.path === 'rpc/mettre_annonce_a_la_corbeille' && c.body.ann_id === 's14-moi') && /Annonce retirée/.test(art('s14-moi').textContent) && d.activeElement.textContent === 'Annuler', 'Retirer : corbeille, puis « Annuler » qui reçoit le focus');
  // Ordinateur : le numéro s'affiche
  w.matchMedia = () => ({ matches: true });
  art('s14-m').querySelector('.s-btn-sec').click(); await sleep(10);
  ok(d.getElementById('msg-overlay').classList.contains('open') && d.getElementById('msg-num').textContent === '06 12 34 56 78' && /Envoyez un SMS/.test(d.getElementById('msg-num-aide').textContent), 'sur ordinateur : « Écrire à Marie »» affiche le numéro');
  w.closeMsgMenuForce(); delete w.matchMedia;
  // Réglages : revenir à l'affichage complet
  w.sAller('reglages'); await sleep(10);
  ok(d.querySelectorAll('#s-ecran .seg-taille button[data-t]').length === 4 && d.querySelectorAll('#s-ecran .seg-theme button').length === 3, 'réglages : la taille du texte et l\'apparence');
  [...d.querySelectorAll('#s-ecran .gros-btn')].find(b => /affichage complet/.test(b.textContent)).click(); await sleep(30);
  ok(vue().hidden && !d.querySelector('#screen-app > .app-body').hidden && w.localStorage.getItem('fc_mode_simple') === null && d.getElementById('section-profil').classList.contains('active'), '« Revenir à l\'affichage complet » : retour au Profil, réglage effacé');
  db.annonces = db.annonces.filter(a => !a.id.startsWith('s14-'));

  console.log('== Ce qui est caché reste caché ==');
  // Vérifié dans un vrai navigateur (le navigateur simulé des tests n'applique pas cette règle de façon fiable) :
  // on contrôle ici que la règle générale est bien présente dans le style.
  ok(/\[hidden\]\s*\{\s*display:\s*none\s*!important;?\s*\}/.test(d.querySelector('style').textContent), 'règle générale : un élément marqué caché reste caché (barres de réponse et de suggestion)');

  console.log('== Erreurs de saisie qui restent affichées (bug n° 13) ==');
  const errEl = k => d.getElementById('err-' + k);
  const visible13 = k => errEl(k) && !errEl(k).hidden;
  ok(['publier', 'chat', 'transfo', 'prenom', 'pin', 'alertes'].every(k => errEl(k) && errEl(k).getAttribute('role') === 'alert' && errEl(k).hidden), 'six zones d\'erreur, annoncées comme des alertes, cachées au départ');
  // Nouvelle annonce : au-dessus de « Publier l'annonce »
  w.showTab('publier'); await sleep(20);
  set('f-orig-sel', 'Fillols'); set('f-dest-sel', 'Fillols'); set('f-date', w.jourParis(1));
  d.getElementById('toast').textContent = 'témoin';
  await w.publier(); await sleep(20);
  ok(visible13('publier') && errEl('publier').textContent === 'Départ et arrivée identiques.' && d.getElementById('toast').textContent === 'témoin', 'Nouvelle annonce : erreur affichée sous le formulaire, plus dans le bandeau');
  ok(errEl('publier').nextElementSibling && errEl('publier').nextElementSibling.id === 'btn-publier', 'placée juste au-dessus de « Publier l\'annonce »');
  await sleep(3500);
  ok(visible13('publier'), 'toujours affichée après 3,5 secondes (le bandeau, lui, aurait disparu)');
  const destSel = d.getElementById('f-dest-sel'); destSel.value = 'Prades'; destSel.dispatchEvent(new w.Event('change', { bubbles: true }));
  ok(!visible13('publier'), 'disparaît dès qu\'on modifie un champ');
  set('f-dest-sel', 'Fillols'); await w.publier(); await sleep(10); w.showTab('annonces'); w.showTab('publier'); await sleep(10);
  ok(!visible13('publier'), 'ne réapparaît pas quand on rouvre le formulaire');
  // Discussion : au-dessus de la zone de saisie
  w.showTab('chat'); w.clearTrajet(); set('msg-input', ''); await w.sendMessage(); await sleep(10);
  ok(visible13('chat') && errEl('chat').textContent === 'Écrivez un message ou ajoutez un trajet' && errEl('chat').nextElementSibling.classList.contains('input-row'), 'discussion, message vide : erreur juste au-dessus de la zone de saisie');
  w.ouvrirTF({ type: 'propose' });
  ok(!visible13('chat'), 'ouvrir un trajet efface l\'erreur précédente : un seul message à la fois');
  set('msg-input', 'Essai'); set('tf-dest', 'Fillols'); await w.sendMessage(); await sleep(10);
  ok(visible13('chat') && errEl('chat').textContent === 'Départ et arrivée identiques.', 'trajet à compléter : même endroit, au-dessus de la flèche d\'envoi');
  const champ = d.getElementById('msg-input'); champ.value = 'Essai corrigé'; champ.dispatchEvent(new w.Event('input', { bubbles: true }));
  ok(!visible13('chat'), 'disparaît dès qu\'on écrit');
  w.clearTrajet(); set('msg-input', '');
  // Transformer en annonce : au-dessus de « Publier l'annonce »
  w.ouvrirTF({ type: 'propose', orig: 'Fillols', dest: 'Prades' }, {}, { id: 'm-t13', user_id: 'id-0', texte: 'Je descends', created_at: new Date().toISOString() });
  set('tf-dest', 'Fillols'); await w.publierTransfo(); await sleep(10);
  ok(visible13('transfo') && errEl('transfo').nextElementSibling.classList.contains('tf-actions'), 'Transformer en annonce : erreur au-dessus de « Publier l\'annonce »');
  w.clearTrajet();
  ok(!visible13('transfo'), 'retirer le trajet efface l\'erreur');
  // Profil
  w.showTab('profil'); await sleep(40);
  set('profil-pseudo', ''); await w.saveProfil(); await sleep(10);
  ok(visible13('prenom') && errEl('prenom').nextElementSibling.id === 'btn-save-profil', 'Profil, pseudo vide : erreur au-dessus de « Enregistrer »');
  const ps = d.getElementById('profil-pseudo'); ps.value = 'Marie'; ps.dispatchEvent(new w.Event('input', { bubbles: true }));
  ok(!visible13('prenom'), 'disparaît dès qu\'on écrit le pseudo');
  set('profil-pin', '12'); await w.changePin(); await sleep(10);
  ok(visible13('pin') && /6 chiffres/.test(errEl('pin').textContent) && errEl('pin').nextElementSibling.id === 'btn-save-pin', 'Profil, code incomplet : erreur au-dessus de « Changer mon code PIN »');
  set('profil-pin', '111111'); await w.changePin(); await sleep(10);
  ok(visible13('pin') && /trop simple/.test(errEl('pin').textContent), 'code trop simple : même endroit, message mis à jour');
  // Alertes : enregistrement impossible
  reseauCoupe = true; await w.saveNotifPrefs(); await sleep(20); reseauCoupe = false;
  ok(visible13('alertes') && /^Erreur/.test(errEl('alertes').textContent), 'Alertes, sans réseau : erreur au-dessus de « Enregistrer »');
  await w.saveNotifPrefs(); await sleep(20);
  ok(!visible13('alertes') && d.getElementById('toast').textContent === 'Préférences enregistrées', 'réussite : l\'erreur disparaît, la confirmation reste dans le bandeau');
  w.showTab('annonces'); w.showTab('profil'); await sleep(30);
  ok(!visible13('prenom') && !visible13('pin') && !visible13('alertes'), 'revenir sur le Profil repart sans erreur');

  console.log('== Admin ==');
  db.membres[0].role = 'admin'; await w.route(); await sleep(100);
  ok(d.getElementById('btn-admin-access').style.display === '', 'bouton Administration visible pour un admin');
  db.membres.push({ id: 'id-p', pseudo: XSS, tel: '+33633333333', role: 'member', status: 'pending' });
  w.openAdmin(); await sleep(100);
  ok(vis('screen-admin'), 'écran admin ouvert');
  ok(d.getElementById('pending-list').querySelectorAll('img').length === 0, 'pseudo malveillant inerte côté admin');
  await w.acceptUser('id-p');
  ok(calls.some(c => c.path === 'rpc/admin_valider_membre' && c.body.uid === 'id-p'), 'validation via la fonction serveur');
  await w.resetPin('id-p');
  ok(calls.some(c => c.path === 'rpc/admin_reinit_pin' && c.body.pin === '482913'), 'réinitialisation de PIN via la fonction serveur');
  w.backToApp(); await sleep(100);
  ok(vis('screen-app'), "retour à l'app depuis l'admin");

  console.log('== Déconnexion / reconnexion ==');
  await w.doLogout();
  ok(vis('screen-login') && calls.includes('signOut'), 'déconnexion : session fermée, écran de connexion');
  set('l-tel', '+33611111111'); set('l-pin', '000001'); await w.doLogin();
  ok(/incorrect/.test(d.getElementById('l-err').textContent), 'mauvais PIN : message « incorrect »');
  set('l-pin', '482913'); await w.doLogin(); await sleep(100);
  ok(vis('screen-app'), 'bon PIN : connexion');

  console.log('== Apparence : comme le téléphone, clair ou sombre ==');
  const html16 = d.documentElement;
  const pressé = () => [...d.querySelectorAll('#section-profil .seg-theme button')].filter(b => b.getAttribute('aria-pressed') === 'true').map(b => b.dataset.th).join();
  w.showTab('profil'); await sleep(30);
  ok(!html16.hasAttribute('data-theme') && pressé() === 'auto', 'par défaut : « Comme le téléphone », aucun thème imposé');
  const tailleAvant = d.querySelector('#section-profil .seg-taille button[data-t].on').dataset.t;
  w.choisirTheme('sombre');
  ok(html16.getAttribute('data-theme') === 'dark' && w.localStorage.getItem('fc_theme') === 'sombre' && pressé() === 'sombre', '« Sombre » : thème sombre imposé, gardé dans l\'appareil');
  ok(d.querySelector('#section-profil .seg-taille button[data-t].on').dataset.t === tailleAvant, 'la taille du texte n\'est pas touchée');
  w.choisirTheme('clair');
  ok(html16.getAttribute('data-theme') === 'light' && w.localStorage.getItem('fc_theme') === 'clair' && pressé() === 'clair', '« Clair » : thème clair imposé');
  w.choisirTheme('auto');
  ok(!html16.hasAttribute('data-theme') && w.localStorage.getItem('fc_theme') === null && pressé() === 'auto', '« Comme le téléphone » : on revient au réglage du téléphone');
  const tete = d.head.innerHTML;
  ok(tete.indexOf("localStorage.getItem('fc_theme')") > -1 && tete.indexOf("localStorage.getItem('fc_theme')") < tete.indexOf('<style>'), 'le choix est appliqué en tête de page, avant tout affichage');
  ok(/:root\[data-theme="dark"\]\s*\{[^}]*--bg:\s*#0F1012/.test(d.querySelector('style').textContent) && /:root\[data-theme="light"\]\s*\{[^}]*--bg:\s*#F3F3F1/.test(d.querySelector('style').textContent), 'les couleurs imposées sont exactement celles des deux thèmes');
  w.choisirTheme('sombre'); w.basculerModeSimple(true); w.sAller('reglages'); await sleep(10);
  ok([...d.querySelectorAll('#s-ecran .seg-theme button')].find(b => b.dataset.th === 'sombre').getAttribute('aria-pressed') === 'true', 'mode simplifié : le réglage est aussi dans « Réglages », à jour');
  w.basculerModeSimple(false); w.choisirTheme('auto'); await sleep(20);

  console.log('== Comment me contacter (v16) ==');
  const cb = k => d.getElementById('contact-' + k);
  const appelsContact = () => calls.filter(x => x.path === 'rpc/modifier_contact');
  w.showTab('profil'); await sleep(40);
  ok(['appel', 'sms', 'whatsapp', 'signal'].every(k => cb(k).checked && !cb(k).disabled) && d.getElementById('contact-fixe').hidden, 'Profil : par défaut, tous les moyens sont cochés');
  ok(!d.body.innerHTML.includes('Telegram'), 'Telegram n\'est plus proposé nulle part');
  ['appel', 'sms', 'whatsapp', 'signal'].forEach(k => { cb(k).checked = false; });
  let n16 = appelsContact().length; await w.saveContact(); await sleep(10);
  ok(appelsContact().length === n16 && !d.getElementById('err-contact').hidden && /au moins un moyen/.test(d.getElementById('err-contact').textContent), 'tout décoché : refusé, message qui reste affiché');
  cb('sms').checked = true; cb('sms').dispatchEvent(new w.Event('change', { bubbles: true }));
  ok(d.getElementById('err-contact').hidden, 'un choix efface le message');
  await w.saveContact(); await sleep(10);
  const env16 = appelsContact().pop();
  ok(env16 && env16.body.moyens.join() === 'sms' && d.getElementById('toast').textContent === 'Moyens de contact enregistrés', 'SMS seul : enregistré sur le serveur');
  w.eval("window.__tel = session.tel; session.tel = '+33468051234'; session.joignable = ['appel'];"); w.remplirContact();
  ok(cb('appel').checked && cb('appel').disabled && cb('sms').disabled && !cb('sms').checked && !d.getElementById('contact-fixe').hidden, 'numéro fixe : appel verrouillé, messages écrits désactivés, explication affichée');
  await w.saveContact(); await sleep(10);
  ok(appelsContact().pop().body.moyens.join() === 'appel', 'numéro fixe : seul l\'appel est enregistré');
  w.eval("session.tel = window.__tel; session.joignable = null;"); w.remplirContact();
  // Ce que voient les autres membres
  const dem16 = w.jourParis(1);
  const ann16 = (id, pseudo, tel, joignable) => ({ id, type: 'propose', user_id: 'id-jp', pseudo, tel, origine: 'Fillols', dest: 'Prades', date: dem16, heure: '09:00', recur: [], ...(joignable ? { joignable } : {}) });
  db.annonces.push(ann16('c16-a', 'Annie', '+33612345601', ['sms']), ann16('c16-b', 'Bruno', '+33612345602', ['appel']), ann16('c16-c', 'Chloé', '+33612345603', null),
                   ann16('c16-d', 'Denis', '+33612345604', ['whatsapp', 'signal']), ann16('c16-e', 'Emma', '+33612345605', ['signal']));
  w.showTab('annonces'); w.setFilter('tout'); await w.renderCards(); await sleep(60);
  const c16 = id => d.getElementById('annonce-' + id);
  ok(!c16('c16-a').querySelector('a.ico[aria-label^="Appeler"]') && c16('c16-a').querySelector('button.ico').dataset.moyens === 'sms' && /Seulement par message écrit/.test(c16('c16-a').querySelector('.card-author').textContent), 'sans appel : pas de téléphone, « Écrire » et la mention « Seulement par message écrit »');
  ok(c16('c16-b').querySelector('a.ico[aria-label^="Appeler"]') && !c16('c16-b').querySelector('button.ico') && !c16('c16-b').querySelector('.mention-contact'), 'appel seulement : pas d\'« Écrire », pas de mention');
  ok(c16('c16-c').querySelector('a.ico[aria-label^="Appeler"]') && c16('c16-c').querySelector('button.ico').dataset.moyens === 'sms,whatsapp,signal', 'annonce ancienne, sans choix enregistré : tous les moyens');
  const ouvrirLienVrai = w.ouvrirLien; let lien16 = null; w.ouvrirLien = h => { lien16 = h; };
  c16('c16-a').querySelector('button.ico').click(); await sleep(5);
  ok(lien16 === 'sms:+33612345601' && !d.getElementById('msg-overlay').classList.contains('open'), 'un seul moyen, sur téléphone : ouvert directement, sans menu');
  c16('c16-d').querySelector('button.ico').click(); await sleep(5);
  ok(d.getElementById('msg-overlay').classList.contains('open') && [...d.querySelectorAll('#msg-options .msg-opt')].map(e => e.textContent.trim()).join() === 'WhatsApp,Signal', 'plusieurs moyens : le menu ne propose que ceux-là');
  w.closeMsgMenuForce();
  // Affichage simplifié
  w.basculerModeSimple(true); w.sAller('liste'); await sleep(80);
  const s16 = id => d.getElementById('s-annonce-' + id);
  ok(!/Appeler/.test(s16('c16-a').textContent) && s16('c16-a').querySelector('.s-btn-prim').textContent === 'Envoyer un SMS' && /Seulement par message écrit\.$/.test(s16('c16-a').querySelector('.s-texte-annonce').textContent), 'mode simplifié, SMS seul : « Envoyer un SMS » en premier, et la phrase le dit');
  ok(s16('c16-e').querySelector('.s-btn-prim').textContent === 'Écrire sur Signal' && s16('c16-e').querySelector('.s-btn-prim').getAttribute('href') === 'https://signal.me/#p/+33612345605', 'mode simplifié, Signal seul : « Écrire sur Signal »');
  ok(s16('c16-d').querySelector('.s-btn-prim').textContent === 'Écrire à Denis' && s16('c16-b').querySelectorAll('.s-btns > *').length === 1, 'mode simplifié : « Écrire à Denis » ouvre le menu ; Bruno, appel seulement, un seul bouton');
  w.basculerModeSimple(false); await sleep(20);
  w.ouvrirLien = ouvrirLienVrai;
  db.annonces = db.annonces.filter(a => !a.id.startsWith('c16-'));

  console.log('== Mode d\'emploi « Comment ça marche » ==');
  const aideOv = () => d.getElementById('aide-overlay');
  const etapeTxt = () => d.querySelector('#aide-zone .aide-etape').textContent;
  const titreAide = () => d.getElementById('aide-titre').textContent.replace(/\u00a0/g, ' ');
  ok(d.querySelector('#screen-login .lien-aide') && d.querySelector('#section-profil .lien-aide'), 'liens « Comment ça marche ? » : écran de connexion et Profil');
  const lienProfil = d.querySelector('#section-profil .lien-aide');
  w.showTab('profil'); await sleep(30); lienProfil.click(); await sleep(10);
  ok(!aideOv().hidden && etapeTxt() === 'Étape 1 sur 6' && titreAide() === 'Écrivez comme dans un groupe WhatsApp.' && d.activeElement.id === 'aide-titre', 'ouverture : étape 1 sur 6, le focus va sur le titre');
  ok(d.querySelector('#aide-zone .s-retour').disabled && d.querySelector('#aide-zone svg.aide-dessin[aria-hidden="true"]'), 'étape 1 : « Précédent » inactif ; dessin décoratif, ignoré des lecteurs d\'écran');
  w.aideAller(1); await sleep(5);
  ok(etapeTxt() === 'Étape 2 sur 6' && /Ajoutez votre trajet/.test(titreAide()) && d.activeElement.id === 'aide-titre', '« Suivant » : étape 2, le focus suit');
  for (let k = 0; k < 4; k++) w.aideAller(1);
  await sleep(5);
  const fin = d.getElementById('aide-zone').textContent.replace(/\u00a0/g, ' ');
  ok(etapeTxt() === 'Étape 6 sur 6' && titreAide() === 'Bon à savoir' && /Pour un proche/.test(fin) && /Affichage simplifié/.test(fin) && /Vos données/.test(fin), 'dernière étape : « Bon à savoir », avec les trois rubriques');
  ok(d.querySelector('#aide-zone .aide-besoin .a-remplir') && d.querySelector('#aide-zone .aide-imprimer'), '« Besoin d\'aide ? » à compléter, surligné ; bouton « Imprimer cette aide »');
  let imprimeAvecClasse = null; w.print = () => { imprimeAvecClasse = d.body.classList.contains('impression-aide'); };
  w.imprimerAide(); w.dispatchEvent(new w.Event('afterprint'));
  ok(imprimeAvecClasse === true && !d.body.classList.contains('impression-aide'), 'Imprimer : la page A4 est préparée pour l\'impression, puis l\'écran revient');
  const imp = d.getElementById('aide-impression');
  ok(imp.querySelectorAll('.imp-case').length === 6 && /comment ça marche/.test(imp.querySelector('h1').textContent), 'page A4 : les cinq étapes et « Bon à savoir »');
  d.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await sleep(5);
  ok(aideOv().hidden && d.activeElement === lienProfil, 'Échap ferme l\'aide, le focus revient au lien');
  // Affichage simplifié : sans discussion
  w.basculerModeSimple(true); await sleep(10); w.ouvrirAide(); await sleep(5);
  ok(etapeTxt() === 'Étape 1 sur 5' && /Je cherche une place/.test(d.querySelector('#aide-zone .aide-texte').textContent), 'affichage simplifié : la discussion est sautée, 5 étapes, les grands boutons');
  w.fermerAide(); w.basculerModeSimple(false); await sleep(20);
  // Une seule fois après la validation
  w.localStorage.removeItem('fc_aide_vue_id-0'); w.proposerAide();
  ok(!d.getElementById('invitation-aide').hidden, 'première ouverture sur cet appareil : l\'invitation s\'affiche');
  [...d.querySelectorAll('#invitation-aide button')].find(b => b.textContent === 'Plus tard').click();
  ok(d.getElementById('invitation-aide').hidden && w.localStorage.getItem('fc_aide_vue_id-0') === '1', '« Plus tard » : l\'invitation disparaît');
  w.proposerAide();
  ok(d.getElementById('invitation-aide').hidden, 'elle ne revient pas');

  console.log('== Vos données et suppression du compte (v15) ==');
  const ov = () => d.getElementById('donnees-overlay');
  await w.doLogout(); w.goRegister(); await sleep(20);
  const info = d.querySelector('#screen-register .info-donnees');
  ok(info && /visibles des membres du groupe/.test(info.textContent) && info.nextElementSibling.id === 'r-err', 'inscription : la phrase courte, juste avant l\'envoi');
  info.querySelector('a').click(); await sleep(10);
  ok(!ov().hidden && d.activeElement.id === 'vd-titre', 'le lien ouvre « Vos données », le focus va sur le titre');
  const vd = ov().textContent.replace(/\u00a0/g, ' ');   // espaces insécables avant ? ; :
  ok(['Qui s’en occupe ?', 'À quoi servent-elles ?', 'Quelles données ?', 'Qui peut les voir ?', 'Combien de temps sont-elles gardées ?', 'Quels sont vos droits ?', 'CNIL'].every(s => vd.includes(s)), 'la page répond aux questions attendues, avec le recours à la CNIL');
  ok(d.querySelectorAll('#donnees-overlay .a-remplir').length >= 4 && vd.includes('[Votre nom]'), 'les passages à compléter sont visibles et surlignés');
  d.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await sleep(5);
  ok(ov().hidden && d.activeElement === info.querySelector('a'), 'Échap ferme la page, le focus revient au lien');
  w.goLogin(); set('l-tel', '+33611111111'); set('l-pin', '482913'); await w.doLogin(); await sleep(100);
  w.showTab('profil'); await sleep(40);
  ok(d.getElementById('btn-supprimer-compte') && d.querySelector('#section-profil .carte-donnees .lien-donnees'), 'Profil : la carte « Vos données », avec « Supprimer mon compte »');
  const btnSup = d.getElementById('btn-supprimer-compte'); btnSup.focus(); btnSup.click(); await sleep(10);
  ok(d.getElementById('sup-overlay').classList.contains('open') && d.activeElement.textContent === 'Annuler', 'la confirmation s\'ouvre, le focus va sur « Annuler »');
  d.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await sleep(5);
  ok(!d.getElementById('sup-overlay').classList.contains('open') && d.activeElement === btnSup, 'Échap annule, le focus revient au bouton');
  btnSup.click(); await sleep(5);
  const nSup = () => calls.filter(x => x.path === 'rpc/supprimer_mon_compte').length;
  await w.supprimerMonCompte(d.getElementById('btn-sup-confirmer')); await sleep(10);
  ok(!d.getElementById('err-sup').hidden && /6 chiffres/.test(d.getElementById('err-sup').textContent) && nSup() === 0, 'sans code : message, rien n\'est supprimé');
  set('sup-pin', '000001'); await w.supprimerMonCompte(d.getElementById('btn-sup-confirmer')); await sleep(10);
  ok(/Code PIN incorrect\. Rien n’a été supprimé\./.test(d.getElementById('err-sup').textContent) && nSup() === 0, 'mauvais code : « Code PIN incorrect. Rien n’a été supprimé. »');
  refusRpc = { path: 'rpc/supprimer_mon_compte', message: 'dernier_admin' };
  set('sup-pin', '482913'); await w.supprimerMonCompte(d.getElementById('btn-sup-confirmer')); await sleep(10);
  ok(/seul administrateur/.test(d.getElementById('err-sup').textContent) && /Rien n’a été supprimé/.test(d.getElementById('err-sup').textContent) && !calls.slice(-3).includes('signOut'), 'dernier administrateur : refus expliqué, rien n\'est supprimé');
  refusRpc = null;
  w.localStorage.setItem('fc_brouillon_id-0', 'brouillon'); w.localStorage.setItem('fc_file_envoi_id-0', '[]'); w.localStorage.setItem('fc_taille_texte', 'grande');
  await w.supprimerMonCompte(d.getElementById('btn-sup-confirmer')); await sleep(20);
  ok(nSup() >= 1 && calls.includes('signOut'), 'bon code : le compte est supprimé côté serveur, la session fermée');
  ok(w.localStorage.getItem('fc_brouillon_id-0') === null && w.localStorage.getItem('fc_file_envoi_id-0') === null && w.localStorage.getItem('fc_taille_texte') === 'grande', 'le téléphone oublie le brouillon et les messages en attente, garde la taille du texte');
  ok(!d.getElementById('sup-etape2').hidden && d.activeElement.id === 'sup-fin' && /Votre compte est supprimé/.test(d.activeElement.textContent), '« Votre compte est supprimé », le focus va sur ce titre');
  [...d.querySelectorAll('#sup-etape2 button')].find(b => /accueil/.test(b.textContent)).click(); await sleep(10);
  ok(vis('screen-login') && !d.getElementById('sup-overlay').classList.contains('open'), 'retour à l\'écran de connexion');
  w.localStorage.removeItem('fc_taille_texte');

  console.log(`\nRÉSULTAT : ${pass} OK, ${fail} échec(s)`);
  process.exit(0);
})().catch(e => { console.error('ERREUR TEST', e); process.exit(1); });
