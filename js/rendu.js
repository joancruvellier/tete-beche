// Rendu du match : mon terrain noir, la fenêtre adverse en aplat vif, des formes pleines, sans halo ni dégradé.
// Ce qu'on voit d'un tir est exactement ce qui touche, et seul le noyau d'un kaiju est touchable.
// Un code à retenir : ce qui est blanc est lourd, et casse un contre.
import { W, H, FEN, TRANSIT, RAYON, ECH, NOYAU, CONTRE, SEUIL_LOURD, POINTS, CENTRE, RB, FRAPPE, clamp, lerp, hasard, replie } from './const.js';
import { SOL, vifDe, calibre, ecarts, angles } from './persos.js';
import { ecris, largeur } from './glyphes.js';
import { figure, grains } from './figures.js';
import { S, charge as sonCharge } from './son.js';
import { reglages } from './entree.js';

const TAU = Math.PI * 2, BLANC = '#ffffff', LOIN = 0.85; // LOIN : un kaiju dans la fenêtre
const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const mix = (a, b, t) => { const x = hex(a), y = hex(b); return `#${x.map((v, i) => Math.round(lerp(v, y[i], t)).toString(16).padStart(2, '0')).join('')}`; };
const rgba = (c, a) => { const [r, g, b] = hex(c); return `rgba(${r},${g},${b},${a})`; };
export const VIBRE = !!navigator.vibrate; // jamais sur iPhone : l'image et le son frappent alors plus fort
export const vibre = (m) => { if (reglages.vibre && VIBRE) navigator.vibrate(m); };
const proche = (a, b) => { const x = hex(a), y = hex(b); return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]) < 70; };

export class Rendu {
  constructor(canvas) { this.cv = canvas; this.c = canvas.getContext('2d', { alpha: false }); this.t = 0; this.raz(); addEventListener('resize', () => this.taille()); }

  raz() {
    this.part = []; this.anneaux = []; this.mots = []; this.fantomes = []; this.murs = [];
    this.tr = 0; this.kx = this.ky = 0; this.flash = { a: 0, c: BLANC }; this.flashF = { a: 0, c: BLANC };
    this.impact = 0; this.zoom = 1; this.zx = W / 2; this.zy = H / 2; this.sq = 0; this.recul = 0; this.mal = 0; this.dash = 0; this.bosse = 0;
    this.pctVu = 0; this.pctBosse = 0; this.advPct = 0; this.advBosse = 0; this.advMal = 0; this.advTir = 0; this.av = null; this.ab = null;
  }
  couleurs(moi, adv, tm = 0, ta = 0) {
    this.pm = moi; this.pa = adv; this.cm = vifDe(moi, tm); const c = vifDe(adv, ta);
    this.ca = moi === adv || proche(this.cm, c) ? '#b9bfcc' : c; // même couleur des deux côtés : l'autre passe en gris
  }
  taille() {
    const d = Math.min(3, devicePixelRatio || 1), w = this.cv.clientWidth, h = this.cv.clientHeight; if (!w || !h) return;
    this.cv.width = Math.round(w * d); this.cv.height = Math.round(h * d); this.w = w; this.h = h; this.d = d;
    const s = Math.min(w / W, h / (H + FEN)); this.s = s;
    const reste = h / s - (H + FEN);          // écran plus haut que 9:16,2 : fenêtre un peu plus haute, vide sous le bord
    this.fen = FEN + reste * 0.35; this.vide = reste * 0.65;
    this.ox = (w - W * s) / 2; this.oy = this.fen * s;
  }

  // Un point du terrain adverse, vu depuis chez moi : miroir, et perspective vers le fond.
  loin(ax, ay) {
    const X = W - ax, p = clamp(ay / H, 0, 1.1), s = 1 - 0.36 * p;
    return [W / 2 + (X - W / 2) * s, -14 - (this.fen - 34) * p ** 0.85, 0.96 * s];
  }

