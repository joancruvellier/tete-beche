// Simulation d'UN terrain. Chaque téléphone ne simule que le sien : le joueur qui
// reçoit un tir est seul juge de l'esquive, donc jamais de « j'avais esquivé ! »
// à cause du réseau. Les deux terrains ne se parlent que par messages (env / recoit),
// que ce soit en mémoire (contre l'IA) ou par le réseau (PvP).
import { W, H, HAUT_MIN, TRANSIT, SEUIL_CHARGE, CHARGE_MAX_TENUE, FREIN, VIES, VIT_TIR, DEGATS, RECUL, MORT_SUBITE, clamp, lerp, choix } from './const.js';
import { PERSOS, calculeMods } from './persos.js';

const VMAX = 1420;
const TAMPON = 0.16; // un geste fait un peu trop tôt reste valable ce temps-là
let serie = 1;

export class Cote {
  constructor({ perso, bonus = [], env }) {
    this.perso = perso;
    this.P = PERSOS[perso];
    this.env = env || (() => {});
    this.mods = calculeMods(bonus);
    this.latence = 0;
    this.t = 0;
    this.duree = 0;
    this.gel = 0;
    this.ralenti = 0;
    this.projs = [];
    this.arrivees = [];
    this.file = [];
    this.evts = [];
    this.fx = [];
    this.brume = 0;
    this.actif = false;
    this.entree = { ax: 0, ay: 0 };
    this.stats = { tirs: 0, touches: 0, contres: 0, degats: 0, echange: 0 };
    this.f = {
      x: W / 2, y: H * 0.62, vx: 0, vy: 0, kx: 0, ky: 0, r: this.P.r,
      pct: 0, vies: VIES, stun: 0, rec: 0, inv: 0, mort: 0,
      mun: this.P.mun, cdT: 0, presse: false, presseT: 0,
      contreT: 0, contreCd: 0, contreDir: 0, contreOk: false,
      esq: 0, esqCd: 0, dx: 0, dy: 0,
      spCd: 3, jauge: Math.min(100, this.mods.jauge), prisme: 0, palais: 0, leurres: 0,
      absent: null, filet: this.mods.filet, tirN: 0, lance: false, fatal: false,
    };
    // Ce que je sais de l'autre, dans SES coordonnées (x en miroir par rapport aux miennes).
    this.adv = { x: W / 2, y: H * 0.62, a: 0, c: 0, g: 0, p: 0, v: VIES, i: 0, z: 0, l: null, n: 0, mn: 0, ab: 0 };
    this.envoiT = 0;
  }

  effet(e, x, y, o) { this.fx.push({ e, x, y, ...o }); }
  evt(nom, arg) { this.evts.push({ nom, arg, t: 0 }); }
  plusTard(s, fn) { this.file.push({ s, fn }); }

  get chargeN() {
    const f = this.f;
    if (!f.presse || f.presseT <= SEUIL_CHARGE) return 0;
    return clamp((f.presseT - SEUIL_CHARGE) / (this.P.tCharge * this.mods.charge), 0.01, 1);
  }
  get peutAgir() {
    const f = this.f;
    return this.actif && f.mort <= 0 && f.vies > 0 && f.stun <= 0 && f.rec <= 0 && !f.absent;
  }
  get minesPosees() { return this.adv.mn || 0; }

  // ---------- messages ----------
  recoit(m) {
    switch (m.t) {
      case 'e': this.adv = m.e; break;
      case 'p': this.arrivees.push({ p: m.p, d: Math.max(0, TRANSIT - this.latence) }); break;
      case 'pose': this.arrivees.push({ p: m.p, d: Math.max(0, TRANSIT + (m.d || 0) - this.latence) }); break;
      case 'touche':
        this.gagneJauge(m.dmg * 0.95);
        this.stats.touches++; this.stats.degats += m.dmg;
        this.effet('advTouche', m.x, m.y, m);
        break;
      case 'ko': this.effet('advKo', m.x, H, m); break;
      case 'fatal': this.effet('advFatal', m.x, m.y, m); break;
      case 'contre': this.effet('advContre', m.x, m.y, m); break;
      case 'brise': this.effet('advBrise', m.x, m.y, m); break;
      case 'ult': this.effet('advUlt', W / 2, 0, m); break;
      case 'brume': this.brume = m.d; this.effet('brume', W / 2, H / 2, m); break;
      case 'detonne':
        for (const p of this.projs) if (p.k === 'mine' && !p.mien) { p.arme = 0; p.meche = 0.16 + Math.random() * 0.12; p.R *= 1.3; }
        break;
      case 'retour': this.finInvasion(m); break;
      case 'blesse': this.blesseInvasion(m); break;
    }
  }

