// Simulation d'UN terrain. Chaque téléphone ne simule que le sien : le joueur qui
// reçoit un tir est seul juge de l'esquive, donc jamais de « j'avais esquivé ! »
// à cause du réseau. Les deux terrains ne se parlent que par messages (env / recoit),
// que ce soit en mémoire (contre l'IA) ou par le réseau (PvP).
import { W, H, HAUT_MIN, TRANSIT, SEUIL_CHARGE, SEUIL_LOURD, CHARGE_MAX_TENUE, FREIN, VIES, VIT, DOSE, RAYON, NOYAU, CONTRE, VIT_TIR, LENT, DMG_MAX, RECUL, ETOURDI, recul, portee, MORT_SUBITE, POINTS, CENTRE, RB, FRAPPE, PENTE, ELAN, clamp, lerp } from './const.js';
import { PERSOS, attaque, cout } from './persos.js';

const VMAX = 1420;
const TAMPON = 0.16; // un geste fait un peu trop tôt reste valable ce temps-là
const REPRISE = 0.12; // s après un tir, en plus de la cadence, avant que les munitions reviennent
const SALVE = 0.085; // s entre deux tirs d'une même salve
let serie = 1;

// Un trait s'allonge dans son sens de marche, une barre en travers : la touche suit la forme dessinée.
const axe = (p) => { const v = Math.hypot(p.vx, p.vy) || 1; return p.k === 'barre' ? [-p.vy / v, p.vx / v] : [p.vx / v, p.vy / v]; };
export function distance(p, x, y) {
  let dx = x - p.x, dy = y - p.y;
  if (p.l) { const [a, b] = axe(p), t = clamp(dx * a + dy * b, -p.l, p.l); dx -= a * t; dy -= b * t; }
  return Math.hypot(dx, dy) - p.r;
}
const largeurX = (p) => p.r + (p.l ? Math.abs(axe(p)[0]) * p.l : 0);

export class Cote {
  constructor({ perso, env, type = 'duel', balle = false }) {
    this.perso = perso;
    this.P = PERSOS[perso];
    this.env = env || (() => {});
    this.latence = 0;
    this.t = 0;
    this.duree = 0;
    this.gel = 0;
    this.ralenti = 0;
    this.projs = [];
    this.salve = null;
    this.arrivees = [];
    this.evts = [];
    this.fx = [];
    this.actif = false;
    // mode balle : la balle n'existe que chez celui dont elle occupe le terrain
    this.type = type;
    this.balle = balle ? { x: W / 2, y: H * 0.3, vx: 0, vy: 0, a: 0 } : null;
    this.entree = { ax: 0, ay: 0 };
    this.stats = { tirs: 0, lances: 0, touches: 0, contres: 0, charges: 0, esquives: 0, degats: 0, echange: 0 };
    this.f = {
      x: W / 2, y: H * 0.62, vx: 0, vy: 0, kx: 0, ky: 0, r: RAYON,
      pct: 0, vies: VIES, stun: 0, rec: 0, inv: 0, mort: 0,
      mun: this.P.mun, cdT: 0, repos: 0, lent: 0, presse: false, presseT: 0, tenue: 0,
      contreT: 0, contreCd: 0, contreDir: 0, contreOk: false, frappeN: 0,
      esq: 0, esqCd: 0, dx: 0, dy: 0,
      tirN: 0, lance: false, fatal: false,
    };
    // Ce que je sais de l'autre, dans SES coordonnées (x en miroir par rapport aux miennes).
    this.adv = { x: W / 2, y: H * 0.62, c: 0, g: 0, p: 0, v: VIES, i: 0, z: 0, n: 0, s: 0, b: null };
    this.envoiT = 0;
  }

  effet(e, x, y, o) { this.fx.push({ e, x, y, ...o }); }
  evt(nom, arg) { this.evts.push({ nom, arg, t: 0 }); }