  // ---------- effets ----------
  secoue(q, dx = 0, dy = 0) { this.tr = Math.min(1, this.tr + q); this.kx += dx; this.ky += dy; }
  gerbe(x, y, n, c, { v = 260, a = 0, ouv = TAU, r = 3, T = 0.4, g = 0, f = 3 } = {}) {
    for (let i = 0; i < n && this.part.length < 260; i++) { const k = a + (Math.random() - 0.5) * ouv, u = v * hasard(0.25, 1); this.part.push({ x, y, vx: Math.cos(k) * u, vy: Math.sin(k) * u, r: r * hasard(0.6, 1.3), t: 0, T: T * hasard(0.6, 1.2), c, g, f }); }
  }
  // un kaiju éclate en petits carrés, à partir de sa propre silhouette
  brise(perso, x, y, u, c, { v = 240, vy = 0 } = {}) {
    for (const [a, b] of grains(perso)) { const n = Math.hypot(a, b) || 1, q = v * hasard(0.3, 1); this.part.push({ x: x + a * u, y: y + b * u, vx: (a / n) * q, vy: (b / n) * q + vy * hasard(0.5, 1), r: u * 3.6, t: 0, T: hasard(0.7, 1.3), c, g: 0, f: 1.6 }); }
  }
  anneau(x, y, r0, r1, T, c, ep = 4) { this.anneaux.push({ x, y, r0, r1, t: 0, T, c, ep }); }
  mot(txt, x, y, c, h = 17) { this.mots.push({ txt, x: clamp(x, 60, W - 60), y, c, h, t: 0 }); }
  eclair(c, a) { if (a > this.flash.a) this.flash = { c, a: reglages.flash ? a : a * 0.22 }; }
  eclairF(c, a) { this.flashF = { c, a: reglages.flash ? a : a * 0.25 }; }

