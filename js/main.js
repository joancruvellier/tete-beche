import { ORDRE, PERSOS, BONUS } from './persos.js';
import { NOMS_NIVEAUX } from './ia.js';
import { Partie } from './partie.js';
import { Rendu, vibre } from './rendu.js';
import { Commandes, incline, reglages, sauve, courbe } from './entree.js';
import { Liaison } from './reseau.js';
import { carte, figure } from './figures.js';
import { svg } from './glyphes.js';
import * as son from './son.js';

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const S = son.S, tactile = matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
const lit = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const ecrit = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* navigation privée */ } };

const choixJ = Object.assign({ perso: 'bombarde', adv: 'hasard', niveau: 3 }, lit('tb-choix', {}));
if (!PERSOS[choixJ.perso]) choixJ.perso = 'bombarde';
const palmares = lit('tb-palmares', {}); // « perso » -> plus haut niveau battu
let partie = null, liaison = null, pvp = null, ecran = null, pile = [];

const rendu = new Rendu($('#scene'));
const cmd = new Commandes($('#scene'), (nom, arg) => partie?.moi && !partie.pause && partie.moi.evt(nom, arg));
son.volumes({ fx: reglages.fx, mus: reglages.mus });
incline.charge();

// ---------- navigation ----------
function theme(p, q) { const r = document.documentElement.style; if (p) { r.setProperty('--vif', PERSOS[p].vif); r.setProperty('--sol', PERSOS[p].sol); } if (q) { r.setProperty('--vif2', PERSOS[q].vif); r.setProperty('--sol2', PERSOS[q].sol); } }
function va(id, garde = true) {
  if (garde && ecran && ecran !== id) pile.push(ecran);
  ecran = id; $$('.ecran').forEach((e) => e.classList.toggle('vu', e.id === id));
  if (id) { $('#calque').hidden = true; cmd.actif = false; }
  if (id === 'accueil') { pile = []; const a = choixJ.perso; theme(a, ORDRE[(ORDRE.indexOf(a) + 3) % 8]); son.tension(0.1); }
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
for (const n of ['pointerup', 'keydown', 'click']) addEventListener(n, () => { son.reveille(); son.musique(true, 118); }, { capture: true });
$$('[data-g]').forEach((e) => { e.innerHTML = svg(e.dataset.g, { ep: e.classList.contains('logo') ? 1.35 : 1.15 }); });

// ---------- choix du personnage ----------
function tuiles(boite, choisi, avec) {
  boite.replaceChildren(...ORDRE.map((id) => {
    const b = document.createElement('button'), c = document.createElement('canvas'); b.className = 'tuile'; b.dataset.id = id; b.setAttribute('role', 'radio'); b.setAttribute('aria-label', PERSOS[id].nom);
    b.style.setProperty('--c-vif', PERSOS[id].vif); b.style.setProperty('--c-sol', PERSOS[id].sol); b.append(c); return b;
  }));
  if (avec) { const b = document.createElement('button'); b.className = 'tuile hasard'; b.dataset.id = 'hasard'; b.setAttribute('role', 'radio'); b.textContent = 'Au hasard'; boite.append(b); }
  peinsTuiles(boite, choisi);
}
function peinsTuiles(boite, choisi) {
  for (const b of $$('.tuile', boite)) {
    const id = b.dataset.id, pris = id === choisi; b.setAttribute('aria-checked', pris); const c = $('canvas', b); if (!c) continue;
    const d = Math.min(3, devicePixelRatio || 1), w = c.clientWidth, h = c.clientHeight; c.width = w * d; c.height = h * d; const x = c.getContext('2d'); x.scale(d, d); x.translate(w / 2, h / 2 + 1);
    const P = PERSOS[id]; figure(x, id, Math.min(w, h) * 0.27, { plein: pris ? P.sol : P.vif, creux: pris ? P.vif : P.sol });
  }
}
function dessineChoix() {
  const id = choixJ.perso, P = PERSOS[id]; theme(id);
  $('#choix .nom').innerHTML = svg(P.nom, { ep: 1.2 }); $('#choix .role').textContent = P.role; $('#choix .accroche').textContent = P.accroche;
  const j = [['Vitesse', (P.vit - 160) / 100], ['Poids', (P.poids - 0.7) / 0.65], ['Contre', (P.contre.duree * P.contre.R - 8) / 13]];
  $('#choix .jauges').innerHTML = j.map(([n, v]) => `<dt>${n}</dt><dd><i style="width:${Math.round(Math.max(0.1, Math.min(1, v)) * 100)}%"></i></dd>`).join('');
  const t = P.textes; $('#choix .coups').innerHTML = [['Tir', t.tir], ['Chargé', t.charge], ['Spécial', t.special], ['Ultime', t.ultime]].map(([n, [a, b]]) => `<div><span>${n}</span><p><b>${a}.</b> ${b}</p></div>`).join('') + `<div><span>Faiblesse</span><p>${t.faiblesse}</p></div>`;
  const g = $('#grille-perso'); if (!g.children.length) tuiles(g, id); else peinsTuiles(g, id);
  $('#note-choix').textContent = pvp ? (pvp.adv ? `L’autre joueur a choisi ${PERSOS[pvp.adv].nom}.` : 'L’autre joueur choisit.') : palmares[id] ? `Niveau ${palmares[id]} battu avec ce perso.` : '';
  $('#valide-perso').textContent = pvp ? (pvp.moi ? 'On attend l’autre joueur' : 'Prêt') : 'Choisir'; $('#valide-perso').disabled = !!pvp?.moi;
}
$('#grille-perso').addEventListener('click', (e) => { const b = e.target.closest('.tuile'); if (!b || pvp?.moi) return; choixJ.perso = b.dataset.id; ecrit('tb-choix', choixJ); $('#choix .defile').scrollTop = 0; dessineChoix(); });
$('#valide-perso').onclick = () => { if (pvp) avantMatch(() => { va('choix', false); pvp.moi = choixJ.perso; liaison.dit({ t: 'perso', p: pvp.moi }); dessineChoix(); lancePvp(); }); else va('adversaire'); };

function dessineAdv() {
  const g = $('#grille-adv'); if (!g.children.length) tuiles(g, choixJ.adv, true); else peinsTuiles(g, choixJ.adv);
  const n = choixJ.niveau; $('#niv-chiffre').innerHTML = svg(n, { ep: 1.4 }); $('#niv-nom').textContent = NOMS_NIVEAUX[n - 1];
  const l = $('#niveaux'); if (!l.children.length) for (let i = 1; i <= 9; i++) { const b = document.createElement('button'); b.textContent = i; b.style.setProperty('--n', i); b.setAttribute('role', 'radio'); b.onclick = () => { choixJ.niveau = i; ecrit('tb-choix', choixJ); dessineAdv(); }; l.append(b); }
  [...l.children].forEach((b, i) => { b.classList.toggle('pris', i < n); b.setAttribute('aria-checked', i + 1 === n); });
  const m = palmares[choixJ.perso] || 0; $('#bilan').textContent = m >= 9 ? `Tu as battu le niveau 9 avec ${PERSOS[choixJ.perso].nom}.` : m ? `Avec ${PERSOS[choixJ.perso].nom}, tu as battu le niveau ${m}.` : '';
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
  const ok = await incline.calibre(); calibre = false; $('#calibre').disabled = false; S.jauge(); vibre(30);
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
  if (i.id in CURS) { reglages[i.id] = +i.value; i.nextElementSibling.textContent = CURS[i.id](+i.value); son.volumes({ fx: reglages.fx, mus: reglages.mus }); } else if (i.type === 'checkbox') { reglages[i.id] = i.checked; if (i.id === 'vibre') vibre(40); } else if (i.name === 'mode') reglages.mode = i.value; else return;
  sauve();
});
$('#gestes').innerHTML = [['Taper', 'Tir', 'Espace'], ['Maintenir, relâcher', 'Attaque chargée', 'Espace tenu'], ['Glisser à gauche ou à droite', 'Contre. Le tir repart de ce côté.', 'F'], ['Glisser vers le haut', 'Spécial', 'E'], ['Glisser vers le bas', 'Esquive, dans le sens de l’inclinaison', 'Maj'], ['Maintenir, puis glisser vers le haut', 'Ultime, quand la barre du bas est pleine', 'R'], ['Maintenir, puis glisser vers le bas', 'Feinte : la charge est annulée', 'C']]
  .map(([g, a, k]) => `<tr><td>${g}${tactile ? '' : `<small>Clavier : ${k}</small>`}</td><td>${a}</td></tr>`).join('') + (tactile ? '' : '<tr><td>Se déplacer</td><td>Flèches ou ZQSD</td></tr>');

