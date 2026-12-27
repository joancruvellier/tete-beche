// Les 8 personnages. Chaque attaque reçoit le Cote (terrain) du tireur.
//   c.lance(p)          : projectile qui part de mon terrain et traverse
//   c.pose(e, delai)    : entité placée directement chez l'adversaire
//   c.plusTard(s, fn)   : suite d'une attaque en plusieurs temps
import { W, H, HAUT_MIN, clamp, lerp, hasard, replie, signe } from './const.js';

const dir = (a, v) => ({ vx: Math.sin(a) * v, vy: -Math.cos(a) * v });

function bille(c, a, v, o) {
  const f = c.f;
  c.lance({ k: 'bille', x: f.x, y: f.y - c.P.r, ...dir(a, v), r: 8, dmg: 3, kb: 1, reb: 3, ...o });
}

// Point visé chez l'autre : même colonne que moi (en miroir), profondeur où je le vois.
const viseX = (c, a, portee) => W - replie(c.f.x + a * portee, 20);
const viseY = (c) => clamp(c.adv.y, HAUT_MIN, H - 30);

function obus(c, x, y, o, delai = 0) {
  c.pose({ k: 'obus', x: replie(x, 16), y: clamp(y, 50, H - 20), t: 0, T: 0.72, R: 58, dmg: 8.4, kb: 1, saut: 1, dx: 0, ...o }, delai);
  c.effet('lob', c.f.x, c.f.y, { dx: W - x, R: o?.R || 46 });
}

function abeille(c, a, v, o) {
  bille(c, a, v, { k: 'abeille', r: 4, dmg: 0.8, kb: 0.55, reb: 4, tete: 0.95, vie: 2.2, ...o });
}

function mine(c, x, y, o, delai = 0) {
  c.pose({ k: 'mine', x: clamp(x, 24, W - 24), y: clamp(y, 100, H - 36), arme: 0.6, vie: 13, R: 76, dmg: 12, kb: 1, lourd: true, ...o }, delai);
}

function carte(c, a, v, o) {
  bille(c, a, v, { k: 'carte', r: 10, dmg: 5.5, ...o });
}

export const ORDRE = ['bombarde', 'psyche', 'ruche', 'sourdine', 'carambole', 'revenante', 'belier', 'bluff'];

