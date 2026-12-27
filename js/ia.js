// L'IA joue sur son propre Cote, avec les mêmes gestes et les mêmes informations
// qu'un humain : les tirs déjà entrés chez elle et la silhouette adverse, vus avec
// un temps de réaction. Elle ne lit ni tes touches, ni ton terrain.
import { W, H, HAUT_MIN, TRANSIT, clamp, lerp, hasard, replie } from './const.js';

//             1     2     3     4     5     6     7     8     9
const T = {
  reac:     [0.70, 0.56, 0.46, 0.38, 0.31, 0.25, 0.20, 0.185, 0.12], // s avant de « voir »
  flou:     [70,   54,   42,   32,   23,   15,   9,    6,     1],     // erreur de trajectoire (unités)
  visee:    [1.2, 0.8, 0.55, 0.36, 0.22, 0.13, 0.08, 0.05, 0.025], // erreur d'angle
  murs:     [0,    0,    1,    1,    2,    2,    3,    4,     6],     // rebonds qu'elle sait lire
  attention:[0.03, 0.26, 0.46, 0.66, 0.8, 0.90, 0.95, 0.98, 1],     // tirs remarqués
  contre:   [0,    0.05, 0.14, 0.24, 0.35, 0.47, 0.54, 0.62,  0.84],
  pif:      [0.10, 0.09, 0.075,0.06, 0.05, 0.038,0.026,0.018, 0.006], // erreur de timing du contre
  lourd:    [0.9,  0.8,  0.6,  0.45, 0.32, 0.2,  0.1,  0.04,  0],     // se trompe : contre une charge
  esquive:  [0,    0.04, 0.12, 0.22, 0.34, 0.48, 0.58, 0.69,  0.96],
  charge:   [0.05, 0.09, 0.15, 0.22, 0.3, 0.34, 0.37, 0.39, 0.40],
  special:  [0.02, 0.06, 0.15, 0.34, 0.52, 0.70, 0.82, 0.92, 1],     // par seconde, une fois prêt
  ultime:   [0.03, 0.08, 0.2, 0.4, 0.6, 0.80, 1.1, 1.5, 2],
  tempo:    [4.6, 2.0, 1.35, 0.92, 0.68, 0.49, 0.42, 0.37, 0.29],  // s entre deux attaques
  punit:    [0,    0.05, 0.12, 0.22, 0.35, 0.50, 0.66, 0.82,  0.95],  // interrompt une charge
  feinte:   [0,    0,    0,    0.04, 0.08, 0.13, 0.18, 0.24,  0.28],
  vitesse:  [0.28, 0.5, 0.66, 0.8, 0.88, 0.95, 1, 1, 1],     // ampleur des déplacements
  cadence:  [0.30, 0.24, 0.19, 0.15, 0.12, 0.095,0.075,0.06,  0.05],  // s entre deux décisions
};
export const NOMS_NIVEAUX = ['Endormi', 'Distrait', 'Débutant', 'Amateur', 'Joueur', 'Solide', 'Rusé', 'Féroce', 'Impitoyable'];

const DIRS = [[0, 0]];
for (let i = 0; i < 12; i++) DIRS.push([Math.cos((i * Math.PI) / 6), Math.sin((i * Math.PI) / 6)]);
const NT = 9, DT = 0.085;

export class IA {
  constructor(cote, niveau) {
    this.c = cote; this.n = clamp(niveau, 1, 9);
    this.g = {}; for (const k in T) this.g[k] = T[k][this.n - 1];
    this.prochain = 0; this.tirDans = hasard(0.5, 1.1); this.dir = [0, 0];
    this.vues = []; this.vu = cote.adv; this.contreT = null; this.plan = null; this.t = 0;
    this.contresVus = 0; this.derive = Math.random() * 9;
  }