  etat() {
    const f = this.f;
    const e = {
      x: Math.round(f.x), y: Math.round(f.y), a: +this.entree.ax.toFixed(2), c: +this.chargeN.toFixed(2),
      g: f.contreT > 0 ? 1 : 0, p: Math.round(f.pct), v: f.vies, i: f.inv > 0 ? 1 : 0, z: f.mort > 0 || f.vies <= 0 ? 1 : 0,
      n: f.tirN, ab: f.absent ? 1 : 0, s: f.stun > 0 ? 1 : 0, l: null, mn: 0,
    };
    for (const p of this.projs) if (p.k === 'mine' && !p.mien) e.mn++;
    if (f.leurres > 0) {
      const t = this.t, l = [];
      for (let i = 1; i <= 2; i++) {
        const x = 40 + (W - 80) * (0.5 + 0.5 * Math.sin(t * (0.9 + i * 0.35) + i * 2.1));
        const cyc = (t * 0.55 + i * 0.4) % 1;
        l.push([Math.round(x), Math.round(H * 0.6 + Math.sin(t * 1.3 + i * 2) * 90), cyc > 0.4 ? +((cyc - 0.4) / 0.6).toFixed(2) : 0]);
      }
      e.l = l;
    }
    return e;
  }

  // ---------- lancer / poser ----------
  lance(p) {
    p.id = serie++; p.mien = true; p.age = 0; p.rally = 0;
    p.reb = (p.reb ?? 3) + this.mods.rebonds;
    if (this.mods.acc > 1) p.acc = (p.acc || 1) * this.mods.acc;
    if (p.lourd) p.kb = (p.kb || 1) * this.mods.kbLourd;
    p.vx *= VIT_TIR; p.vy *= VIT_TIR; p.r += 2;
    if (p.frein) p.frein *= VIT_TIR * VIT_TIR;
    p.de = this.perso;
    this.projs.push(p);
  }
  pose(e, d = 0) {
    e.id = serie++; e.mien = false; e.age = 0; e.rally = 0; e.de = this.perso;
    if (e.lourd) e.kb = (e.kb || 1) * this.mods.kbLourd;
    if (e.suit) e.x = W - this.f.x;
    this.env({ t: 'pose', p: e, d });
  }
  traverse(p) {
    const q = { ...p, x: W - p.x, y: 0, vx: -p.vx, vy: Math.abs(p.vy), mien: !p.mien, age: 0, fini: false, touche: 0 };
    delete q._tr; delete q._ia;
    this.env({ t: 'p', p: q });
    this.effet('sort', p.x, 0, { vx: p.vx, vy: p.vy, r: p.r, de: p.de, k: p.k, lourd: p.lourd });
  }

