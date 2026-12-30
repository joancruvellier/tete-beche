// Les 8 kaiju. Ils bougent, encaissent et contrent tous pareil (voir const.js) : tir, munitions et charge changent.
// Une seule particularité chacun, et la charge est le même tir en plus gros.
//   mun      : munitions ; recharge : s pour en regagner une, quand on ne tire pas ; cadence : s entre deux tirs
//   tCharge  : s pour une charge pleine, qui coûte la moitié des munitions
//   arme     : forme (k), rayon (r), demi-longueur (l), vitesse (v), dégâts d'un projectile du tir simple, en % (dmg),
//              rebonds sur les murs (reb) : aucun, sauf Roc et Chimère
//   ecarts   : un projectile par angle ; salve : nombre de tirs à la suite ; angle : visée maximale
import { W, SEUIL_LOURD, clamp, lerp } from './const.js';

export const SOL = '#0b0b0f'; // le noir commun à tout le jeu
export const ORDRE = ['caldeira', 'dard', 'phalene', 'couveuse', 'roc', 'faucheur', 'enclume', 'chimere'];

export const PERSOS = {
  caldeira: {
    nom: 'CALDEIRA', role: 'Gros tir lent', vif: '#ff8a1f', texte: 'Une grosse boule, lente.',
    mun: 6, recharge: 0.65, cadence: 0.34, tCharge: 1.25, pleine: 2.45, angle: 0.6,
    arme: { k: 'rond', r: 14.5, v: 500, dmg: 7.6, reb: 0 },
  },
  dard: {
    nom: 'DARD', role: 'Petit tir très rapide', vif: '#4a93ff', texte: 'Un trait fin, très rapide.',
    mun: 14, recharge: 0.42, cadence: 0.2, tCharge: 0.6, pleine: 3.35, angle: 0.38,
    arme: { k: 'trait', r: 4.6, l: 9, v: 810, dmg: 3.0, reb: 0 },
  },
  phalene: {
    nom: 'PHALÈNE', role: 'Deux tirs en V', vif: '#ffd60a', texte: 'Deux tirs qui s’écartent.',
    mun: 10, recharge: 0.32, cadence: 0.27, tCharge: 0.9, pleine: 2.6, angle: 0.55,
    arme: { k: 'rond', r: 7.5, v: 620, dmg: 3.05, reb: 0 }, ecarts: [-0.15, 0.15],
  },
  couveuse: {
    nom: 'COUVEUSE', role: 'Trois tirs à la suite', vif: '#a63dff', texte: 'Trois petits tirs, l’un derrière l’autre.',
    mun: 8, recharge: 0.44, cadence: 0.36, tCharge: 1.05, pleine: 2.5, angle: 0.55,
    arme: { k: 'rond', r: 8.6, v: 720, dmg: 1.8, reb: 0 }, salve: 3,
  },
  roc: {
    nom: 'ROC', role: 'Rebondit sur les murs', vif: '#69ff96', texte: 'Un bloc qui rebondit sur les murs.',
    mun: 10, recharge: 0.33, cadence: 0.26, tCharge: 0.75, pleine: 2.4, angle: 1.08,
    arme: { k: 'carre', r: 12.5, v: 680, dmg: 6.2, reb: 9 },
  },
  faucheur: {
    nom: 'FAUCHEUR', role: 'Tir qui revient', vif: '#22e3e0', texte: 'Il part, puis revient : deux chances de toucher.',
    mun: 8, recharge: 0.92, cadence: 0.28, tCharge: 0.75, pleine: 5, angle: 0.48,
    arme: { k: 'faux', r: 7.2, v: 800, dmg: 2.65, reb: 0, frein: 660, perce: true },
  },
  enclume: {
    nom: 'ENCLUME', role: 'Tir large', vif: '#ff3b4e', texte: 'Une barre large.',
    mun: 6, recharge: 0.57, cadence: 0.34, tCharge: 1.1, pleine: 2.5, angle: 0.55,
    arme: { k: 'barre', r: 4, l: 14.5, v: 520, dmg: 4.6, reb: 0 },
  },
  chimere: {
    nom: 'CHIMÈRE', role: 'Deux diagonales opposées', vif: '#ff62c8', texte: 'Deux tirs, un de chaque côté. Les murs les ramènent.',
    mun: 10, recharge: 0.32, cadence: 0.27, tCharge: 1, pleine: 2.45, angle: 0.45,
    arme: { k: 'losange', r: 9.6, v: 680, dmg: 3.25, reb: 1 }, ecarts: [-0.5, 0.5],
  },
};

// Couleurs à débloquer, purement décoratives : la même teinte, plus pâle ou plus profonde.
export const TEINTES = [{ nom: 'Origine', niveau: 0 }, { nom: 'Pâle', niveau: 5 }, { nom: 'Profonde', niveau: 9 }];
const MELANGE = [null, ['#ffffff', 0.42], ['#3a3a48', 0.36]];
const rvb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
export function vifDe(id, t = 0) {
  const m = MELANGE[t], b = m && rvb(m[0]); if (!m) return PERSOS[id].vif;
  return `#${rvb(PERSOS[id].vif).map((v, i) => Math.round(lerp(v, b[i], m[1])).toString(16).padStart(2, '0')).join('')}`;
}

const UN = [0];
export const ecarts = (P) => P.ecarts || UN;
export const cout = (P) => P.mun / 2; // munitions d'une charge pleine

// Taille et force du tir selon la charge n (0 : tir simple).
// Dégâts en %, comme dans Smash. Une charge pleine vaut « pleine » tirs simples : plus elle coûte de munitions et
// moins le tir est gros, plus elle multiplie. Sinon, charger sans arrêt battrait toutes les autres façons de jouer.
const DEGATS = 1.5; // force commune à tous les tirs : règle la durée des duels
const force = (n, pleine) => DEGATS * (1 + (pleine - 1) * n * (0.35 + 0.65 * n));
export function calibre(P, n) {
  const { k, r, l = 0, v, dmg, reb, frein = 0, perce = false } = P.arme;
  const g = n > 0 ? lerp(1.5, 2.5, n) : 1;
  return { k, r: r * g, l: l * g, v: v * (n > 0 ? lerp(1, 1.12, n) : 1), dmg: dmg * force(n, P.pleine), volee: ecarts(P).length * (P.salve || 1), reb, frein, perce, n, lourd: n > SEUIL_LOURD };
}

// Angle de chaque projectile pour une inclinaison a. Un tir qui ne rebondit pas ne vise jamais le mur de son propre
// terrain : au pire il le longe. Sinon, collé au bord et incliné vers lui, on tirerait dans le vide.
export function angles(P, a, n, x, y) {
  const { r, l, k, reb } = calibre(P, n), e = r + (k === 'barre' ? l : 0), m = (d) => Math.atan(Math.max(0, d - e) / y);
  return ecarts(P).map((o) => (reb ? a * P.angle + o : clamp(a * P.angle + o, -m(x), m(W - x))));
}

export function attaque(c, a, n) {
  for (const t of angles(c.P, a, n, c.f.x, c.f.y)) {
    const { v, ...p } = calibre(c.P, n);
    c.lance({ ...p, x: c.f.x, y: c.f.y - 16, vx: Math.sin(t) * v, vy: -Math.cos(t) * v });
  }
}
