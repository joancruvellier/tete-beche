// Rendu du match : deux aplats de couleur qui se touchent (mon terrain, la fenêtre sur l'autre),
// et tout ce qui donne du poids aux coups.
import { W, H, FEN, TRANSIT, clamp, lerp, hasard, replie } from './const.js';
import { PERSOS } from './persos.js';
import { ecris, largeur } from './glyphes.js';
import { figure } from './figures.js';
import { S, charge as sonCharge } from './son.js';
import { reglages } from './entree.js';

const TAU = Math.PI * 2;
const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const mix = (a, b, t) => { const x = hex(a), y = hex(b); return `#${x.map((v, i) => Math.round(lerp(v, y[i], t)).toString(16).padStart(2, '0')).join('')}`; };
const rgba = (c, a) => { const [r, g, b] = hex(c); return `rgba(${r},${g},${b},${a})`; };
export const vibre = (m) => { if (reglages.vibre && navigator.vibrate) navigator.vibrate(m); };

const lueurs = new Map();
function lueur(c) {
  if (lueurs.has(c)) return lueurs.get(c);
  const k = document.createElement('canvas'); k.width = k.height = 64; const x = k.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, rgba(c, 0.75)); g.addColorStop(0.35, rgba(c, 0.26)); g.addColorStop(1, rgba(c, 0)); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  lueurs.set(c, k); return k;
}

export class Rendu {
  constructor(canvas) { this.cv = canvas; this.c = canvas.getContext('2d', { alpha: false }); this.t = 0; this.raz(); addEventListener('resize', () => this.taille()); }

  raz() {
    this.part = []; this.anneaux = []; this.mots = []; this.eclats = []; this.fantomes = []; this.tr = 0; this.kx = this.ky = 0;
    this.flash = { a: 0, c: '#ffffff' }; this.flashF = { a: 0, c: '#ffffff' }; this.impact = 0; this.zoom = 1; this.zx = W / 2; this.zy = H / 2;
    this.sq = 0; this.recul = 0; this.pctVu = 0; this.pctBosse = 0; this.advPct = 0; this.advBosse = 0; this.murs = []; this.av = null; this.advMal = 0; this.advTir = 0; this.colonne = null; this.colonneF = null; this.mal = 0; this.jaugeVue = 0; this.ombres = [];
  }
  couleurs(moi, adv) {
    this.pm = moi; this.pa = adv;
    const a = PERSOS[moi], b = PERSOS[adv], meme = moi === adv;
    this.cm = a.vif; this.sm = a.sol;
    this.ca = meme ? (moi === 'revenante' ? '#7fd4ff' : '#f4f1ea') : b.vif; this.sa = meme ? mix(b.sol, '#50505c', 0.35) : mix(b.sol, b.vif, 0.1);
  }
  taille() {
    const d = Math.min(2.5, devicePixelRatio || 1), w = this.cv.clientWidth, h = this.cv.clientHeight; if (!w || !h) return;
    this.cv.width = Math.round(w * d); this.cv.height = Math.round(h * d); this.w = w; this.h = h; this.d = d;
    const s = Math.min(w / W, h / (H + FEN)); this.s = s;
    const reste = h / s - (H + FEN);          // écran plus haut que 9:16,2 : fenêtre un peu plus haute, vide sous le bord
    this.fen = FEN + reste * 0.35; this.vide = reste * 0.65;
    this.ox = (w - W * s) / 2; this.oy = this.fen * s;
  }

  // Un point du terrain adverse, vu depuis chez moi : miroir, et perspective vers le fond.
  loin(ax, ay) {
    const X = W - ax, p = clamp(ay / H, 0, 1.1), s = 1 - 0.36 * p;
    return [W / 2 + (X - W / 2) * s, -14 - (this.fen - 34) * p ** 0.85, 0.78 * s];
  }

  // ---------- effets ----------
  secoue(q, dx = 0, dy = 0) { this.tr = Math.min(1, this.tr + q); this.kx += dx; this.ky += dy; }
  gerbe(x, y, n, c, { v = 260, a = 0, ouv = TAU, r = 3, T = 0.5, g = 0, f = 3 } = {}) {
    for (let i = 0; i < n && this.part.length < 420; i++) { const k = a + (Math.random() - 0.5) * ouv, u = v * hasard(0.25, 1); this.part.push({ x, y, vx: Math.cos(k) * u, vy: Math.sin(k) * u, r: r * hasard(0.5, 1.3), t: 0, T: T * hasard(0.6, 1.2), c, g, f }); }
  }
  anneau(x, y, r0, r1, T, c, ep = 4) { this.anneaux.push({ x, y, r0, r1, t: 0, T, c, ep }); }
  mot(txt, x, y, c, h = 17) { this.mots.push({ txt, x: clamp(x, 60, W - 60), y, c, h, t: 0 }); }
  eclair(c, a) { if (a > this.flash.a) this.flash = { c, a: reglages.flash ? a : a * 0.22 }; }