  joue(fx, m) {
    const { x, y } = fx, f = m.f, mur = x < W / 2;
    switch (fx.e) {
      case 'tir': S.tir(this.pm, fx.c); this.recul = 0.6 + fx.c * 0.8; this.secoue(0.03 + fx.c * 0.2, 0, 2 + fx.c * 7); if (fx.c > 0.3 && !fx.suite) vibre(12 + fx.c * 22); break;
      case 'touche': {
        const k = clamp(fx.dmg / 24, 0.12, 1);
        this.impact = fx.lourd ? 0.075 : 0.035; this.mal = 0.2 + k * 0.3; this.sq = 1; this.pctBosse = 1;
        if (!VIBRE) { this.anneau(x, y, 12, 40 + k * 60, 0.22, BLANC, 3 + k * 5); S.choc(k); }
        this.secoue((0.22 + k * 0.62) * (VIBRE ? 1 : 1.2), (fx.vx || 0) * 0.012, 6 + k * 20); this.eclair(this.ca, 0.24 + k * 0.6);
        this.gerbe(x, y, 7 + k * 14, this.ca, { v: 300 + k * 380, r: 3.5 + k * 2 });
        S.touche(fx.dmg, fx.lourd); vibre(fx.lourd ? [55, 20, 40] : 14 + k * 40);
        if (fx.fatal) { S.fatal(); this.eclair(BLANC, 0.95); this.zoomFatal = true; this.secoue(0.6); vibre([90, 30, 140]); }
        break;
      }
      case 'interrompu': S.interrompu(); break;
      case 'contre': {
        const r = fx.rally; S.contre(r); this.secoue(0.16 + r * 0.05, 0, -8); this.anneau(f.x, f.y, CONTRE.R, CONTRE.R + 26 + r * 6, 0.2, BLANC, 5);
        this.sq = -0.7; vibre(18 + r * 4);
        if (r >= 2) this.mot(`×${r}`, x, y - 50, BLANC, 18 + Math.min(14, r * 1.8)); break;
      }
      case 'contreDebut': S.garde(); break;
      case 'brise': S.brise(); this.gerbe(x, y, 14, BLANC, { v: 380, r: 5, T: 0.5 }); this.secoue(0.35); break;
      case 'rebond': S.rebond(x, fx.p.lourd ? 0.7 : 1 + (fx.p.nb || 0) * 0.1); this.murs.push({ x, y, t: 0, c: fx.p.mien ? this.cm : this.ca }); if (fx.p.lourd) this.secoue(0.07, mur ? -4 : 4); break;
      case 'murPerso': S.touche(4); this.secoue(0.25, mur ? -9 : 9); this.sq = 0.7; vibre(22); break;
      case 'esquive': S.esquive(); this.dash = 0.22; vibre(8); break;
      case 'chargePleine': S.bip(); vibre(10); break;
      case 'vide': S.vide(); break;
      case 'meurt': this.gerbe(x, y, 3, fx.mien ? this.cm : this.ca, { v: 90, T: 0.22, r: 2 }); break;
      case 'entre': S.entre(); this.murs.push({ x, y: 0, t: 0, c: this.ca, h: 1 }); break;
      case 'sort': if (this.fantomes.length < 40) this.fantomes.push({ x, vx: fx.vx, vy: Math.abs(fx.vy), r: fx.r, t: -TRANSIT }); break;
      case 'rattrape': S.retour(); vibre(8); break;
      case 'rattrapeBord': S.bord(); vibre(20); break;
      case 'pression': this.mot('mort subite', W / 2, H * 0.3, BLANC, 28); S.pression(); break;
      case 'ko':
        S.ko(true); this.eclair(this.ca, 1); this.secoue(1, 0, 30); this.brise(this.pm, x, H - 20, ECH, this.cm, { v: 320, vy: -420 });
        this.zoomFatal = false; vibre([120, 40, 220]); break;
      case 'reapparait': S.retour(); this.anneau(x, y, 90, 30, 0.3, this.cm, 4); break;
      // --- balle ---
      case 'frappeBalle': S.balle(0.45 + fx.n * 0.55); if (fx.n > SEUIL_LOURD) S.contre(2); this.secoue(0.12 + fx.n * 0.2, 0, -5 - fx.n * 8); this.bosse = 1; this.sq = -0.7; vibre(20 + fx.n * 40); break;
      case 'balleMur': S.rebond(x, 0.55); this.murs.push({ x, y, t: 0, c: BLANC }); break;
      case 'balleEntre': case 'balleSort': S.passe(); this.murs.push({ x, y: 0, t: 0, c: BLANC, h: 1 }); break;
      case 'but': S.but(false); this.eclair(this.ca, 1); this.secoue(0.9, 0, 26); this.eclateBalle(x, H, -340); this.mot(`+${fx.pts}`, W / 2, H * 0.24, this.ca, 72); vibre([110, 40, 160]); break;
      case 'advBut': { const X = this.loin(x, H)[0]; S.but(true); this.eclairF(BLANC, 1); this.eclair(this.cm, 0.6); this.secoue(0.6, 0, -18); this.eclateBalle(X, -this.fen + 24, 160); this.mot(`+${fx.pts}`, W / 2, H * 0.24, this.cm, 72); vibre([40, 30, 40, 30, 80]); break; }
      // --- ce qui se passe chez l'autre ---
      case 'advTouche': {
        const k = clamp(fx.dmg / 24, 0.12, 1), [X, Y] = this.loin(x, y);
        S.confirme(fx.dmg); this.advMal = 0.2 + k * 0.3; this.advBosse = 1; this.eclairF(BLANC, 0.3 + k * 0.5); this.gerbe(X, Y, 5 + k * 9, SOL, { v: 150 + k * 190, T: 0.35, r: 3 });
        this.secoue(0.05 + k * 0.2, 0, -3 - k * 6); vibre(6 + k * 14); break;
      }
      case 'advFatal': S.fatal(); this.eclairF(BLANC, 1); this.secoue(0.35); break;
      case 'advKo': { const X = this.loin(x, 0)[0]; S.ko(false); this.eclairF(BLANC, 1); this.eclair(this.cm, 0.55); this.secoue(0.75, 0, -20); this.brise(this.pa, X, -this.fen + 34, ECH * LOIN, SOL, { v: 200, vy: 130 }); vibre([50, 30, 90]); break; }
      case 'advContre': { const [X, Y] = this.loin(x, y); S.contreLoin(fx.rally); this.anneau(X, Y, 6, 30, 0.2, BLANC, 4); break; }
      case 'advBrise': { const [X, Y] = this.loin(x, y); S.brise(); this.gerbe(X, Y, 12, BLANC, { v: 190, r: 3 }); break; }
    }
  }

  eclateBalle(x, y, vy) { for (let i = 0; i < 26; i++) { const a = (i / 26) * TAU, v = hasard(80, 300); this.part.push({ x: x + Math.cos(a) * 14, y: y + Math.sin(a) * 14, vx: Math.cos(a) * v, vy: Math.sin(a) * v + vy, r: hasard(2.5, 5), t: 0, T: hasard(0.6, 1.2), c: i % 3 ? (i % 2 ? this.cm : this.ca) : BLANC, g: 0, f: 1.6 }); } }