  get chargeN() {
    const f = this.f;
    if (!f.presse || f.presseT <= SEUIL_CHARGE) return 0;
    return clamp((f.presseT - SEUIL_CHARGE) / (this.type === 'balle' ? FRAPPE.charge : this.P.tCharge), 0.01, 1);
  }
  // La plus forte charge que mes munitions permettent.
  get chargeMax() {
    const n = this.chargeN, c = cout(this.P);
    return n > 0 ? Math.min(1, n + this.f.mun / (c - 1)) : this.f.mun < 1 ? 0 : Math.min(1, (this.f.mun - 1) / (c - 1));
  }
  get peutAgir() {
    const f = this.f;
    return this.actif && f.mort <= 0 && f.vies > 0 && f.stun <= 0 && f.rec <= 0;
  }

  // ---------- messages ----------
  recoit(m) {
    switch (m.t) {
      case 'e': this.adv = m.e; break;
      case 'p': this.arrivees.push({ p: m.p, d: Math.max(0, TRANSIT - this.latence) }); break;
      case 'touche':
        this.stats.touches++; this.stats.degats += m.dmg;
        this.effet('advTouche', m.x, m.y, m);
        break;
      case 'balle': this.arrivees.push({ p: { k: 'balle', b: m.b }, d: Math.max(0, TRANSIT - this.latence) }); break;
      case 'but': this.effet('advBut', m.x, H, m); break;
      case 'ko':
        this.duree = 0; this.effet('advKo', m.x, H, m);
        if (m.vies <= 0 && this.f.vies > 0) { this.f.inv = 9; this.f.kx = this.f.ky = 0; this.f.fatal = false; } // combat gagné : plus rien ne peut l'éjecter
        break;
      case 'fatal': this.effet('advFatal', m.x, m.y, m); break;
      case 'contre': this.effet('advContre', m.x, m.y, m); break;
      case 'brise': this.effet('advBrise', m.x, m.y, m); break;
    }
  }

  etat() {
    const f = this.f;
    return {
      x: Math.round(f.x), y: Math.round(f.y), c: +this.chargeN.toFixed(2), g: f.contreT > 0 ? 1 : 0, p: Math.round(f.pct), v: f.vies,
      i: f.inv > 0 ? 1 : 0, z: f.mort > 0 || f.vies <= 0 ? 1 : 0, n: f.tirN, s: f.stun > 0 ? 1 : 0, b: this.balle && [Math.round(this.balle.x), Math.round(this.balle.y)],
    };
  }

  // ---------- lancer ----------
  lance(p) {
    p.id = serie++; p.mien = true; p.age = 0; p.rally = 0; p.nb = 0; p.touche = 0;
    p.vx *= VIT_TIR; p.vy *= VIT_TIR;
    if (p.frein) p.frein *= VIT_TIR * VIT_TIR;
    p.de = this.perso; this.stats.lances++;
    this.projs.push(p);
  }
  traverse(p) {
    const q = { ...p, x: W - p.x, y: 0, vx: -p.vx, vy: Math.abs(p.vy), mien: !p.mien, age: 0, fini: false, touche: 0 };
    delete q._ia;
    this.env({ t: 'p', p: q });
    this.effet('sort', p.x, 0, { vx: p.vx, vy: p.vy, r: p.r });
  }

