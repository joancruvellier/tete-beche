import { ORDRE, PERSOS, SOL, TEINTES, vifDe } from './persos.js';
import { NOMS_NIVEAUX } from './ia.js';
import { Partie } from './partie.js';
import { Essai } from './essai.js';
import { Rendu, vibre, VIBRE } from './rendu.js';
import { Commandes, incline, reglages, sauve, courbe } from './entree.js';
import { Liaison } from './reseau.js';
import { figure, svgKaiju } from './figures.js';
import { svg } from './glyphes.js';
import * as son from './son.js';

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const S = son.S, tactile = matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
const lit = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const ecrit = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* navigation privée */ } };

const choixJ = Object.assign({ perso: 'caldeira', adv: 'hasard', niveau: 3, type: 'duel' }, lit('tb-choix', {}));
if (!PERSOS[choixJ.perso]) choixJ.perso = 'caldeira';
if (!PERSOS[choixJ.adv]) choixJ.adv = 'hasard';
const palmares = lit('tb-palmares', {}); // « perso » -> plus haut niveau battu
const records = lit('tb-records', {}), teintes = lit('tb-teintes', {}); // meilleurs chiffres ; couleur choisie par kaiju
const sommet = (id) => Math.max(palmares[id] || 0, palmares[`${id}:balle`] || 0);
const teinte = (id) => (sommet(id) >= (TEINTES[teintes[id]]?.niveau ?? 99) ? teintes[id] : 0), maCouleur = (id) => vifDe(id, teinte(id));
const clePal = (id) => (choixJ.type === 'balle' ? `${id}:balle` : id);
const typeCourant = () => (pvp ? pvp.type : choixJ.type);
let partie = null, liaison = null, pvp = null, ecran = null, pile = [];

const rendu = new Rendu($('#scene'));
const cmd = new Commandes($('#scene'), (nom, arg) => partie?.moi && !partie.pause && partie.phase !== 'fin' && partie.moi.evt(nom, arg));
son.volumes({ fx: reglages.fx, mus: reglages.mus });
incline.charge();

// ---------- navigation ----------
function theme(p, q, cp, cq) { const r = document.documentElement.style; if (p) r.setProperty('--vif', cp || maCouleur(p)); if (q) r.setProperty('--vif2', cq || PERSOS[q].vif); }
function va(id, garde = true) {
  if (garde && ecran && ecran !== id) pile.push(ecran);
  ecran = id; $$('.ecran').forEach((e) => e.classList.toggle('vu', e.id === id));
  if (id) { $('#calque').hidden = true; cmd.actif = false; son.ambiance('menu'); }
  if (id === 'accueil') { pile = []; const a = choixJ.perso, b = ORDRE[(ORDRE.indexOf(a) + 3) % 8]; theme(a, b); $('#visiteur').innerHTML = svgKaiju(b); son.tension(0.1); $$('[name=type]').forEach((r) => { r.checked = r.value === choixJ.type; }); }
  if (id === 'choix') dessineChoix();
  if (id === 'adversaire') dessineAdv();
  if (id === 'reglages' || id === 'calibrage') chargeReglages();
}
function retour() {
  if (ecran === 'salon' || (ecran === 'choix' && pvp)) { quittePvp(); pile = []; return va('accueil', false); }
  va(pile.pop() || 'accueil', false);
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return; S.clic();
  if (b.dataset.retour !== undefined) retour();
  else if (b.dataset.va === 'choix-ia') va('choix'); else if (b.dataset.va === 'salon') { va('salon'); ouvreSalon(); } else if (b.dataset.va) va(b.dataset.va);
});
for (const n of ['pointerup', 'keydown', 'click']) addEventListener(n, () => { son.reveille(); son.musique(true); }, { capture: true });
$$('[data-g]').forEach((e) => { e.innerHTML = svg(e.dataset.g, { ep: e.classList.contains('logo') ? 1.35 : 1.15 }); });

