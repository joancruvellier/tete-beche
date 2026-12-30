// Mesures du terrain, en unités logiques (indépendantes de la taille du téléphone).
export const W = 400;          // largeur d'un terrain
export const H = 576;          // profondeur d'un terrain (80 % de 720)
export const FEN = 144;        // fenêtre sur l'adversaire (20 % de 720)
export const HAUT_MIN = 74;    // on ne s'approche pas plus du passage
export const PAS = 1 / 120;    // pas fixe de la simulation

export const TRANSIT = 0.18;   // traversée entre les deux écrans : masque la latence
export const SEUIL_CHARGE = 0.17; // en dessous : tir ; au-dessus : charge
export const SEUIL_LOURD = 0.35;  // part de charge à partir de laquelle l'attaque casse un contre
export const CHARGE_MAX_TENUE = 2.4;
// communs aux 8 persos : seules leurs attaques diffèrent
export const VIT = 450;           // vitesse de déplacement, téléphone bien incliné
export const DOSE = 0.45;          // dosage : plus c'est grand, plus une petite inclinaison bouge lentement (0 : proportionnel)
export const NOYAU = 7;           // rayon touchable : le noyau, seul endroit où un tir fait mal
export const ECH = 0.54;           // taille d'un kaiju à l'écran : 11 à 12 % de la largeur en moyenne
export const RAYON = 17;          // son corps : murs et bord
export const CONTRE = { duree: 0.34, R: 44, mult: 1.3 };
export const FREIN = 3.4;      // amortissement du recul (1/s)
export const VIES = 2;         // un duel est un seul combat : on perd à la dernière vie
export const VIT_TIR = 1.06;    // vitesse de tous les tirs
// Recul : la formule de Super Smash Bros. Ultimate, pour un poids de 100.
//   p : % après le coup ; d : dégâts du coup ; croissance et base : une paire par type de tir
// Comme dans Smash, la distance suit le carré du recul. Éjecter depuis le milieu du terrain demande un recul de 160 environ.
export const RECUL = { simple: { base: 15, croissance: 85 }, lourd: { base: 32, croissance: 122 } };
export const recul = (p, d, { base, croissance }) => ((p / 10 + p * d / 20) * 1.4 + 18) * croissance / 100 + base;
export const portee = (r) => r * r / 82;
export const ETOURDI = 0.0045;  // s d'étourdissement par unité de recul
export const LENT = { duree: 0.4, k: 0.6 }; // un tir simple ralentit : s après l'étourdissement, part de vitesse gardée
export const DMG_MAX = 40;      // un seul projectile n'enlève jamais plus
export const MORT_SUBITE = 25; // s sans éjection : ensuite le % monte tout seul, de plus en plus vite, pour les deux

// mode balle
export const POINTS = { centre: 5, cote: 3 }; // au fond de chaque terrain : une zone au milieu, une de chaque côté
export const CENTRE = 134;        // largeur de la zone du milieu
export const SCORE = 15;          // points à atteindre
export const RB = 24;             // rayon de la balle
export const FRAPPE = { R: 46, duree: 0.16, rate: 0.28, vite: [500, 860], angle: 0.95, charge: 0.9 }; // la frappe : rayon du cercle, s pendant lesquelles elle touche, s perdues si elle rate, vitesse donnée (tape, charge pleine), angle maximal, s pour charger
export const PENTE = 105;         // la balle glisse vers le fond du terrain où elle se trouve
export const ELAN = [0.07, 1.4]; // les frappes accélèrent de 7 % par seconde d'échange, jusqu'à 2,4 fois

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const hasard = (a, b) => a + Math.random() * (b - a);

// Replie une abscisse dans [r, W-r] comme si elle rebondissait sur les murs.
export function replie(x, r = 0) {
  const l = W - 2 * r;
  let u = (x - r) % (2 * l);
  if (u < 0) u += 2 * l;
  return r + (u > l ? 2 * l - u : u);
}