  // ---------- pas de simulation ----------
  pas(dt) {
    if (this.gel > 0) { this.gel -= dt; return; }
    if (this.ralenti > 0) { this.ralenti -= dt; dt *= 0.2; }
    this.t += dt;
    if (this.brume > 0) this.brume -= dt;
    if (this.actif) {
      this.duree += dt;
      // mort subite : personne ne peut faire traîner une manche
      if (this.duree > MORT_SUBITE) { if (this.duree - dt <= MORT_SUBITE) this.effet('pression', W / 2, H / 2); if (this.f.mort <= 0) this.f.pct = Math.min(300, this.f.pct + dt * 6); }
    }

    for (let i = this.file.length - 1; i >= 0; i--) {
      const q = this.file[i]; q.s -= dt;
      if (q.s <= 0) { this.file.splice(i, 1); if (this.f.mort <= 0 && this.actif) { this.f.tirN++; q.fn(); this.effet('tir', this.f.x, this.f.y, { c: 0.4, ult: 1 }); } }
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

    this.envoiT -= dt;
    if (this.envoiT <= 0) { this.envoiT = 1 / 30; this.env({ t: 'e', e: this.etat() }); }
  }

  arrive(p) {
    if (p.k === 'belier') {
      if (p.spectre) p.x = clamp(this.f.x + (Math.random() - 0.5) * 90, 30, W - 30);
      this.effet('belier', p.x, 0, p);
    } else if (p.k === 'mine') this.effet('minePosee', p.x, p.y, p);
    else if (p.k !== 'obus') { p.y = -p.r * 0.5; this.effet('entre', p.x, 0, p); }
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
    dec('inv'); dec('cdT'); dec('contreCd'); dec('esq'); dec('esqCd'); dec('prisme'); dec('palais'); dec('leurres'); dec('rec');
    if (this.actif) { dec('spCd'); this.gagneJauge(dt * 1.1, true); }
    if (f.stun > 0) { f.stun -= dt; if (f.stun <= 0) f.stun = 0; }
    if (f.mun < P.mun) f.mun = Math.min(P.mun, f.mun + dt / P.recharge);
    if (f.contreT > 0) {
      f.contreT -= dt;
      if (f.contreT <= 0) { f.contreT = 0; if (!f.contreOk) f.rec = Math.max(f.rec, 0.17); }
    }
    if (f.absent) {
      f.absent.t += dt;
      if (f.absent.t > 4) this.finInvasion({ dmg: 0 });
      this.evts.length = 0; f.presse = false;
      return;
    }

    // charge
    if (f.presse && this.peutAgir) {
      const avant = this.chargeN;
      f.presseT += dt;
      if (avant === 0 && this.chargeN > 0) this.effet('chargeDebut', f.x, f.y);
      if (avant < 1 && this.chargeN >= 1) this.effet('chargePleine', f.x, f.y);
      if (f.presseT > SEUIL_CHARGE + CHARGE_MAX_TENUE) this.relacheCharge();
    }
    this.traiteEvts(dt);

    // déplacement
    const { ax, ay } = this.entree;
    let k = P.vit * this.mods.vit;
    if (this.chargeN > 0) k *= 0.52;
    if (f.contreT > 0) k *= 0.45;
    if (f.prisme > 0) k *= 0.6;
    if (f.stun > 0) k *= 0.18;
    if (!this.actif) k = 0;
    const appr = 1 - Math.exp(-10 * dt);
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
      if (f.lance && f.ky > 90) {
        if (f.filet > 0 && f.y > H - 4) { f.filet--; f.y = bas - 2; f.ky = -f.ky * 0.55; f.kx *= 0.5; f.inv = 0.5; this.effet('filet', f.x, H); }
        else if (f.y > H + f.r) this.ejecte();
      } else {
        // plus assez d'élan pour tomber : il se rattrape au bord
        if (f.y > bas + 5) { if (!f.rattrape) { f.rattrape = true; this.effet('rattrapeBord', f.x, H); } f.y += (bas - f.y) * (1 - Math.exp(-16 * dt)); } else f.y = bas;
        f.ky = Math.min(0, f.ky); f.vy = Math.min(0, f.vy);
      }
    } else {
      f.rattrape = false;
    }
  }