// ---------- choix du personnage ----------
function tuiles(boite, choisi, avec) {
  boite.replaceChildren(...ORDRE.map((id) => {
    const b = document.createElement('button'), c = document.createElement('canvas'); b.className = 'tuile'; b.dataset.id = id; b.setAttribute('role', 'radio'); b.setAttribute('aria-label', PERSOS[id].nom);
    b.append(c); if (!avec) { const m = document.createElement('i'); m.className = 'medaille'; b.append(m); } return b;
  }));
  if (avec) { const b = document.createElement('button'); b.className = 'tuile hasard'; b.dataset.id = 'hasard'; b.setAttribute('role', 'radio'); b.textContent = 'Au hasard'; boite.append(b); }
  peinsTuiles(boite, choisi);
}
function peinsTuiles(boite, choisi) {
  for (const b of $$('.tuile', boite)) {
    const id = b.dataset.id, pris = id === choisi; b.setAttribute('aria-checked', pris); const c = $('canvas', b), m = $('.medaille', b); if (!c) continue;
    const vif = m ? maCouleur(id) : PERSOS[id].vif, n = palmares[clePal(id)] || 0; b.style.setProperty('--c-vif', vif); peinsFigure(c, id, pris ? SOL : vif, 0.0082);
    if (m) { m.textContent = n || ''; m.dataset.rang = n >= 9 ? 'or' : n >= 6 ? 'argent' : n ? 'bronze' : ''; b.setAttribute('aria-label', PERSOS[id].nom + (n ? `, niveau ${n} battu` : '')); }
  }
}
function peinsFigure(c, id, couleur, taille) {
  const d = Math.min(3, devicePixelRatio || 1), w = c.clientWidth, h = c.clientHeight; c.width = w * d; c.height = h * d;
  const x = c.getContext('2d'); x.scale(d, d); const u = Math.min(w, h) * taille; x.translate(w / 2, h / 2 + 4 * u); figure(x, id, u, couleur);
}
function dessineTeintes(id) {
  $('#teintes').replaceChildren(...TEINTES.map((t, i) => {
    const b = document.createElement('button'), ouvert = sommet(id) >= t.niveau; b.style.setProperty('--t', vifDe(id, i)); b.disabled = !ouvert || !!pvp?.moi;
    b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', teinte(id) === i); b.setAttribute('aria-label', ouvert ? `Couleur ${t.nom}` : `Couleur ${t.nom}, à débloquer au niveau ${t.niveau}`);
    if (!ouvert) b.innerHTML = `<span>niv. ${t.niveau}</span>`;
    b.onclick = () => { teintes[id] = i; ecrit('tb-teintes', teintes); dessineChoix(); }; return b;
  }));
}
const dec = (v) => v.toFixed(1).replace('.', ',');
function dessineChoix() {
  const id = choixJ.perso, P = PERSOS[id], balle = typeCourant() === 'balle'; theme(id);
  $('#choix .nom').innerHTML = svg(P.nom, { ep: 1.2 }); $('#choix .role').textContent = balle ? 'En mode balle, tous jouent pareil.' : P.role; peinsFigure($('#choix .grande'), id, maCouleur(id), 0.0098); dessineTeintes(id);
  $('#choix .coups').innerHTML = balle ? '<dt>Taper</dt><dd>Renvoie la balle.</dd><dt>Chargé</dt><dd>La renvoie plus fort.</dd>' : `<dt>Tir</dt><dd>${P.texte}</dd><dt>Chargé</dt><dd>Le même, en plus gros, prêt en ${dec(P.tCharge)} s.</dd><dt>Munitions</dt><dd>${P.mun}, une toutes les ${dec(P.recharge)} s.</dd>`;
  const g = $('#grille-perso'); if (!g.children.length) tuiles(g, id); else peinsTuiles(g, id);
  $('#note-choix').textContent = pvp ? (pvp.adv ? `L’autre joueur a choisi ${PERSOS[pvp.adv].nom}.` : 'L’autre joueur choisit.') : palmares[clePal(id)] ? `Niveau ${palmares[clePal(id)]} battu avec ce kaiju.` : '';
  $('#choix h2').innerHTML = svg(balle ? 'balle' : 'duel', { ep: 1.15 });
  $('#valide-perso').textContent = pvp ? (pvp.moi ? 'On attend l’autre joueur' : 'Prêt') : 'Choisir'; $('#valide-perso').disabled = !!pvp?.moi;
}
$('#grille-perso').addEventListener('click', (e) => { const b = e.target.closest('.tuile'); if (!b || pvp?.moi) return; choixJ.perso = b.dataset.id; ecrit('tb-choix', choixJ); $('#choix .defile').scrollTop = 0; dessineChoix(); });
$('#valide-perso').onclick = () => { if (pvp) avantMatch(() => { va('choix', false); pvp.moi = choixJ.perso; liaison.dit({ t: 'perso', p: pvp.moi, c: teinte(pvp.moi) }); dessineChoix(); lancePvp(); }); else va('adversaire'); };