  joue(fx, m) {
    const { x, y } = fx, f = m.f;
    switch (fx.e) {
      case 'tir':
        this.recul = 0.6 + fx.c * 0.8; this.gerbe(x, y - f.r, 5 + fx.c * 12, this.cm, { a: -Math.PI / 2, ouv: 1.3, v: 230 + fx.c * 260, T: 0.25 });
        if (!fx.ult) { S.tir(this.pm, fx.c); this.secoue(0.05 + fx.c * 0.24, 0, 2 + fx.c * 7); if (fx.c > 0.3) { this.anneau(x, y - f.r, 6, 30 + fx.c * 40, 0.25, this.cm); vibre(12 + fx.c * 22); } } else S.tir(this.pm, 0.15);
        break;
      case 'lob': this.ombres.push({ x, y, dx: fx.dx, t: 0 }); break;
      case 'touche': {
        const k = clamp(fx.dmg / 24, 0.12, 1);
        this.impact = fx.lourd ? 0.075 : 0.035; this.mal = 0.25 + k * 0.35; this.sq = 1; this.pctBosse = 1;
        this.secoue(0.22 + k * 0.62, (fx.vx || 0) * 0.012, 6 + k * 20); this.eclair(this.ca, 0.24 + k * 0.6);
        this.gerbe(x, y, 10 + k * 26, this.ca, { v: 300 + k * 420, r: 3 + k * 2, T: 0.45 }); this.gerbe(x, y, 5 + k * 10, '#ffffff', { v: 420, r: 2, T: 0.3 });
        this.anneau(x, y, 10, 60 + k * 120, 0.3 + k * 0.14, '#ffffff', 5); this.eclats.push({ x, y, t: 0, T: 0.13 + k * 0.08, r: 44 + k * 80, a: Math.random() * 3 });
        S.touche(fx.dmg, fx.lourd); vibre(fx.lourd ? [55, 20, 40] : 14 + k * 40);
        if (fx.fatal) { S.fatal(); this.eclair('#ffffff', 0.95); this.zoomFatal = true; this.secoue(0.6); vibre([90, 30, 140]); }
        break;
      }
      case 'interrompu': this.mot('coupé', x, y - 46, '#ffffff'); S.interrompu(); break;
      case 'contre': {
        const r = fx.rally; S.contre(r); this.secoue(0.16 + r * 0.05, 0, -8); this.eclair('#ffffff', 0.2 + Math.min(0.4, r * 0.06)); this.anneau(x, y, 8, 70 + r * 10, 0.28, '#ffffff', 6);
        this.gerbe(x, y, 12 + r * 3, this.cm, { a: -Math.PI / 2 + (fx.a || 0), ouv: 1.6, v: 460 }); this.eclats.push({ x, y, t: 0, T: 0.12, r: 40 + r * 6, a: 0.4 }); this.sq = -0.7; vibre(18 + r * 4);
        if (r >= 2) this.mot(`renvoi ×${r}`, x, y - 50, '#ffffff', 15 + Math.min(12, r * 1.6)); break;
      }
      case 'contreDebut': S.garde(); break;
      case 'brise': S.brise(); this.mot('garde brisée', x, y - 52, this.ca, 18); this.gerbe(x, y, 26, '#ffffff', { v: 380, r: 4, T: 0.7, g: 500 }); this.secoue(0.35); break;
      case 'rebond': S.rebond(x, fx.p.lourd ? 0.7 : 1 + (fx.p.nb || 0) * 0.1); this.murs.push({ x, y, t: 0, c: fx.p.mien ? this.cm : this.ca, h: fx.n }); if (this.part.length < 250) this.gerbe(x, y, 4, fx.p.mien ? this.cm : this.ca, { a: fx.n ? (y < 10 ? 1.57 : -1.57) : x < 9 ? 0 : Math.PI, ouv: 2, v: 150, T: 0.25, r: 2 }); if (fx.p.lourd) this.secoue(0.07, x < 9 ? -4 : 4); break;
      case 'murPerso': S.touche(4); this.secoue(0.25, x < W / 2 ? -9 : 9); this.gerbe(x < W / 2 ? 0 : W, y, 12, '#ffffff', { v: 260 }); this.sq = 0.7; vibre(22); break;
      case 'esquive': S.esquive(); this.dash = 0.22; this.gerbe(x, y, 7, this.cm, { a: Math.atan2(-fx.dy, -fx.dx), ouv: 0.9, v: 200, T: 0.3 }); vibre(8); break;
      case 'chargePleine': this.anneau(x, y, 46, 18, 0.18, '#ffffff', 3); S.bip(); vibre(10); break;
      case 'feinte': this.gerbe(x, y, 8, this.cm, { v: 130, T: 0.3 }); S.vide(); break;
      case 'vide': case 'pasPret': S.vide(); this.gerbe(x, y - f.r, 3, this.cm, { a: -1.57, ouv: 1, v: 80, T: 0.2, r: 2 }); break;
      case 'special': S.special(); this.anneau(x, y, 10, 74, 0.3, this.cm, 5); this.secoue(0.14); vibre(16); break;
      case 'ultime': S.ultime(true); this.eclair(this.cm, 0.75); this.anneau(x, y, 16, 420, 0.6, this.cm, 12); this.secoue(0.5); this.mot(PERSOS[this.pm].textes.ultime[0], W / 2, H * 0.3, this.cm, 26); vibre([30, 20, 60]); break;
      case 'advUlt': S.ultime(false); this.eclairF(this.ca, 0.9); this.secoue(0.25); this.mot(fx.n, W / 2, 46, this.ca, 24); vibre(40); break;
      case 'jaugePleine': S.jauge(); this.anneau(W / 2, H, 30, 260, 0.5, this.cm, 5); vibre([8, 40, 8]); break;
      case 'explose': S.explose(fx.lourd); this.anneau(x, y, 8, fx.R * 1.1, 0.26, this.ca, 9); this.gerbe(x, y, fx.lourd ? 26 : 14, this.ca, { v: fx.R * 5, r: 4, T: 0.45 }); this.secoue(fx.lourd ? 0.34 : 0.15); this.eclats.push({ x, y, t: 0, T: 0.12, r: fx.R * 0.9, a: 1, c: this.ca }); break;
      case 'mineBip': S.bip(); vibre(15); break;
      case 'minePosee': S.pose(); this.anneau(x, y, 30, 6, 0.2, this.ca, 2); break;
      case 'mineNettoyee': S.explose(false); this.gerbe(x, y, 12, this.ca, { v: 200 }); this.anneau(x, y, 6, 34, 0.2, this.cm, 3); break;
      case 'meurt': this.gerbe(x, y, 4, this.ca, { v: 90, T: 0.25, r: 2 }); break;
      case 'leurre': S.vide(); this.gerbe(x, y, 12, this.ca, { v: 120, T: 0.5, r: 2.5 }); this.mot('fausse', x, y - 26, this.ca, 12); break;
      case 'entre': S.entre(); this.anneau(x, 0, 3, 20, 0.18, this.ca, 3); break;
      case 'plonge': this.gerbe(x, y, 3, this.ca, { v: 90, T: 0.2, r: 2 }); break;
      case 'sort': if (this.fantomes.length < 40) this.fantomes.push({ x, vx: fx.vx, vy: Math.abs(fx.vy), r: fx.r, t: -TRANSIT, l: fx.lourd }); this.anneau(x, 0, 3, 16 + (fx.lourd ? 14 : 0), 0.18, this.cm, 3); break;
      case 'belier': S.special(); this.secoue(0.3); this.anneau(x, 0, 10, 90, 0.35, this.ca, 8); if (!fx.spectre) this.mot('invasion', W / 2, 60, this.ca, 24); vibre(35); break;
      case 'belierRepousse': S.touche(16, true); this.gerbe(x, y, 30, this.ca, { v: 420, r: 4 }); this.mot('repoussé', x, y - 40, this.cm); break;
      case 'depart': S.esquive(); this.gerbe(x, y, 20, this.cm, { a: -1.57, ouv: 0.9, v: 420 }); this.secoue(0.25); this.inv = { x, y: 0, t: 0 }; break;
      case 'rentre': S.retour(); this.anneau(x, y, 50, 8, 0.25, this.cm, 4); this.inv = null; break;
      case 'blesseAbsent': S.touche(3); this.pctBosse = 0.7; this.secoue(0.1); break;
      case 'impact': S.confirme(fx.dmg); this.gerbe(x, y, 10, this.cm, { v: 260 }); break;
      case 'rattrape': S.retour(); this.anneau(x, y, 34, 8, 0.2, this.cm, 4); vibre(8); break;
      case 'filet': S.bord(); this.anneau(x, H, 10, 150, 0.4, '#ffffff', 6); this.mot('filet', x, H - 60, this.cm, 22); this.secoue(0.4); break;
      case 'rattrapeBord': S.bord(); this.mot('de justesse', x, H - 62, '#ffffff', 14); vibre(20); break;
      case 'brume': S.special(); this.mot('hantise', W / 2, 70, this.ca, 22); break;
      case 'pression': this.mot('mort subite', W / 2, H * 0.36, '#ffffff', 28); S.ultime(false); break;
      case 'ko':
        S.ko(true); this.colonne = { x, t: 0 }; this.eclair(this.ca, 1); this.secoue(1, 0, 30); this.gerbe(x, H, 70, this.ca, { a: -1.57, ouv: 1.5, v: 1000, r: 5, T: 0.9, g: 300 }); this.gerbe(x, H, 26, '#ffffff', { a: -1.57, ouv: 1, v: 1200, r: 3, T: 0.7 });
        this.zoomFatal = false; vibre([120, 40, 220]); break;
      case 'reapparait': S.retour(); this.anneau(x, y, 120, 14, 0.4, this.cm, 5); break;
      // --- ce qui se passe chez l'autre ---
      case 'advTouche': {
        const k = clamp(fx.dmg / 24, 0.12, 1), [X, Y] = this.loin(fx.x, fx.y);
        S.confirme(fx.dmg); this.advMal = 0.2 + k * 0.3; this.advBosse = 1; this.eclairF(this.cm, 0.25 + k * 0.55); this.anneau(X, Y, 4, 26 + k * 40, 0.25, '#ffffff', 4); this.gerbe(X, Y, 7 + k * 14, this.cm, { v: 150 + k * 190, T: 0.4, r: 2.5 });
        this.mots.push({ txt: `+${Math.round(fx.dmg)}`, x: clamp(X, 30, W - 30), y: Y - 14, c: '#ffffff', h: 12 + k * 12, t: 0 }); this.secoue(0.05 + k * 0.2, 0, -3 - k * 6); vibre(6 + k * 14); break;
      }
      case 'advFatal': S.fatal(); this.eclairF('#ffffff', 1); this.secoue(0.35); break;
      case 'advKo': { const X = this.loin(fx.x, 0)[0]; S.ko(false); this.colonneF = { x: X, t: 0 }; this.eclairF('#ffffff', 1); this.eclair(this.cm, 0.55); this.secoue(0.75, 0, -20); this.gerbe(X, -this.fen, 50, this.cm, { a: 1.57, ouv: 1.8, v: 620, r: 4, T: 0.8 }); this.mot('éjecté', W / 2, 60, this.cm, 34); vibre([50, 30, 90]); break; }
      case 'advContre': { const [X, Y] = this.loin(fx.x, fx.y); S.contreLoin(fx.rally); this.anneau(X, Y, 4, 28, 0.22, '#ffffff', 3); break; }
      case 'advBrise': { const [X, Y] = this.loin(fx.x, fx.y); S.brise(); this.gerbe(X, Y, 16, '#ffffff', { v: 170, r: 2.5 }); this.mots.push({ txt: 'brisé', x: clamp(X, 40, W - 40), y: Y + 16, c: '#ffffff', h: 14, t: 0 }); break; }
    }
  }
  eclairF(c, a) { this.flashF = { c, a: reglages.flash ? a : a * 0.25 }; }