  traiteEvts(dt) {
    const f = this.f, P = this.P, reste = [];
    for (const ev of this.evts) {
      ev.t += dt;
      const garde = () => { if (ev.t < TAMPON) reste.push(ev); };
      switch (ev.nom) {
        case 'bas': f.presse = true; f.presseT = 0; break;
        case 'annule': if (f.presse && this.chargeN > 0) this.effet('feinte', f.x, f.y); f.presse = false; break;
        case 'haut':
          if (!ev.tir) {
            if (!f.presse) break;
            if (f.presseT > SEUIL_CHARGE) { this.relacheCharge(); break; }
            f.presse = false; ev.tir = true;
          }
          if (!this.peutAgir || f.cdT > 0 || f.mun < 1) {
            if (ev.t === dt && this.peutAgir && f.mun < 1) this.effet('vide', f.x, f.y);
            garde(); break;
          }
          this.tire(); break;
        case 'contre':
          if (f.presse) { if (this.chargeN > 0) this.effet('feinte', f.x, f.y); f.presse = false; }
          if (!this.peutAgir || f.contreCd > 0) { garde(); break; }
          f.contreT = P.contre.duree * this.mods.contre; f.contreDir = ev.arg || 0; f.contreOk = false;
          f.contreCd = f.contreT + 0.42;
          this.effet('contreDebut', f.x, f.y, { d: f.contreDir });
          break;
        case 'esquive': {
          f.presse = false;
          if (!this.peutAgir || f.esqCd > 0) { garde(); break; }
          let { ax, ay } = this.entree; let n = Math.hypot(ax, ay);
          if (n < 0.2) { ax = f.x > W / 2 ? -1 : 1; ay = 0; n = 1; }
          f.esq = 0.2; f.inv = Math.max(f.inv, 0.25); f.esqCd = 1.15; f.dx = (ax / n) * 620; f.dy = (ay / n) * 520;
          this.effet('esquive', f.x, f.y, { dx: f.dx, dy: f.dy });
          break;
        }
        case 'special':
          f.presse = false;
          if (!this.peutAgir || f.spCd > 0) { if (ev.t === dt && this.actif) this.effet('pasPret', f.x, f.y); garde(); break; }
          f.spCd = P.spCd * this.mods.cd; f.rec = 0.16; f.tirN++;
          this.effet('special', f.x, f.y);
          P.special(this);
          break;
        case 'ultime':
          if (f.jauge < 100) { ev.nom = 'haut'; if (f.presse && f.presseT > SEUIL_CHARGE) this.relacheCharge(); else f.presse = false; break; }
          f.presse = false;
          if (!this.peutAgir) { garde(); break; }
          f.jauge = 0; f.rec = 0.3; f.inv = Math.max(f.inv, 0.5); f.tirN++;
          this.effet('ultime', f.x, f.y);
          this.env({ t: 'ult', n: P.textes.ultime[0] });
          this.gel = 0.32;
          P.ultime(this);
          break;
      }
    }
    this.evts = reste;
  }

  viseeX() { return clamp(this.entree.ax, -1, 1); }

  tire() {
    const f = this.f;
    f.mun -= 1; f.cdT = this.P.cadence; f.tirN++; this.stats.tirs++;
    this.P.tir(this, this.viseeX());
    this.effet('tir', f.x, f.y, { c: 0 });
  }
  relacheCharge() {
    const f = this.f, n = this.chargeN;
    f.presse = false;
    if (!this.peutAgir) return;
    f.cdT = this.P.cadence + 0.1; f.rec = 0.12 + n * 0.1; f.tirN++; this.stats.tirs++;
    f.ky += 60 + n * 110; // recul de l'arme
    this.P.charge(this, this.viseeX(), n);
    this.effet('tir', f.x, f.y, { c: n });
  }

  // ---------- invasion (Bélier) ----------
  envahit() {
    const f = this.f;
    f.absent = { t: 0, dmg: 0 };
    this.pose({ k: 'belier', x: 0, y: -30, vy: 690, r: 23, dmg: 11, kb: 1.02, suit: true, spectre: false });
    this.effet('depart', f.x, f.y);
  }
  finInvasion(m) {
    const f = this.f;
    if (!f.absent) return;
    f.absent = null; f.y = HAUT_MIN + 40; f.inv = 0.3; f.x = clamp(m.x != null ? W - m.x : f.x, f.r, W - f.r);
    this.effet('rentre', f.x, f.y, m);
    if (m.dmg) { f.inv = 0; this.frappe({ dmg: m.dmg, kb: 1, vx: 0, vy: 600, lourd: true, de: m.de }); }
  }
  blesseInvasion(m) {
    if (!this.f.absent) return;
    this.f.pct += m.dmg; this.gagneJauge(m.dmg * 0.4);
    this.effet('blesseAbsent', this.f.x, 40, m);
  }