function dessineAdv() {
  const g = $('#grille-adv'); if (!g.children.length) tuiles(g, choixJ.adv, true); else peinsTuiles(g, choixJ.adv);
  const n = choixJ.niveau; $('#niv-chiffre').innerHTML = svg(n, { ep: 1.4 }); $('#niv-nom').textContent = NOMS_NIVEAUX[n - 1];
  const l = $('#niveaux'); if (!l.children.length) for (let i = 1; i <= 9; i++) { const b = document.createElement('button'); b.textContent = i; b.style.setProperty('--n', i); b.setAttribute('role', 'radio'); b.onclick = () => { choixJ.niveau = i; ecrit('tb-choix', choixJ); dessineAdv(); }; l.append(b); }
  [...l.children].forEach((b, i) => { b.classList.toggle('pris', i < n); b.setAttribute('aria-checked', i + 1 === n); });
  const m = palmares[clePal(choixJ.perso)] || 0; $('#bilan').textContent = m >= 9 ? `Tu as battu le niveau 9 avec ${PERSOS[choixJ.perso].nom}.` : m ? `Avec ${PERSOS[choixJ.perso].nom}, tu as battu le niveau ${m}.` : '';
}
$('#grille-adv').addEventListener('click', (e) => { const b = e.target.closest('.tuile'); if (b) { choixJ.adv = b.dataset.id; ecrit('tb-choix', choixJ); dessineAdv(); } });
$('#combat').onclick = () => avantMatch(lanceIA);

// ---------- inclinaison ----------
let apresCal = null, calibre = false;
// Avant un match : autorisation des capteurs (iOS l'exige depuis un appui), puis calibrage la première fois.
async function avantMatch(suite) {
  if (!tactile || reglages.mode !== 'incline') return suite();
  const r = await incline.autorise();
  if (r === 'ok' && incline.rep) return suite();
  apresCal = suite; va('calibrage'); texteCal(r);
}
function texteCal(r) {
  const t = { ok: 'Tiens le téléphone comme tu veux jouer, puis appuie sur Calibrer et ne bouge plus une seconde. Cette position devient le point zéro.', refuse: 'L’accès aux capteurs est refusé. Sur iPhone, ferme l’onglet, rouvre-le et accepte. Tu peux aussi jouer sans : ton pouce gauche fera office de manette.', absent: isSecureContext ? 'Aucun capteur détecté. Sur PC, joue au clavier. Sur téléphone, ton pouce gauche peut faire office de manette.' : 'L’inclinaison demande une adresse en https://. Ouvre l’adresse https affichée par le serveur.' };
  $('#cal-texte').textContent = t[r]; $('#calibre').disabled = r !== 'ok'; $('#cal-ok').textContent = r === 'ok' ? 'C’est bon' : 'Jouer au pouce';
}
$('#calibre').onclick = async () => {
  calibre = true; $('#calibre').disabled = true; $('#cal-texte').textContent = 'Ne bouge plus.';
  const ok = await incline.calibre(); calibre = false; $('#calibre').disabled = false; S.pret(); vibre(30);
  $('#cal-texte').textContent = ok ? 'C’est réglé. Incline : la bille doit suivre, et rester au centre quand tu ne bouges pas.' : 'Le téléphone bougeait trop. Recommence sans bouger.';
};
$('#cal-ok').onclick = () => { if (incline.dispo && !incline.rep) { $('#cal-texte').textContent = 'Appuie d’abord sur Calibrer.'; return; } if (!incline.dispo && apresCal) { reglages.mode = 'stick'; sauve(); } const s = apresCal; apresCal = null; if (s) { pile.pop(); s(); } else retour(); };
$('#va-calibrage').onclick = async () => { const r = await incline.autorise(); va('calibrage'); texteCal(r); };