// ---------- match ----------
let veille;
function plein() {
  if (tactile && !document.fullscreenElement && document.documentElement.requestFullscreen) document.documentElement.requestFullscreen({ navigationUI: 'hide' }).then(() => screen.orientation?.lock?.('portrait')).catch(() => {});
  navigator.wakeLock?.request('screen').then((w) => { veille = w; }).catch(() => {});
}
function entreEnJeu(p, moi, adv) {
  partie = p; ecran = null; pile = []; $$('.ecran').forEach((e) => e.classList.remove('vu')); $('#calque').hidden = false; panneau(null); theme(moi, adv);
  rendu.raz(); rendu.couleurs(moi, adv); rendu.taille(); cmd.actif = true; plein(); p.demarre();
}
function lanceIA() {
  const adv = choixJ.adv === 'hasard' ? ORDRE[Math.floor(Math.random() * 8)] : choixJ.adv;
  entreEnJeu(new Partie({ mode: 'ia', moi: choixJ.perso, adv, niveau: choixJ.niveau, surPhase }), choixJ.perso, adv);
}
function panneau(html) { const p = $('#panneau'); p.hidden = html === null; p.innerHTML = html ?? ''; if (html !== null) { p.style.animation = 'none'; void p.offsetWidth; p.style.animation = ''; } return p; }
const score = (m, i) => `<div class="score">${svg(m[i], { ep: 1.4 })}<span>${svg('-')}</span>${svg(m[1 - i], { ep: 1.4 })}</div>`;
const carteBonus = (b, tag = 'button') => `<${tag} class="bonus" data-b="${b}"><b>${BONUS[b].nom}</b>${BONUS[b].texte}</${tag}>`;