  // ---------- projectiles ----------
  pasProj(p, dt) {
    p.age += dt;
    const f = this.f;
    if (p.k === 'obus') return this.pasObus(p, dt);
    if (p.k === 'mine') return this.pasMine(p, dt);
    if (p.k === 'belier') return this.pasBelier(p, dt);

    const vivant = f.mort <= 0 && f.vies > 0 && !f.absent;
    if (!p.mien) {
      if (p.vie && p.age > p.vie) { p.fini = true; this.effet('meurt', p.x, p.y, p); return; }
      if (p.halte && p.age > p.halte) {
        if (p.vx0 === undefined) { p.vx0 = 1; p.vx *= 0.12; p.vy *= 0.12; }
        p.attente -= dt; p.vx *= Math.exp(-3 * dt); p.vy *= Math.exp(-3 * dt);
        if (p.attente <= 0) {
          p.halte = 0; const a = Math.atan2(f.y - p.y, f.x - p.x); p.vx = Math.cos(a) * 520; p.vy = Math.sin(a) * 520;
          this.effet('plonge', p.x, p.y, p);
        }
      } else if (p.tete && vivant) {
        const v = Math.hypot(p.vx, p.vy), a = Math.atan2(p.vy, p.vx);
        let d = Math.atan2(f.y - p.y, f.x - p.x) - a;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        const b = a + clamp(d, -p.tete * dt, p.tete * dt);
        p.vx = Math.cos(b) * v; p.vy = Math.sin(b) * v;
      }
      if (p.frein) {
        if (p.surplace > 0 && p.vy < 30) { p.surplace -= dt; p.vy = 0; p.vx *= Math.exp(-4 * dt); } else { const av = p.vy; p.vy -= p.frein * dt; if (av > 0 && p.vy <= 0) p.touche = 0; }
      }
      if (p.cage > 0) {
        p.cage -= dt;
        if (p.cage <= 0) { p.fini = true; this.effet('meurt', p.x, p.y, p); return; }
        if (p.y < p.r && p.vy < 0) { p.vy *= -1; this.effet('rebond', p.x, 0, { p, n: 'h' }); }
        if (p.y > H - p.r && p.vy > 0) { p.vy *= -1; this.effet('rebond', p.x, H, { p, n: 'h' }); }
      }
    } else if (p.k === 'faux' && p.vy > 0) {
      // la faux revient vers sa propriétaire
      p.vx += clamp((f.x - p.x) * 5 - p.vx, -900 * dt, 900 * dt);
      p.vy = Math.min(p.vy, 430);
      if (p.tours > 0 && p.y > 46) { p.tours--; p.vy = -720; p.vx = (p.x - W / 2) * -0.6; p.touche = 0; this.effet('entre', p.x, p.y, p); }
      else if (vivant && Math.hypot(p.x - f.x, p.y - f.y) < f.r + p.r + 12) {
        p.fini = true; f.mun = Math.min(this.P.mun, f.mun + 1); this.effet('rattrape', p.x, p.y); return;
      }
    }

    p.x += p.vx * dt; p.y += p.vy * dt;
    if ((p.x < p.r && p.vx < 0) || (p.x > W - p.r && p.vx > 0)) this.rebond(p);
    if (p.fini) return;

    if (p.mien) {
      // mes tirs nettoient les mines et blessent l'envahisseur
      for (const m of this.projs) {
        if (m.mien || m.fini) continue;
        if (m.k === 'mine' && Math.hypot(m.x - p.x, m.y - p.y) < p.r + 20) { m.fini = true; this.effet('mineNettoyee', m.x, m.y, m); }
        else if (m.k === 'belier' && !p.leurre && !(p.touche > this.t) && Math.hypot(m.x - p.x, m.y - p.y) < p.r + m.r + 4) {
          p.fini = !p.perce; p.touche = this.t + 0.3;
          this.effet('impact', p.x, p.y, { dmg: p.dmg, de: p.de });
          if (m.spectre) { m.pv = (m.pv ?? 7) - p.dmg; if (m.pv <= 0) { m.fini = true; this.effet('meurt', m.x, m.y, m); } }
          else { this.env({ t: 'blesse', dmg: p.dmg * 1.5 }); if (p.lourd) this.repousseBelier(m, p.dmg); }
        }
      }
    } else if (vivant) this.contact(p);

    if (p.fini) return;
    if (p.y < -p.r && p.vy < 0) { p.fini = true; this.traverse(p); }
    else if (p.y > H + p.r + 6) {
      p.fini = true; this.effet('tombe', p.x, H, p);
      if (f.absent && !p.mien && !p.leurre) { f.pct += p.dmg * 0.7; this.effet('blesseAbsent', p.x, H, { dmg: p.dmg * 0.7 }); this.env({ t: 'touche', dmg: p.dmg * 0.7, x: p.x, y: H, pct: f.pct, absent: 1 }); }
    }
  }

