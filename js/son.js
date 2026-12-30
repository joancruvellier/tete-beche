// Tous les sons et la musique sont synthétisés ici : aucun fichier audio.
import { ORDRE } from './persos.js';

let ctx, maitre, busFx, busMus, bruit;
export const vol = { fx: 0.9, mus: 0.55 };

export function reveille() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    ctx = new AC({ latencyHint: 'interactive' }); monte(ctx);
  }
  if (ctx.state !== 'running') ctx.resume().catch(() => {});
}
function monte(c) {
  const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5; comp.attack.value = 0.002; comp.release.value = 0.12;
  maitre = c.createGain(); maitre.gain.value = 0.8; maitre.connect(comp); comp.connect(c.destination);
  busFx = c.createGain(); busMus = c.createGain(); busFx.connect(maitre); busMus.connect(maitre);
  bruit = c.createBuffer(1, c.sampleRate, c.sampleRate); const d = bruit.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  volumes();
}
export function volumes(v) { if (v) Object.assign(vol, v); if (busFx) { busFx.gain.value = vol.fx; busMus.gain.value = vol.mus * 0.5; } }
export function suspend(oui) { if (ctx) oui ? ctx.suspend() : ctx.resume(); }

function env(g, t, a, d, v) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, v), t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
function osc(f0, f1, d, { type = 'sine', v = 0.3, a = 0.003, t = 0, bus, pan = 0 } = {}) {
  if (!ctx) return; const T = ctx.currentTime + t, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, T); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), T + d);
  env(g, T, a, d, v); o.connect(g); sortie(g, pan, bus); o.start(T); o.stop(T + a + d + 0.05);
}
function souffle(f0, f1, d, { v = 0.3, a = 0.002, q = 1, type = 'bandpass', t = 0, bus, pan = 0 } = {}) {
  if (!ctx) return; const T = ctx.currentTime + t, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = bruit; s.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, T); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), T + d);
  env(g, T, a, d, v); s.connect(f); f.connect(g); sortie(g, pan, bus); s.start(T, Math.random() * 0.8); s.stop(T + a + d + 0.05);
}
function sortie(g, pan, bus) { if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(bus || busFx); } else g.connect(bus || busFx); }

const TIMBRE = { caldeira: [130, 'triangle'], dard: [1250, 'sine'], phalene: [560, 'triangle'], couveuse: [820, 'triangle'], roc: [300, 'square'], faucheur: [420, 'sawtooth'], enclume: [180, 'square'], chimere: [690, 'sine'] };
const GAMME = [0, 3, 5, 7, 10, 12, 15, 17, 19, 22, 24];
const note = (n, base = 220) => base * 2 ** (n / 12);

