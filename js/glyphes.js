// Alphabet dessiné pour le jeu : des traits épais sur une grille 4 x 6, coins coupés.
// Aucune police à télécharger, et les chiffres géants du terrain ont le même dessin que le logo.
const G = {
  A: '0,6 0,1 1,0 3,0 4,1 4,6|0,3.6 4,3.6', B: '3,3 4,4 4,5 3,6 0,6 0,0 3,0 4,1 4,2 3,3 0,3', C: '4,1 3,0 1,0 0,1 0,5 1,6 3,6 4,5',
  D: '0,3 0,0 3,0 4,1 4,5 3,6 0,6 0,3', E: '4,0 0,0 0,6 4,6|0,3 3.2,3', F: '4,0 0,0 0,6|0,3 3.2,3', G: '4,1 3,0 1,0 0,1 0,5 1,6 3,6 4,5 4,3.2 2.2,3.2',
  H: '0,0 0,6|4,0 4,6|0,3 4,3', I: '0,0 0,6', J: '3.4,0 3.4,5 2.4,6 1,6 0,5', K: '0,0 0,6|4,0 0,3.6|1.5,2.4 4,6', L: '0,0 0,6 3.8,6',
  M: '0,6 0,0 2.5,3.2 5,0 5,6', N: '0,6 0,0 4,6 4,0', O: '2,0 3,0 4,1 4,5 3,6 1,6 0,5 0,1 1,0 2,0', P: '0,6 0,0 3,0 4,1 4,2.6 3,3.6 0,3.6',
  Q: '2,0 3,0 4,1 4,5 3,6 1,6 0,5 0,1 1,0 2,0|2.6,4.4 4.4,6.4', R: '0,6 0,0 3,0 4,1 4,2.6 3,3.6 0,3.6|2,3.6 4,6', S: '4,1 3,0 1,0 0,1 0,2 1,3 3,3 4,4 4,5 3,6 1,6 0,5',
  T: '0,0 4,0|2,0 2,6', U: '0,0 0,5 1,6 3,6 4,5 4,0', V: '0,0 2,6 4,0', W: '0,0 1.1,6 2.5,2 3.9,6 5,0', X: '0,0 4,6|4,0 0,6', Y: '0,0 2,3 4,0|2,3 2,6', Z: '0,0 4,0 0,6 4,6',
  0: '2,0 3,0 4,1 4,5 3,6 1,6 0,5 0,1 1,0 2,0', 1: '0,1.4 1.6,0 1.6,6', 2: '0,1 1,0 3,0 4,1 4,2.2 0,6 4,6', 3: '0,1 1,0 3,0 4,1 4,2 3,3 1.4,3|3,3 4,4 4,5 3,6 1,6 0,5',
  4: '3,6 3,0 0,4.2 4.2,4.2', 5: '4,0 0.3,0 0,2.8 3,2.6 4,3.6 4,5 3,6 1,6 0,5', 6: '4,1 3,0 1,0 0,1 0,5 1,6 3,6 4,5 4,3.8 3,2.8 0,2.8', 7: '0,0 4,0 1.4,6',
  8: '1,3 0,2 0,1 1,0 3,0 4,1 4,2 3,3 1,3 0,4 0,5 1,6 3,6 4,5 4,4 3,3', 9: '4,3.2 1,3.2 0,2.2 0,1 1,0 3,0 4,1 4,5 3,6 1,6 0,5',
  '%': '4,0 0,6|0.2,0.3 1.2,0.3 1.2,1.5 0.2,1.5 0.2,0.3|2.8,4.5 3.8,4.5 3.8,5.7 2.8,5.7 2.8,4.5', '-': '0.4,3 2.6,3', '!': '0,0 0,4|0,5.8 0,6', '.': '0,5.8 0,6', ',': '0.6,5.6 0,7', ':': '0,1.8 0,2|0,4.8 0,5', "'": '0.4,0 0,1.4',
  '+': '0,3 3,3|1.5,1.5 1.5,4.5', '?': '0,1 1,0 3,0 4,1 4,2 2,3.4 2,4|2,5.8 2,6', '×': '0,1.8 3,4.8|3,1.8 0,4.8', ' ': '',
};
const ACC = { '\u0301': '1.4,-1 2.8,-2.1', '\u0300': '1.2,-2.1 2.6,-1', '\u0302': '0.8,-1 2,-2.1 3.2,-1', '\u0327': '2,6 2,7.2', '\u0308': '1,-1.5 1,-1.4|3,-1.5 3,-1.4' };
const lis = (s) => (s ? s.split('|').map((l) => l.split(' ').map((p) => p.split(',').map(Number))) : []);
const cache = new Map();
function glyphe(c) {
  if (cache.has(c)) return cache.get(c);
  const [b, ...a] = c.normalize('NFD').replace('’', "'");
  const t = lis(G[b] ?? G['?']);
  let l = 0; for (const s of t) for (const p of s) l = Math.max(l, p[0]);
  if (b === ' ') l = 1.6;
  for (const x of a) if (ACC[x]) t.push(...lis(ACC[x]));
  const r = { t, l }; cache.set(c, r); return r;
}
const lettres = (txt) => [...String(txt).normalize('NFC').toUpperCase()];

export function largeur(txt, h, ep = 1.1) {
  let x = 0; for (const c of lettres(txt)) x += glyphe(c).l + ep + 0.75;
  return ((x - 0.75) * h) / (6 + ep);
}

// (x, y) = haut du texte ; h = hauteur totale ; ep = épaisseur du trait en unités de grille
export function ecris(ctx, txt, x, y, h, { ep = 1.1, aligne = 'g', couleur } = {}) {
  const k = h / (6 + ep), l = largeur(txt, h, ep);
  if (aligne === 'c') x -= l / 2; else if (aligne === 'd') x -= l;
  ctx.save(); ctx.translate(x + (ep * k) / 2, y + (ep * k) / 2); ctx.scale(k, k);
  ctx.lineWidth = ep; ctx.lineJoin = 'miter'; ctx.lineCap = 'square'; ctx.miterLimit = 3;
  if (couleur) ctx.strokeStyle = couleur;
  ctx.beginPath();
  let cx = 0;
  for (const c of lettres(txt)) {
    const g = glyphe(c);
    for (const s of g.t) s.forEach(([a, b], i) => (i ? ctx.lineTo(cx + a, b) : ctx.moveTo(cx + a, b)));
    cx += g.l + ep + 0.75;
  }
  ctx.stroke(); ctx.restore();
}

// Même alphabet en SVG, pour les titres de l'interface.
export function svg(txt, { ep = 1.1, classe = '' } = {}) {
  let d = '', cx = 0, haut = 0, bas = 6;
  for (const c of lettres(txt)) {
    const g = glyphe(c);
    for (const s of g.t) s.forEach(([a, b], i) => { d += `${i ? 'L' : 'M'}${(cx + a).toFixed(2)} ${b}`; haut = Math.min(haut, b); bas = Math.max(bas, b); });
    cx += g.l + ep + 0.75;
  }
  const m = ep / 2 + 0.15, l = cx - ep - 0.75;
  const nom = String(txt).replace(/[<>&"]/g, '');
  return `<svg class="glyphe ${classe}" role="img" aria-label="${nom}" viewBox="${-m} ${haut - m} ${l + 2 * m} ${bas - haut + 2 * m}" style="--lignes:${((bas - haut + 2 * m) / (6 + ep)).toFixed(3)}"><path d="${d}" fill="none" stroke="currentColor" stroke-width="${ep}" stroke-linecap="square" stroke-miterlimit="3"/></svg>`;
}