  rebond(p) {
    if (p.reb <= 0) { p.fini = true; this.effet('meurt', p.x, p.y, p); return; }
    p.reb--; p.vx *= -1; p.x = clamp(p.x, p.r, W - p.r); p.nb = (p.nb || 0) + 1;
    if (p.acc && Math.hypot(p.vx, p.vy) < VMAX) { p.vx *= p.acc; p.vy *= p.acc; }
    if (p.gain && p.nb <= 5) p.dmg *= p.gain;
    if (p.vise && !p.mien) {
      const v = Math.hypot(p.vx, p.vy), a = Math.atan2(this.f.y - p.y, this.f.x - p.x);
      if (p.y < this.f.y - 20) { p.vx = Math.cos(a) * v; p.vy = Math.sin(a) * v; }
    }
    if (p.eclate) {
      p.eclate = false;
      for (const s of [-1, 1]) {
        const v = Math.hypot(p.vx, p.vy) * 0.95, a = Math.atan2(p.vy, p.vx) + s * 0.34;
        this.projs.push({ ...p, _tr: undefined, _ia: undefined, id: serie++, r: 7, dmg: p.dmg * 0.33, lourd: false, vx: Math.cos(a) * v, vy: Math.sin(a) * v });
      }
    }
    this.effet('rebond', p.x < W / 2 ? 0 : W, p.y, { p });
  }

  contact(p) {
    const f = this.f, d = Math.hypot(p.x - f.x, p.y - f.y);
    if (f.palais > 0 && p.y > 26 && p.vy > 0) return this.renvoie(p, 1.4, 0);
    if (f.prisme > 0 && d < 66 + p.r) return this.renvoie(p, 1.35, 0);
    if (f.contreT > 0 && d < this.P.contre.R + p.r) {
      if (p.leurre) { p.fini = true; this.effet('leurre', p.x, p.y, p); return; }
      if (p.lourd) return this.brise(p);
      return this.renvoie(p, this.P.contre.mult, f.contreDir);
    }
    if (d < f.r * 0.86 + p.r) {
      if (p.leurre) { p.fini = true; this.effet('leurre', p.x, p.y, p); return; }
      if (f.inv > 0 || p.touche > this.t) return;
      if (p.perce) p.touche = this.t + 0.45; else p.fini = true;
      this.frappe(p);
    }
  }

  renvoie(p, mult, d) {
    const f = this.f;
    if (p.leurre) { p.fini = true; this.effet('leurre', p.x, p.y, p); return; }
    p.rally++;
    const v = Math.min(VMAX, Math.max(420, Math.hypot(p.vx, p.vy)) * mult);
    const a = clamp(d * 0.5 + clamp((p.x - f.x) / 60, -1, 1) * 0.3, -0.9, 0.9);
    p.vx = Math.sin(a) * v; p.vy = -Math.cos(a) * v;
    p.mien = true; p.dmg = Math.min(p.dmg * (mult > 1.45 ? 1.5 : 1.25), 24); p.reb = Math.max(2, Math.min(p.reb ?? 2, 6));
    p.tete = p.frein = p.cage = p.vise = p.halte = p.vie = p.surplace = p.perce = p.tours = 0; p.eclate = false;
    if (p.k === 'faux' || p.k === 'abeille' || p.k === 'reine') p.k = 'bille';
    p.r = Math.max(p.r, 8); p.de2 = this.perso;
    f.contreOk = true; f.contreCd = Math.min(f.contreCd, 0.12); f.rec = 0;
    this.gel = Math.min(0.15, 0.055 + p.rally * 0.018);
    this.gagneJauge(5 + p.rally * 1.5);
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
    this.frappe({ ...p, dmg: p.dmg * 1.25 });
    f.stun += 0.38;
  }