export const S = {
  tir(p, c = 0) {
    const [f, type] = TIMBRE[p] || TIMBRE.dard, v = 0.26 + c * 0.22;
    osc(f * (1.7 - c * 0.5), f * 0.55, 0.09 + c * 0.16, { type, v });
    souffle(2600 - c * 1500, 500, 0.06 + c * 0.15, { v: 0.24 + c * 0.26 });
    if (c > 0.3) osc(120, 42, 0.26, { v: 0.4 * c });
  },
  touche(d, lourd) {
    const k = Math.min(1, d / 22);
    souffle(1900 - k * 900, 160, 0.1 + k * 0.22, { v: 0.42 + k * 0.3, q: 0.6 });
    osc(230 - k * 90, 38, 0.16 + k * 0.28, { v: 0.6 + k * 0.35 });
    osc(900, 210, 0.05, { type: 'square', v: 0.16 });
    if (lourd) { osc(70, 26, 0.5, { v: 0.75, type: 'triangle' }); souffle(500, 60, 0.45, { v: 0.35, type: 'lowpass' }); }
  },
  // renfort des coups sur les téléphones sans vibration
  choc(k) { osc(95, 34, 0.12 + k * 0.16, { v: 0.45 + k * 0.4 }); souffle(3200, 700, 0.03, { v: 0.25 + k * 0.2, q: 0.8 }); },
  confirme(d) { const k = Math.min(1, d / 22); osc(740 + k * 200, 1300 + k * 500, 0.07, { type: 'triangle', v: 0.2 + k * 0.12 }); osc(180, 70, 0.1 + k * 0.1, { v: 0.22 + k * 0.2 }); if (k > 0.5) osc(1480, 2200, 0.12, { type: 'triangle', v: 0.14, t: 0.05 }); },
  // la note monte à chaque renvoi : on entend l'échange s'emballer
  contre(rally) {
    const n = GAMME[Math.min(rally, GAMME.length - 1)];
    osc(note(n, 520), note(n, 520), 0.28, { type: 'triangle', v: 0.62 }); osc(note(n + 12, 520), note(n + 12, 520), 0.16, { v: 0.16 });
    souffle(5200, 1800, 0.07, { v: 0.55, q: 2 }); osc(200, 80, 0.09, { v: 0.35 });
  },
  contreLoin(rally) { const n = GAMME[Math.min(rally, 10)]; osc(note(n, 390), note(n, 390), 0.16, { type: 'triangle', v: 0.15 }); },
  garde() { souffle(900, 3200, 0.1, { v: 0.13, q: 1.5 }); },
  brise() { for (let i = 0; i < 6; i++) osc(1500 + Math.random() * 2600, 700, 0.12 + Math.random() * 0.15, { type: 'triangle', v: 0.14, t: i * 0.018 }); souffle(4200, 900, 0.28, { v: 0.4, q: 0.7 }); osc(160, 40, 0.35, { v: 0.6 }); },
  rebond(x, v = 1) { osc(480 * v, 300 * v, 0.045, { type: 'triangle', v: 0.15, pan: (x / 400 - 0.5) * 1.6 }); },
  esquive() { souffle(600, 3800, 0.13, { v: 0.2, q: 1.2 }); },
  interrompu() { osc(700, 120, 0.18, { type: 'sawtooth', v: 0.2 }); },
  vide() { osc(220, 180, 0.04, { type: 'square', v: 0.07 }); },
  entre() { souffle(1200, 2400, 0.05, { v: 0.05 }); },
  bip() { osc(1800, 1800, 0.045, { type: 'square', v: 0.13 }); osc(1800, 1800, 0.045, { type: 'square', v: 0.13, t: 0.08 }); },
  pression() { [0, 7, 12].forEach((n, i) => osc(note(n, 165), note(n, 165) * 1.01, 0.5, { type: 'sawtooth', v: 0.13, t: i * 0.05 })); osc(90, 34, 0.7, { v: 0.5 }); },
  balle(k) { osc(260 + k * 120, 90, 0.1 + k * 0.12, { type: 'triangle', v: 0.35 + k * 0.35 }); souffle(2400, 500, 0.05 + k * 0.05, { v: 0.2 + k * 0.25 }); },
  passe() { osc(420, 640, 0.09, { type: 'triangle', v: 0.14 }); },
  but(moi) { [0, 7, 12, moi ? 16 : 6].forEach((n, i) => osc(note(moi ? n : -n, 330), note(moi ? n : -n, 330), 0.24, { type: 'square', v: 0.14, t: i * 0.07 })); souffle(2600, 80, 0.7, { v: 0.5, type: 'lowpass' }); osc(90, 26, 0.7, { v: 0.8 }); },
  pret() { [0, 5, 12].forEach((n, i) => osc(note(n, 660), note(n, 660), 0.12, { type: 'triangle', v: 0.14, t: i * 0.06 })); },
  fatal() { osc(2400, 90, 0.55, { type: 'sawtooth', v: 0.2 }); souffle(6000, 200, 0.6, { v: 0.5, q: 0.5 }); osc(60, 24, 0.9, { v: 0.9, type: 'triangle' }); },
  ko(moi) { osc(moi ? 520 : 780, 40, 0.75, { type: 'square', v: 0.2 }); souffle(3000, 60, 0.9, { v: 0.6, type: 'lowpass' }); osc(80, 22, 0.9, { v: 0.95 }); if (!moi) [0, 7, 12, 19].forEach((n, i) => osc(note(n, 440), note(n, 440), 0.18, { type: 'triangle', v: 0.17, t: 0.12 + i * 0.07 })); },
  retour() { osc(300, 900, 0.22, { type: 'triangle', v: 0.16 }); },
  bord() { osc(140, 240, 0.12, { type: 'square', v: 0.12 }); },
  top(k) { osc(k ? 440 : 880, k ? 440 : 880, k ? 0.1 : 0.32, { type: 'square', v: 0.16 }); },
  clic() { osc(700, 460, 0.045, { type: 'triangle', v: 0.14 }); },
  victoire(oui) { (oui ? [0, 4, 7, 12, 16, 19] : [0, -2, -5, -9]).forEach((n, i) => osc(note(n, 330), note(n, 330), 0.35, { type: 'triangle', v: 0.2, t: i * 0.11 })); },
};