  // ---------- une image ----------
  image(partie, dt, fige) {
    const m = partie.moi; if (!m || !this.w) return;
    this.t += dt; this.partie = partie; this.balle = partie.type === 'balle';
    for (const fx of m.fx) this.joue(fx, m); m.fx.length = 0;
    const lent = m.ralenti > 0 ? 0.28 : m.gel > 0 ? 0.12 : 1;
    this.avance(dt, dt * lent, m); sonCharge(fige ? 0 : m.chargeN);

    const c = this.c, k = this.s * this.d;
    c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#000000'; c.fillRect(0, 0, this.cv.width, this.cv.height);
    const a = this.tr ** 2 * 13, sx = this.kx + Math.sin(this.t * 71) * a, sy = this.ky + Math.cos(this.t * 83) * a;
    const z = this.zoom, zx = this.zx, zy = this.zy;
    c.setTransform(k * z, 0, 0, k * z, (this.ox + (zx - zx * z + sx) * this.s) * this.d, (this.oy + (zy - zy * z + sy) * this.s) * this.d);
    const bx = this.w > W * this.s + 2;
    if (bx) { c.save(); c.beginPath(); c.rect(-1, -this.fen - 60, W + 2, H + this.fen + this.vide + 120); c.clip(); }
    this.terrain(c, m);
    if (this.flash.a > 0.01) { c.globalAlpha = this.flash.a * 0.85; c.fillStyle = this.flash.c; c.fillRect(-60, 0, W + 120, H + this.vide + 60); c.globalAlpha = 1; }
    this.fenetre(c, m);
    if (bx) c.restore();

    c.setTransform(k, 0, 0, k, this.ox * this.d, this.oy * this.d);
    if (partie.pause) { c.fillStyle = 'rgba(0,0,0,.45)'; c.fillRect(-this.ox / this.s, -this.fen, this.w / this.s, H + this.fen + this.vide); }
  }

  avance(dt, d, m) {
    const f = m.f, dec = (k, v) => { this[k] *= Math.exp(-v * dt); };
    this.tr = Math.max(0, this.tr - dt * 1.7); dec('kx', 13); dec('ky', 13); this.flash.a *= Math.exp(-9 * dt); this.flashF.a *= Math.exp(-8 * dt);
    this.impact = Math.max(0, this.impact - dt); this.mal = Math.max(0, this.mal - d); this.dash = Math.max(0, this.dash - d); this.advMal = Math.max(0, this.advMal - dt);
    dec('sq', 9); dec('recul', 11); dec('pctBosse', 8); dec('advBosse', 8); dec('advTir', 10); dec('bosse', 9);
    this.pctVu += (f.pct - this.pctVu) * (1 - Math.exp(-14 * dt));
    const zv = this.zoomFatal && m.ralenti > 0 ? 1.22 : 1; if (!(m.ralenti > 0)) this.zoomFatal = false;
    if (zv > 1) { this.zx = lerp(this.zx, clamp(f.x, 90, W - 90), 0.2); this.zy = lerp(this.zy, clamp(f.y, 200, H), 0.2); }
    this.zoom += (zv - this.zoom) * (1 - Math.exp(-(zv > 1 ? 16 : 9) * dt));
    const vit = (l, fn) => { let n = 0; for (const p of l) if (fn(p) !== false) l[n++] = p; l.length = n; };
    vit(this.part, (p) => { p.t += d; const q = Math.exp(-p.f * d); p.vx *= q; p.vy = p.vy * q + p.g * d; p.x += p.vx * d; p.y += p.vy * d; return p.t < p.T; });
    vit(this.anneaux, (p) => (p.t += dt) < p.T); vit(this.mots, (p) => (p.t += dt) < 0.95); vit(this.murs, (p) => (p.t += dt) < 0.2); vit(this.fantomes, (p) => (p.t += d) < 0.5);
    // silhouette adverse lissée
    const e = m.adv; if (!this.av) this.av = { x: e.x, y: e.y, n: e.n };
    const l = 1 - Math.exp(-20 * dt); this.av.x += (e.x - this.av.x) * l; this.av.y += (e.y - this.av.y) * l;
    if (e.n !== this.av.n) { this.av.n = e.n; this.advTir = 1; }
    this.advPct += (e.p - this.advPct) * l;
    if (!e.b) this.ab = null; else if (!this.ab) this.ab = { x: e.b[0], y: e.b[1] }; else { const q = 1 - Math.exp(-28 * dt); this.ab.x += (e.b[0] - this.ab.x) * q; this.ab.y += (e.b[1] - this.ab.y) * q; }
  }