  pas(dt) {
    const c = this.c, f = c.f, g = this.g;
    this.t += dt;
    // mémoire de l'adversaire : on ne raisonne que sur ce qu'on a eu le temps de voir
    if (this.vues.at(-1)?.e !== c.adv) this.vues.push({ t: this.t, e: c.adv });
    while (this.vues.length > 1 && this.vues[1].t <= this.t - g.reac) this.vues.shift();
    const av = this.vu; this.vu = this.vues[0].e;
    if (this.vu.g && !av.g) this.contresVus = Math.min(4, this.contresVus + 1);
    this.contresVus = Math.max(0, this.contresVus - dt * 0.12);

    if (!c.actif || f.mort > 0 || f.vies <= 0) { c.entree.ax = c.entree.ay = 0; this.plan = null; return; }
    if (f.absent) { // invasion : se diriger vers l'adversaire (axes en miroir)
      const b = c.projBelier; c.entree.ax = b ? clamp((W - this.vu.x - b.x) / 60, -1, 1) * g.vitesse : clamp((W - this.vu.x - f.x) / 80, -1, 1) * g.vitesse;
      return;
    }

    this.prochain -= dt;
    if (this.prochain <= 0) { this.prochain = g.cadence * hasard(0.8, 1.2); this.menaces = this.lisMenaces(); this.bouge(); }
    this.defends(dt);
    this.attaque(dt);

    // comme un humain, elle doit incliner pour viser : l'inclinaison est tenue pendant le tir
    if (this.plan?.visee != null) this.tenue = { a: this.plan.visee, t: 0.03 };
    if (this.tenue && (this.tenue.t -= dt) <= 0) this.tenue = null;
    c.entree.ax = this.tenue ? this.tenue.a : this.dir[0] * g.vitesse;
    c.entree.ay = this.dir[1] * g.vitesse;
  }

  // Trajectoire d'un tir telle que ce niveau sait la prévoir.
  lisMenaces() {
    const c = this.c, f = c.f, g = this.g, l = [];
    for (const p of c.projs) {
      if (p.mien) continue;
      const a = (p._ia ??= { vu: Math.random() < g.attention, retard: g.reac * hasard(0.8, 1.25), ex: hasard(-1, 1) * g.flou, tc: hasard(-1, 1) * g.pif, contre: Math.random() < g.contre * 0.88 ** (p.rally || 0), trompe: Math.random() < g.lourd, esq: Math.random() < g.esquive, flaire: Math.random() < (this.n - 3) * 0.12 });
      if (!a.vu) { if (p.age > a.retard + 0.7) a.vu = Math.random() < g.attention; continue; }
      let retard = a.retard;
      if (c.brume > 0 && p.y > 90 && p.y < H - 110) retard += 0.34;
      if (p.age < retard) continue;
      if (p.leurre && a.flaire) continue;
      const pts = [];
      if (p.k === 'mine') {
        if (this.n < 3 && Math.random() < 0.5) continue;
        for (let i = 0; i < NT; i++) pts.push(p.x, p.y);
        l.push({ p, a, pts, r: p.meche > 0 ? p.R : 44, zone: true, poids: 1.6 }); continue;
      }
      if (p.k === 'obus') {
        for (let i = 0; i < NT; i++) { const t = p.t + (i + 1) * DT; pts.push(p.x + a.ex * 0.4, t > p.T - 0.16 && t < p.T + 0.1 ? p.y : -999); }
        l.push({ p, a, pts, r: p.R, zone: true, obus: true, poids: p.dmg / 8 }); continue;
      }
      let x = p.x + a.ex * 0.5, y = p.y, vx = p.vx || 0, vy = p.retour ? -800 : p.vy, murs = g.murs;
      for (let i = 0; i < NT; i++) {
        if (p.frein) vy -= p.frein * DT;
        if (p.tete && !p.halte) { const v = Math.hypot(vx, vy), k = Math.atan2(f.y - y, f.x - x), a0 = Math.atan2(vy, vx); let d = k - a0; d = Math.atan2(Math.sin(d), Math.cos(d)); const b = a0 + clamp(d, -p.tete * DT, p.tete * DT); vx = Math.cos(b) * v; vy = Math.sin(b) * v; }
        x += vx * DT; y += vy * DT;
        if ((x < p.r && vx < 0) || (x > W - p.r && vx > 0)) { if (murs > 0) { murs--; vx = -vx; x = clamp(x, p.r, W - p.r); } }
        if (p.cage > 0 && this.n > 5) { if (y < 0 || y > H) vy = -vy; }
        pts.push(x, y);
      }
      l.push({ p, a, pts, r: p.r, poids: (p.dmg || 4) / 5 });
    }
    return l;
  }