  // ---------- une image ----------
  image(partie, dt, fige) {
    const m = partie.moi; if (!m || !this.w) return;
    this.t += dt;
    for (const fx of m.fx) this.joue(fx, m); m.fx.length = 0;
    const lent = m.ralenti > 0 ? 0.28 : m.gel > 0 ? 0.12 : 1, d = dt * lent;
    this.avance(dt, d, m); sonCharge(fige ? 0 : m.chargeN);

    const c = this.c, k = this.s * this.d;
    c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = mix(this.sm, '#000000', 0.45); c.fillRect(0, 0, this.cv.width, this.cv.height);
    const a = this.tr ** 2 * 13; const sx = this.kx + Math.sin(this.t * 71) * a, sy = this.ky + Math.cos(this.t * 83) * a;
    const z = this.zoom, zx = this.zx, zy = this.zy;
    c.setTransform(k * z, 0, 0, k * z, (this.ox + (zx - zx * z + sx) * this.s) * this.d, (this.oy + (zy - zy * z + sy) * this.s) * this.d);
    const bx = this.w > W * this.s + 2;
    if (bx) { c.save(); c.beginPath(); c.rect(-1, -this.fen - 60, W + 2, H + this.fen + this.vide + 120); c.clip(); }
    this.terrain(c, m);
    if (this.flash.a > 0.01) { c.globalAlpha = this.flash.a * 0.85; c.fillStyle = this.flash.c; c.fillRect(-60, 0, W + 120, H + this.vide + 60); c.globalAlpha = 1; }
    this.fenetre(c, m);
    if (bx) c.restore();

    c.setTransform(k, 0, 0, k, this.ox * this.d, this.oy * this.d);
    if (partie.pause) { c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(-this.ox / this.s, -this.fen, this.w / this.s, H + this.fen + this.vide); }
  }