  pourcent(c, v, x, y, h, bosse, couleur) {
    const t = `${Math.round(v)}`, k = 1 + bosse * 0.16, l = largeur(t, h * k), lp = h * 0.27, g = x - (l + lp * 1.25) / 2;
    ecris(c, t, g, y - (h * k) / 2, h * k, { couleur, ep: 1.25 });
    ecris(c, '%', g + l + lp * 0.35, y + (h * k) / 2 - lp * 1.2, lp * 1.2, { couleur, ep: 1.25 });
  }
  // score en grand, à la place du %, pour le mode balle
  score(c, n, x, y, h, couleur) { ecris(c, n, x, y - h / 2, h, { aligne: 'c', couleur, ep: 1.25 }); }
  pastilles(c, n, total, x, y, r, pas, plein, vide) { for (let i = 0; i < total; i++) if (i < n) this.disque(c, x + i * pas, y, r, plein); else this.cercle(c, x + i * pas, y, r - 1, vide, 2); }
  // la balle : deux moitiés tête-bêche, une par joueur
  boule(c, x, y, r, a) {
    c.save(); c.translate(x, y); c.rotate(a); const j = r * 0.09;
    c.fillStyle = BLANC; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill(); c.fillStyle = SOL; c.beginPath(); c.arc(0, 0, r * 0.87, 0, TAU); c.fill();
    for (const s of [0, 1]) { c.save(); c.rotate(s * Math.PI); c.translate(0, -j); c.fillStyle = s ? this.ca : this.cm; c.beginPath(); c.arc(0, 0, r * 0.72, Math.PI, 0); c.closePath(); c.fill(); c.restore(); }
    c.restore();
  }
  disque(c, x, y, r, coul) { c.fillStyle = coul; c.beginPath(); c.arc(x, y, Math.max(0, r), 0, TAU); c.fill(); }
  cercle(c, x, y, r, coul, ep) { c.strokeStyle = coul; c.lineWidth = ep; c.beginPath(); c.arc(x, y, Math.max(0, r), 0, TAU); c.stroke(); }

  terrain(c, m) {
    const f = m.f, eclair = this.impact > 0 && reglages.flash, bas = H + this.vide + 60;
    c.fillStyle = eclair ? this.ca : SOL; c.fillRect(-60, 0, W + 120, H);
    // le cadre
    c.fillStyle = mix(SOL, this.cm, 0.3); c.fillRect(0, 0, 2, H); c.fillRect(W - 2, 0, 2, H);
    // % géant : il s'éclaire en montant ; en mode balle, mon score
    const chaud = clamp(this.pctVu / 130, 0, 1), P = this.partie;
    if (this.balle) this.score(c, P.manches[P.idx], W / 2, H * 0.47, 190, mix(eclair ? this.ca : SOL, eclair ? SOL : this.cm, 0.2));
    else this.pourcent(c, this.pctVu, W / 2, H * 0.47, this.pctVu >= 99.5 ? 136 : 168, this.pctBosse, eclair ? mix(this.ca, SOL, 0.25) : mix(SOL, this.cm, 0.14 + chaud * 0.28 + this.pctBosse * 0.3));

    // le bord : il clignote quand le recul peut m'emporter
    const danger = f.lance && f.ky > 260 && Math.sin(this.t * 40) > 0;
    c.fillStyle = '#000000'; c.fillRect(-60, H, W + 120, bas - H);
    if (this.balle) {
      // le fond : trois zones, et ce qu'elles donnent à l'adversaire ; celle sous la balle s'éclaire
      const g = W / 2 - CENTRE / 2, d = W / 2 + CENTRE / 2, b = m.balle, sous = b && b.vy > 0 && b.y > H * 0.4 ? (b.x < g ? 0 : b.x > d ? 2 : 1) : -1;
      [[-60, g, g / 2, POINTS.cote], [g, d, W / 2, POINTS.centre], [d, W + 60, W - g / 2, POINTS.cote]].forEach(([x0, x1, xm, n], i) => {
        c.fillStyle = mix(SOL, this.ca, i === sous ? 1 : i === 1 ? 0.62 : 0.36); c.fillRect(x0, H - 6, x1 - x0, bas - H + 6);
        ecris(c, n, xm, H - 34, 20, { aligne: 'c', couleur: mix(SOL, this.ca, i === sous ? 1 : 0.55), ep: 1.25 });
      });
      c.fillStyle = BLANC; c.fillRect(g - 2, H - 14, 4, 24); c.fillRect(d - 2, H - 14, 4, 24);
    } else { c.fillStyle = danger ? BLANC : this.cm; c.fillRect(-60, H - (danger ? 5 : 2), W + 120, danger ? 10 : 4); }
    if (!this.balle) this.pastilles(c, f.vies, P.cible, 20, H - 21, 6, 19, this.cm, mix(SOL, this.cm, 0.4));

    for (const w of this.murs) { const q = 1 - w.t / 0.2; c.fillStyle = w.c; if (w.h) c.fillRect(w.x - 24 * q, 0, 48 * q, 5); else c.fillRect(w.x < 9 ? 0 : W - 6, w.y - 34 * q, 6, 68 * q); }
    // un tir met un instant à passer d'un écran à l'autre : sa marque annonce où il entre
    for (const a of m.arrivees) {
      const p = a.p.k === 'balle' ? { x: a.p.b.x, r: RB } : a.p, q = 1 - clamp(a.d / TRANSIT, 0, 1), l = Math.max(9, p.r + (p.k === 'barre' ? p.l : 0));
      c.fillStyle = p.lourd || a.p.k === 'balle' ? BLANC : this.ca; c.beginPath(); c.moveTo(p.x - l, 0); c.lineTo(p.x + l, 0); c.lineTo(p.x, 7 + 13 * q); c.closePath(); c.fill();
    }
    this.visee(c, m);
    for (const p of m.projs) this.tir(c, p, p.lourd ? BLANC : p.mien ? this.cm : this.ca);
    this.perso(c, m, eclair);
    if (m.balle) this.maBalle(c, m.balle, m.actif);
    this.dessus(c);
  }