  // ---------- pas de simulation ----------
  pas(dt) {
    if (this.gel > 0) { this.gel -= dt; return; }
    if (this.ralenti > 0) { this.ralenti -= dt; dt *= 0.2; }
    this.t += dt;
    if (this.actif) {
      this.duree += dt;
      // mort subite : personne ne peut faire traîner le combat ; chaque éjection la repousse
      if (this.type === 'duel' && this.duree > MORT_SUBITE) { if (this.duree - dt <= MORT_SUBITE) this.effet('pression', W / 2, H / 2); if (this.f.mort <= 0) this.f.pct = Math.max(this.f.pct, Math.min(500, this.f.pct + dt * (5 + Math.max(0, this.duree - MORT_SUBITE - 15)))); }
    }

    this.pasPerso(dt);
    for (let i = this.arrivees.length - 1; i >= 0; i--) {
      const a = this.arrivees[i]; a.d -= dt;
      if (a.d <= 0) { this.arrivees.splice(i, 1); this.arrive(a.p); }
    }
    for (const p of this.projs) this.pasProj(p, dt);
    let n = 0;
    for (const p of this.projs) if (!p.fini) this.projs[n++] = p;
    this.projs.length = n;
    if (this.balle && this.actif) this.pasBalle(dt);

    this.envoiT -= dt;
    if (this.envoiT <= 0) { this.envoiT = 1 / 30; this.env({ t: 'e', e: this.etat() }); }
  }

  arrive(p) {
    if (p.k === 'balle') { this.balle = p.b; this.effet('balleEntre', p.b.x, 0, p.b); return; }
    p.y = -p.r * 0.5; this.effet('entre', p.x, 0, p);
    this.projs.push(p);
  }

  pasPerso(dt) {
    const f = this.f, P = this.P;
    if (f.mort > 0) {
      f.mort -= dt; this.evts.length = 0;
      if (f.mort <= 0 && f.vies > 0) this.reapparait();
      return;
    }
    if (f.vies <= 0) return;
    const dec = (k) => { if (f[k] > 0) f[k] = Math.max(0, f[k] - dt); };
    dec('inv'); dec('cdT'); dec('repos'); dec('lent'); dec('contreCd'); dec('esq'); dec('esqCd'); dec('rec');
    if (f.stun > 0) { f.stun -= dt; if (f.stun <= 0) f.stun = 0; }
    if (f.mun < P.mun && f.repos <= 0 && (this.chargeN === 0 || f.mun < 0.05)) f.mun = Math.min(P.mun, f.mun + dt / P.recharge);
    if (f.contreT > 0) {
      f.contreT -= dt;
      if (f.contreT <= 0) { f.contreT = 0; if (!f.contreOk && this.type === 'duel') f.rec = Math.max(f.rec, 0.05); }
    }

    // suite d'une salve : un coup reçu l'interrompt
    if (this.salve) {
      const s = this.salve; s.t -= dt;
      if (f.stun > 0) this.salve = null;
      else if (s.t <= 0) { s.t += SALVE; attaque(this, s.a, s.n); this.effet('tir', f.x, f.y, { c: s.n, suite: true }); if (--s.reste <= 0) this.salve = null; }
    }

    // charge
    if (f.presse && this.peutAgir) {
      const avant = this.chargeN;
      if (this.type === 'balle') f.presseT += dt; else this.pasCharge(dt);
      if (avant === 0 && this.chargeN > 0) this.effet('chargeDebut', f.x, f.y);
      if (avant < 1 && this.chargeN >= 1) this.effet('chargePleine', f.x, f.y);
      if (f.tenue > CHARGE_MAX_TENUE) this.relacheCharge();
    }
    this.traiteEvts(dt);

    // déplacement
    const { ax, ay } = this.entree;
    let k = VIT * Math.min(1, Math.hypot(ax, ay)) ** DOSE;
    if (this.chargeN > 0) k *= 0.52;
    if (f.contreT > 0 && this.type === 'duel') k *= 0.85;
    if (f.stun > 0) k *= 0.18; else if (f.lent > 0) k *= LENT.k;
    if (!this.actif) k = 0;
    const appr = 1 - Math.exp(-13 * dt);
    f.vx += (ax * k - f.vx) * appr;
    f.vy += (ay * k - f.vy) * appr;
    if (f.esq > 0) { f.x += f.dx * dt; f.y += f.dy * dt; } else { f.x += f.vx * dt; f.y += f.vy * dt; }

    // recul
    const amorti = Math.exp(-FREIN * dt);
    f.x += f.kx * dt; f.y += f.ky * dt;
    f.kx *= amorti; f.ky *= amorti;
    f.lance = Math.hypot(f.kx, f.ky) > 105;

    if (f.x < f.r) { f.x = f.r; if (f.kx < -120) { f.kx *= -0.72; this.effet('murPerso', f.x, f.y, { v: -f.kx }); } else f.kx = 0; }
    if (f.x > W - f.r) { f.x = W - f.r; if (f.kx > 120) { f.kx *= -0.72; this.effet('murPerso', f.x, f.y, { v: f.kx }); } else f.kx = 0; }
    if (f.y < HAUT_MIN) { f.y = HAUT_MIN; f.ky = Math.max(0, f.ky); }
    const bas = H - f.r - 3;
    if (f.y > bas) {
      if (f.lance && f.ky > 90 && this.type === 'duel') {
        if (f.y > H + f.r) this.ejecte();
      } else {
        // plus assez d'élan pour tomber : il se rattrape au bord
        if (f.y > bas + 5) { if (!f.rattrape) { f.rattrape = true; this.effet('rattrapeBord', f.x, H); } f.y += (bas - f.y) * (1 - Math.exp(-16 * dt)); } else f.y = bas;
        f.ky = Math.min(0, f.ky); f.vy = Math.min(0, f.vy);
      }
    } else {
      f.rattrape = false;
    }
  }