export const PERSOS = {
  bombarde: {
    nom: 'BOMBARDE', role: 'Mortier', vif: '#ff7a3d', sol: '#2b1710',
    accroche: 'Vise le sol, pas le joueur.',
    vit: 196, poids: 1.3, r: 20, mun: 3, recharge: 0.72, cadence: 0.36, tCharge: 0.95, angle: 1, spCd: 8,
    contre: { duree: 0.26, R: 44, mult: 1.25 },
    textes: {
      tir: ['Obus', 'Tombe en cloche sur une zone marquée au sol, puis ricoche une fois.'],
      charge: ['Gros calibre', 'Une zone énorme. Plus tu charges, plus elle est large.'],
      special: ['Rideau', 'Trois obus balaient toute la largeur.'],
      ultime: ['Déluge', 'Neuf obus poursuivent l’adversaire.'],
      faiblesse: 'Lent, et tout ce qu’il tire est annoncé à l’avance.',
    },
    tir(c, a) { obus(c, viseX(c, a, 130), viseY(c), { dx: -(a || 0.4 * signe()) * 95 }); },
    charge(c, a, n) {
      obus(c, viseX(c, a, 130), viseY(c), { T: 0.92, R: lerp(64, 100, n), dmg: lerp(10, 18, n), lourd: n > 0.35, dx: -(a || 0.4 * signe()) * 110 });
    },
    special(c) {
      const y = viseY(c), s = signe();
      for (let i = 0; i < 3; i++) obus(c, W / 2 + s * (i - 1) * 128, y, { T: 0.8, R: 66, dmg: 8, saut: 0 }, i * 0.15);
    },
    ultime(c) {
      for (let i = 0; i < 9; i++) c.plusTard(i * 0.3, () => obus(c, W - (W - c.adv.x) + hasard(-46, 46), c.adv.y + hasard(-46, 46), { T: 0.85, R: 58, dmg: 8.5, saut: 0, lourd: i % 3 === 2 }));
    },
  },

  psyche: {
    nom: 'PSYCHÉ', role: 'Miroir', vif: '#a9d0ff', sol: '#141e30',
    accroche: 'Laisse l’autre faire le travail.',
    vit: 222, poids: 0.92, r: 17, mun: 4, recharge: 0.5, cadence: 0.3, tCharge: 0.85, angle: 0.75, spCd: 10,
    contre: { duree: 0.34, R: 55, mult: 1.36 },
    textes: {
      tir: ['Éclat', 'Petit tir rapide et faible.'],
      charge: ['Biseau', 'Une lame de verre correcte, sans plus.'],
      special: ['Plein miroir', 'Pendant 1,1 s, renvoie tout devant elle, même les attaques chargées.'],
      ultime: ['Palais des glaces', 'Pendant 3 s, tout tir qui entre chez elle repart aussitôt.'],
      faiblesse: 'Très peu d’attaque. Contre un adversaire patient, elle s’ennuie.',
    },
    tir(c, a) { bille(c, a * 0.75, 640, { r: 5, dmg: 2.6 }); },
    charge(c, a, n) { bille(c, a * 0.75, lerp(700, 860, n), { k: 'lame', r: 10, dmg: lerp(6, 14.5, n), lourd: n > 0.35 }); },
    special(c) { c.f.prisme = 1.1; },
    ultime(c) { c.f.palais = 3; for (const s of [-1, 0, 1]) bille(c, s * 0.5, 820, { k: 'lame', r: 10, dmg: 8, lourd: true }); },
  },

  ruche: {
    nom: 'RUCHE', role: 'Essaim', vif: '#ffc933', sol: '#292008',
    accroche: 'Mille piqûres valent un coup de poing.',
    vit: 212, poids: 0.86, r: 18, mun: 3, recharge: 0.76, cadence: 0.36, tCharge: 1, angle: 0.8, spCd: 9,
    contre: { duree: 0.26, R: 44, mult: 1.25 },
    textes: {
      tir: ['Ouvrières', 'Deux abeilles qui cherchent leur cible.'],
      charge: ['Reine', 'Une reine lourde, escortée par de plus en plus d’ouvrières.'],
      special: ['Essaimage', 'Six abeilles s’arrêtent chez l’autre, attendent, puis plongent.'],
      ultime: ['Nuée', 'Vingt-deux abeilles à la file.'],
      faiblesse: 'Dégâts faibles, et elle s’envole au moindre coup.',
    },
    tir(c, a) { for (const s of [-1, 1]) abeille(c, a * 0.8 + s * 0.26, 430); },
    charge(c, a, n) {
      if (n > 0.35) bille(c, a * 0.6, lerp(480, 600, n), { k: 'reine', r: 13, dmg: lerp(6, 11, n), tete: 0.45, lourd: true });
      const q = Math.round(lerp(2, 5, n));
      for (let i = 0; i < q; i++) abeille(c, a * 0.8 + (i - (q - 1) / 2) * 0.34, 400 + i * 14);
    },
    special(c) { for (let i = 0; i < 6; i++) abeille(c, (i - 2.5) * 0.3, 470, { halte: 0.18 + i * 0.05, attente: 0.75 + i * 0.13, vie: 4, tete: 1.2, dmg: 2 }); },
    ultime(c) { for (let i = 0; i < 22; i++) c.plusTard(i * 0.11, () => abeille(c, Math.sin(i * 0.9) * 0.9, 500, { dmg: 1.9, tete: 1.7 })); },
  },

  sourdine: {
    nom: 'SOURDINE', role: 'Trappeur', vif: '#9a86ff', sol: '#1a1534',
    accroche: 'Tu marcheras dessus, tôt ou tard.',
    vit: 250, poids: 1.02, r: 15, mun: 5, recharge: 0.4, cadence: 0.22, tCharge: 0.55, angle: 0.8, spCd: 6,
    contre: { duree: 0.26, R: 42, mult: 1.25 },
    textes: {
      tir: ['Fléchette', 'Fine et rapide.'],
      charge: ['Mine', 'Posée à l’aveugle chez l’autre. Tu charges plus : elle va plus loin.'],
      special: ['Détonateur', 'Toutes tes mines sautent d’un coup, en plus large. Sans mine, en jette deux.'],
      ultime: ['Champ miné', 'Huit mines d’un coup.'],
      faiblesse: 'Peu de recul par tir. Et l’adversaire peut nettoyer ses mines en tirant dessus.',
    },
    tir(c, a) { bille(c, a * 0.8, 780, { k: 'dard', r: 7, dmg: 6.9, kb: 1.15 }); },
    charge(c, a, n) { mine(c, viseX(c, a, 120), lerp(150, H - 70, n), { dmg: lerp(14, 20, n), kb: 1.18 }); },
    special(c) {
      if (c.minesPosees > 0) c.env({ t: 'detonne' });
      else for (const s of [-1, 1]) mine(c, c.adv.x + s * 62, c.adv.y + hasard(-20, 50));
    },
    ultime(c) {
      for (let i = 0; i < 8; i++) mine(c, 50 + (i % 4) * 100 + hasard(-20, 20), (i < 4 ? 230 : 410) + hasard(-45, 45), { arme: 0.9, dmg: 13 }, i * 0.05);
    },
  },

  carambole: {
    nom: 'CARAMBOLE', role: 'Ricochet', vif: '#3ddc97', sol: '#0c2720',
    accroche: 'Le plus court chemin passe par le mur.',
    vit: 220, poids: 1.02, r: 17, mun: 4, recharge: 0.5, cadence: 0.29, tCharge: 0.9, angle: 1.08, spCd: 7,
    contre: { duree: 0.27, R: 45, mult: 1.28 },
    textes: {
      tir: ['Bille', 'Gagne des dégâts et de la vitesse à chaque mur touché.'],
      charge: ['Bille blanche', 'Lourde. Éclate en deux petites billes au premier rebond.'],
      special: ['Coup de maître', 'Deux billes qui se dirigent vers l’adversaire à chaque rebond.'],
      ultime: ['La casse', 'Dix billes enfermées chez l’autre : elles rebondissent partout.'],
      faiblesse: 'Ses tirs directs ne font presque rien.',
    },
    tir(c, a) { bille(c, a * 1.08, 640, { r: 8, dmg: 2.5, reb: 6, gain: 1.36, acc: 1.1 }); },
    charge(c, a, n) { bille(c, a * 1.08, lerp(640, 760, n), { r: 13, dmg: lerp(6.5, 12, n), reb: 6, gain: 1.22, acc: 1.06, lourd: n > 0.35, eclate: n > 0.35 }); },
    special(c) { for (const s of [-1, 1]) bille(c, s * 0.95, 700, { r: 9, dmg: 4.6, reb: 5, gain: 1.25, acc: 1.08, vise: true }); },
    ultime(c) { for (let i = 0; i < 10; i++) bille(c, (i - 4.5) * 0.2, 560 + (i % 3) * 60, { r: 9, dmg: 4.6, reb: 99, gain: 1.05, cage: 3.6 }); },
  },

  revenante: {
    nom: 'REVENANTE', role: 'Boomerang', vif: '#f1ece0', sol: '#222127',
    accroche: 'Ce qui part doit revenir.',
    vit: 232, poids: 1.04, r: 17, mun: 2, recharge: 1.35, cadence: 0.3, tCharge: 0.9, angle: 0.8, spCd: 9,
    contre: { duree: 0.26, R: 45, mult: 1.25 },
    textes: {
      tir: ['Faux', 'Va, fait demi-tour, revient. Peut toucher deux fois. Rattrape-la pour la relancer.'],
      charge: ['Grande faux', 'Lourde. Tourne sur place avant de revenir.'],
      special: ['Hantise', 'La brume tombe 4 s sur l’écran adverse.'],
      ultime: ['Cortège', 'Cinq faux font deux allers-retours.'],
      faiblesse: 'Deux faux seulement. Si elle les rate au retour, elle a les mains vides.',
    },
    tir(c, a) { bille(c, a * 0.8, 660, { k: 'faux', r: 13, dmg: 8.8, kb: 1.15, reb: 6, frein: 500, perce: true }); },
    charge(c, a, n) { bille(c, a * 0.8, 700, { k: 'faux', r: 22, dmg: lerp(9, 17, n), kb: 1.1, reb: 6, frein: 600, perce: true, lourd: n > 0.35, surplace: lerp(0.2, 0.7, n) }); },
    special(c) { c.env({ t: 'brume', d: 4 }); bille(c, 0, 660, { k: 'faux', r: 13, dmg: 8.8, kb: 1.15, reb: 6, frein: 500, perce: true }); },
    ultime(c) { for (let i = 0; i < 5; i++) c.plusTard(i * 0.16, () => bille(c, (i - 2) * 0.28, 700, { k: 'faux', r: 15, dmg: 6.5, reb: 9, frein: 520, perce: true, tours: 1, lourd: i === 2 })); },
  },

  belier: {
    nom: 'BÉLIER', role: 'Invasion', vif: '#ff4f60', sol: '#2d1018',
    accroche: 'Pourquoi tirer quand on peut entrer ?',
    vit: 206, poids: 1.14, r: 19, mun: 3, recharge: 0.6, cadence: 0.36, tCharge: 0.95, angle: 0.7, spCd: 6.5,
    contre: { duree: 0.26, R: 46, mult: 1.25 },
    textes: {
      tir: ['Onde', 'Large mais lente.'],
      charge: ['Coup de corne', 'Très lourd, recule tout ce qu’il touche.'],
      special: ['Invasion', 'Il traverse l’écran et percute. Incline pour le diriger.'],
      ultime: ['Troupeau', 'Six béliers déferlent chez l’autre.'],
      faiblesse: 'Pendant l’invasion, son terrain est vide : les tirs qui passent comptent, et il peut être contré.',
    },
    tir(c, a) { bille(c, a * 0.7, 520, { k: 'onde', r: 15, dmg: 5, kb: 1.12 }); },
    charge(c, a, n) { bille(c, a * 0.7, lerp(600, 720, n), { k: 'onde', r: lerp(16, 24, n), dmg: lerp(8.5, 16, n), kb: 1.12, lourd: n > 0.35 }); },
    special(c) { c.envahit(); },
    ultime(c) { for (let i = 0; i < 6; i++) c.pose({ k: 'belier', x: 0, y: -30, vy: 640, r: 22, dmg: 9, kb: 1, spectre: true, suit: true }, 0.2 + i * 0.34); },
  },

  bluff: {
    nom: 'BLUFF', role: 'Illusionniste', vif: '#ff8ad0', sol: '#2c1328',
    accroche: 'Une carte sur deux est fausse.',
    vit: 238, poids: 0.92, r: 16, mun: 4, recharge: 0.52, cadence: 0.3, tCharge: 0.9, angle: 0.8, spCd: 8,
    contre: { duree: 0.26, R: 44, mult: 1.25 },
    textes: {
      tir: ['Paire', 'Une vraie carte et une fausse, qui part en symétrie.'],
      charge: ['As caché', 'Un as lourd entre deux fausses cartes.'],
      special: ['Passe-passe', 'Pendant 4,5 s, l’autre voit trois silhouettes, dont deux qui font semblant de charger.'],
      ultime: ['Main truquée', 'Cinq as lourds perdus parmi douze fausses cartes.'],
      faiblesse: 'Les fausses cartes scintillent : un œil attentif les démasque, et le reste fait peu mal.',
    },
    tir(c, a) {
      const s = signe(), b = a * 0.8;
      carte(c, b, 620);
      carte(c, Math.abs(b) > 0.14 ? -b : b + s * 0.3, 620, { leurre: true });
    },
    charge(c, a, n) {
      const v = lerp(640, 760, n), b = a * 0.8, i0 = Math.floor(Math.random() * 3);
      const o = { r: 14, dmg: lerp(9, 17, n), lourd: n > 0.35 };
      carte(c, b, v, o);
      for (const s of i0 === 0 ? [1, 2] : i0 === 1 ? [-1, 1] : [-2, -1]) carte(c, b + s * 0.3, v, { ...o, leurre: true });
    },
    special(c) { c.f.leurres = 4.5; },
    ultime(c) {
      const vrais = new Set(); while (vrais.size < 5) vrais.add(Math.floor(Math.random() * 17));
      for (let i = 0; i < 17; i++) c.plusTard(i * 0.13, () => carte(c, hasard(-0.8, 0.8), hasard(560, 720), { r: 13, dmg: 9, lourd: true, leurre: !vrais.has(i) }));
    },
  },
};

