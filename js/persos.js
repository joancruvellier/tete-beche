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
    mun: 6, recharge: 0.65, cadence: 0.34, tCharge: 1.25, angle: 0.6,
    arme: { k: 'rond', r: 14.5, v: 500, dmg: 6.3, reb: 0 },
  },
  dard: {
    nom: 'DARD', role: 'Petit tir très rapide', vif: '#4a93ff', texte: 'Un trait fin, très rapide.',
    mun: 14, recharge: 0.33, cadence: 0.2, tCharge: 0.6, angle: 0.38,
    arme: { k: 'trait', r: 4.6, l: 9, v: 810, dmg: 4.2, reb: 0 },
  },
  phalene: {
    nom: 'PHALÈNE', role: 'Deux tirs en V', vif: '#ffd60a', texte: 'Deux tirs qui s’écartent.',
    mun: 10, recharge: 0.34, cadence: 0.27, tCharge: 0.9, angle: 0.55,
    arme: { k: 'rond', r: 7.5, v: 620, dmg: 2.8, reb: 0 }, ecarts: [-0.15, 0.15],
  },
  couveuse: {
    nom: 'COUVEUSE', role: 'Trois tirs à la suite', vif: '#9b6bff', texte: 'Trois petits tirs, l’un derrière l’autre.',
    mun: 8, recharge: 0.44, cadence: 0.36, tCharge: 1.05, angle: 0.55,
    arme: { k: 'rond', r: 8.6, v: 720, dmg: 1.7, reb: 0 }, salve: 3,
  },
  roc: {
    nom: 'ROC', role: 'Rebondit sur les murs', vif: '#1fe08a', texte: 'Un bloc qui rebondit sur les murs.',
    mun: 10, recharge: 0.35, cadence: 0.26, tCharge: 0.75, angle: 1.08,
    arme: { k: 'carre', r: 12.5, v: 680, dmg: 5.5, reb: 9 },
  },
  faucheur: {
    nom: 'FAUCHEUR', role: 'Tir qui revient', vif: '#22e3e0', texte: 'Il part, puis revient : deux chances de toucher.',
    mun: 8, recharge: 0.72, cadence: 0.28, tCharge: 0.75, angle: 0.48,
    arme: { k: 'faux', r: 7.6, v: 800, dmg: 4.2, reb: 0, frein: 660, perce: true },
  },
  enclume: {
    nom: 'ENCLUME', role: 'Tir large', vif: '#ff3b4e', texte: 'Une barre large.',
    mun: 6, recharge: 0.63, cadence: 0.34, tCharge: 1.1, angle: 0.55,
    arme: { k: 'barre', r: 4, l: 14.5, v: 520, dmg: 4.1, reb: 0 },
  },
  chimere: {
    nom: 'CHIMÈRE', role: 'Deux diagonales opposées', vif: '#ff62c8', texte: 'Deux tirs, un de chaque côté. Les murs les ramènent.',
    mun: 10, recharge: 0.34, cadence: 0.27, tCharge: 1, angle: 0.45,
    arme: { k: 'losange', r: 9.6, v: 680, dmg: 3.1, reb: 1 }, ecarts: [-0.5, 0.5],
  },
};

const UN = [0];
export const ecarts = (P) => P.ecarts || UN;
export const cout = (P) => P.mun / 2; // munitions d'une charge pleine

// Taille et force du tir selon la charge n (0 : tir simple).
// Dégâts en %, comme dans Smash : tir simple × 1, charge à moitié × 2,4, charge pleine × 4,4.
const force = (n) => 1 + 2.2 * n + 1.2 * n * n;
export function calibre(P, n) {
  const { k, r, l = 0, v, dmg, reb, frein = 0, perce = false } = P.arme;
  const g = n > 0 ? lerp(1.5, 2.5, n) : 1;
  return { k, r: r * g, l: l * g, v: v * (n > 0 ? lerp(1, 1.12, n) : 1), dmg: dmg * force(n), volee: ecarts(P).length * (P.salve || 1), reb, frein, perce, n, lourd: n > SEUIL_LOURD };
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