  avance(dt, d, m) {
    const f = m.f, dec = (k, v) => { this[k] *= Math.exp(-v * dt); };
    this.tr = Math.max(0, this.tr - dt * 1.7); dec('kx', 13); dec('ky', 13); this.flash.a *= Math.exp(-9 * dt); this.flashF.a *= Math.exp(-8 * dt);
    this.impact = Math.max(0, this.impact - dt); this.mal = Math.max(0, this.mal - d); this.dash = Math.max(0, (this.dash || 0) - d); dec('sq', 9); dec('recul', 11); dec('pctBosse', 8); dec('advBosse', 8); this.advMal = Math.max(0, this.advMal - dt); dec('advTir', 10);
    this.pctVu += (f.pct - this.pctVu) * (1 - Math.exp(-14 * dt)); this.jaugeVue += (f.jauge - this.jaugeVue) * (1 - Math.exp(-10 * dt));
    const zv = this.zoomFatal && m.ralenti > 0 ? 1.22 : 1; if (!(m.ralenti > 0)) this.zoomFatal = false;
    if (zv > 1) { this.zx = lerp(this.zx, clamp(f.x, 90, W - 90), 0.2); this.zy = lerp(this.zy, clamp(f.y, 200, H), 0.2); }
    this.zoom += (zv - this.zoom) * (1 - Math.exp(-(zv > 1 ? 16 : 9) * dt));
    const vit = (l, fn) => { let n = 0; for (const p of l) if (fn(p) !== false) l[n++] = p; l.length = n; };
    vit(this.part, (p) => { p.t += d; const q = Math.exp(-p.f * d); p.vx *= q; p.vy = p.vy * q + p.g * d; p.x += p.vx * d; p.y += p.vy * d; return p.t < p.T; });
    vit(this.anneaux, (p) => (p.t += dt) < p.T); vit(this.eclats, (p) => (p.t += dt) < p.T); vit(this.mots, (p) => (p.t += dt) < 0.95); vit(this.murs, (p) => (p.t += dt) < 0.22); vit(this.fantomes, (p) => (p.t += d) < 0.5); vit(this.ombres, (p) => (p.t += d) < 0.4);
    if (this.colonne && (this.colonne.t += dt) > 0.6) this.colonne = null;
    if (this.colonneF && (this.colonneF.t += dt) > 0.6) this.colonneF = null;
    if (this.inv) { this.inv.t += d; if (this.inv.t > TRANSIT) { this.inv.y = Math.min(H, this.inv.y + 690 * d); this.inv.x = clamp(this.inv.x + m.entree.ax * 300 * d, 20, W - 20); } if (!f.absent) this.inv = null; }
    // silhouette adverse lissée
    const e = m.adv; if (!this.av) this.av = { x: e.x, y: e.y, n: e.n };
    const l = 1 - Math.exp(-20 * dt); this.av.x += (e.x - this.av.x) * l; this.av.y += (e.y - this.av.y) * l;
    if (e.n !== this.av.n) { this.av.n = e.n; this.advTir = 1; }
    this.advPct += (e.p - this.advPct) * l;
  }

  pourcent(c, v, x, y, h, bosse, coul, danger) {
    const t = `${Math.round(v)}`, k = 1 + bosse * 0.16, l = largeur(t, h * k), lp = h * 0.27;
    ecris(c, t, x - (l + lp * 1.25) / 2, y - (h * k) / 2, h * k, { couleur: coul, ep: 1.25 });
    ecris(c, '%', x - (l + lp * 1.25) / 2 + l + lp * 0.35, y + (h * k) / 2 - lp * 1.2, lp * 1.2, { couleur: coul, ep: 1.25 });
    void danger;
  }

  terrain(c, m) {
    const f = m.f, bas = H + this.vide + 60, L = this.ox / this.s + 60;
    c.fillStyle = this.impact > 0 && reglages.flash ? this.ca : this.sm; c.fillRect(-60, 0, W + 120, bas);
    const blanc = this.impact > 0 && reglages.flash;
    // % géant
    const chaud = clamp(this.pctVu / 130, 0, 1);
    this.pourcent(c, this.pctVu, W / 2, H * 0.47, this.pctVu >= 99.5 ? 136 : 168, this.pctBosse, blanc ? rgba(this.sm, 0.5) : mix(this.sm, mix(this.cm, '#ffffff', chaud * 0.5), 0.13 + chaud * 0.42 + this.pctBosse * 0.3));

    // sous le bord : le vide. Le bord sert de jauge d'ultime.
    c.fillStyle = mix(this.sm, '#000000', 0.5); c.fillRect(-60, H, W + 120, bas - H);
    const pleine = f.jauge >= 100, alerte = f.lance && f.ky > 260;
    c.fillStyle = mix(this.sm, this.cm, 0.25); c.fillRect(0, H - 3, W, 6);
    const g = (this.jaugeVue / 100) * W; c.fillStyle = pleine ? mix(this.cm, '#ffffff', 0.5 + 0.5 * Math.sin(this.t * 12)) : this.cm; c.fillRect(W / 2 - g / 2, H - (pleine ? 5 : 3), g, pleine ? 10 : 6);
    if (alerte) { c.fillStyle = rgba(this.ca, 0.5 + 0.4 * Math.sin(this.t * 40)); for (let i = 0; i < 20; i++) { c.beginPath(); c.moveTo(i * 20, H - 3); c.lineTo(i * 20 + 10, H - 3); c.lineTo(i * 20 + 4, H + 9); c.lineTo(i * 20 - 6, H + 9); c.fill(); } }
    // vies
    for (let i = 0; i < 3; i++) { c.beginPath(); c.arc(18 + i * 17, H - 20, 5.2, 0, TAU); if (i < f.vies) { c.fillStyle = this.cm; c.fill(); } else { c.strokeStyle = rgba(this.cm, 0.35); c.lineWidth = 1.6; c.stroke(); } }
    // spécial : disque qui se remplit
    { const x = W - 21, y = H - 22, n = 1 - clamp(f.spCd / (m.P.spCd * m.mods.cd), 0, 1); c.lineWidth = 3; c.strokeStyle = rgba(this.cm, 0.25); c.beginPath(); c.arc(x, y, 8, 0, TAU); c.stroke(); c.strokeStyle = this.cm; c.beginPath(); c.arc(x, y, 8, -Math.PI / 2, -Math.PI / 2 + n * TAU); c.stroke(); if (n >= 1) { c.fillStyle = this.cm; c.beginPath(); c.moveTo(x, y - 4.4); c.lineTo(x + 4, y + 2.6); c.lineTo(x - 4, y + 2.6); c.fill(); } }
    if (pleine && !f.absent && f.vies > 0) ecris(c, 'ultime : tiens et glisse vers le haut', W / 2, H - 27, 9.5, { aligne: 'c', ep: 1.15, couleur: rgba('#ffffff', 0.55 + 0.35 * Math.sin(this.t * 6)) });

    // murs
    for (const w of this.murs) { const q = 1 - w.t / 0.22; c.fillStyle = rgba(w.c, q); if (w.h) c.fillRect(w.x - 26 * q, w.y - 2, 52 * q, 4); else c.fillRect(w.x < 9 ? 0 : W - 5 * q, w.y - 30 * q, 5 * q, 60 * q); }

    for (const p of m.projs) if (p.k === 'obus') this.zoneObus(c, p); else if (p.k === 'mine') this.mine(c, p);
    if (this.colonne) this.eclairKo(c, this.colonne, H + 10, -20, this.ca);
    this.visee(c, m);
    for (const p of m.projs) if (p.k !== 'obus' && p.k !== 'mine') this.projectile(c, p);
    this.perso(c, m, blanc);
    for (const p of m.projs) if (p.k === 'obus') this.obus(c, p);
    for (const o of this.ombres) { const q = o.t / 0.4; c.globalAlpha = 1 - q; c.fillStyle = this.cm; c.beginPath(); c.arc(lerp(o.x, (o.x + o.dx) / 2, q * 0.6), o.y - q * (o.y + 20), 8 + q * 6, 0, TAU); c.fill(); c.globalAlpha = 1; }
    if (m.brume > 0) this.brume(c, m.brume);
    this.dessus(c, L);
  }

