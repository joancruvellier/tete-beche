// Commandes : inclinaison + un pouce ; repli clavier/souris, ou manette tactile.
import { clamp, SEUIL_CHARGE } from './const.js';

const lit = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const ecrit = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* navigation privée */ } };

export const reglages = Object.assign({ sx: 1, sy: 1, mort: 2.6, invX: false, invY: false, mode: 'incline', flash: true, vibre: true, fx: 0.9, mus: 0.55 }, lit('tb-reglages', {}));
if (lit('tb-reglages', null) === null && matchMedia('(prefers-reduced-motion: reduce)').matches) reglages.flash = false;
export const sauve = () => ecrit('tb-reglages', reglages);

const scal = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const croix = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const n = Math.hypot(...a) || 1; return a.map((x) => x / n); };
const DEG = Math.PI / 180;

// Direction « vers le ciel » dans le repère du téléphone. Contrairement aux angles d'Euler,
// ce vecteur varie sans saut quelle que soit la façon de tenir l'appareil.
export function versCiel(beta, gamma) {
  const b = beta * DEG, g = gamma * DEG;
  return [-Math.cos(b) * Math.sin(g), Math.sin(b), Math.cos(b) * Math.cos(g)];
}
// Repère local autour de la position neutre : e1 = axe droite, e2 = axe haut de l'écran.
export function repere(u0) {
  const u = unit(u0), x = Math.abs(u[0]) > 0.94 ? [0, 1, 0] : [1, 0, 0], k = scal(x, u);
  const e1 = unit([x[0] - k * u[0], x[1] - k * u[1], x[2] - k * u[2]]);
  // téléphone redressé : le même geste latéral déplace moins la gravité, on compense
  return { u, e1, e2: croix(u, e1), gx: 1 / clamp(Math.sqrt(1 - u[1] * u[1]), 0.68, 1) };
}
// Écart à la position neutre, en degrés : [droite, bas].
export function ecart(u, r) {
  const a = -scal(u, r.e1) * r.gx, b = scal(u, r.e2), c = scal(u, r.u), n = Math.hypot(a, b) || 1, ang = Math.atan2(n, c) / DEG;
  return [(a / n) * ang, (b / n) * ang];
}
// Zone morte, puis réponse progressive jusqu'à l'inclinaison maximale.
export function courbe(x, y, r = reglages) {
  const n = Math.hypot(x, y);
  if (n < r.mort) return [0, 0];
  const k = (n - r.mort) / n;
  const f = (v, plein) => Math.sign(v) * Math.min(1, (Math.abs(v) / plein) ** 1.15);
  let ax = f(x * k, 13 / r.sx), ay = f(y * k, 8.5 / r.sy); // haut-bas plus sensible
  if (r.invX) ax = -ax; if (r.invY) ay = -ay;
  const m = Math.hypot(ax, ay); return m > 1 ? [ax / m, ay / m] : [ax, ay];
}

export const incline = {
  u: null, brut: null, dispo: false, rep: null, t: 0,
  ecoute() {
    if (this.branche) return; this.branche = true;
    const recu = (v, dt) => {
      const a = -((screen.orientation?.angle ?? window.orientation ?? 0) * DEG), c = Math.cos(a), s = Math.sin(a);
      v = unit([v[0] * c - v[1] * s, v[0] * s + v[1] * c, v[2]]);
      this.brut = v; const k = 1 - Math.exp(-dt / 0.035);
      this.u = this.u ? unit(this.u.map((x, i) => x + (v[i] - x) * k)) : v; this.dispo = true;
    };
    let av = 0, ori = 0;
    addEventListener('deviceorientation', (e) => {
      if (e.beta === null || e.gamma === null) return;
      const n = performance.now(); recu(versCiel(e.beta, e.gamma), Math.min(0.1, (n - av) / 1000 || 0.016)); av = ori = n;
    });
    // secours : certains appareils ne donnent que l'accéléromètre
    const ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    addEventListener('devicemotion', (e) => {
      const n = performance.now(); if (n - ori < 1000) return;
      const g = e.accelerationIncludingGravity; if (!g || g.x === null) return;
      const s = ios ? -1 : 1; recu([g.x * s, g.y * s, g.z * s], Math.min(0.1, (n - av) / 1000 || 0.016)); av = n;
    });
  },
  // À appeler depuis un appui : iOS refuse la demande sinon.
  async autorise() {
    try {
      const l = [window.DeviceOrientationEvent, window.DeviceMotionEvent].filter((x) => typeof x?.requestPermission === 'function').map((x) => x.requestPermission());
      const r = await Promise.all(l);
      if (r.some((x) => x !== 'granted')) return 'refuse';
    } catch { return 'refuse'; }
    this.ecoute();
    for (let i = 0; i < 12 && !this.dispo; i++) await new Promise((ok) => setTimeout(ok, 80));
    return this.dispo ? 'ok' : 'absent';
  },
  charge() { const n = lit('tb-neutre', null); if (n) this.rep = repere(n); return !!n; },
  // Moyenne sur 1 s. Renvoie false si le téléphone bougeait trop.
  async calibre(progres) {
    const l = [], t0 = performance.now();
    while (performance.now() - t0 < 1000) { if (this.brut) l.push(this.brut); progres?.((performance.now() - t0) / 1000); await new Promise((ok) => setTimeout(ok, 16)); }
    if (!l.length) return false;
    const m = unit([0, 1, 2].map((i) => l.reduce((s, v) => s + v[i], 0)));
    const pire = Math.max(...l.map((v) => Math.acos(clamp(scal(v, m), -1, 1)) / DEG));
    if (pire > 9) return false;
    this.rep = repere(m); ecrit('tb-neutre', m); return true;
  },
  lis() { return this.u && this.rep ? ecart(this.u, this.rep) : [0, 0]; },
};