function dessineBille() {
  const c = $('#bille'), d = Math.min(3, devicePixelRatio || 1), w = c.clientWidth, h = c.clientHeight; if (!w) return;
  if (c.width !== Math.round(w * d) || c.height !== Math.round(h * d)) { c.width = Math.round(w * d); c.height = Math.round(h * d); }
  const x = c.getContext('2d'), P = PERSOS[choixJ.perso], R = Math.min(w, h) * 0.46, k = R / 20, [a, b] = incline.lis(), [ax, ay] = courbe(a, b);
  x.setTransform(d, 0, 0, d, 0, 0); x.clearRect(0, 0, w, h); x.translate(w / 2, h / 2); x.strokeStyle = P.vif; x.lineWidth = 2;
  x.globalAlpha = 0.35; x.beginPath(); x.arc(0, 0, R, 0, 7); x.moveTo(-R, 0); x.lineTo(R, 0); x.moveTo(0, -R); x.lineTo(0, R); x.stroke();
  x.globalAlpha = 0.25; x.fillStyle = P.vif; x.beginPath(); x.arc(0, 0, reglages.mort * k, 0, 7); x.fill(); x.globalAlpha = 1;
  const n = Math.hypot(a, b) * k, q = n > R ? R / n : 1, bx = a * k * q, by = b * k * q;
  if (ax || ay) { x.lineWidth = 5; x.lineCap = 'round'; x.beginPath(); x.moveTo(0, 0); x.lineTo(ax * R, ay * R); x.stroke(); }
  x.fillStyle = calibre ? '#ffffff' : ax || ay ? P.vif : '#f4f1ea'; x.beginPath(); x.arc(calibre ? 0 : bx, calibre ? 0 : by, 13, 0, 7); x.fill();
}

// ---------- réglages ----------
const CURS = { sx: (v) => `×${v.toFixed(2)}`, sy: (v) => `×${v.toFixed(2)}`, mort: (v) => `${v.toFixed(1)}°`, fx: (v) => `${Math.round(v * 100)} %`, mus: (v) => `${Math.round(v * 100)} %` };
function chargeReglages() {
  for (const k in CURS) { const i = $(`#${k}`); i.value = reglages[k]; i.nextElementSibling.textContent = CURS[k](+reglages[k]); }
  for (const k of ['invX', 'invY', 'vibre', 'flash']) $(`#${k}`).checked = reglages[k];
  $$('[name=mode]').forEach((r) => { r.checked = r.value === reglages.mode; });
}
document.addEventListener('input', (e) => {
  const i = e.target;
  if (i.id in CURS) { reglages[i.id] = +i.value; i.nextElementSibling.textContent = CURS[i.id](+i.value); son.volumes({ fx: reglages.fx, mus: reglages.mus }); } else if (i.type === 'checkbox') { reglages[i.id] = i.checked; if (i.id === 'vibre') vibre(40); } else if (i.name === 'mode') reglages.mode = i.value; else if (i.name === 'type') { choixJ.type = i.value; ecrit('tb-choix', choixJ); return; } else return;
  sauve();
});
if (!VIBRE) $('#vibre').closest('label').hidden = true;
$('#gestes').innerHTML = [['Taper', 'Tir ; à la balle, frappe', 'Espace'], ['Maintenir, relâcher', 'Un tir, puis un gros', 'Espace tenu'], ['Glisser sur le côté', 'Contre, en duel', 'F'], ['Glisser vers le haut ou le bas', 'Esquive, en duel', 'Maj']]
  .map(([g, a, k]) => `<tr><td>${g}${tactile ? '' : `<small>Clavier : ${k}</small>`}</td><td>${a}</td></tr>`).join('') + (tactile ? '' : '<tr><td>Se déplacer</td><td>Flèches ou ZQSD</td></tr>');