  // Charger dépense les munitions une à une : la première tout de suite, la moitié du chargeur pour une charge pleine.
  // À court, elle continue de grossir au rythme de la recharge.
  pasCharge(dt) {
    const f = this.f, P = this.P;
    if (f.presseT < SEUIL_CHARGE) { f.presseT = Math.min(SEUIL_CHARGE, f.presseT + dt); return; }
    if (f.presseT === SEUIL_CHARGE) { if (f.mun < 1) return; f.mun -= 1; }
    f.tenue += dt;
    const c = cout(P) - 1, reste = SEUIL_CHARGE + P.tCharge - f.presseT, d = Math.max(1e-4, Math.min(dt, reste, (f.mun / c) * P.tCharge));
    f.mun = Math.max(0, f.mun - (d / P.tCharge) * c); f.presseT += d;
  }

  traiteEvts(dt) {
    const f = this.f, reste = [];
    for (const ev of this.evts) {
      ev.t += dt;
      const garde = () => { if (ev.t < TAMPON) reste.push(ev); };
      if (this.type === 'balle' && ev.nom !== 'bas' && ev.nom !== 'annule') {
        // une seule action dans ce mode : lâcher frappe, même si le doigt a glissé
        if (ev.n == null) { if (!f.presse) continue; ev.n = this.chargeN; f.presse = false; }
        if (!this.actif || f.contreCd > 0) garde(); else this.frappeBalle(ev.n);
        continue;
      }
      switch (ev.nom) {
        case 'bas':
          // on tire, ou on frappe la balle à portée, dès l'appui ; tenir charge le coup suivant
          if (!ev.tir) { ev.tir = f.presse = true; f.presseT = f.tenue = 0; if (this.type === 'balle') { if (this.aPortee && this.actif && f.contreCd <= 0) { f.presse = false; this.frappeBalle(0); } break; } }
          if (!this.peutAgir || f.cdT > 0 || f.mun < 1) { if (ev.t === dt && this.peutAgir && f.mun < 1) this.effet('vide', f.x, f.y); garde(); break; }
          this.tire(); break;
        case 'annule': f.presse = false; break;
        case 'haut':
          if (f.presse && f.presseT > SEUIL_CHARGE) this.relacheCharge(); else f.presse = false;
          break;
        case 'contre':
          f.presse = false;
          if (!this.peutAgir || f.contreCd > 0) { garde(); break; }
          f.contreT = CONTRE.duree; f.contreDir = ev.arg || 0; f.contreOk = false;
          f.contreCd = f.contreT + 0.42;
          this.effet('contreDebut', f.x, f.y, { d: f.contreDir });
          break;
        case 'esquive': {
          f.presse = false;
          if (!this.peutAgir || f.esqCd > 0) { garde(); break; }
          let { ax, ay } = this.entree; let n = Math.hypot(ax, ay);
          if (n < 0.2) { ax = f.x > W / 2 ? -1 : 1; ay = 0; n = 1; }
          this.stats.esquives++; f.esq = 0.2; f.inv = Math.max(f.inv, 0.25); f.esqCd = 1.15; f.dx = (ax / n) * 620; f.dy = (ay / n) * 520;
          this.effet('esquive', f.x, f.y, { dx: f.dx, dy: f.dy });
          break;
        }
      }
    }
    this.evts = reste;
  }