function surPhase(ph, a) {
  const nomAdv = PERSOS[partie?.persos.adv || 'bluff'].nom;
  if (ph !== 'top') $('#decompte').innerHTML = '';
  if (ph === 'compte') { panneau(null); rendu.raz(); } else if (ph === 'top') { $('#decompte').innerHTML = svg(a.k, { ep: 1.5 }); S.top(a.k); } else if (ph === 'jeu') { $('#decompte').innerHTML = svg('duel', { ep: 1.4 }); S.top(0); vibre(30); setTimeout(() => { if (partie?.phase === 'jeu') $('#decompte').innerHTML = ''; }, 650); } else if (ph === 'bonus') {
    const perdu = a.perdant === a.moi; S.victoire(!perdu);
    const p = panneau(`<h2>${svg(perdu ? 'manche perdue' : 'manche gagnée')}</h2>${score(a.m, a.moi)}` + (perdu ? `<p class="intro">Choisis un bonus. Il dure jusqu’à la fin du match.</p>${a.choix.map((b) => carteBonus(b)).join('')}` : `<p class="intro">${nomAdv} choisit un bonus.</p>`));
    if (perdu) { // évite de choisir par erreur en continuant de taper
      p.style.pointerEvents = 'none'; setTimeout(() => { p.style.pointerEvents = ''; }, 650);
      p.onclick = (e) => { const b = e.target.closest('.bonus'); if (b) partie.choisit(b.dataset.b); };
    } else p.onclick = null;
  } else if (ph === 'pris') { const moi = a.perdant === a.moi; const p = panneau(`<h2>${svg(moi ? 'tu prends' : 'il prend')}</h2>${carteBonus(a.pris, 'div')}`); p.onclick = null; } else if (ph === 'fin') finMatch(a);
}
function finMatch(a) {
  const gagne = a.gagnant === a.moi, t = partie.total, ia = partie.mode === 'ia'; S.victoire(gagne); vibre(gagne ? [40, 40, 40, 40, 120] : 200);
  let plus = '';
  if (ia && gagne) { const n = partie.niveau, id = partie.persos.moi; if ((palmares[id] || 0) < n) { palmares[id] = n; ecrit('tb-palmares', palmares); } if (n < 9) plus = `<button class="gros" data-a="monte">Affronter le niveau ${n + 1}</button>`; }
  const p = panneau(`<h2>${svg(gagne ? 'victoire' : 'défaite', { ep: 1.3 })}</h2>${score(a.m, a.moi)}<dl><dt>Durée</dt><dd>${Math.floor(t.duree / 60)} min ${String(Math.round(t.duree % 60)).padStart(2, '0')}</dd><dt>Tirs renvoyés</dt><dd>${t.contres}</dd><dt>Plus long échange</dt><dd>${t.echange}</dd><dt>Dégâts infligés</dt><dd>${Math.round(t.degats)} %</dd></dl>${plus}<button class="gros ${plus ? 'second' : ''}" data-a="revanche">${ia ? 'Rejouer' : 'Revanche'}</button><div class="rang"><button data-a="change">Changer de perso</button><button data-a="accueil">Accueil</button></div>`);
  if (pvp) { pvp.moi = pvp.adv = null; }
  p.style.pointerEvents = 'none'; setTimeout(() => { p.style.pointerEvents = ''; }, 800);
  p.onclick = (e) => {
    const b = e.target.closest('[data-a]')?.dataset.a; if (!b) return;
    if (b === 'accueil') return sortie('accueil');
    if (b === 'monte') { choixJ.niveau++; ecrit('tb-choix', choixJ); lanceIA(); } else if (ia) { if (b === 'revanche') lanceIA(); else { sortie('choix'); pile = ['accueil']; } } else if (b === 'revanche') { pvp.moi = choixJ.perso; liaison.dit({ t: 'perso', p: pvp.moi }); e.target.closest('button').textContent = 'On attend l’autre joueur'; lancePvp(); } else { partie = null; va('choix', false); }
  };
}
function sortie(ou) { partie = null; veille?.release?.(); son.charge(0); if (ou === 'accueil') quittePvp(); $('#calque').hidden = true; va(ou, false); }