  // Un coup porte : le % monte, puis décide de la distance du recul.
  frappe(p) {
    const f = this.f;
    let dmg = p.dmg * DEGATS;
    const chargeait = this.chargeN > 0;
    const tient = chargeait && this.mods.armure && !p.lourd;
    if (chargeait && !tient) { dmg *= 1.2; this.effet('interrompu', f.x, f.y); }
    f.pct = Math.min(999, f.pct + dmg);
    this.gagneJauge(dmg * 0.5);
    if (!tient) f.presse = false;
    f.contreT = 0; f.esq = 0;

    const poids = this.P.poids * this.mods.poids;
    let dist = ((9 + dmg * 2.3 + f.pct * (0.2 + dmg * 0.1)) * (p.kb || 1) * RECUL) / poids;
    if (tient) dist *= 0.3;
    const v0 = dist * FREIN;
    let nx = p.vx || 0, ny = Math.abs(p.vy || 0) + 1;
    const n = Math.hypot(nx, ny); nx = (nx / n) * 0.55; ny = 1;
    const m = Math.hypot(nx, ny);
    f.kx = f.kx * 0.3 + (nx / m) * v0; f.ky = f.ky * 0.3 + (ny / m) * v0;
    if (!tient) f.stun = Math.max(f.stun, 0.1 + v0 / 2600 + (chargeait ? 0.22 : 0));

    const fatal = dist * (ny / m) > H + f.r - f.y + 28 && f.filet <= 0;
    f.fatal = fatal;
    this.gel = fatal ? 0.2 : Math.min(0.17, 0.028 + dmg * 0.0068 + (p.lourd ? 0.03 : 0));
    const lourd = !!p.lourd || dmg >= 11;
    this.effet('touche', p.x ?? f.x, p.y ?? f.y, { dmg, lourd, fatal, de: p.de, vx: p.vx, vy: p.vy, rally: p.rally });
    this.env({ t: 'touche', dmg: +dmg.toFixed(1), lourd, fatal, x: Math.round(f.x), y: Math.round(f.y), pct: Math.round(f.pct), rally: p.rally });
    if (fatal) { this.ralenti = 0.62; this.env({ t: 'fatal', x: f.x, y: f.y }); }
  }

  ejecte() {
    const f = this.f;
    f.vies--; f.mort = 1.25; f.lance = false; f.presse = false; f.stun = 0; f.fatal = false;
    this.effet('ko', f.x, H, { vies: f.vies, pct: f.pct });
    this.gel = 0.12; this.ralenti = f.vies > 0 ? 0.25 : 0.7;
    this.env({ t: 'ko', x: Math.round(f.x), vies: f.vies });
    this.env({ t: 'e', e: this.etat() });
    this.nettoie();
    this.surKo?.(f.vies);
  }
  nettoie() {
    this.file.length = 0; this.brume = 0;
    for (const p of this.projs) if (!p.mien) { p.fini = true; if (p.k === 'belier' && !p.spectre) this.env({ t: 'retour', x: p.x }); }
    this.arrivees = this.arrivees.filter((a) => a.p.mien || (a.p.k === 'belier' && !a.p.spectre));
  }
  reapparait() {
    const f = this.f;
    Object.assign(f, { x: W / 2, y: H * 0.55, vx: 0, vy: 0, kx: 0, ky: 0, pct: 0, inv: 1.7, mort: 0, stun: 0, rec: 0, mun: this.P.mun, prisme: 0, palais: 0, leurres: 0, contreT: 0, absent: null });
    this.effet('reapparait', f.x, f.y);
  }
  gagneJauge(q, silencieux) {
    const f = this.f, av = f.jauge;
    f.jauge = Math.min(100, av + q);
    if (av < 100 && f.jauge >= 100) this.effet('jaugePleine', f.x, f.y);
  }