  viseeX() { return clamp(this.entree.ax, -1, 1); }

  tire() {
    const f = this.f;
    f.mun -= 1; f.cdT = this.P.cadence; f.repos = f.cdT + REPRISE; f.tirN++; this.stats.tirs++;
    this.attaque(0);
  }
  relacheCharge() {
    const f = this.f, n = this.chargeN;
    f.presse = false;
    if (!this.peutAgir) return;
    f.cdT = this.P.cadence + 0.45; f.repos = f.cdT + REPRISE; f.rec = 0.2 + n * 0.25; f.tirN++; this.stats.tirs++;
    if (n > SEUIL_LOURD) this.stats.charges++;
    f.ky += 60 + n * 110; // recul de l'arme
    this.attaque(n);
  }
  attaque(n) {
    const f = this.f, a = this.viseeX();
    attaque(this, a, n); this.effet('tir', f.x, f.y, { c: n });
    if (this.P.salve) this.salve = { t: SALVE, reste: this.P.salve - 1, a, n };
  }

  // ---------- projectiles ----------
  pasProj(p, dt) {
    p.age += dt;
    const f = this.f;
    const vivant = f.mort <= 0 && f.vies > 0;
    if (!p.mien) {
      if (p.frein) {
        const av = p.vy; p.vy -= p.frein * dt; if (av > 0 && p.vy <= 0) { p.touche = 0; p.vx *= -0.6; } // demi-tour
      }
    } else if (p.k === 'faux' && p.vy > 0) {
      // la faux revient vers sa propriétaire
      p.vx += clamp((f.x - p.x) * 5 - p.vx, -900 * dt, 900 * dt);
      p.vy = Math.min(p.vy, 430);
      if (vivant && distance(p, f.x, f.y) < f.r + 12) {
        p.fini = true; f.mun = Math.min(this.P.mun, f.mun + 1); this.effet('rattrape', p.x, p.y); return;
      }
    }

    p.x += p.vx * dt; p.y += p.vy * dt;
    const e = largeurX(p);
    if ((p.x < e && p.vx < 0) || (p.x > W - e && p.vx > 0)) this.rebond(p, e);
    if (p.fini) return;

    if (!p.mien && vivant) this.contact(p);
    if (p.fini) return;
    if (p.y < -p.r && p.vy < 0) { p.fini = true; this.traverse(p); }
    else if (p.y > H + p.r + 6) {
      p.fini = true; this.effet('tombe', p.x, H, p);
    }
  }

  rebond(p, e) {
    if (p.reb <= 0) { p.fini = true; this.effet('meurt', p.x, p.y, p); return; }
    p.reb--; p.nb++; p.vx *= -1; p.x = clamp(p.x, e, W - e);
    this.effet('rebond', p.x < W / 2 ? 0 : W, p.y, { p });
  }

  contact(p) {
    const f = this.f, d = distance(p, f.x, f.y);
    if (f.contreT > 0 && d < CONTRE.R) {
      if (p.lourd) { if (p.touche <= this.t) this.brise(p); return; }
      return this.renvoie(p, f.contreDir);
    }
    if (d < NOYAU) {
      if (f.inv > 0 || p.touche > this.t) return;
      if (p.perce) p.touche = this.t + 0.45; else p.fini = true;
      this.frappe(p);
    }
  }

