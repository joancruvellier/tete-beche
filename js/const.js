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
export const VIT = 222;           // vitesse de déplacement
export const NOYAU = 7;           // rayon touchable : le noyau, seul endroit où un tir fait mal
export const ECH = NOYAU / 9;      // taille d'un kaiju à l'écran (le noyau fait 9 dans son dessin)
export const RAYON = 24;          // son corps : murs et balle
export const CONTRE = { duree: 0.28, R: 52, mult: 1.3 };
export const FREIN = 3.4;      // amortissement du recul (1/s)
export const VIES = 2;         // un duel est un seul combat : on perd à la dernière vie
export const VIT_TIR = 1.32;    // réglages globaux de rythme
// Recul : la formule de Super Smash Bros. Ultimate, pour un poids de 100.
//   p : % après le coup ; d : dégâts du coup ; croissance et base : une paire par type de tir
// Comme dans Smash, la distance suit le carré du recul. Éjecter depuis le milieu du terrain demande un recul de 160 environ.
export const RECUL = { simple: { base: 15, croissance: 85 }, lourd: { base: 25, croissance: 85 } };
export const recul = (p, d, { base, croissance }) => ((p / 10 + p * d / 20) * 1.4 + 18) * croissance / 100 + base;
export const portee = (r) => r * r / 82;
export const ETOURDI = 0.0045;  // s d'étourdissement par unité de recul
export const DMG_MAX = 28;      // un seul projectile n'enlève jamais plus
export const MORT_SUBITE = 25; // s sans éjection : ensuite le % monte tout seul, pour les deux

// mode balle
export const BUTS = 3;            // premier arrivé
export const BUT = 170;           // largeur de l'ouverture au fond du terrain
export const RB = 24;             // rayon de la balle
export const VCORPS = 430;        // vitesse maximale donnée par le corps ; le contre frappe plus fort
export const VCONTRE = 560;       // vitesse minimale donnée par un contre
export const PENTE = 105;          // la balle glisse vers le fond du terrain où elle se trouve...
export const PENTE_PLUS = 19;      // ... de plus en plus fort tant que personne ne marque
export const VB = 980;            // sa vitesse maximale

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