// bourdon de charge : monte tant qu'on tient
let ch;
export function charge(n) {
  if (!ctx) return;
  if (n > 0 && !ch) {
    const o = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter();
    o.type = 'sawtooth'; o2.type = 'square'; f.type = 'lowpass'; g.gain.value = 0; o.connect(f); o2.connect(f); f.connect(g); g.connect(busFx); o.start(); o2.start(); ch = { o, o2, g, f };
  }
  if (!ch) return;
  const t = ctx.currentTime;
  if (n > 0) {
    ch.o.frequency.setTargetAtTime(70 + n * 170, t, 0.03); ch.o2.frequency.setTargetAtTime((70 + n * 170) * 1.505, t, 0.03);
    ch.f.frequency.setTargetAtTime(260 + n * 1700, t, 0.04); ch.g.gain.setTargetAtTime(0.035 + n * 0.065, t, 0.03);
  } else { const c = ch; ch = null; c.g.gain.setTargetAtTime(0, t, 0.015); c.o.stop(t + 0.12); c.o2.stop(t + 0.12); }
}

// ---------- musique : boucle de 4 mesures, s'épaissit avec la tension ----------
const BASSE = [[0, 0, 12, 0, 0, 10, 0, 12], [-4, -4, 8, -4, -4, 6, -4, 8], [-7, -7, 5, -7, -7, 3, -7, 5], [-2, -2, 10, -2, -5, 7, -5, 10]];
const MOTIF = [12, null, 15, null, 19, null, 17, 15, null, 12, null, 10, 12, null, null, 7, 12, null, 15, null, 20, null, 19, 15, null, 12, null, 15, 17, null, null, null];
// Trois ambiances : menus au calme, combat, et fin de combat quand tout peut basculer.
const AMBIANCES = { menu: { bpm: 84 }, combat: { bpm: 118 }, final: { bpm: 138 } };
const ACCORDS = [[0, 7, 15], [-4, 3, 12], [-7, 5, 12], [-2, 5, 14]], REVE = [24, null, null, 19, null, null, 22, null, null, 15, null, null, 19, null, null, null];
const FINAL = [[0, 12, 0, 12, 0, 12, 3, 15], [-4, 8, -4, 8, -4, 8, 0, 12], [1, 13, 1, 13, 1, 13, -2, 10], [-5, 7, -5, 7, -1, 11, -1, 11]], COURSE = [12, 15, 19, 24, 19, 15, 20, 15, 12, 15, 19, 24, 26, 24, 19, 15];
export function ambiance(n) { if (mus.nom === n) return; mus.nom = n; mus.bpm = AMBIANCES[n].bpm; if (n !== 'final') mus.pas = 0; }
const mus = { nom: 'menu', on: false, pas: 0, t: 0, tension: 0, bpm: 84, minut: null };
export function musique(on) {
  if (on === mus.on) return; mus.on = on;
  clearInterval(mus.minut);
  if (on && ctx) { mus.pas = 0; mus.t = ctx.currentTime + 0.06; mus.minut = setInterval(planifie, 30); }
}
export function tension(x) { mus.tension = x; }
function planifie() {
  if (!ctx || ctx.state !== 'running') return;
  if (mus.t < ctx.currentTime - 0.3) mus.t = ctx.currentTime + 0.05;
  while (mus.t < ctx.currentTime + 0.12) { joue(mus.pas, mus.t - ctx.currentTime); mus.pas = (mus.pas + 1) % 128; mus.t += 60 / mus.bpm / 4; }
}
function joue(p, t) {
  const m = Math.floor(p / 32) % 4, q = p % 16, z = mus.tension, bus = busMus, R = 55, final = mus.nom === 'final';
  if (mus.nom === 'menu') {
    if (p % 32 === 0) for (const n of ACCORDS[m]) osc(note(n, 110), note(n, 110), 5, { type: 'triangle', v: 0.15, a: 0.6, t, bus });
    if (REVE[q] !== null && p >= 32) osc(note(REVE[q] + ACCORDS[m][0], 110), note(REVE[q] + ACCORDS[m][0], 110), 0.6, { v: 0.11, a: 0.01, t, bus });
    if (q === 0) osc(note(ACCORDS[m][0], R), note(ACCORDS[m][0], R), 0.7, { v: 0.34, a: 0.02, t, bus });
    return;
  }
  if (q % 4 === 0) osc(135, 42, 0.13, { v: 0.75, t, bus });
  if (q === 4 || q === 12) souffle(1800, 900, 0.1, { v: 0.32, t, bus, q: 0.8 });
  if (q % 2 === 0 || z > 0.55) souffle(8000, 7000, q % 4 === 2 ? 0.06 : 0.022, { v: 0.1, t, bus, type: 'highpass' });
  if (q % 2 === 0) { const n = (final ? FINAL : BASSE)[m][q / 2]; osc(note(n, R), note(n, R), 0.13, { type: 'sawtooth', v: 0.2, t, bus }); osc(note(n, R), note(n, R), 0.15, { v: 0.42, t, bus }); }
  if (final) { const h = COURSE[q] + (m === 2 ? 1 : 0); osc(note(h, 220), note(h, 220), 0.09, { type: 'square', v: 0.06, t, bus }); if (q % 8 === 6) souffle(2200, 1100, 0.07, { v: 0.22, t, bus, q: 0.8 }); return; }
  const n = MOTIF[p % 32];
  if (n !== null && (z > 0.25 || p >= 64)) osc(note(n, 220), note(n, 220), 0.12, { type: 'triangle', v: 0.13, t, bus });
  if (z > 0.7 && q % 2) { const h = [0, 7, 12, 15][(p >> 1) % 4] + BASSE[m][0]; osc(note(h, 440), note(h, 440), 0.05, { type: 'square', v: 0.045, t, bus }); }
}

// Contrôle hors écoute : rend chaque son et renvoie son niveau de crête.
export async function controle() {
  const garde = [ctx, maitre, busFx, busMus, bruit], r = {};
  const essais = { ...Object.fromEntries(ORDRE.map((p) => [`tir ${p}`, () => S.tir(p, 0.5)])), touche: () => S.touche(20, true), contre: () => S.contre(3), brise: () => S.brise(), fatal: () => S.fatal(), balle: () => S.balle(1), but: () => S.but(true), ko: () => S.ko(false), musique: () => { for (let i = 0; i < 12; i++) joue(i, i * 0.12); } };
  for (const [n, f] of Object.entries(essais)) {
    ctx = new OfflineAudioContext(1, 44100 * 1.6, 44100); monte(ctx); f();
    const b = (await ctx.startRendering()).getChannelData(0); let m = 0; for (const x of b) m = Math.max(m, Math.abs(x)); r[n] = +m.toFixed(2);
  }
  [ctx, maitre, busFx, busMus, bruit] = garde; return r;
}
