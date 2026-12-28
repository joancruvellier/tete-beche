// Dessin des kaiju : une silhouette pleine, d'une seule couleur, sans yeux, la tête vers l'adversaire.
// Repère 100 x 100. Seule la moitié droite est décrite, « écart à l'axe, hauteur » ; l'autre est son reflet.
// Le noyau est au même endroit et à la même taille pour tous. En jeu, son cercle noir est la zone touchable (NOYAU).
import { SOL } from './persos.js';

const MOITIES = {
  caldeira: '0 26,14 26,24 8,32 10,32 30,44 42,34 90,18 90,14 72,0 72',
  dard: '0 2,6 30,9 40,22 14,27 17,21 46,38 74,11 64,0 96',
  phalene: '0 26,9 34,45 9,41 46,14 54,31 82,0 70',
  couveuse: '0 24,12 32,39 11,25 44,47 52,23 58,37 89,12 69,0 78',
  roc: '0 8,14 24,38 20,32 44,45 66,23 70,14 92,0 80',
  faucheur: '0 28,10 36,20 12,45 4,48 46,38 23,27 28,17 52,25 90,0 68',
  enclume: '0 28,12 28,18 14,46 8,46 40,18 38,13 56,27 90,11 90,0 70',
  chimere: '0 44,8 34,10 10,20 4,29 18,20 37,45 65,18 63,14 90,0 76',
};
export const CX = 50, CY = 53, RN = 9, RB = 5.5; // noyau : centre, rayon noir, rayon blanc

export function chemin(id) {
  const m = MOITIES[id].split(',').map((p) => p.split(' ').map(Number));
  const pts = [...m.map(([d, y]) => [CX + d, y]), ...m.reverse().filter(([d]) => d).map(([d, y]) => [CX - d, y])];
  return `M${pts.map((p) => p.join(' ')).join('L')}Z`;
}
const traces = new Map();
const trace = (id) => { if (!traces.has(id)) traces.set(id, new Path2D(chemin(id))); return traces.get(id); };

// Centrée sur le noyau ; u = taille d'une unité du repère ; rn = rayon du noyau, dans ce repère.
export function figure(ctx, id, u, couleur, noyau = '#ffffff', rn = RN) {
  ctx.save(); ctx.scale(u, u); ctx.translate(-CX, -CY); ctx.fillStyle = couleur; ctx.fill(trace(id));
  const rond = (r, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(CX, CY, r, 0, Math.PI * 2); ctx.fill(); };
  if (noyau) { rond(rn, SOL); rond((rn * RB) / RN, noyau); }
  ctx.restore();
}
export const svgKaiju = (id) => `<svg viewBox="0 0 100 100" aria-hidden="true"><path d="${chemin(id)}" fill="currentColor"/><circle cx="${CX}" cy="${CY}" r="${RN}" fill="var(--creux, ${SOL})"/><circle cx="${CX}" cy="${CY}" r="${RB}" fill="#fff"/></svg>`;

// Points répartis dans la silhouette, relatifs au noyau, pour la faire éclater.
const cache = new Map();
export function grains(id) {
  if (cache.has(id)) return cache.get(id);
  const c = document.createElement('canvas').getContext('2d'), l = [], t = trace(id);
  for (let x = 6; x < 100; x += 8) for (let y = 6; y < 100; y += 8) if (c.isPointInPath(t, x, y)) l.push([x - CX, y - CY]);
  cache.set(id, l); return l;
}