// ---------- match ----------
let veille;
function plein() {
  if (tactile && !document.fullscreenElement && document.documentElement.requestFullscreen) document.documentElement.requestFullscreen({ navigationUI: 'hide' }).then(() => screen.orientation?.lock?.('portrait')).catch(() => {});
  navigator.wakeLock?.request('screen').then((w) => { veille = w; }).catch(() => {});
}
function entreEnJeu(p, moi, adv, ta = 0) {
  partie = p; ecran = null; pile = []; $$('.ecran').forEach((e) => e.classList.remove('vu')); $('#calque').hidden = false; panneau(null); son.ambiance('combat');
  rendu.raz(); rendu.couleurs(moi, adv, teinte(moi), ta); theme(moi, adv, rendu.cm, rendu.ca); rendu.taille(); cmd.actif = true; plein(); p.demarre();
}
function lanceIA() {
  const adv = choixJ.adv === 'hasard' ? ORDRE[Math.floor(Math.random() * 8)] : choixJ.adv;
  entreEnJeu(new Partie({ mode: 'ia', type: choixJ.type, moi: choixJ.perso, adv, niveau: choixJ.niveau, surPhase }), choixJ.perso, adv);
}
// exercice guidé, un par mode
function lanceEssai(type) { const adv = choixJ.perso === 'dard' ? 'caldeira' : 'dard'; entreEnJeu(new Essai({ type, moi: choixJ.perso, adv, surPhase }), choixJ.perso, adv); }
$$('[data-essai]').forEach((b) => { b.onclick = () => avantMatch(() => lanceEssai(b.dataset.essai)); });
function consigne(mot, sous = '') { const c = $('#consigne'); c.hidden = !mot; c.classList.remove('ok'); c.innerHTML = mot ? `${svg(mot, { ep: 1.35 })}<p>${sous}</p>` : ''; }
function panneau(html, classe = '') { const p = $('#panneau'); p.className = classe; p.hidden = html === null; p.innerHTML = html ?? ''; if (html !== null) { p.style.animation = 'none'; void p.offsetWidth; p.style.animation = ''; } return p; }
const score = (m, i) => `<div class="score">${svg(m[i], { ep: 1.4 })}<span>${svg('-')}</span>${svg(m[1 - i], { ep: 1.4 })}</div>`;