  maBalle(c, b, actif) {
    if (!actif) this.cercle(c, b.x, b.y, RB + 8 + Math.sin(this.t * 7) * 4, BLANC, 2);
    this.boule(c, b.x, b.y, RB * (1 + this.bosse * 0.16), b.a);
  }

  dessus(c) {
    for (const p of this.part) { const r = p.r * (1 - p.t / p.T); c.fillStyle = p.c; c.fillRect(p.x - r, p.y - r, r * 2, r * 2); }
    for (const a of this.anneaux) { const q = a.t / a.T; this.cercle(c, a.x, a.y, lerp(a.r0, a.r1, 1 - (1 - q) ** 3), a.c, Math.max(0.5, a.ep * (1 - q))); }
    for (const w of this.mots) { const e = Math.min(1, w.t / 0.09), h = w.h * (1.6 - 0.6 * e); if (w.t < 0.8 || Math.sin(w.t * 90) > 0) ecris(c, w.txt, w.x, w.y - w.t * 14 - h / 2, h, { aligne: 'c', couleur: w.c, ep: 1.35 }); }
  }

  // Où partira le tir, ou la balle : un trait court au repos, des points jusqu'au bord pendant la charge.
  visee(c, m) {
    const f = m.f; if (f.mort > 0 || f.vies <= 0 || !m.actif) return;
    const n = m.chargeN, ax = clamp(m.entree.ax, -1, 1), d = this.balle ? FRAPPE.R - 14 : 30;
    if (!n && Math.abs(ax) < 0.08) return;
    c.fillStyle = n > SEUIL_LOURD ? BLANC : this.cm;
    for (const a of this.balle ? [ax * FRAPPE.angle] : angles(m.P, ax, n, f.x, f.y)) {
      const s = Math.sin(a), q = -Math.cos(a);
      if (n > 0) for (let l = 70 + ((this.t * 60) % 22); f.y + q * l > 4; l += 22) this.disque(c, replie(f.x + s * l, 4), f.y + q * l, 2, c.fillStyle);
      else { c.strokeStyle = this.cm; c.lineWidth = 3; c.lineCap = 'butt'; c.beginPath(); c.moveTo(f.x + s * d, f.y + q * d); c.lineTo(f.x + s * (d + 10), f.y + q * (d + 10)); c.stroke(); }
    }
  }