  renvoie(p, d) {
    const f = this.f;
    p.rally++;
    const v = Math.min(VMAX, Math.max(420, Math.hypot(p.vx, p.vy)) * CONTRE.mult);
    const a = clamp(d * 0.5 + clamp((p.x - f.x) / 60, -1, 1) * 0.3, -0.9, 0.9);
    p.vx = Math.sin(a) * v; p.vy = -Math.cos(a) * v;
    p.mien = true; p.dmg = Math.min(p.dmg * 1.25, DMG_MAX); p.n = Math.min(1, (p.n || 0) + 0.3); p.reb = Math.min(p.reb || 0, 6);
    p.frein = p.perce = 0;
    if (p.k === 'faux') p.k = 'rond';
    f.contreOk = true; f.contreCd = Math.min(f.contreCd, 0.12); f.rec = 0;
    this.gel = Math.min(0.15, 0.055 + p.rally * 0.018);
    this.stats.contres++; this.stats.echange = Math.max(this.stats.echange, p.rally);
    this.effet('contre', p.x, p.y, { rally: p.rally, a });
    this.env({ t: 'contre', x: f.x, y: f.y, rally: p.rally });
  }

  brise(p) {
    const f = this.f;
    f.contreT = 0; f.contreCd = 1.1;
    p.fini = !p.perce; p.touche = this.t + 0.5;
    this.effet('brise', f.x, f.y, p);
    this.env({ t: 'brise', x: f.x, y: f.y });
    this.frappe({ ...p, dmg: Math.min(p.dmg * 1.25, DMG_MAX) });
    f.stun += 0.38;
  }

  // Un coup porte : le % monte, puis décide de la distance du recul.
  frappe(p) {
    const f = this.f;
    const dmg = p.dmg, chargeait = this.chargeN > 0;
    if (chargeait) this.effet('interrompu', f.x, f.y);
    f.pct = Math.min(999, f.pct + dmg);
    f.presse = false; f.contreT = 0; f.esq = 0;

    // Une volée compte comme un seul coup. Comme dans Smash, être touché en pleine charge fait reculer 1,2 fois plus.
    const type = (p.n || 0) > SEUIL_LOURD ? RECUL.lourd : RECUL.simple;
    const force = recul(f.pct, dmg * (p.volee || 1), type) * (chargeait ? 1.2 : 1), dist = portee(force);
    const v0 = dist * FREIN;
    let nx = p.vx || 0, ny = Math.abs(p.vy || 0) + 1;
    const n = Math.hypot(nx, ny); nx = (nx / n) * 0.55; ny = 1;
    const m = Math.hypot(nx, ny);
    f.kx = f.kx * 0.3 + (nx / m) * v0; f.ky = f.ky * 0.3 + (ny / m) * v0;
    f.stun = Math.max(f.stun, force * ETOURDI + (chargeait ? 0.22 : 0));
    if (type === RECUL.simple) f.lent = f.stun + LENT.duree;

    const fatal = dist * (ny / m) > H + f.r - f.y + 28;
    f.fatal = fatal;
    this.gel = fatal ? 0.2 : Math.min(0.17, 0.028 + dmg * 0.007 + (p.lourd ? 0.03 : 0));
    const lourd = !!p.lourd;
    this.effet('touche', p.x ?? f.x, p.y ?? f.y, { dmg, lourd, fatal, vx: p.vx, vy: p.vy, rally: p.rally });
    this.env({ t: 'touche', dmg: +dmg.toFixed(1), lourd, fatal, x: Math.round(f.x), y: Math.round(f.y), pct: Math.round(f.pct), rally: p.rally });
    if (fatal) { this.ralenti = 0.62; this.env({ t: 'fatal', x: f.x, y: f.y }); }
  }