function surPhase(ph, a) {
  if (ph !== 'top') { $('#decompte').innerHTML = ''; $('#decompte').classList.remove('loin'); }
  if (ph === 'etape') return consigne(a.mot, tactile ? a.aide || '' : a.touche);
  if (ph === 'reussi') { $('#consigne').classList.add('ok'); S.pret(); vibre(30); return; }
  consigne(null);
  if (ph === 'essaiFini') {
    panneau(`<h2>${svg('à toi')}</h2><button class="gros" data-a="joue">Jouer</button><div class="rang"><button data-a="refais">Recommencer</button><button data-a="accueil">Accueil</button></div>`).onclick = (e) => {
      const b = e.target.closest('[data-a]')?.dataset.a; if (b === 'refais') lanceEssai(partie.type); else if (b === 'joue') { sortie('choix'); pile = ['accueil']; } else if (b) sortie('accueil');
    }; return;
  }
  const balle = partie?.type === 'balle';
  if (ph === 'compte') { panneau(null); rendu.raz(); } else if (ph === 'top') { $('#decompte').innerHTML = svg(a.k, { ep: 1.5 }); S.top(a.k); if (a.k === 2) recale(); } else if (ph === 'jeu') { if (!balle) { const d = $('#decompte'); d.classList.add('loin'); d.style.setProperty('--fen', `${rendu.oy}px`); d.innerHTML = svg('duel', { ep: 1.4 }); } S.top(0); vibre(30); setTimeout(() => { if (partie?.phase === 'jeu') $('#decompte').innerHTML = ''; }, 650); }
  else if (ph === 'fin') finMatch(a);
}
// La position tenue pendant le 3-2-1 devient le point zéro. Si le téléphone bouge, l'ancien reste.
async function recale() {
  if (!tactile || reglages.mode !== 'incline' || !incline.dispo) return;
  $('#decompte').insertAdjacentHTML('beforeend', '<p>Tiens le téléphone comme pour jouer</p>');
  await incline.calibre(null, 4);
}
// Trois chiffres au plus, et le record personnel de chacun.
function chiffres(gagne) {
  const b = partie.bilan, balle = partie.type === 'balle', l = [], mn = (t) => `${Math.floor(t / 60)} min ${String(Math.round(t) % 60).padStart(2, '0')}`;
  const pose = (cle, nom, v, texte, mieux, compte = true) => {
    const k = `${partie.type}:${cle}`, av = records[k], bat = compte && (av == null || mieux(v, av)); if (bat) { records[k] = v; ecrit('tb-records', records); }
    l.push(`<dt>${nom}</dt><dd>${texte(v)}</dd><dd>${bat && av != null ? '<b>Record</b>' : !bat && records[k] != null ? `record ${texte(records[k])}` : ''}</dd>`);
  };
  const plus = (x, y) => x > y, moins = (x, y) => x < y, fois = (v) => `${v}`;
  if (!balle) pose('precision', 'Tirs au but', b.lances ? Math.min(100, Math.round((b.touches / b.lances) * 100)) : 0, (v) => `${v} %`, plus, b.lances >= 20);
  if (balle) pose('echange', 'Renvois d’affilée', b.echange, fois, plus, b.echange > 0); else pose('contres', 'Contres', b.frappes, fois, plus, b.frappes > 0);
  pose('duree', gagne ? 'Victoire en' : 'Durée', Math.max(1, Math.round(b.duree)), mn, moins, gagne);
  return `<dl class="chiffres">${l.join('')}</dl>`;
}
function finMatch(a) {
  const gagne = a.gagnant === a.moi, ia = partie.mode === 'ia'; S.victoire(gagne); vibre(gagne ? [40, 40, 40, 40, 120] : 200);
  let plus = '', prime = '';
  if (ia && gagne) { const n = partie.niveau, k = partie.persos.moi, id = clePal(k), av = sommet(k), t = TEINTES.find((x) => x.niveau > av && x.niveau <= n); if (t) prime = `<p class="prime">Couleur « ${t.nom} » débloquée pour ${PERSOS[k].nom}</p>`; if ((palmares[id] || 0) < n) { palmares[id] = n; ecrit('tb-palmares', palmares); } if (n < 9) plus = `<button class="gros" data-a="monte">Affronter le niveau ${n + 1}</button>`; }
  if (pvp) { pvp.serie ??= [0, 0]; pvp.serie[gagne ? 0 : 1]++; prime = `<p class="prime">Soirée : ${pvp.serie[0]} à ${pvp.serie[1]}</p>`; }
  const p = panneau(`<h2>${svg(gagne ? 'victoire' : 'défaite', { ep: 1.3 })}</h2>${score(a.m, a.moi)}${prime}${chiffres(gagne)}${plus}<button class="gros ${plus ? 'second' : ''}" data-a="revanche">${ia ? 'Rejouer' : 'Revanche'}</button><div class="rang"><button data-a="change">Changer de kaiju</button><button data-a="accueil">Accueil</button></div>`, gagne ? '' : 'perdu');
  if (pvp) { pvp.moi = pvp.adv = null; }
  p.style.pointerEvents = 'none'; setTimeout(() => { p.style.pointerEvents = ''; }, 800);
  p.onclick = (e) => {
    const b = e.target.closest('[data-a]')?.dataset.a; if (!b) return;
    if (b === 'accueil') return sortie('accueil');
    if (b === 'monte') { choixJ.niveau++; ecrit('tb-choix', choixJ); lanceIA(); } else if (ia) { if (b === 'revanche') lanceIA(); else { sortie('choix'); pile = ['accueil']; } } else if (b === 'revanche') { pvp.moi = choixJ.perso; liaison.dit({ t: 'perso', p: pvp.moi, c: teinte(pvp.moi) }); e.target.closest('button').textContent = 'On attend l’autre joueur'; lancePvp(); } else { partie = null; va('choix', false); }
  };
}
function sortie(ou) { partie = null; consigne(null); veille?.release?.(); son.charge(0); if (ou === 'accueil') quittePvp(); $('#calque').hidden = true; va(ou, false); }