  dessus(c) {
    for (const e of this.eclats) { const q = 1 - e.t / e.T; c.save(); c.translate(e.x, e.y); c.rotate(e.a); c.fillStyle = e.c || '#ffffff'; c.beginPath(); for (let i = 0; i < 16; i++) { const r = i % 2 ? e.r * 0.34 * q : e.r * q * (0.7 + ((i * 7) % 5) * 0.1), a = (i / 16) * TAU; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); } c.fill(); c.restore(); }
    for (const p of this.part) { const q = 1 - p.t / p.T, v = Math.hypot(p.vx, p.vy), l = Math.min(16, v * 0.028); c.strokeStyle = p.c; c.lineWidth = p.r * q * 2; c.lineCap = 'round'; c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x - (p.vx / (v || 1)) * l, p.y - (p.vy / (v || 1)) * l - 0.01); c.stroke(); }
    for (const a of this.anneaux) { const q = a.t / a.T, e = 1 - (1 - q) ** 3; c.strokeStyle = rgba(a.c, 1 - q); c.lineWidth = Math.max(0.5, a.ep * (1 - q)); c.beginPath(); c.arc(a.x, a.y, Math.max(0, lerp(a.r0, a.r1, e)), 0, TAU); c.stroke(); }
    for (const w of this.mots) { const e = Math.min(1, w.t / 0.09), s = w.t < 0.09 ? 1.6 - 0.6 * e : 1, a = w.t > 0.65 ? 1 - (w.t - 0.65) / 0.3 : 1; ecris(c, w.txt, w.x, w.y - w.t * 14 - (w.h * s) / 2, w.h * s, { aligne: 'c', couleur: rgba(w.c, clamp(a, 0, 1)), ep: 1.3 }); }
  }

  eclairKo(c, k, y0, y1, coul) {
    const q = k.t / 0.6, l = 46 * (1 - q) ** 1.5, h = lerp(0, 1, Math.min(1, k.t / 0.09));
    const y = lerp(y0, y1, h);
    c.fillStyle = coul; c.beginPath(); c.moveTo(k.x - l * 1.8, y0); c.lineTo(k.x - l * 0.6, y); c.lineTo(k.x + l * 0.6, y); c.lineTo(k.x + l * 1.8, y0); c.fill();
    c.fillStyle = '#ffffff'; c.beginPath(); c.moveTo(k.x - l * 0.8, y0); c.lineTo(k.x - l * 0.2, y); c.lineTo(k.x + l * 0.2, y); c.lineTo(k.x + l * 0.8, y0); c.fill();
  }

  // Où partira le tir : trait court au repos, trajectoire avec rebonds pendant la charge.
  visee(c, m) {
    const f = m.f; if (f.mort > 0 || f.vies <= 0 || f.absent || !m.actif) return;
    const n = m.chargeN, a = clamp(m.entree.ax, -1, 1) * m.P.angle;
    if (m.perso === 'bombarde' || (m.perso === 'sourdine' && n > 0)) {
      const portee = m.perso === 'bombarde' ? 130 : 120, X = replie(f.x + clamp(m.entree.ax, -1, 1) * portee, 20), ay = m.perso === 'bombarde' ? m.adv.y : lerp(150, H - 70, n), [wx, wy, s] = this.loin(W - X, ay);
      this.marque = { x: wx, y: wy, s, n }; return;
    }
    this.marque = null;
    if (n > 0) {
      const pas = 17, k = Math.floor((f.y - 6) / (Math.cos(a) * pas)); c.fillStyle = rgba(this.cm, 0.3 + n * 0.45);
      const def = (this.t * 46) % pas;
      for (let i = 1; i < k; i++) { const l = i * pas + def, y = f.y - Math.cos(a) * l; if (y < 4 || l < f.r + 10) continue; c.beginPath(); c.arc(replie(f.x + Math.sin(a) * l, 8), y, 1.6 + n * 1.3, 0, TAU); c.fill(); }
    } else if (Math.abs(a) > 0.08) { c.strokeStyle = rgba(this.cm, 0.4); c.lineWidth = 2; c.lineCap = 'round'; c.beginPath(); const s = Math.sin(a), q = -Math.cos(a); c.moveTo(f.x + s * (f.r + 9), f.y + q * (f.r + 9)); c.lineTo(f.x + s * (f.r + 19), f.y + q * (f.r + 19)); c.stroke(); }
  }

  perso(c, m, blanc) {
    const f = m.f; if (f.mort > 0 || f.vies <= 0) return;
    if (f.absent) { c.setLineDash([5, 6]); c.strokeStyle = rgba(this.cm, 0.5); c.lineWidth = 2; c.beginPath(); c.arc(f.x, f.y, f.r + 4, 0, TAU); c.stroke(); c.setLineDash([]); ecris(c, 'terrain vide', W / 2, H * 0.72, 15, { aligne: 'c', couleur: rgba(this.cm, 0.75) }); return; }
    const n = m.chargeN, plein = blanc ? '#101014' : f.inv > 0 && f.esq <= 0 && Math.sin(this.t * 34) > 0.3 ? '#ffffff' : this.cm;
    let x = f.x, y = f.y;
    if (m.gel > 0 && this.mal > 0) { x += Math.sin(this.t * 120) * 4; }
    if (n > 0) { x += hasard(-1, 1) * n * 1.7; y += hasard(-1, 1) * n * 1.7; }
    // traînée de vol
    const v = Math.hypot(f.kx, f.ky);
    if (f.lance || this.dash > 0) { const tx = f.lance ? f.kx * 0.016 : f.dx * 0.02, ty = f.lance ? f.ky * 0.016 : f.dy * 0.02; for (let i = 5; i > 0; i--) { c.globalAlpha = 0.12 + 0.05 * (5 - i); c.save(); c.translate(x - tx * i, y - ty * i); figure(c, m.perso, f.r * (1 - i * 0.07), { plein: f.lance ? this.ca : this.cm, silhouette: 1 }); c.restore(); } c.globalAlpha = 1; }
    if (n > 0) { const R = f.r * (2 + n * 2.1); c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.35 + n * 0.5; c.drawImage(lueur(this.cm), x - R, y - R, R * 2, R * 2); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
      c.strokeStyle = n >= 1 ? '#ffffff' : this.cm; c.lineWidth = 3; c.beginPath(); c.arc(x, y, f.r + 11, -Math.PI / 2, -Math.PI / 2 + n * TAU); c.stroke(); }
    // munitions
    const N = m.P.mun; for (let i = 0; i < N; i++) { const a = Math.PI / 2 + (i - (N - 1) / 2) * 0.36, q = clamp(f.mun - i, 0, 1); c.fillStyle = rgba(this.cm, q >= 1 ? 0.95 : 0.22); c.beginPath(); c.arc(x + Math.cos(a) * (f.r + 13), y + Math.sin(a) * (f.r + 13), q >= 1 ? 2.5 : 1.8, 0, TAU); c.fill(); }
    c.save(); c.translate(x, y + this.recul * 7);
    if (v > 40) { const a = Math.atan2(f.ky, f.kx), e = Math.min(0.32, v / 3400); c.rotate(a); c.scale(1 + e, 1 - e); c.rotate(-a); }
    c.rotate(f.lance ? this.t * 9 * Math.sign(f.kx || 1) * Math.min(1, v / 700) : clamp(f.vx / 900, -0.28, 0.28));
    const s = this.sq; c.scale((1 + s * 0.3) * (1 - n * 0.08), (1 - s * 0.24) * (1 + this.recul * -0.16) * (1 + n * 0.06));
    figure(c, m.perso, f.r, { plein, creux: blanc ? this.ca : this.sm, rx: clamp(f.vx / 200, -1, 1), ry: -0.6 + clamp(f.vy / 300, -1, 1), mal: this.mal > 0 || f.stun > 0.05, charge: n, cligne: (this.t * 0.35) % 1 > 0.97 });
    c.restore();
    // contre : un arc qui se ferme, taille réelle de la zone
    if (f.contreT > 0) { const R = m.P.contre.R, q = f.contreT / (m.P.contre.duree * m.mods.contre), a = -Math.PI / 2 + f.contreDir * 0.45, o = 1.35; c.strokeStyle = '#ffffff'; c.lineWidth = 3 + 5 * q; c.lineCap = 'round'; c.beginPath(); c.arc(x, y, R, a - o * (0.6 + 0.4 * q), a + o * (0.6 + 0.4 * q)); c.stroke(); c.fillStyle = `rgba(255,255,255,${0.1 * q})`; c.beginPath(); c.arc(x, y, R, 0, TAU); c.fill(); }
    if (f.prisme > 0) { c.strokeStyle = '#ffffff'; c.fillStyle = rgba(this.cm, 0.18); c.lineWidth = 4; c.beginPath(); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + this.t * 2; c.lineTo(x + Math.cos(a) * 66, y + Math.sin(a) * 66); } c.closePath(); c.fill(); c.stroke(); }
    if (f.palais > 0) { c.strokeStyle = rgba('#ffffff', 0.5 + 0.3 * Math.sin(this.t * 18)); c.lineWidth = 5; c.beginPath(); for (let i = 0; i <= 12; i++) c.lineTo((i / 12) * W, 26 + (i % 2 ? 9 : 0)); c.stroke(); }
    if (f.stun > 0.3) for (let i = 0; i < 3; i++) { const a = this.t * 7 + (i / 3) * TAU; c.fillStyle = '#ffffff'; c.beginPath(); c.arc(x + Math.cos(a) * (f.r + 6), y - f.r - 5 + Math.sin(a) * 4, 2, 0, TAU); c.fill(); }
  }

  projectile(c, p) {
    const coul = p.mien ? this.cm : this.ca, a = Math.atan2(p.vy, p.vx || 0.0001), v = Math.hypot(p.vx || 0, p.vy);
    if (p.k === 'belier') {
      c.save(); c.translate(p.x, p.y); c.rotate(p.retour ? 0 : Math.PI);
      for (let i = 4; i >= 0; i--) { c.globalAlpha = i ? 0.1 + 0.05 * (4 - i) : p.spectre ? 0.75 : 1; c.save(); c.translate(0, i * 15); figure(c, 'belier', p.r * (1 - i * 0.06), { plein: coul, creux: this.sm, silhouette: i > 0 }); c.restore(); }
      c.restore(); c.globalAlpha = 1; return;
    }
    // traînée
    const tr = (p._tr ??= []); tr.push(p.x, p.y); const max = (p.lourd ? 26 : 16); while (tr.length > max) tr.splice(0, 2);
    if (tr.length > 3) { c.strokeStyle = rgba(coul, p.leurre ? 0.2 : 0.34); c.lineCap = 'butt'; c.lineJoin = 'round'; for (let i = 2; i < tr.length; i += 2) { c.lineWidth = p.r * 1.7 * (i / tr.length); c.beginPath(); c.moveTo(tr[i - 2], tr[i - 1]); c.lineTo(tr[i], tr[i + 1]); c.stroke(); } }
    const R = p.r * (p.lourd ? 3.4 : 2.5); c.globalCompositeOperation = 'lighter'; c.globalAlpha = p.leurre ? 0.3 : 0.75; c.drawImage(lueur(coul), p.x - R, p.y - R, R * 2, R * 2); c.globalCompositeOperation = 'source-over';
    c.globalAlpha = p.leurre ? 0.55 + 0.4 * Math.sin(this.t * 34 + p.id) : 1;
    c.save(); c.translate(p.x, p.y);
    const et = Math.min(0.35, v / 3200); c.fillStyle = coul; c.strokeStyle = coul;
    switch (p.k) {
      case 'lame': case 'dard': { c.rotate(a); const l = p.k === 'dard' ? 3.2 : 2.1; c.beginPath(); c.moveTo(p.r * l, 0); c.lineTo(0, p.r * 0.75); c.lineTo(-p.r * l, 0); c.lineTo(0, -p.r * 0.75); c.fill(); c.fillStyle = '#ffffff'; c.beginPath(); c.moveTo(p.r * l * 0.6, 0); c.lineTo(0, p.r * 0.3); c.lineTo(-p.r * l * 0.4, 0); c.lineTo(0, -p.r * 0.3); c.fill(); break; }
      case 'abeille': case 'reine': c.rotate(a); c.globalAlpha *= 0.6; c.fillStyle = '#ffffff'; { const b = Math.sin(this.t * 90 + p.id) * 0.5 + 1; c.beginPath(); c.ellipse(-p.r * 0.2, -p.r * b, p.r * 0.55, p.r * 0.85, 0.5, 0, TAU); c.ellipse(-p.r * 0.2, p.r * b, p.r * 0.55, p.r * 0.85, -0.5, 0, TAU); c.fill(); } c.globalAlpha = 1; c.fillStyle = coul; c.beginPath(); c.ellipse(0, 0, p.r * 1.35, p.r * 0.92, 0, 0, TAU); c.fill(); c.fillStyle = p.mien ? this.sa : this.sm; c.fillRect(-p.r * 0.5, -p.r * 0.8, p.r * 0.34, p.r * 1.6); c.fillRect(p.r * 0.25, -p.r * 0.8, p.r * 0.34, p.r * 1.6); break;
      case 'faux': c.rotate(this.t * 17 + p.id); c.beginPath(); c.arc(0, 0, p.r * 1.3, 0.3, Math.PI + 0.5); c.quadraticCurveTo(0, p.r * 0.5, p.r * 1.24, p.r * 0.38); c.fill(); c.beginPath(); c.arc(0, 0, p.r * 0.3, 0, TAU); c.fillStyle = '#ffffff'; c.fill(); break;
      case 'onde': c.rotate(a); c.lineCap = 'round'; for (let i = 0; i < 3; i++) { c.globalAlpha = 1 - i * 0.3; c.lineWidth = p.r * (0.42 - i * 0.09); c.beginPath(); c.arc(-p.r * (0.5 + i * 0.5), 0, p.r * 1.1, -1, 1); c.stroke(); } break;
      case 'carte': c.rotate(this.t * 8 + p.id); c.beginPath(); c.roundRect(-p.r * 0.75, -p.r * 1.05, p.r * 1.5, p.r * 2.1, 2); c.fill(); c.fillStyle = p.mien ? this.sm : this.sa; c.beginPath(); c.moveTo(0, -p.r * 0.5); c.lineTo(p.r * 0.36, 0); c.lineTo(0, p.r * 0.5); c.lineTo(-p.r * 0.36, 0); c.fill(); break;
      default: c.rotate(a); c.beginPath(); c.ellipse(0, 0, p.r * (1 + et), p.r * (1 - et * 0.6), 0, 0, TAU); c.fill(); c.fillStyle = '#ffffff'; c.beginPath(); c.ellipse(p.r * 0.1, 0, p.r * 0.5 * (1 + et), p.r * 0.46, 0, 0, TAU); c.fill();
    }
    c.restore();
    // un tir lourd (casse le contre) porte toujours le même signe : un anneau blanc
    if (p.lourd) { c.strokeStyle = '#ffffff'; c.lineWidth = 2; c.beginPath(); c.arc(p.x, p.y, p.r + 5 + Math.sin(this.t * 20) * 1.5, 0, TAU); c.stroke(); }
    c.globalAlpha = 1;
  }

  zoneObus(c, p) {
    const q = clamp(p.t / p.T, 0, 1);
    c.fillStyle = rgba(this.ca, 0.07 + q * 0.15); c.beginPath(); c.arc(p.x, p.y, p.R, 0, TAU); c.fill();
    c.strokeStyle = p.lourd ? '#ffffff' : this.ca; c.lineWidth = 2; c.setLineDash([9, 7]); c.lineDashOffset = -this.t * 30; c.beginPath(); c.arc(p.x, p.y, p.R, 0, TAU); c.stroke(); c.setLineDash([]);
    c.strokeStyle = this.ca; c.lineWidth = 3; c.beginPath(); c.arc(p.x, p.y, p.R * (1 - q), 0, TAU); c.stroke();
  }
  obus(c, p) {
    const q = clamp(p.t / p.T, 0, 1), x0 = p.x0 ?? p.x, y0 = p.y0 ?? -90, haut = p.x0 !== undefined ? 70 : 60, x = lerp(x0, p.x, q), y = lerp(y0, p.y, q) - Math.sin(q * Math.PI) * haut, r = (p.lourd ? 15 : 10) * (1 + Math.sin(q * Math.PI) * 0.35);
    c.fillStyle = this.ca; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); c.fillStyle = '#ffffff'; c.beginPath(); c.arc(x - r * 0.25, y - r * 0.25, r * 0.36, 0, TAU); c.fill();
  }
  mine(c, p) {
    const vue = p.arme > 0 ? 0.9 : p.meche > 0 ? 1 : 0.3 + 0.12 * Math.sin(this.t * 3 + p.id); // armée, elle devient presque invisible
    c.save(); c.translate(p.x, p.y); c.globalAlpha = vue;
    if (p.meche > 0) { c.strokeStyle = '#ffffff'; c.lineWidth = 2; c.beginPath(); c.arc(0, 0, p.R, 0, TAU); c.stroke(); c.scale(1.35, 1.35); }
    c.fillStyle = p.meche > 0 ? '#ffffff' : this.ca; c.beginPath(); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, r = i % 2 ? 6 : 13; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); } c.fill();
    c.fillStyle = this.sm; c.beginPath(); c.arc(0, 0, 3, 0, TAU); c.fill(); c.restore(); c.globalAlpha = 1;
  }
  brume(c, t) {
    const a = Math.min(1, t * 1.5, (4 - t) * 3 + 0.1); c.save();
    for (let i = 0; i < 11; i++) { const x = ((i * 97 + this.t * (14 + (i % 3) * 9) * (i % 2 ? 1 : -1)) % (W + 240) + W + 240) % (W + 240) - 120, y = 90 + ((i * 61) % (H - 270)), r = 120 + (i % 4) * 22; const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, rgba(mix(this.sm, this.ca, 0.42), 0.93 * a)); g.addColorStop(0.55, rgba(mix(this.sm, this.ca, 0.34), 0.72 * a)); g.addColorStop(1, rgba(mix(this.sm, this.ca, 0.3), 0)); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); }
    c.restore();
  }

  // ---------- la fenêtre ----------
  fenetre(c, m) {
    const e = m.adv, h = this.fen + 60;
    c.save(); c.beginPath(); c.rect(-60, -h, W + 120, h); c.clip();
    c.fillStyle = this.sa; c.fillRect(-60, -h, W + 120, h);
    c.fillStyle = rgba(this.ca, 0.05); c.beginPath(); const [l0, y0] = this.loin(W, H), [l1] = this.loin(0, H); c.moveTo(0, 0); c.lineTo(l0, y0); c.lineTo(l1, y0); c.lineTo(W, 0); c.fill();
    this.pourcent(c, this.advPct, W / 2, -this.fen * 0.46, Math.min(76, this.fen * 0.5), this.advBosse, mix(this.sa, this.ca, 0.17 + clamp(this.advPct / 130, 0, 1) * 0.4 + this.advBosse * 0.4));
    if (this.colonneF) this.eclairKo(c, this.colonneF, -h, 0, this.cm);
    if (this.marque && m.actif) { const k = this.marque; c.strokeStyle = rgba(this.cm, 0.5 + k.n * 0.5); c.lineWidth = 2; c.beginPath(); c.ellipse(k.x, k.y, 17 * k.s + k.n * 12, 9 * k.s + k.n * 6, 0, 0, TAU); c.moveTo(k.x - 4, k.y); c.lineTo(k.x + 4, k.y); c.stroke(); }
    // tirs que je viens d'envoyer : on les perd vite de vue
    for (const f of this.fantomes) { if (f.t < 0) continue; const [x, y, s] = this.loin(W - replie(f.x + f.vx * f.t, f.r), f.vy * f.t); c.globalAlpha = 0.9 * (1 - f.t / 0.5); c.fillStyle = this.cm; c.beginPath(); c.arc(x, y, f.r * s, 0, TAU); c.fill(); } c.globalAlpha = 1;
    const sil = (ax, ay, ch, vrai) => {
      let [x, y, s] = this.loin(ax, ay); const r = PERSOS[this.pa].r * s;
      if (vrai && this.advMal > 0) x += Math.sin(this.t * 90) * 4;
      if (ch > 0) { const R = r * (2.2 + ch * 2.6); c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.45 + ch * 0.55; c.drawImage(lueur(this.ca), x - R, y - R, R * 2, R * 2); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; if (ch >= 0.97 && Math.sin(this.t * 40) > 0) { c.strokeStyle = '#ffffff'; c.lineWidth = 2; c.beginPath(); c.arc(x, y, r + 7, 0, TAU); c.stroke(); } }
      c.save(); c.translate(x, y - (vrai ? this.advTir * 5 : 0)); c.rotate(Math.PI); if (e.i && Math.sin(this.t * 30) > 0) c.globalAlpha = 0.35;
      figure(c, this.pa, r, { plein: vrai && this.advMal > 0 ? '#ffffff' : this.ca, silhouette: 1 }); c.restore(); c.globalAlpha = 1;
      if (vrai && e.g) { c.strokeStyle = '#ffffff'; c.lineWidth = 3; c.beginPath(); c.arc(x, y, r + 9, 0.4, Math.PI - 0.4); c.stroke(); }
    };
    if (!e.z && !e.ab) { if (e.l) for (const [x, y, k] of e.l) sil(x, y, k, false); sil(this.av.x, this.av.y, e.c, true); } else if (e.ab) ecris(c, 'personne', W / 2, -this.fen * 0.3, 13, { aligne: 'c', couleur: rgba('#ffffff', 0.6) });
    if (this.inv && this.inv.t > TRANSIT) { const [x, y, s] = this.loin(W - this.inv.x, this.inv.y); c.save(); c.translate(x, y); figure(c, this.pm, m.f.r * s * 1.2, { plein: this.cm, silhouette: 1 }); c.restore(); }
    for (let i = 0; i < 3; i++) { c.beginPath(); c.arc(W - 16 - i * 13, -14, 4, 0, TAU); if (i < e.v) { c.fillStyle = this.ca; c.fill(); } else { c.strokeStyle = rgba(this.ca, 0.4); c.lineWidth = 1.4; c.stroke(); } }
    if (this.flashF.a > 0.01) { c.globalAlpha = this.flashF.a; c.fillStyle = this.flashF.c; c.fillRect(-60, -h, W + 120, h); c.globalAlpha = 1; }
    c.restore();
    // le passage
    c.fillStyle = '#ffffff'; c.globalAlpha = 0.85; c.fillRect(0, -1, W, 2); c.globalAlpha = 1;
    // mots et anneaux nés dans la fenêtre : redessinés par-dessus
    c.save(); c.beginPath(); c.rect(0, -h, W, h); c.clip(); this.dessus(c); c.restore();
  }
}