// ---------- gestes ----------
const GLISSE = 30, FENETRE = 150; // px, ms
const touches = new Set();
export class Commandes {
  constructor(zone, geste) {
    this.geste = geste; this.actif = false; this.stick = null; this.p = null; this.zone = zone;
    zone.addEventListener('pointerdown', (e) => this.bas(e));
    addEventListener('pointermove', (e) => this.bouge(e));
    addEventListener('pointerup', (e) => this.haut(e));
    addEventListener('pointercancel', (e) => this.haut(e, true));
    zone.addEventListener('contextmenu', (e) => e.preventDefault());
    for (const n of ['touchstart', 'touchmove']) zone.addEventListener(n, (e) => e.preventDefault(), { passive: false });
    addEventListener('keydown', (e) => this.clavier(e, true));
    addEventListener('keyup', (e) => this.clavier(e, false));
    addEventListener('blur', () => { touches.clear(); this.lache(); });
  }
  lache() { if (this.p || this.espace) this.geste('annule'); this.p = null; this.stick = null; this.espace = false; }
  bas(e) {
    if (!this.actif || e.button > 0) return;
    e.preventDefault();
    if (reglages.mode === 'stick' && !this.stick && e.clientX < innerWidth * 0.5 && e.clientY > innerHeight * 0.4 && e.pointerType !== 'mouse') { this.stick = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 }; return; }
    if (this.p) return;
    const n = performance.now();
    this.p = { id: e.pointerId, t: n, pts: [[n, e.clientX, e.clientY]], fini: false }; this.geste('bas');
  }
  bouge(e) {
    if (this.stick?.id === e.pointerId) { const s = this.stick; s.dx = clamp((e.clientX - s.x) / 46, -1, 1); s.dy = clamp((e.clientY - s.y) / 46, -1, 1); return; }
    const p = this.p; if (!p || p.id !== e.pointerId || p.fini) return;
    const n = performance.now(); p.pts.push([n, e.clientX, e.clientY]);
    while (p.pts.length > 2 && p.pts[0][0] < n - FENETRE) p.pts.shift();
    // un glissé se reconnaît à sa vitesse, donc dès qu'il part, sans attendre qu'on lève le doigt
    const dx = e.clientX - p.pts[0][1], dy = e.clientY - p.pts[0][2];
    if (Math.hypot(dx, dy) < GLISSE) return;
    p.fini = true;
    const tenu = p.pts[0][0] - p.t > SEUIL_CHARGE * 1000 - 30;
    if (Math.abs(dx) > Math.abs(dy)) this.geste('contre', Math.sign(dx));
    else if (dy < 0) this.geste(tenu ? 'ultime' : 'special');
    else this.geste(tenu ? 'annule' : 'esquive');
  }
  haut(e, annule) {
    if (this.stick?.id === e.pointerId) { this.stick = null; return; }
    const p = this.p; if (!p || p.id !== e.pointerId) return;
    this.p = null; if (!p.fini) this.geste(annule ? 'annule' : 'haut');
  }
  clavier(e, bas) {
    const c = e.code;
    if (!this.actif) { touches.delete(c); return; }
    if (/^(Arrow|Space|Shift)/.test(c)) e.preventDefault();
    if (bas && e.repeat) return;
    bas ? touches.add(c) : touches.delete(c);
    if (c === 'Space') { if (bas) { this.espace = true; this.geste('bas'); } else if (this.espace) { this.espace = false; this.geste('haut'); } return; }
    if (!bas) return;
    const cote = touches.has('ArrowLeft') || touches.has('KeyA') ? -1 : touches.has('ArrowRight') || touches.has('KeyD') ? 1 : 0;
    if (c === 'KeyF' || c === 'KeyJ') this.geste('contre', cote);
    if (c === 'KeyE' || c === 'KeyK') this.geste('special');
    if (c === 'ShiftLeft' || c === 'ShiftRight' || c === 'KeyL') this.geste('esquive');
    if (c === 'KeyR' || c === 'KeyI') this.geste('ultime');
    if (c === 'KeyC') this.geste('annule');
  }
  axes() {
    const g = (a, b) => touches.has(a) || touches.has(b);
    let x = (g('ArrowRight', 'KeyD') ? 1 : 0) - (g('ArrowLeft', 'KeyA') ? 1 : 0), y = (g('ArrowDown', 'KeyS') ? 1 : 0) - (g('ArrowUp', 'KeyW') ? 1 : 0);
    if (x || y) { const n = Math.hypot(x, y); return [x / n, y / n]; }
    if (this.stick) return [this.stick.dx, this.stick.dy];
    if (reglages.mode === 'incline' && incline.rep) return courbe(...incline.lis());
    return [0, 0];
  }
}