// ---------- pause ----------
function metPause(on, distant) {
  if (!partie || !['jeu', 'compte', 'entracte'].includes(partie.phase) || partie.pause === on) return;
  partie.pause = on; cmd.lache(); son.charge(0);
  if (pvp && !distant) liaison.dit({ t: 'pause', on });
  if (!on) return panneau(null);
  const p = panneau(`<h2>${svg('pause')}</h2>${distant ? '<p class="intro">L’autre joueur a mis en pause.</p>' : ''}<button class="gros" data-a="reprend">Reprendre</button>${tactile && reglages.mode === 'incline' ? '<button class="gros second" data-a="recal">Recalibrer ici</button>' : ''}<button data-a="abandonne">Quitter</button>`);
  p.onclick = async (e) => {
    const b = e.target.closest('[data-a]'); if (!b) return;
    if (b.dataset.a === 'reprend') metPause(false); else if (b.dataset.a === 'abandonne') sortie('accueil');
    else { if (await incline.autorise() !== 'ok') { b.textContent = 'Capteurs indisponibles'; return; } b.textContent = 'Ne bouge plus'; b.textContent = await incline.calibre() ? 'Recalibré' : 'Ça bougeait trop, réessaie'; vibre(30); }
  };
}
$('#pause').onclick = () => metPause(true);
addEventListener('keydown', (e) => { if (e.code === 'Escape' || e.code === 'KeyP') { if (partie) metPause(!partie.pause); } });
document.addEventListener('visibilitychange', () => { if (document.hidden) metPause(true); son.suspend(document.hidden); });