  bouge() {
    const c = this.c, f = c.f, g = this.g, P = c.P;
    const vit = P.vit * c.mods.vit * g.vitesse * (c.chargeN > 0 ? 0.52 : 1);
    this.derive += 0.05;
    // position de repos : assez reculée pour réagir, plus loin du bord quand le % monte
    const yRepos = lerp(H * 0.66, H * 0.44, clamp(f.pct / 110, 0, 1));
    const cible = this.positions();
    const enFace = c.perso === 'carambole' ? W / 2 : clamp(W - cible.x + Math.sin(this.derive * 0.7) * (this.n < 3 ? 25 : 50), 60, W - 60);
    let mieux = null, score = 1e9, danger = 0;
    for (const [dx, dy] of DIRS) {
      let s = 0, dg = 0;
      for (const m of this.menaces) {
        let pire = 0;
        for (let i = 0; i < NT; i++) {
          const t = Math.min((i + 1) * DT, 0.5), px = m.pts[i * 2], py = m.pts[i * 2 + 1];
          if (py < -100) continue;
          const x = clamp(f.x + dx * vit * t, f.r, W - f.r), y = clamp(f.y + dy * vit * t, HAUT_MIN, H - f.r);
          const d = Math.hypot(px - x, py - y) - m.r - f.r;
          if (d < 26) pire = Math.max(pire, (1 - Math.max(d, 0) / 26) * (1.3 - i * 0.07));
        }
        dg += pire * m.poids;
      }
      s += dg * 260;
      const x = f.x + dx * vit * 0.35, y = f.y + dy * vit * 0.35;
      s += Math.abs(x - enFace) * 0.16 + Math.abs(y - yRepos) * 0.3;
      if (x < 46 || x > W - 46) s += 14;
      if (y > H - 60) s += 30 + f.pct * 0.4;
      s -= (dx * this.dir[0] + dy * this.dir[1]) * 5; // éviter de trembler
      if (this.n < 5) s += Math.random() * (5 - this.n) * 13;
      if (s < score) { score = s; mieux = [dx, dy]; danger = dg; }
    }
    const loin = Math.hypot(f.x - enFace, (f.y - yRepos) * 1.5);
    this.danger = danger;
    this.dir = danger < 0.05 && loin < 24 && this.n > 2 ? [mieux[0] * 0.3, mieux[1] * 0.3] : mieux;
  }

  defends(dt) {
    const c = this.c, f = c.f, g = this.g;
    if (!this.menaces) return;
    if (this.contreT) {
      this.contreT.t -= dt;
      if (this.contreT.t <= 0) { const d = this.contreT.d; this.contreT = null; if (this.plan) this.plan = null; c.evt('contre', d); }
      return;
    }
    for (const m of this.menaces) {
      const p = m.p, a = m.a;
      if (p.fini || a.traite || p.mien) continue;
      let ti;
      if (m.obus) { if (Math.hypot(p.x - f.x, p.y - f.y) > p.R + 10) continue; ti = p.T - p.t; } else if (m.zone) {
        if (!(p.meche > 0) || Math.hypot(p.x - f.x, p.y - f.y) > p.R) continue; ti = p.meche;
      } else {
        const dx = f.x - p.x, dy = f.y - p.y, d = Math.hypot(dx, dy), v = Math.hypot(p.vx || 0, p.vy) || 1;
        const vers = ((p.vx || 0) * dx + p.vy * dy) / (d * v || 1);
        if (vers < 0.86) continue;
        const ecart = d * Math.sqrt(Math.max(0, 1 - vers * vers));
        if (ecart > f.r + p.r + 14) continue;
        ti = (d - f.r - p.r) / v;
      }
      if (ti > 0.24) continue;
      const lourd = p.lourd && !p.spectre && p.k !== 'belier';
      a.traite = true;
      const urgent = !lourd || a.trompe;
      if (c.perso === 'psyche' && f.spCd <= 0 && (lourd || this.danger > 1.2) && Math.random() < g.special) { c.evt('special'); return; }
      if (urgent && a.contre && f.contreCd <= 0) {
        // renvoyer vers l'adversaire, pas au hasard
        const vise = clamp((W - this.positions().x - f.x) / 160, -1, 1);
        this.contreT = { t: Math.max(0, ti - 0.13 + a.tc), d: this.n > 5 ? Math.round(vise) : Math.sign(hasard(-1, 1)) };
        return;
      }
      if (a.esq && f.esqCd <= 0) { c.evt('esquive'); this.plan = null; return; }
    }
  }

  // Où viser : avec des leurres, les niveaux bas se font avoir.
  positions() {
    const e = this.vu;
    if (e.l && Math.random() > (this.n - 1) * 0.09) { const i = Math.floor(this.t * 0.8) % 3; if (i < 2) return { x: e.l[i][0], y: e.l[i][1] }; }
    return e;
  }

