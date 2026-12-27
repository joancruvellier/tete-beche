// Dessin des personnages : des enseignes de cartes à jouer inventées, tournées vers le haut.
const TAU = Math.PI * 2;

function corps(ctx, perso, plein, creux) {
  ctx.fillStyle = plein; ctx.strokeStyle = plein; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  const b = () => ctx.beginPath();
  switch (perso) {
    case 'bombarde':
      b(); ctx.moveTo(-6, 0); ctx.lineTo(-8, -12); ctx.lineTo(8, -12); ctx.lineTo(6, 0); ctx.fill();
      b(); ctx.roundRect(-12, -3, 24, 14, [5, 5, 7, 7]); ctx.fill();
      ctx.fillStyle = creux; b(); ctx.rect(-7.6, -9.4, 15.2, 2); ctx.fill();
      break;
    case 'psyche':
      b(); ctx.ellipse(0, 0, 9, 12.5, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = creux; b(); ctx.ellipse(0, 0, 6.6, 10, 0, 0, TAU); ctx.fill();
      ctx.lineWidth = 1.3; b(); ctx.moveTo(-3.6, -4.4); ctx.lineTo(1.4, -8); ctx.moveTo(-4, -1.6); ctx.lineTo(-2.6, -2.6); ctx.stroke();
      break;
    case 'ruche':
      b(); for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3 - Math.PI / 2; ctx.lineTo(Math.cos(a) * 12.4, Math.sin(a) * 12.4); } ctx.closePath(); ctx.fill();
      ctx.fillStyle = creux;
      for (const [x, y] of [[-3.3, -6], [3.3, -6], [-3.3, 6.4], [3.3, 6.4]]) { b(); for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3 - Math.PI / 2; ctx.lineTo(x + Math.cos(a) * 2.5, y + Math.sin(a) * 2.5); } ctx.closePath(); ctx.fill(); }
      break;
    case 'sourdine':
      b(); for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2 - Math.PI / 2, n = a + Math.PI / 4, m = a + Math.PI / 2; if (!i) ctx.moveTo(Math.cos(a) * 14, Math.sin(a) * 14); ctx.quadraticCurveTo(Math.cos(n) * 5.4, Math.sin(n) * 5.4, Math.cos(m) * 14, Math.sin(m) * 14); } ctx.fill();
      b(); ctx.arc(0, 0, 7.2, 0, TAU); ctx.fill();
      break;
    case 'carambole':
      b(); ctx.arc(0, 0, 11.6, 0, TAU); ctx.fill();
      ctx.fillStyle = creux; b(); ctx.moveTo(0, -9.2); ctx.lineTo(3, -5.2); ctx.lineTo(-3, -5.2); ctx.fill(); b(); ctx.arc(0, 7.6, 1.5, 0, TAU); ctx.fill();
      break;
    case 'revenante':
      b(); ctx.moveTo(-9, 11); ctx.lineTo(-9, -2); ctx.arc(0, -2, 9, Math.PI, 0); ctx.lineTo(9, 11); ctx.lineTo(4.5, 7.4); ctx.lineTo(0, 11); ctx.lineTo(-4.5, 7.4); ctx.closePath(); ctx.fill();
      b(); ctx.moveTo(3, -10); ctx.quadraticCurveTo(13, -16, 14.5, -4); ctx.quadraticCurveTo(10, -10.5, 5, -7); ctx.fill();
      break;
    case 'belier':
      b(); ctx.moveTo(-6.5, -7); ctx.lineTo(6.5, -7); ctx.lineTo(7, 3); ctx.lineTo(0, 12); ctx.lineTo(-7, 3); ctx.closePath(); ctx.fill();
      ctx.lineWidth = 3.6;
      for (const s of [-1, 1]) { b(); ctx.moveTo(s * 5, -7); ctx.bezierCurveTo(s * 10, -14, s * 16, -6, s * 12.5, 0); ctx.bezierCurveTo(s * 11, 3, s * 8.6, 0.4, s * 10, -2.4); ctx.stroke(); }
      break;
    case 'bluff':
      b(); ctx.roundRect(-8.5, -12, 17, 24, 2.6); ctx.fill();
      ctx.fillStyle = creux; b(); ctx.moveTo(8.5, -8.5); ctx.lineTo(8.5, 9.4); ctx.arcTo(8.5, 12, 5.9, 12, 2.6); ctx.lineTo(-7.4, 12); ctx.closePath(); ctx.globalAlpha *= 0.86; ctx.fill(); ctx.globalAlpha /= 0.86;
      ctx.lineWidth = 1.5; b(); ctx.roundRect(-8.5, -12, 17, 24, 2.6); ctx.stroke();
      break;
  }
}