// Bonus proposés au perdant d'une manche. Valables jusqu'à la fin du match seulement.
export const BONUS = {
  lest: { nom: 'Lest', texte: 'Tu recules 16 % moins loin.', m: (o) => { o.poids *= 1.19; } },
  ressort: { nom: 'Ressort', texte: 'Tes tirs accélèrent à chaque mur et rebondissent deux fois de plus.', m: (o) => { o.rebonds += 2; o.acc *= 1.12; } },
  impatience: { nom: 'Impatience', texte: 'Tu charges 30 % plus vite.', m: (o) => { o.charge *= 0.7; } },
  gant: { nom: 'Gant large', texte: 'Ton contre dure un tiers plus longtemps.', m: (o) => { o.contre *= 1.34; } },
  avance: { nom: 'Avance', texte: 'Tu commences chaque manche avec 60 % d’ultime.', m: (o) => { o.jauge += 60; } },
  semelles: { nom: 'Semelles', texte: 'Tu te déplaces 15 % plus vite.', m: (o) => { o.vit *= 1.15; } },
  poigne: { nom: 'Poigne', texte: 'Tes attaques chargées éjectent 14 % plus fort.', m: (o) => { o.kbLourd *= 1.14; } },
  rechange: { nom: 'Rechange', texte: 'Ton spécial revient 28 % plus tôt.', m: (o) => { o.cd *= 0.72; } },
  filet: { nom: 'Filet', texte: 'Une fois par manche, le bord du bas te renvoie au lieu de t’éjecter.', m: (o) => { o.filet += 1; } },
  sangfroid: { nom: 'Sang-froid', texte: 'Un tir rapide n’interrompt plus ta charge.', m: (o) => { o.armure = true; } },
};

export function calculeMods(bonus) {
  const o = { poids: 1, rebonds: 0, acc: 1, charge: 1, contre: 1, jauge: 0, vit: 1, kbLourd: 1, cd: 1, filet: 0, armure: false };
  for (const b of bonus) BONUS[b]?.m(o);
  return o;
}
