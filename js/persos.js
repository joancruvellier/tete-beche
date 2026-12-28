// Les 8 kaiju. Ils bougent, encaissent et contrent tous pareil (voir const.js) : seul leur tir change.
// Une seule particularité chacun, et la charge est le même tir en plus gros.
//   arme   : forme (k), rayon (r), demi-longueur (l), vitesse (v), dégâts d'un projectile du tir simple, en % (dmg), rebonds (reb)
//   ecarts : un projectile par angle ; salve : nombre de tirs à la suite ; angle : visée maximale
import { SEUIL_LOURD, lerp } from './const.js';

export const SOL = '#0b0b0f'; // le noir commun à tout le jeu
export const ORDRE = ['caldeira', 'dard', 'phalene', 'couveuse', 'roc', 'faucheur', 'enclume', 'chimere'];

export const PERSOS = {
  caldeira: {
    nom: 'CALDEIRA', role: 'Gros tir lent', vif: '#ff8a1f', texte: 'Une grosse boule, lente.',
    mun: 3, recharge: 0.78, cadence: 0.36, tCharge: 0.95, angle: 0.8,
    arme: { k: 'rond', r: 23.5, v: 500, dmg: 6.3, reb: 2 },
  },
  dard: {
    nom: 'DARD', role: 'Petit tir très rapide', vif: '#4a93ff', texte: 'Un trait fin, très rapide.',
    mun: 4, recharge: 0.6, cadence: 0.28, tCharge: 0.85, angle: 0.6,
    arme: { k: 'trait', r: 6, l: 11, v: 810, dmg: 4.2, reb: 2 },
  },
  phalene: {
    nom: 'PHALÈNE', role: 'Deux tirs en V', vif: '#ffd60a', texte: 'Deux tirs qui s’écartent.',
    mun: 3, recharge: 0.74, cadence: 0.34, tCharge: 0.95, angle: 0.7,
    arme: { k: 'rond', r: 12, v: 620, dmg: 2.8, reb: 2 }, ecarts: [-0.15, 0.15],
  },
  couveuse: {
    nom: 'COUVEUSE', role: 'Trois tirs à la suite', vif: '#9b6bff', texte: 'Trois petits tirs, l’un derrière l’autre.',
    mun: 3, recharge: 0.74, cadence: 0.42, tCharge: 0.95, angle: 0.7,
    arme: { k: 'rond', r: 13.5, v: 720, dmg: 1.7, reb: 2 }, salve: 3,
  },
  roc: {
    nom: 'ROC', role: 'Rebondit sur les murs', vif: '#1fe08a', texte: 'Un bloc qui rebondit sans s’arrêter.',
    mun: 4, recharge: 0.62, cadence: 0.3, tCharge: 0.9, angle: 1.08,
    arme: { k: 'carre', r: 17.5, v: 680, dmg: 5.5, reb: 9 },
  },
  faucheur: {
    nom: 'FAUCHEUR', role: 'Tir qui revient', vif: '#22e3e0', texte: 'Il part, puis revient : deux chances de toucher.',
    mun: 3, recharge: 0.9, cadence: 0.32, tCharge: 0.9, angle: 0.75,
    arme: { k: 'faux', r: 14.5, v: 800, dmg: 4.2, reb: 2, frein: 660, perce: true },
  },
  enclume: {
    nom: 'ENCLUME', role: 'Tir large', vif: '#ff3b4e', texte: 'Une barre large.',
    mun: 3, recharge: 0.86, cadence: 0.36, tCharge: 0.95, angle: 0.65,
    arme: { k: 'barre', r: 6, l: 22.5, v: 520, dmg: 4.1, reb: 2 },
  },
  chimere: {
    nom: 'CHIMÈRE', role: 'Deux diagonales opposées', vif: '#ff62c8', texte: 'Deux tirs, un de chaque côté. Les murs les ramènent.',
    mun: 3, recharge: 0.72, cadence: 0.34, tCharge: 0.95, angle: 0.4,
    arme: { k: 'losange', r: 12, v: 680, dmg: 3.1, reb: 4 }, ecarts: [-0.5, 0.5],
  },
};

const UN = [0];
export const ecarts = (P) => P.ecarts || UN;

// Taille et force du tir selon la charge n (0 : tir simple).
// Dégâts en %, comme dans Smash : tir simple × 1, charge à moitié × 2,4, charge pleine × 4,4.
const force = (n) => 1 + 2.2 * n + 1.2 * n * n;
export function calibre(P, n) {
  const { k, r, l = 0, v, dmg, reb, frein = 0, perce = false } = P.arme;
  const g = n > 0 ? lerp(1.35, 1.9, n) : 1;
  return { k, r: r * g, l: l * g, v: v * (n > 0 ? lerp(1, 1.12, n) : 1), dmg: dmg * force(n), volee: ecarts(P).length * (P.salve || 1), reb, frein, perce, n, lourd: n > SEUIL_LOURD };
}

export function attaque(c, a, n) {
  for (const e of ecarts(c.P)) {
    const { v, ...p } = calibre(c.P, n), t = a * c.P.angle + e;
    c.lance({ ...p, x: c.f.x, y: c.f.y - 22, vx: Math.sin(t) * v, vy: -Math.cos(t) * v });
  }
}