const YEUX = { bombarde: 4, psyche: 1.5, ruche: 0.4, sourdine: 0, carambole: 0.6, revenante: -1.5, belier: -1, bluff: 0 };

function yeux(ctx, perso, { plein, creux, rx = 0, ry = 0, mal, charge = 0, cligne }) {
  const y = YEUX[perso] + ry * 1.2, e = perso === 'belier' ? 3 : 3.5;
  for (const s of [-1, 1]) {
    const x = s * e + rx * 1.5;
    const clair = perso === 'psyche' || (perso === 'bluff' && s > 0);
    ctx.fillStyle = ctx.strokeStyle = clair ? plein : creux; ctx.lineWidth = 1.5; ctx.lineCap = 'round';
    ctx.beginPath();
    if (mal) { ctx.moveTo(x - s * 1.5, y - 1.9); ctx.lineTo(x + s * 1.3, y); ctx.lineTo(x - s * 1.5, y + 1.9); ctx.stroke(); } else {
      const h = cligne ? 0.8 : 4.6 - charge * 2.6;
      ctx.roundRect(x - 1.25, y - h / 2, 2.5, h, 1.2); ctx.fill();
      if (charge > 0.15) { ctx.beginPath(); ctx.moveTo(x - s * 1.9, y - h / 2 - 0.4); ctx.lineTo(x + s * 1.9, y - h / 2 - 2.1 * charge); ctx.stroke(); }
    }
  }
}

// o : { plein, creux, silhouette, rx, ry, mal, charge, cligne }
export function figure(ctx, perso, r, o) {
  ctx.save(); ctx.scale(r / 10.5, r / 10.5);
  corps(ctx, perso, o.plein, o.silhouette ? o.plein : o.creux);
  if (!o.silhouette) yeux(ctx, perso, o);
  ctx.restore();
}

// Carte à jouer : la figure et son double, tête-bêche.
export function carte(canvas, P, id, { t = 0 } = {}) {
  const d = Math.min(3, window.devicePixelRatio || 1), w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w) return;
  if (canvas.width !== Math.round(w * d)) { canvas.width = Math.round(w * d); canvas.height = Math.round(h * d); }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(d, 0, 0, d, 0, 0); ctx.clearRect(0, 0, w, h);
  const r = Math.min(w * 0.27, h * 0.2);
  for (const s of [0, 1]) {
    ctx.save(); ctx.translate(w / 2, h / 2); ctx.rotate(s * Math.PI);
    ctx.beginPath(); ctx.moveTo(-w, w * 0.22); ctx.lineTo(w, -w * 0.22); ctx.lineTo(w, -h); ctx.lineTo(-w, -h); ctx.closePath(); ctx.clip();
    if (s) { ctx.fillStyle = P.sol; ctx.fillRect(-w, -h, 2 * w, 2 * h); }
    const bob = Math.sin(t * 2.2 + s) * 1.6;
    ctx.translate(0, -h * 0.235 + bob);
    figure(ctx, id, r, { plein: s ? P.vif : P.sol, creux: s ? P.sol : P.vif, rx: Math.sin(t * 0.9 + s) * 0.8, cligne: (t * 0.31 + s * 0.4) % 1 > 0.965 });
    ctx.restore();
  }
}