// ---------- pause ----------
function metPause(on, distant) {
  if (!partie || !['jeu', 'compte'].includes(partie.phase) || partie.pause === on) return;
  partie.pause = on; cmd.lache(); son.charge(0);
  if (pvp && !distant) liaison.dit({ t: 'pause', on });
  if (!on) return panneau(null);
  const p = panneau(`<h2>${svg('pause')}</h2>${distant ? '<p class="intro">L’autre joueur a mis en pause.</p>' : ''}<button class="gros" data-a="reprend">Reprendre</button>${tactile && reglages.mode === 'incline' ? '<button class="gros second" data-a="recal">Recalibrer ici</button>' : ''}<button data-a="abandonne">Quitter le match</button>`);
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
  if (e === 'ouvert') etatSalon('Crée une partie sur un téléphone, rejoins-la sur l’autre. Tenez-les face à face, le haut contre le haut.');
  else if (e === 'echec') etatSalon('Le serveur ne répond pas. Vérifie qu’il tourne sur le PC et que les deux téléphones sont sur le même Wi-Fi.');
  else if (e === 'perdu') coupure('La connexion au serveur est coupée.');
}
function coupure(t) { const enJeu = !!partie || pvp; pvp = null; if (enJeu) { partie = null; son.charge(0); $('#calque').hidden = true; va('salon', false); } etatSalon(t); if (liaison?.ouvert) liaison.demande({ s: 'liste' }); }
function messageSalon(m) {
  if (m.s === 'liste') {
    if (ecran !== 'salon') return;
    $('#salon-liste').replaceChildren(...m.l.map((x) => { const b = document.createElement('button'), a = document.createElement('span'), c = document.createElement('span'); a.textContent = `Rejoindre ${PERSOS[x.perso]?.nom || 'la partie'}`; c.textContent = x.code; b.append(a, c); b.onclick = () => liaison.demande({ s: 'rejoint', code: x.code }); return b; }));
  } else if (m.s === 'code') etatSalon('Sur l’autre téléphone, touche cette partie ou tape ce code.', m.code);
  else if (m.s === 'refus') $('#salon-texte').textContent = 'Aucune partie en attente avec ce code.';
  else if (m.s === 'pret') { pvp = { role: m.role, moi: null, adv: null }; S.jauge(); vibre(30); va('choix', false); } else if (m.s === 'parti') coupure('L’autre joueur est parti.');
}
$('#salon-cree').onclick = () => liaison.demande({ s: 'cree', perso: choixJ.perso });
$('#salon-form').onsubmit = (e) => { e.preventDefault(); const c = $('#code').value.trim(); if (c) liaison.demande({ s: 'rejoint', code: c }); $('#code').blur(); };
function messageJeu(m) {
  if (!pvp) return;
  if (m.t === 'perso') { if (!PERSOS[m.p]) return; pvp.adv = m.p; if (ecran === 'choix') dessineChoix(); lancePvp(); } else if (m.t === 'pret') { if (pvp.role === 'hote' && partie?.phase === 'attente') partie.demarre(); } else if (m.t === 'pause') metPause(!!m.on, true); else partie?.recoit(m);
}
// L'invité monte sa partie puis dit « prêt » ; l'hôte n'annonce la manche qu'à ce moment-là.
function lancePvp() {
  if (!pvp?.moi || !pvp.adv) return;
  const hote = pvp.role === 'hote', p = new Partie({ mode: hote ? 'hote' : 'invite', moi: pvp.moi, adv: pvp.adv, envoie: (m) => liaison.dit(m), surPhase }), d = p.demarre.bind(p);
  p.demarre = () => {}; entreEnJeu(p, pvp.moi, pvp.adv); p.demarre = d;
  if (hote) { if (pvp.pretRecu) { pvp.pretRecu = false; d(); } } else liaison.dit({ t: 'pret' });
}
function quittePvp() { pvp = null; if (liaison) { liaison.ferme(); liaison = null; } }

