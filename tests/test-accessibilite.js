// Audit d'accessibilité automatique de l'app avec axe-core (règles WCAG 2.0 à 2.2,
// niveaux A et AA), écran par écran, dans un navigateur simulé (jsdom).
// Prérequis : Node 18+, `npm i jsdom@24.1.3 axe-core@4.14.0`.
// Lancement : node tests/test-accessibilite.js
// Limite : jsdom ne calcule pas la mise en page, donc les contrastes sont vérifiés
// à part par tests/test-contrastes.py.
const { JSDOM } = require('jsdom'); const fs = require('fs'); const path = require('path');
const axeSource = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
let html = fs.readFileSync(path.join(__dirname, '..', 'site', 'index.html'), 'utf8')
  .replace(/<script src="https:\/\/cdn\.jsdelivr[^>]*><\/script>/, '').replace(/<link[^>]*fonts\.googleapis[^>]*>/, '');
const sleep = ms => new Promise(r => setTimeout(r, ms));

const membre = { id: 'moi', pseudo: 'Marie', tel: '+33611111111', role: 'admin', status: 'approved' };
const demain = new Date(Date.now() + 864e5).toISOString().slice(0, 10);
const annonce = { id: 'a1', type: 'propose', user_id: 'jp', pseudo: 'Jean-Pierre', tel: '+33644444444', origine: 'Fillols', dest: 'Prades', date: demain, heure: '08:30', recur: [] };
const db = {
  membres: [membre, { id: 'p1', pseudo: 'Paul', tel: '+33655555555', role: 'member', status: 'pending' }],
  annonces: [annonce, { ...annonce, id: 'a2', type: 'cherche', user_id: 'moi', pseudo: 'Marie', dest: 'Perpignan' }],
  messages: [
    { id: 'm1', user_id: 'jp', pseudo: 'Jean-Pierre', texte: 'Je descends demain matin', annonce_id: 'a1', annonces: annonce, created_at: new Date().toISOString() },
    { id: 'm2', user_id: 'moi', pseudo: 'Marie', texte: 'Super, merci', reponse_a: 'm1', annonce_id: null, annonces: null, created_at: new Date().toISOString() }],
};
let session = null;
async function fakeFetch(url, opt) {
  const u = new URL(url), p = u.pathname.replace('/rest/v1/', '');
  let rows = p.startsWith('rpc/') ? null : (db[p] || []).slice();
  const id = u.searchParams.get('id'), st = u.searchParams.get('status');
  if (rows && id) rows = id.startsWith('in.(') ? rows.filter(r => id.slice(4, -1).split(',').includes(r.id)) : rows.filter(r => 'eq.' + r.id === id);
  if (rows && st) rows = rows.filter(r => 'eq.' + r.status === st);
  if (rows && u.searchParams.get('annonce_id')) rows = rows.filter(r => r.annonce_id);
  return { ok: true, status: 200, text: async () => JSON.stringify(rows) };
}

(async () => {
  const dom = new JSDOM(html, { url: 'https://fillols.test/', runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) {
    w.supabase = { createClient: () => ({ auth: { getSession: async () => ({ data: { session } }), onAuthStateChange() {}, signOut: async () => { session = null; return {}; } } }) };
    w.fetch = fakeFetch; w.HTMLElement.prototype.scrollTo = function () {}; w.HTMLElement.prototype.scrollIntoView = function () {};
  } });
  const w = dom.window, d = w.document;
  w.eval(axeSource);
  await sleep(150);
  const ecrans = [
    ['Connexion', async () => {}],
    ['Inscription', async () => w.goRegister()],
    ['En attente', async () => w.showScreen('screen-pending')],
    ['Discussion', async () => { session = { access_token: 't', user: { id: 'moi' } }; await w.route(); await sleep(300); w.showTab('chat'); }],
    ['Discussion, formulaire de trajet ouvert', async () => { w.ouvrirTF({ type: 'propose' }); }],
    ['Publier, pour un proche', async () => { w.showTab('publier'); await sleep(20); if (w.document.getElementById('pub-proche-aide').hidden) w.basculerProche('pub'); }],
    ['Discussion, trajet pour un proche', async () => { w.ouvrirTF({ type: 'propose' }); if (w.document.getElementById('tf-proche-aide').hidden) w.basculerProche('tf'); }],
    ['Discussion, trajet vers un autre lieu', async () => { w.ouvrirTF({ type: 'cherche' }); w.document.getElementById('tf-dest').value = 'Autre'; w.libreTF('dest'); }],
    ['Discussion, trajet qui n\'est plus en ligne', async () => { w.clearTrajet(); w.appendChatBubble({ id: 'm-retire', user_id: 'autre', pseudo: 'Jean-Pierre', texte: null, annonce_id: null, annonces: null, created_at: new Date().toISOString() }, w.document.getElementById('chat-body')); }],
    ['Annonces', async () => { w.clearTrajet(); w.showTab('annonces'); await sleep(200); }],
    ['Annonces, « Appeler » sur ordinateur', async () => { w.matchMedia = () => ({ matches: true }); w.document.querySelector('#cards-list a.ico').click(); await sleep(20); }],
    ['Annonces, « Écrire » sur ordinateur', async () => { w.closeMsgMenuForce(); w.document.querySelector('#cards-list button.ico[aria-label^="Écrire"]').click(); await sleep(20); }],
    ['Annonces, retour sur téléphone', async () => { w.closeMsgMenuForce(); delete w.matchMedia; }],
    ['Nouvelle annonce, avec une erreur', async () => { w.showTab('publier'); await sleep(20); w.erreurForm('publier', 'Départ et arrivée identiques.'); }],
    ['Profil, avec deux erreurs', async () => { w.showTab('profil'); await sleep(40); w.erreurForm('prenom', 'Le pseudo ne peut pas être vide.'); w.erreurForm('pin', 'Le code PIN doit contenir 6 chiffres.'); }],
    ['Discussion, avec une erreur', async () => { w.showTab('chat'); await sleep(20); w.erreurForm('chat', 'Écrivez un message ou ajoutez un trajet'); }],
    ['Invitation à voir l\'aide', async () => { w.showTab('chat'); w.localStorage.removeItem('fc_aide_vue_moi'); w.document.getElementById('invitation-aide').hidden = false; await sleep(10); }],
    ['Aide, étape 1', async () => { w.document.getElementById('invitation-aide').hidden = true; w.ouvrirAide(); await sleep(10); }],
    ['Aide, « Bon à savoir »', async () => { for (let k = 0; k < 5; k++) w.aideAller(1); await sleep(10); }],
    ['Aide fermée', async () => { w.fermerAide(); await sleep(5); }],
    ['Profil, carte « Vos données »', async () => { w.showTab('profil'); await sleep(40); }],
    ['Profil, « Comment me contacter » avec une erreur', async () => { ['appel','sms','whatsapp','signal'].forEach(k => { w.document.getElementById('contact-' + k).checked = false; }); await w.saveContact(); await sleep(10); }],
    ['Profil, « Comment me contacter » avec un fixe', async () => { w.eval("window.__t = session.tel; session.tel = '+33468051234';"); w.remplirContact(); await sleep(5); }],
    ['Profil, retour au portable', async () => { w.eval("session.tel = window.__t;"); w.remplirContact(); w.effacerErreur('contact'); await sleep(5); }],
    ['Vos données', async () => { w.ouvrirDonnees(); await sleep(10); }],
    ['Supprimer son compte, avec une erreur', async () => { w.fermerDonnees(); w.ouvrirSuppression(); w.erreurForm('sup', 'Code PIN incorrect. Rien n’a été supprimé.'); await sleep(10); }],
    ['Fin de la confirmation', async () => { w.fermerSuppression(); await sleep(5); }],
    ['Mode simplifié, accueil', async () => { w.basculerModeSimple(true); await sleep(20); }],
    ['Mode simplifié, étape 1', async () => { w.sCommencer('cherche'); await sleep(10); }],
    ['Mode simplifié, erreur', async () => { w.sSuivant(); await sleep(5); w.sSuivant(); await sleep(10); }],
    ['Mode simplifié, étape 4', async () => { const r = w.document.querySelector('#s-ecran input[name="s-dest"]'); r.checked = true; r.dispatchEvent(new w.Event('change')); w.sSuivant(); await sleep(5); const j = w.document.querySelectorAll('#s-ecran input[name="s-jour"]')[1]; j.checked = true; j.dispatchEvent(new w.Event('change')); w.sSuivant(); await sleep(10); }],
    ['Mode simplifié, récapitulatif', async () => { w.document.getElementById('s-h').value = '09'; w.sSuivant(); await sleep(10); }],
    ['Mode simplifié, liste des trajets', async () => { w.sAller('liste'); await sleep(80); }],
    ['Mode simplifié, réglages', async () => { w.sAller('reglages'); await sleep(10); }],
    ['Retour à l\'affichage complet', async () => { w.basculerModeSimple(false); await sleep(30); }],
    ['Publier', async () => { w.showTab('publier'); }],
    ['Profil', async () => { w.showTab('profil'); await sleep(50); }],
    ['Profil, critères des alertes affichés', async () => { w.showTab('profil'); await sleep(50); if (w.document.getElementById('notif-criteres').hidden) w.toggleNotif('annonces'); }],
    ['Administration', async () => { w.openAdmin(); await sleep(200); }],
  ];
  let total = 0; const parRegle = {};
  for (const [nom, preparer] of ecrans) {
    await preparer();
    const res = await w.axe.run(d, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] }, rules: { 'color-contrast': { enabled: false } } });
    const v = res.violations.filter(x => x.nodes.some(n => !n.target.join(' ').includes('display:none')));
    const nb = v.reduce((s, x) => s + x.nodes.length, 0); total += nb;
    console.log(`${nb === 0 ? 'OK  ' : 'FAIL'} ${nom} : ${nb} problème(s)`);
    v.forEach(x => { parRegle[x.id] = parRegle[x.id] || { aide: x.help, n: 0, ex: x.nodes[0].target.join(' ') }; parRegle[x.id].n += x.nodes.length; });
  }
  if (Object.keys(parRegle).length) {
    console.log('\nDétail par règle :');
    Object.entries(parRegle).forEach(([id, r]) => console.log(`  ${String(r.n).padStart(3)} × ${id} : ${r.aide}  (ex. ${r.ex})`));
  }
  console.log(`\naxe-core : ${total} problème(s) détecté(s)`);

  // ── Contrôles complémentaires : ce qu'axe-core ne vérifie pas (clavier, états, réglages) ──
  console.log('\nContrôles complémentaires :');
  let ok = 0, ko = 0; const t = (cond, lib) => { cond ? ok++ : ko++; console.log((cond ? 'OK  ' : 'FAIL') + ' ' + lib); };
  const src = fs.readFileSync(path.join(__dirname, '..', 'site', 'index.html'), 'utf8');
  const cliquables = [...src.matchAll(/<(?:div|span)\b[^>]*onclick=[^>]*>/g)].map(m => m[0]).filter(x => !x.includes('msg-overlay'));
  t(cliquables.length === 0, 'aucune zone cliquable qui ne soit pas un vrai bouton (hors fond du menu)');
  t(!/<svg(?![^>]*aria-hidden)/.test(src), 'toutes les icônes sont masquées aux lecteurs d\'écran');
  t(!/[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/u.test(src), 'aucun emoji (lus à voix haute)');
  t(!/outline:\s*none/.test(src) && /:focus-visible\s*\{\s*outline:\s*3px/.test(src), 'contour de focus de 3 px, jamais supprimé');
  t(/prefers-reduced-motion/.test(src) && /prefers-contrast: more/.test(src) && /forced-colors: active/.test(src), 'réglages du téléphone : animations réduites, contraste élevé, contraste forcé');
  t(d.getElementById('chat-body').getAttribute('role') === 'log' && d.getElementById('toast').getAttribute('role') === 'status', 'discussion annoncée comme journal, messages flottants annoncés');
  t(d.querySelectorAll('h1').length >= 1 && d.querySelector('main'), 'titre principal et zone principale présents');

  // onglets au clavier
  w.closeMsgMenuForce(); w.backToApp(); await sleep(250);
  const tab = id => d.getElementById(id);
  tab('tab-chat').focus(); tab('tab-chat').click(); await sleep(50);
  t(tab('tab-chat').getAttribute('aria-selected') === 'true' && tab('tab-annonces').getAttribute('aria-selected') === 'false' && tab('tab-annonces').tabIndex === -1, 'onglet actif annoncé (aria-selected), les autres hors tabulation');
  tab('tab-chat').dispatchEvent(new w.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })); await sleep(100);
  t(d.activeElement === tab('tab-annonces') && tab('tab-annonces').getAttribute('aria-selected') === 'true', 'flèche droite : onglet suivant');
  tab('tab-annonces').dispatchEvent(new w.KeyboardEvent('keydown', { key: 'End', bubbles: true })); await sleep(50);
  t(d.activeElement === tab('tab-profil'), 'touche Fin : dernier onglet');

  // interrupteurs et cases des notifications
  const sw = d.getElementById('notif-tog-messages'), avant = sw.getAttribute('aria-checked');
  sw.click(); t(sw.getAttribute('aria-checked') !== avant && sw.tagName === 'BUTTON' && sw.getAttribute('role') === 'switch', 'interrupteur « Nouveaux messages » : bouton, état annoncé à chaque changement');
  const ann = d.getElementById('notif-tog-annonces');
  if (ann.classList.contains('on')) ann.click();
  t(d.getElementById('notif-criteres').inert === true, 'annonces désactivées : critères hors d\'atteinte au clavier');
  ann.click(); t(d.getElementById('notif-criteres').inert === false, 'annonces activées : critères accessibles');
  const caseEmail = [...d.querySelectorAll('.notif-canal')].find(b => b.textContent.includes('Email')), etat = caseEmail.getAttribute('aria-checked');
  caseEmail.click();
  t(caseEmail.getAttribute('role') === 'checkbox' && caseEmail.getAttribute('aria-checked') !== etat && d.getElementById('notif-email').disabled === (caseEmail.getAttribute('aria-checked') === 'false'), 'case Email : état annoncé, champ email activé avec elle');
  const chip = d.querySelector('.notif-chip'), pc = chip.getAttribute('aria-pressed'); chip.click();
  t(chip.getAttribute('aria-pressed') !== pc, 'destination : bouton à bascule annoncé');
  w.choisirTaille('grande'); t(d.querySelector('.seg-taille [data-t="grande"]').getAttribute('aria-pressed') === 'true', 'taille du texte : choix annoncé'); w.choisirTaille('normale');

  // carte de trajet au clavier
  w.showTab('chat'); await sleep(100);
  const carte = d.querySelector('.bubble-annonce');
  t(carte && carte.getAttribute('role') === 'button' && carte.tabIndex === 0 && /Voir l'annonce/.test(carte.getAttribute('aria-label')), 'carte de trajet : atteignable au clavier et nommée');
  carte.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); await sleep(400);
  t(d.getElementById('section-annonces').classList.contains('active'), 'touche Entrée sur la carte : ouvre l\'annonce');

  // menu « Écrire » : focus dedans, Échap, retour du focus
  const ico = d.querySelector('#cards-list button.ico');
  ico.focus(); ico.click(); await sleep(50);
  t(d.getElementById('msg-overlay').classList.contains('open') && d.activeElement && d.activeElement.classList.contains('msg-opt'), 'menu « Écrire » : le focus va à la première option');
  t(d.querySelector('#msg-overlay .msg-menu').getAttribute('role') === 'dialog', 'menu « Écrire » annoncé comme boîte de dialogue');
  const opts = [...d.querySelectorAll('#msg-overlay .msg-menu a:not([hidden]), #msg-overlay .msg-menu button:not([hidden])')];
  opts[opts.length - 1].focus(); d.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
  t(d.activeElement === opts[0], 'Tab sur le dernier élément du menu : retour au premier (le focus reste dans le menu)');
  opts[0].focus(); d.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true }));
  t(d.activeElement === opts[opts.length - 1], 'Maj+Tab sur le premier : passage au dernier');
  d.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await sleep(50);
  t(!d.getElementById('msg-overlay').classList.contains('open') && d.activeElement === ico, 'Échap ferme le menu et rend le focus au bouton');

  console.log(`\nContrôles complémentaires : ${ok} OK, ${ko} échec(s)`);
  console.log(`\nRÉSULTAT : ${total} problème(s) axe-core, ${ko} contrôle(s) en échec`);
  process.exit(total || ko ? 1 : 0);
})().catch(e => { console.error('ERREUR TEST', e); process.exit(2); });