// ---------- deux téléphones ----------
function etatSalon(t, code) { $('#salon-texte').textContent = t; $('#salon-code').innerHTML = code ? svg(code, { ep: 1.4 }) : ''; $('#salon-cree').hidden = !!code || !liaison?.ouvert; $('#salon-form').hidden = !!code || !liaison?.ouvert; if (code || !liaison?.ouvert) $('#salon-liste').replaceChildren(); }
async function ouvreSalon() {
  quittePvp(); liaison = new Liaison({ salon: messageSalon, jeu: messageJeu, etat: etatLiaison });
  etatSalon('Connexion au serveur.'); await liaison.connecte();
}
function etatLiaison(e) {
  if (e === 'ouvert') etatSalon('Le mode est celui du téléphone qui crée la partie. L’autre la rejoint. Tenez-les face à face, le haut contre le haut.');
  else if (e === 'echec') etatSalon('Le serveur ne répond pas. Vérifie qu’il tourne sur le PC et que les deux téléphones sont sur le même Wi-Fi.');
  else if (e === 'perdu') coupure('La connexion au serveur est coupée.');
}
function coupure(t) { consigne(null); const enJeu = !!partie || pvp; pvp = null; if (enJeu) { partie = null; son.charge(0); $('#calque').hidden = true; va('salon', false); } etatSalon(t); if (liaison?.ouvert) liaison.demande({ s: 'liste' }); }
function messageSalon(m) {
  if (m.s === 'liste') {
    if (ecran !== 'salon') return;
    $('#salon-liste').replaceChildren(...m.l.map((x) => { const b = document.createElement('button'), a = document.createElement('span'), c = document.createElement('span'); a.textContent = `Rejoindre ${PERSOS[x.perso]?.nom || 'la partie'}`; c.textContent = x.code; b.append(a, c); b.onclick = () => liaison.demande({ s: 'rejoint', code: x.code }); return b; }));
  } else if (m.s === 'code') etatSalon('Sur l’autre téléphone, touche cette partie ou tape ce code.', m.code);
  else if (m.s === 'refus') $('#salon-texte').textContent = 'Aucune partie en attente avec ce code.';
  else if (m.s === 'pret') { pvp = { role: m.role, moi: null, adv: null, type: choixJ.type }; if (m.role === 'hote') liaison.dit({ t: 'type', v: pvp.type }); S.pret(); vibre(30); va('choix', false); } else if (m.s === 'parti') coupure('L’autre joueur est parti.');
}
$('#salon-cree').onclick = () => liaison.demande({ s: 'cree', perso: choixJ.perso });
$('#salon-form').onsubmit = (e) => { e.preventDefault(); const c = $('#code').value.trim(); if (c) liaison.demande({ s: 'rejoint', code: c }); $('#code').blur(); };
function messageJeu(m) {
  if (!pvp) return;
  if (m.t === 'type') { pvp.type = m.v === 'balle' ? 'balle' : 'duel'; if (ecran === 'choix') dessineChoix(); } else if (m.t === 'perso') { if (!PERSOS[m.p]) return; pvp.adv = m.p; pvp.advT = TEINTES[m.c] ? m.c : 0; if (ecran === 'choix') dessineChoix(); lancePvp(); } else if (m.t === 'pret') { if (pvp.role === 'hote' && partie?.phase === 'attente') partie.demarre(); } else if (m.t === 'pause') metPause(!!m.on, true); else partie?.recoit(m);
}
// L'invité monte sa partie puis dit « prêt » ; l'hôte n'annonce le départ qu'à ce moment-là.
function lancePvp() {
  if (!pvp?.moi || !pvp.adv) return;
  const hote = pvp.role === 'hote', p = new Partie({ mode: hote ? 'hote' : 'invite', type: pvp.type, moi: pvp.moi, adv: pvp.adv, envoie: (m) => liaison.dit(m), surPhase }), d = p.demarre.bind(p);
  p.demarre = () => {}; entreEnJeu(p, pvp.moi, pvp.adv, pvp.advT); p.demarre = d;
  if (hote) { if (pvp.pretRecu) { pvp.pretRecu = false; d(); } } else liaison.dit({ t: 'pret' });
}
function quittePvp() { pvp = null; if (liaison) { liaison.ferme(); liaison = null; } }

// ---------- boucle ----------
let av = performance.now();
function image(n) {
  requestAnimationFrame(image);
  const dt = Math.min(0.05, (n - av) / 1000); av = n;
  if (!window.tb?.manuel) trame(dt);
}
function trame(dt) {
  if (partie) {
    if (partie.moi) { const [x, y] = cmd.axes(); partie.moi.entree.ax = x; partie.moi.entree.ay = y; if (liaison) partie.latence = partie.moi.latence = Math.min(0.15, liaison.latence); }
    partie.avance(dt);
    if (partie?.moi) {
      const f = partie.moi.f, e = partie.moi.adv, bl = partie.type === 'balle';
      if (partie.phase === 'jeu' && !partie.essai) son.ambiance((bl ? Math.max(...partie.manches) >= partie.cible - 5 : f.vies === 1 && e.v === 1) ? 'final' : 'combat'); son.tension(Math.min(1, Math.max(f.pct, e.p) / 130 + (partie.type === 'balle' ? (Math.max(...partie.manches) / partie.cible) * 0.5 : (partie.cible - Math.min(f.vies, e.v)) * 0.22)));
      const inter = partie.phase === 'compte' && partie.t < 0.05; if (!inter) rendu.image(partie, partie.pause ? 0 : dt, partie.pause || partie.phase !== 'jeu');
    }
  }
  if (!partie && ecran === 'calibrage') dessineBille();
}
requestAnimationFrame(image);
addEventListener('resize', () => { if (ecran === 'choix') dessineChoix(); if (ecran === 'adversaire') dessineAdv(); });
va('accueil');
// accès de test dans la console
window.tb = { manuel: false, trames(s) { for (let i = 0; i < s * 60; i++) trame(1 / 60); }, get partie() { return partie; }, son, rendu, reglages, cmd };