// ---------- boucle ----------
let av = performance.now(), tCarte = 0;
function image(n) {
  requestAnimationFrame(image);
  const dt = Math.min(0.05, (n - av) / 1000); av = n;
  if (!window.tb?.manuel) trame(dt);
}
function trame(dt) {
  tCarte += dt;
  if (partie) {
    if (partie.moi) { const [x, y] = cmd.axes(); partie.moi.entree.ax = x; partie.moi.entree.ay = y; if (liaison) partie.latence = partie.moi.latence = Math.min(0.15, liaison.latence); }
    partie.avance(dt);
    if (partie?.moi) {
      const f = partie.moi.f, e = partie.moi.adv; son.tension(Math.min(1, Math.max(f.pct, e.p) / 130 + (3 - Math.min(f.vies, e.v)) * 0.22));
      const inter = partie.phase === 'compte' && partie.t < 0.05; if (!inter) rendu.image(partie, partie.pause ? 0 : dt, partie.pause || partie.phase !== 'jeu');
    }
  } else if (ecran === 'choix') carte($('#choix .grande'), PERSOS[choixJ.perso], choixJ.perso, { t: tCarte });
  else if (ecran === 'calibrage') dessineBille();
}
requestAnimationFrame(image);
addEventListener('resize', () => { if (ecran === 'choix') dessineChoix(); if (ecran === 'adversaire') dessineAdv(); });
va('accueil');
// accès de test dans la console
window.tb = { manuel: false, trames(s) { for (let i = 0; i < s * 60; i++) trame(1 / 60); }, get partie() { return partie; }, son, rendu, reglages, cmd };