  // ---------- entités à comportement propre ----------
  pasObus(p, dt) {
    p.t += dt;
    if (p.t < p.T) return;
    p.fini = true;
    const f = this.f, d = Math.hypot(p.x - f.x, p.y - f.y);
    this.effet('explose', p.x, p.y, { R: p.R, lourd: p.lourd, de: p.de });
    if (f.mort <= 0 && f.vies > 0 && !f.absent) {
      if ((f.contreT > 0 || f.prisme > 0) && d < p.R + 20) {
        if (p.lourd && !(f.prisme > 0)) { this.brise({ ...p, vx: 0, vy: 1, x: f.x, y: f.y }); return; }
        const q = { ...p, id: serie++, k: 'bille', fini: false, r: 10, x: f.x, y: f.y - f.r, vx: 0, vy: 520, reb: 3, _ia: undefined };
        this.projs.push(q); this.renvoie(q, f.prisme > 0 ? 1.35 : this.P.contre.mult, f.contreDir); return;
      }
      if (d < p.R + f.r * 0.5 && f.inv <= 0) this.frappe({ ...p, x: f.x, y: f.y - 8, vx: (f.x - p.x) * 2, vy: 100 });
    } else if (f.absent) { f.pct += p.dmg * 0.4; }
    if (p.saut > 0) {
      let x = p.x + (p.dx || 0), dx = p.dx || 0;
      if (x < 16) { x = 32 - x; dx = -dx; } else if (x > W - 16) { x = 2 * (W - 16) - x; dx = -dx; }
      this.projs.push({ ...p, _ia: undefined, id: serie++, fini: false, x, dx, y: clamp(p.y + 26, 50, H - 20), t: 0, T: 0.5, R: p.R * 0.72, dmg: p.dmg * 0.6, lourd: false, saut: p.saut - 1, x0: p.x, y0: p.y, age: 0 });
    }
  }

  pasMine(p, dt) {
    const f = this.f;
    if (p.arme > 0) { p.arme -= dt; if (p.arme <= 0) this.effet('mineArmee', p.x, p.y, p); return; }
    if (p.meche === undefined || p.meche === null) {
      if (p.age > p.vie) { p.fini = true; this.effet('meurt', p.x, p.y, p); return; }
      if (f.mort <= 0 && f.inv <= 0 && !f.absent && Math.hypot(p.x - f.x, p.y - f.y) < 30 + f.r) { p.meche = 0.2; this.effet('mineBip', p.x, p.y); }
      return;
    }
    p.meche -= dt;
    if (p.meche > 0) return;
    p.fini = true;
    this.effet('explose', p.x, p.y, { R: p.R, lourd: true, de: p.de });
    if (f.mort <= 0 && f.vies > 0 && !f.absent && f.inv <= 0 && Math.hypot(p.x - f.x, p.y - f.y) < p.R + f.r * 0.4) {
      if (f.prisme > 0) return;
      const q = { ...p, x: f.x, y: f.y, vx: (f.x - p.x) * 3, vy: 100 };
      if (f.contreT > 0) this.brise(q); else this.frappe(q);
    }
  }

  repousseBelier(p, dmg) {
    p.fini = true;
    this.effet('belierRepousse', p.x, p.y, p);
    this.env({ t: 'retour', x: p.x, dmg, de: this.perso });
  }
  pasBelier(p, dt) {
    const f = this.f;
    if (p.retour) {
      p.y -= 820 * dt;
      if (p.y < -30) { p.fini = true; if (!p.spectre) this.env({ t: 'retour', x: p.x }); }
      return;
    }
    // l'envahisseur se dirige en inclinant : son x est en miroir du mien
    p.vx = p.spectre ? 0 : -(this.adv.a || 0) * 300;
    p.x = clamp(p.x + p.vx * dt, p.r, W - p.r);
    p.y += p.vy * dt;
    if (p.y > H - 60) {
      if (p.spectre) { if (p.y > H + 30) p.fini = true; } else p.retour = true;
      return;
    }
    if (f.mort > 0 || f.vies <= 0 || p.touche) return;
    const d = Math.hypot(p.x - f.x, p.y - f.y);
    const mur = f.contreT > 0 ? this.P.contre.R : f.prisme > 0 ? 66 : 0;
    if ((mur && d < mur + p.r) || (f.palais > 0 && p.y > 60)) {
      f.contreOk = true; f.contreCd = 0.1; f.rec = 0; this.gel = 0.12; this.stats.contres++; this.gagneJauge(9);
      this.effet('contre', p.x, p.y, { rally: 2, a: 0 });
      if (p.spectre) { p.fini = true; this.effet('meurt', p.x, p.y, p); } else this.repousseBelier(p, 11);
      return;
    }
    if (d < f.r + p.r * 0.85 && f.inv <= 0) {
      p.touche = 1;
      this.frappe({ ...p, vx: (f.x - p.x) * 8, vy: p.vy, lourd: true });
      if (!p.spectre) p.retour = true;
    }
  }
}
