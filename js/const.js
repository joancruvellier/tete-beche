// Mesures du terrain, en unités logiques (indépendantes de la taille du téléphone).
export const W = 400;          // largeur d'un terrain
export const H = 576;          // profondeur d'un terrain (80 % de 720)
export const FEN = 144;        // fenêtre sur l'adversaire (20 % de 720)
export const HAUT_MIN = 74;    // on ne s'approche pas plus du passage
export const PAS = 1 / 120;    // pas fixe de la simulation

export const TRANSIT = 0.18;   // traversée entre les deux écrans : masque la latence
export const SEUIL_CHARGE = 0.17; // en dessous : tir ; au-dessus : charge
export const CHARGE_MAX_TENUE = 2.4;
export const FREIN = 3.4;      // amortissement du recul (1/s)
export const VIES = 3;
export const VIT_TIR = 1.32;    // réglages globaux de rythme
export const DEGATS = 1.72;
export const RECUL = 1.32;
export const MORT_SUBITE = 45; // s
export const MANCHES_GAGNANTES = 2;

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const hasard = (a, b) => a + Math.random() * (b - a);
export const signe = () => (Math.random() < 0.5 ? -1 : 1);
export const choix = (l) => l[Math.floor(Math.random() * l.length)];

// Replie une abscisse dans [r, W-r] comme si elle rebondissait sur les murs.
export function replie(x, r = 0) {
  const l = W - 2 * r;
  let u = (x - r) % (2 * l);
  if (u < 0) u += 2 * l;
  return r + (u > l ? 2 * l - u : u);
}