  perso(c, m, eclair) {
    const f = m.f; if (f.mort > 0 || f.vies <= 0) return;
    const n = m.chargeN, lourd = n > SEUIL_LOURD, clignote = f.inv > 0 && f.esq <= 0 && Math.sin(this.t * 34) > 0.3;
    const coul = eclair ? SOL : clignote || this.mal > 0.12 ? BLANC : f.lent > 0 ? mix(this.cm, SOL, 0.4) : this.cm; // terni : ralenti par un tir
    let { x, y } = f; const v = Math.hypot(f.kx, f.ky);
    if (m.gel > 0 && this.mal > 0) x += Math.sin(this.t * 120) * 4;
    // copies nettes derrière lui quand il vole ou esquive
    if (f.lance || this.dash > 0) { const tx = f.lance ? f.kx * 0.02 : f.dx * 0.024, ty = f.lance ? f.ky * 0.02 : f.dy * 0.024; for (let i = 3; i > 0; i--) { c.save(); c.translate(x - tx * i, y - ty * i); figure(c, m.perso, ECH, mix(SOL, f.lance ? this.ca : this.cm, 0.5 - i * 0.13), null); c.restore(); } }
    // la charge : le tir grossit devant lui, puis devient blanc quand il casse un contre
    if (n > 0 && !this.balle) for (const e of ecarts(m.P)) { const p = calibre(m.P, n), R = 26 + (p.k === 'losange' ? p.r * 1.45 : p.r + (p.k === 'trait' ? p.l : 0)); this.tir(c, { ...p, x: x + Math.sin(e) * R, y: y - Math.cos(e) * R, vx: Math.sin(e), vy: -Math.cos(e), id: 0 }, eclair ? SOL : lourd ? BLANC : this.cm); }
    // à la balle : le cercle où ma frappe touche ; il s'éclaire quand elle est à portée, et se remplit avec la charge
    if (this.balle) {
      this.cercle(c, x, y, FRAPPE.R, m.aPortee ? BLANC : mix(SOL, this.cm, 0.4), m.aPortee ? 3 : 2);
      if (n > 0) { c.strokeStyle = lourd ? BLANC : this.cm; c.lineWidth = 6; c.lineCap = 'butt'; c.beginPath(); c.arc(x, y, FRAPPE.R, -Math.PI / 2 - n * Math.PI, -Math.PI / 2 + n * Math.PI); c.stroke(); }
    }
    // munitions : des points en arc derrière lui ; celle qui se recharge grossit
    const N = this.balle ? 0 : m.P.mun, sill = Math.PI / 2 + clamp(f.vx / 300, -1, 1) * 0.7;
    for (let i = 0; i < N; i++) { const a = sill + (i - (N - 1) / 2) * 0.21, q = clamp(f.mun - i, 0, 1), R = 32; this.disque(c, x + Math.cos(a) * R, y + Math.sin(a) * R, q >= 1 ? 2.7 : 1 + q, eclair ? SOL : q >= 1 ? this.cm : mix(SOL, this.cm, 0.45)); }
    c.save(); c.translate(x, y + this.recul * 7);
    if (v > 40) { const a = Math.atan2(f.ky, f.kx), e = Math.min(0.32, v / 3400); c.rotate(a); c.scale(1 + e, 1 - e); c.rotate(-a); }
    c.rotate(f.lance ? this.t * 9 * Math.sign(f.kx || 1) * Math.min(1, v / 700) : clamp(f.vx / 900, -0.25, 0.25));
    c.scale(1 + this.sq * 0.3, (1 - this.sq * 0.24) * (1 - this.recul * 0.16));
    figure(c, m.perso, ECH, coul, BLANC, NOYAU / ECH); c.restore();
    // contre : un arc à la taille réelle de la zone
    if (f.contreT > 0 && !(this.balle && f.contreOk)) {
      const q = f.contreT / CONTRE.duree, a = -Math.PI / 2 + f.contreDir * 0.45, o = 1.35 * (0.6 + 0.4 * q);
      if (!this.balle) this.cercle(c, x, y, CONTRE.R, eclair ? SOL : mix(SOL, this.cm, 0.4), 2);
      c.strokeStyle = eclair ? SOL : BLANC; c.lineWidth = 8; c.lineCap = 'butt'; c.beginPath(); c.arc(x, y, this.balle ? FRAPPE.R : CONTRE.R, a - o, a + o); c.stroke();
    }
  }

  // Une forme pleine par kaiju, à la taille exacte de ce qui touche.
  tir(c, p, coul) {
    const { r, l } = p; c.save(); c.translate(p.x, p.y); c.fillStyle = coul;
    const pts = (t) => { c.beginPath(); for (const [x, y] of t) c.lineTo(x * r, y * r); c.closePath(); c.fill(); };
    switch (p.k) {
      case 'trait': c.rotate(Math.atan2(p.vy, p.vx)); c.fillRect(-l - r, -r, (l + r) * 2, r * 2); break;
      case 'barre': c.rotate(Math.atan2(p.vy, p.vx)); c.fillRect(-r, -l - r, r * 2, (l + r) * 2); break;
      case 'carre': c.rotate(this.t * 5 + p.id); c.fillRect(-r * 0.88, -r * 0.88, r * 1.76, r * 1.76); break;
      case 'losange': c.rotate(Math.atan2(p.vy, p.vx)); pts([[1.45, 0], [0, 0.9], [-1.45, 0], [0, -0.9]]); break;
      case 'faux': c.rotate(this.t * 15 + p.id); pts([[0, -1.2], [1.2, 0.8], [0.6, 0.8], [0, -0.2], [-0.6, 0.8], [-1.2, 0.8]]); break;
      default: this.disque(c, 0, 0, r, coul);
    }
    c.restore();
  }