  ejecte() {
    const f = this.f;
    f.vies--; f.mort = 1.25; this.duree = 0; f.lance = false; f.presse = false; this.salve = null; f.stun = 0; f.fatal = false;
    this.effet('ko', f.x, H, { vies: f.vies, pct: f.pct });
    this.gel = 0.12; this.ralenti = f.vies > 0 ? 0.25 : 0.7;
    this.env({ t: 'ko', x: Math.round(f.x), vies: f.vies });
    this.env({ t: 'e', e: this.etat() });
    this.nettoie();
    this.surKo?.(f.vies);
  }
  nettoie() {
    for (const p of this.projs) if (!p.mien) p.fini = true;
    this.arrivees = this.arrivees.filter((a) => a.p.mien);
  }
  reapparait() {
    const f = this.f;
    Object.assign(f, { x: W / 2, y: H * 0.55, vx: 0, vy: 0, kx: 0, ky: 0, pct: 0, inv: 1.7, mort: 0, stun: 0, lent: 0, rec: 0, mun: this.P.mun, contreT: 0 });
    this.effet('reapparait', f.x, f.y);
  }

  // ---------- balle ----------
  // Elle glisse vers le fond de mon terrain et traverse mon kaiju. Seule une frappe la renvoie.
  frappeBalle(n) {
    const f = this.f;
    f.contreT = FRAPPE.duree; f.contreCd = FRAPPE.duree + FRAPPE.rate; f.contreOk = false; f.frappeN = n;
    f.contreDir = this.viseeX() * 2; this.stats.tirs++;
    this.effet('contreDebut', f.x, f.y, { d: f.contreDir });
  }
  // À portée : la balle touche le cercle dessiné autour du kaiju.
  get aPortee() { const b = this.balle; return !!b && Math.hypot(b.x - this.f.x, b.y - this.f.y) < FRAPPE.R + RB; }

  pasBalle(dt) {
    const b = this.balle, f = this.f;
    b.vy += PENTE * dt;
    b.x += b.vx * dt; b.y += b.vy * dt; b.a += (b.vx * 0.03 + 0.5) * dt;
    if ((b.x < RB && b.vx < 0) || (b.x > W - RB && b.vx > 0)) { b.vx *= -1; b.x = clamp(b.x, RB, W - RB); this.effet('balleMur', b.x < W / 2 ? 0 : W, b.y, { v: Math.abs(b.vx) }); }

    if (f.contreT > 0 && !f.contreOk && this.aPortee) {
      const n = f.frappeN, v = lerp(...FRAPPE.vite, n) * (1 + Math.min(ELAN[1], this.duree * ELAN[0])), a = this.viseeX() * FRAPPE.angle;
      b.vx = Math.sin(a) * v; b.vy = -Math.cos(a) * v; b._ia = null;
      f.contreOk = true; f.contreCd = Math.min(f.contreCd, 0.12); f.contreDir = this.viseeX() * 2;
      this.stats.contres++; if (n > SEUIL_LOURD) this.stats.charges++;
      this.gel = 0.03 + n * 0.05;
      this.effet('frappeBalle', b.x, b.y, { v, a, n }); this.env({ t: 'contre', x: f.x, y: f.y, rally: 1 });
    }

    if (b.y < -RB && b.vy < 0) {
      this.balle = null;
      this.env({ t: 'balle', b: { x: W - b.x, y: -RB, vx: -b.vx, vy: Math.max(170, -b.vy), a: -b.a } });
      this.effet('balleSort', b.x, 0, { v: -b.vy });
    } else if (b.y > H + RB * 0.7) {
      const pts = Math.abs(b.x - W / 2) < CENTRE / 2 ? POINTS.centre : POINTS.cote;
      this.balle = null; this.effet('but', b.x, H, { pts }); this.env({ t: 'but', x: Math.round(b.x), pts }); this.surBut?.(pts);
    }
  }
}