  // Cherche l'inclinaison dont la trajectoire, murs compris, arrive sur l'adversaire.
  vise(v, angle, marge) {
    const f = this.c.f, g = this.g, e = this.positions(), ancien = this.vues[Math.max(0, this.vues.length - 12)]?.e || e;
    const vxA = clamp((e.x - ancien.x) * 2.2, -170, 170) * (this.n / 9);
    let best = 0, err = 1e9;
    for (let i = -10; i <= 10; i++) {
      const a = i / 10, an = a * angle, prof = f.y + e.y;
      const tps = prof / (Math.cos(an) * v) + TRANSIT;
      const brut = f.x + Math.tan(an) * prof, nb = Math.abs(Math.floor(brut / W));
      if (nb > g.murs) continue;
      const x = W - replie(brut, 8), but = clamp(e.x + vxA * tps * 0.55, 20, W - 20);
      let d = Math.abs(x - but) + Math.abs(a) * 5;
      if (this.c.perso === 'carambole') d += nb > 0 ? -10 * Math.min(nb, 3) : 26;
      if (d < err) { err = d; best = a; }
    }
    return { a: clamp(best + hasard(-1, 1) * g.visee, -1, 1), bon: err < marge };
  }

  attaque(dt) {
    const c = this.c, f = c.f, g = this.g, e = this.vu, P = c.P;
    const occupe = f.contreT > 0 || this.contreT;
    if (this.plan) {
      const p = this.plan;
      if (p.type === 'tir') { p.prep -= dt; if (p.prep <= 0) { c.evt('bas'); c.evt('haut'); this.plan = null; } return; }
      // charge en cours
      if (!f.presse && p.lance) { this.plan = null; this.tirDans = g.tempo * 0.5; return; }
      p.lance = true;
      if (this.danger > 1 && this.n > 4 && p.prep === undefined && Math.random() < dt * 5 * g.punit) { c.evt('annule'); this.plan = null; return; }
      if (p.prep === undefined && c.chargeN >= p.but) {
        if (Math.random() < g.feinte) { c.evt('annule'); this.plan = null; this.tirDans = 0.1; return; }
        const v = this.vise(900, P.angle, 60); p.visee = v.a; p.prep = 0.09;
      }
      if (p.prep !== undefined) { p.prep -= dt; if (p.prep <= 0) { c.evt('haut'); this.plan = null; this.tirDans = g.tempo * hasard(0.7, 1.3); } }
      return;
    }
    this.tirDans -= dt;
    if (occupe || !c.peutAgir || e.z) return;

    if (f.jauge >= 100 && Math.random() < g.ultime * dt && (c.perso !== 'psyche' || this.danger > 0.3 || this.n < 5)) { c.evt('ultime'); return; }
    if (f.spCd <= 0 && c.perso !== 'psyche' && Math.random() < g.special * dt * 1.6) {
      const e1 = this.positions();
      if (c.perso === 'sourdine' && c.minesPosees > 0 && this.n > 3) {
        // attendre qu'il y ait assez de mines pour que l'explosion vaille le coup
        if (c.minesPosees >= 2 || Math.random() < 0.02) c.evt('special');
      } else if (c.perso === 'belier' && this.n > 4) { if ((e.c > 0 || e.s || Math.random() < 0.3) && Math.abs(W - e1.x - f.x) < 110) c.evt('special'); } else c.evt('special');
      return;
    }
    if (this.punitT > 0) this.punitT -= dt;
    if (e.c > 0.05 && !(this.punitT > 0) && f.mun >= 1) {
      this.punitT = 0.5;
      if (Math.random() < g.punit) { this.plan = { type: 'tir', visee: this.vise(840, P.angle, 60).a, prep: 0.07 }; return; }
    }
    if (this.tirDans > 0) return;
    this.tirDans = g.tempo * hasard(0.6, 1.4);
    let pc = g.charge + (this.n > 4 ? this.contresVus * 0.14 : 0);
    if (c.perso === 'sourdine' || c.perso === 'bombarde') pc += 0.15;
    if (c.perso === 'psyche' && this.n > 3) pc *= 0.8;
    if (e.p > 70 && this.n > 3) pc += 0.15;
    if (this.danger > 0.6 && this.n > 3) pc *= 0.3;
    if (Math.random() < pc) { c.evt('bas'); this.plan = { type: 'charge', but: this.n < 4 ? hasard(0.2, 1) : hasard(0.45, 1) }; return; }
    if (f.mun < 1) return;
    const v = this.vise(840, P.angle, 46);
    if (!v.bon && this.n > 5 && Math.random() < 0.5) { this.tirDans = 0.12; return; }
    this.plan = { type: 'tir', visee: v.a, prep: 0.08 };
  }
}