  // ---------- la fenêtre ----------
  fenetre(c, m) {
    const e = m.adv, h = this.fen + 60;
    c.save(); c.beginPath(); c.rect(-60, -h, W + 120, h); c.clip();
    c.fillStyle = this.ca; c.fillRect(-60, -h, W + 120, h);
    const P = this.partie, encre = mix(this.ca, SOL, 0.4);
    if (this.balle) {
      this.score(c, P.manches[1 - P.idx], W / 2, -this.fen * 0.42, Math.min(76, this.fen * 0.5), mix(this.ca, SOL, 0.2));
      // ses trois zones, tout au fond : c'est là que je marque
      const [a0, y] = this.loin(W, H), [a1] = this.loin(W / 2 + CENTRE / 2, H), [a2] = this.loin(W / 2 - CENTRE / 2, H), [a3] = this.loin(0, H);
      c.fillStyle = mix(this.ca, SOL, 0.55); c.fillRect(a0, y - 5, a3 - a0, 7); c.fillStyle = SOL; c.fillRect(a1, y - 5, a2 - a1, 7);
      for (const [x, n] of [[(a0 + a1) / 2, POINTS.cote], [(a1 + a2) / 2, POINTS.centre], [(a2 + a3) / 2, POINTS.cote]]) ecris(c, n, x, y + 7, 11, { aligne: 'c', couleur: n === POINTS.centre ? SOL : mix(this.ca, SOL, 0.55), ep: 1.25 });
    } else this.pourcent(c, this.advPct, W / 2, -this.fen * 0.46, Math.min(76, this.fen * 0.5), this.advBosse, mix(this.ca, SOL, 0.2 + clamp(this.advPct / 130, 0, 1) * 0.3 + this.advBosse * 0.3));
    // tirs que je viens d'envoyer : on les perd vite de vue
    for (const f of this.fantomes) { if (f.t < 0) continue; const [x, y, s] = this.loin(W - replie(f.x + f.vx * f.t, f.r), f.vy * f.t); this.disque(c, x, y, f.r * s * (1 - f.t / 0.5), BLANC); }
    if (!e.z && this.av) {
      let [x, y, s] = this.loin(this.av.x, this.av.y); const u = ECH * LOIN * s, r = RAYON * LOIN * s;
      if (this.advMal > 0) x += Math.sin(this.t * 90) * 4;
      // il charge : son tir grossit devant lui ; blanc = il casse un contre
      if (e.c > 0 && this.balle) this.cercle(c, x, y, r + 10, e.c > SEUIL_LOURD ? BLANC : SOL, 2 + e.c * 3); else if (e.c > 0) this.disque(c, x, y + r * 1.75, 4 + e.c * 8, e.c > SEUIL_LOURD ? BLANC : SOL);
      if (!(e.i && Math.sin(this.t * 30) > 0)) { c.save(); c.translate(x, y - this.advTir * 5); c.rotate(Math.PI); figure(c, this.pa, u, this.advMal > 0 ? BLANC : SOL); c.restore(); }
      if (e.g) { c.strokeStyle = BLANC; c.lineWidth = 5; c.beginPath(); c.arc(x, y, r + 12, 0.4, Math.PI - 0.4); c.stroke(); }
    }
    if (this.ab) { const [x, y, s] = this.loin(this.ab.x, this.ab.y); this.disque(c, x, y, RB * s + 3, SOL); this.boule(c, x, y, RB * s, this.t * 2); }
    if (!this.balle) this.pastilles(c, e.v, P.cible, W - 18, -16, 5, -15, SOL, encre);
    if (this.flashF.a > 0.01) { c.globalAlpha = this.flashF.a; c.fillStyle = this.flashF.c; c.fillRect(-60, -h, W + 120, h); c.globalAlpha = 1; }
    this.dessus(c); // ce qui est né dans la fenêtre
    c.restore();
  }
}
