// L'IA joue sur son propre Cote, avec les mêmes gestes et les mêmes informations
// qu'un humain : les tirs déjà entrés chez elle et la silhouette adverse, vus avec
// un temps de réaction. Elle ne lit ni tes touches, ni ton terrain.
import { angles } from './persos.js';
import { W, H, HAUT_MIN, TRANSIT, VIT, DOSE, VIT_TIR, NOYAU, SEUIL_LOURD, CONTRE, RB, FRAPPE, PENTE, POINTS, CENTRE, SEUIL_CHARGE, clamp, lerp, hasard, replie } from './const.js';

//             1     2     3     4     5     6     7     8     9
const T = {
  reac:     [0.70, 0.56, 0.46, 0.38, 0.31, 0.25, 0.20, 0.175, 0.145], // s avant de « voir »
  flou:     [70, 58, 49, 42, 36, 30, 24, 17, 8],     // erreur de trajectoire (unités)
  visee:    [1.2, 0.85, 0.6, 0.38, 0.2, 0.13, 0.08, 0.05, 0.025], // erreur d'angle
  murs:     [0,    0,    1,    1,    2,    2,    3,    4,     6],     // rebonds qu'elle sait lire
  attention:[0.03, 0.15, 0.27, 0.4, 0.52, 0.6, 0.67, 0.78, 0.92],     // tirs remarqués
  contre:   [0, 0.04, 0.1, 0.2, 0.31, 0.38, 0.44, 0.52, 0.62],
  pif:      [0.10, 0.09, 0.075,0.06, 0.05, 0.038,0.026,0.018, 0.006], // erreur de timing du contre
  lourd:    [0.9,  0.8,  0.6,  0.45, 0.32, 0.2,  0.1,  0.04,  0],     // se trompe : contre une charge
  esquive:  [0, 0.04, 0.1, 0.17, 0.25, 0.33, 0.4, 0.5, 0.62],
  charge:   [0.15, 0.21, 0.27, 0.33, 0.39, 0.42, 0.45, 0.48, 0.51],
  acheve:   [0.05, 0.2, 0.3, 0.38, 0.45, 0.52, 0.58, 0.62, 0.66], // charge plus souvent quand l'autre peut être éjecté
  tempo:    [4.2, 1.9, 1.15, 0.7, 0.45, 0.34, 0.25, 0.2, 0.16],  // s entre deux attaques
  punit:    [0,    0.07, 0.17, 0.31, 0.48, 0.65, 0.80, 0.92,  0.99],  // interrompt une charge
  vitesse:  [0.28, 0.42, 0.53, 0.62, 0.7, 0.77, 0.83, 0.9, 1],     // ampleur des déplacements
  balleF:   [0.62, 0.69, 0.75, 0.81, 0.86, 0.91, 0.95, 0.98,  1],    // mode balle : frappe au bon moment
  balleP:   [0.1,  0.2,  0.3,  0.45, 0.6,  0.8,  1.1,  1.5,   2],    // mode balle : s d'avance sur sa trajectoire
  balleX:   [62,   52,   44,   35,   27,   19,   12,   6,     2],    // mode balle : erreur de placement
  balleQ:   [0,    0.05, 0.15, 0.3,  0.45, 0.6,  0.75, 0.88,  1],    // mode balle : vise l'endroit le plus dur à défendre
  cadence:  [0.30, 0.24, 0.19, 0.15, 0.12, 0.095,0.075,0.06,  0.05],  // s entre deux décisions
};
export const NOMS_NIVEAUX = ['Endormi', 'Distrait', 'Débutant', 'Amateur', 'Joueur', 'Solide', 'Rusé', 'Féroce', 'Impitoyable'];

const DIRS = [[0, 0]];
for (let i = 0; i < 12; i++) DIRS.push([Math.cos((i * Math.PI) / 6), Math.sin((i * Math.PI) / 6)]);
const NT = 9, DT = 0.085;

// Aisance de l'IA avec chaque kaiju, du niveau 1 au niveau 9. Au-dessus de 1, elle vise, tire et réagit moins bien.
// Une IA lente rate avec un trait fin et touche avec tout ce qui est gros ou rebondit ; une IA très vive, l'inverse.
// Ces nombres compensent, pour que le choix du kaiju ne décide pas du duel. Le jeu d'un humain n'est pas touché.
const AISANCE = {
  caldeira: [0.89, 1.14, 1.42, 1.25, 1.08, 1.01, 0.89, 0.73, 0.41],
  dard:     [0.55, 0.11, 0.1, 0.53, 0.64, 0.75, 1.09, 1.87, 2.77],
  phalene:  [0.96, 1.23, 1.32, 0.64, 0.77, 0.94, 1.05, 1.48, 1.75],
  couveuse: [0.85, 1.05, 1.33, 1.04, 1.11, 1.06, 1.07, 1.29, 1.61],
  roc:      [1.89, 3.37, 3.92, 3.21, 0.87, 0.92, 0.92, 0.89, 0.77],
  faucheur: [0.66, 0.62, 0.46, 0.76, 0.88, 0.98, 1.06, 1.58, 2.57],
  enclume:  [0.86, 0.99, 0.68, 1.08, 1.12, 1.1, 0.98, 0.8, 0.63],
  chimere:  [2.59, 3.58, 3.52, 1.84, 1.44, 1.18, 0.95, 0.84, 0.64],
};
// Un gros tir se remarque mieux qu'un trait fin, un tir chargé mieux qu'un tir simple.
const visible = (p) => clamp((p.r + (p.k === 'barre' ? p.l : 0)) / (p.n > 0 ? lerp(1.5, 2.5, p.n) : 1) / 9, 0.5, 1.2) * (p.lourd ? 1.6 : 1);

export class IA {
  constructor(cote, niveau) {
    this.c = cote; this.n = clamp(niveau, 1, 9);
    this.g = {}; for (const k in T) this.g[k] = T[k][this.n - 1];
    if (cote.type !== 'balle') { const s = AISANCE[cote.perso][this.n - 1]; this.g.visee *= s; this.g.tempo *= s; this.g.reac = Math.max(0.12, this.g.reac * Math.sqrt(s)); }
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
    this.prochain -= dt;
    if (this.prochain <= 0) { this.prochain = g.cadence * hasard(0.8, 1.2); this.menaces = this.lisMenaces(); this.bouge(); }
    if (c.type === 'balle') this.joueBalle(dt); else { this.defends(dt); this.attaque(dt); }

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
      const a = (p._ia ??= { vu: Math.random() < 1 - (1 - g.attention) ** visible(p), retard: g.reac * hasard(0.8, 1.25), ex: hasard(-1, 1) * g.flou, tc: hasard(-1, 1) * g.pif, contre: Math.random() < g.contre * 0.88 ** (p.rally || 0), trompe: Math.random() < g.lourd, esq: Math.random() < g.esquive });
      if (!a.vu) { if (p.age > a.retard + 0.7) a.vu = Math.random() < 1 - (1 - g.attention) ** visible(p); continue; }
      if (p.age < a.retard) continue;
      const pts = [], e = p.r + (p.k === 'barre' ? p.l : 0);
      let x = p.x + a.ex * 0.5, y = p.y, vx = p.vx || 0, vy = p.vy, murs = g.murs, reb = p.reb || 0;
      for (let i = 0; i < NT; i++) {
        if (p.frein) { const av = vy; vy -= p.frein * DT; if (av > 0 && vy <= 0) vx *= -0.6; }
        x += vx * DT; y += vy * DT;
        if ((x < e && vx < 0) || (x > W - e && vx > 0)) { if (murs > 0) { if (reb-- <= 0) y = -1e4; murs--; vx = -vx; x = clamp(x, e, W - e); } } // sans rebond, il meurt au mur
        pts.push(x, y);
      }
      l.push({ p, a, pts, r: e, poids: 0.4 + (p.dmg || 4) / 16 });
    }
    return l;
  }

  bouge() {
    const c = this.c, f = c.f, g = this.g;
    const vit = VIT * g.vitesse ** (1 + DOSE) * (c.chargeN > 0 ? 0.52 : 1);
    this.derive += 0.05;
    // position de repos : assez reculée pour réagir, plus loin du bord quand le % monte
    let yRepos = lerp(H * 0.66, H * 0.44, clamp(f.pct / 110, 0, 1));
    const cible = this.vu;
    let enFace = c.perso === 'roc' || c.perso === 'chimere' ? W / 2 : clamp(W - cible.x + Math.sin(this.derive * 0.7) * (this.n < 3 ? 25 : 50), 60, W - 60);
    const b = c.balle, balle = c.type === 'balle';
    if (balle) {
      // là où la balle va passer si elle est chez moi, sinon au milieu, un peu décalé vers elle
      yRepos = H * 0.74;
      if (b) { enFace = clamp(this.prevois(b, f.y, g.balleP) + (this.suivi(b).ex) * g.balleX, 30, W - 30); if (b.y > f.y - 10 && b.vy > 0) yRepos = H - 40; } else enFace = clamp(cible.b ? W / 2 + (W / 2 - cible.b[0]) * 0.4 : W / 2, 70, W - 70);
    }
    const kx = balle ? 0.5 : 0.16, ky = balle ? 0.4 : 0.3;
    let mieux = null, score = 1e9, danger = 0;
    for (const [dx, dy] of DIRS) {
      let s = 0, dg = 0;
      for (const m of this.menaces) {
        let pire = 0;
        for (let i = 0; i < NT; i++) {
          const t = Math.min((i + 1) * DT, 0.5), px = m.pts[i * 2], py = m.pts[i * 2 + 1];
          if (py < -100) continue;
          const x = clamp(f.x + dx * vit * t, f.r, W - f.r), y = clamp(f.y + dy * vit * t, HAUT_MIN, H - f.r);
          const d = Math.hypot(px - x, py - y) - m.r - NOYAU;
          if (d < 26) pire = Math.max(pire, (1 - Math.max(d, 0) / 26) * (1.3 - i * 0.07));
        }
        dg += pire * m.poids;
      }
      s += dg * (balle ? 90 : 260);
      const x = f.x + dx * vit * 0.35, y = f.y + dy * vit * 0.35;
      s += Math.abs(x - enFace) * kx + Math.abs(y - yRepos) * ky;
      if (x < 46 || x > W - 46) s += 14;
      if (y > H - 60 && !balle) s += 30 + f.pct * 0.4;
      s -= (dx * this.dir[0] + dy * this.dir[1]) * 5; // éviter de trembler
      if (this.n < 5) s += Math.random() * (5 - this.n) * 13;
      if (s < score) { score = s; mieux = [dx, dy]; danger = dg; }
    }
    const loin = Math.hypot(f.x - enFace, (f.y - yRepos) * 1.5);
    this.danger = danger;
    this.dir = danger < 0.05 && loin < 24 && this.n > 2 ? [mieux[0] * 0.3, mieux[1] * 0.3] : mieux;
  }

  // Ce que ce niveau fera de la balle qui arrive : tiré une fois par passage.
  suivi(b) { return (b._ia ??= { ex: hasard(-1, 1), rate: Math.random() > this.g.balleF, charge: Math.random() < this.g.charge * 0.5, prof: hasard(-0.35, 0.45), t: this.t, fait: false }); }

  // Abscisse de la balle quand elle passera à la hauteur y, pour qui ne sait prévoir que « avance » secondes.
  prevois(b, y, avance) {
    const d = Math.max(0, y - b.y), v = Math.max(1, b.vy), t = Math.min(avance, (Math.sqrt(v * v + 2 * PENTE * d) - v) / PENTE);
    return replie(b.x + b.vx * t, RB);
  }

  // Inclinaison qui envoie la balle là où elle rapporte, loin du kaiju d'en face.
  viseBalle(b, n) {
    const g = this.g; let best = 0, note = -1e9;
    for (let i = -10; i <= 10; i++) {
      const a = i / 10, v = lerp(...FRAPPE.vite, n), x = W - replie(b.x + Math.tan(a * FRAPPE.angle) * (b.y + H), RB);
      if (Math.cos(a * FRAPPE.angle) * v < 330) continue;
      const pts = Math.abs(x - W / 2) < CENTRE / 2 ? POINTS.centre : POINTS.cote, q = Math.abs(x - this.vu.x) * g.balleQ + pts * 12 + Math.random() * 90 * (1.15 - g.balleQ);
      if (q > note) { note = q; best = a; }
    }
    return clamp(best + hasard(-1, 1) * g.visee * 0.6, -1, 1);
  }

  joueBalle(dt) {
    const c = this.c, f = c.f, g = this.g, b = c.balle;
    if (this.coup) { // le geste est décidé : incliner, puis lâcher
      const p = this.coup; this.tenue = { a: p.a, t: 0.03 };
      if ((p.t -= dt) <= 0) { if (!f.presse) c.evt('bas'); c.evt('haut'); this.coup = null; }
      return;
    }
    if (!b) return;
    const a = this.suivi(b);
    if (a.fait || this.t - a.t < g.reac * 0.7 || b.vy < 0) return;
    const dy = f.y - b.y, tps = dy / Math.max(60, b.vy), pres = Math.abs(b.x + b.vx * Math.max(0, tps) - f.x) < 60;
    if (a.charge && !f.presse && pres && tps > 0.1 && tps < FRAPPE.charge + SEUIL_CHARGE) c.evt('bas');
    const but = dy < a.prof * 60 + 14; // un peu avant, ou un peu après son passage
    if (a.rate ? dy < 115 : but && c.aPortee) {
      // raté : il frappe trop tôt, dans le vide
      a.fait = true; this.coup = { a: this.viseBalle(b, c.chargeN), t: a.rate ? 0 : 0.05 };
    }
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
      const dx = f.x - p.x, dy = f.y - p.y, d = Math.hypot(dx, dy), v = Math.hypot(p.vx || 0, p.vy) || 1;
      const vers = ((p.vx || 0) * dx + p.vy * dy) / (d * v || 1);
      if (vers < 0.8) continue;
      const ecart = d * Math.sqrt(Math.max(0, 1 - vers * vers));
      if (ecart > NOYAU + m.r + 12) continue;
      const ti = (d - NOYAU - p.r) / v;
      if (ti > 0.24) continue;
      const lourd = p.lourd;
      a.traite = true;
      const urgent = !lourd || a.trompe;
      if (urgent && a.contre && f.contreCd <= 0) {
        // renvoyer vers l'adversaire, pas au hasard
        const vise = clamp((W - this.vu.x - f.x) / 160, -1, 1);
        this.contreT = { t: Math.max(0, ti - 0.13 + a.tc), d: this.n > 5 ? Math.round(vise) : Math.sign(hasard(-1, 1)) };
        return;
      }
      if (a.esq && f.esqCd <= 0) { c.evt('esquive'); this.plan = null; return; }
    }
  }

  // Cherche l'inclinaison dont la trajectoire, murs compris, arrive sur l'adversaire.
  vise(n, marge) {
    const f = this.c.f, g = this.g, e = this.vu, P = this.c.P, v = P.arme.v * VIT_TIR * (n ? 1.08 : 1), ax = this.vues[Math.max(0, this.vues.length - 12)]?.e.x ?? e.x;
    const vxA = clamp((e.x - ax) * 2.2, -300, 300) * (this.n / 9);
    let best = 0, err = 1e9;
    for (let i = -10; i <= 10; i++) for (const an of angles(P, i / 10, n, f.x, f.y)) {
      const a = i / 10, prof = f.y + e.y;
      const tps = prof / (Math.cos(an) * v) + TRANSIT;
      const brut = f.x + Math.tan(an) * prof, nb = Math.abs(Math.floor(brut / W));
      if (nb > Math.min(g.murs, P.arme.reb)) continue;
      const x = W - replie(brut, 8), but = clamp(e.x + vxA * tps * 0.55, 20, W - 20), d = Math.abs(x - but) + Math.abs(a) * 5;
      if (d < err) { err = d; best = a; }
    }
    return { a: clamp(best + hasard(-1, 1) * g.visee, -1, 1), bon: err < marge };
  }

  attaque(dt) {
    const c = this.c, f = c.f, g = this.g, e = this.vu;
    const occupe = f.contreT > 0 || this.contreT;
    if (this.plan) {
      const p = this.plan;
      if (p.type === 'tir') { p.prep -= dt; if (p.prep <= 0) { c.evt('bas'); c.evt('haut'); this.plan = null; } return; }
      // charge en cours
      if (!f.presse && p.lance) { this.plan = null; this.tirDans = g.tempo * 0.5; return; }
      p.lance = true;
      if (this.danger > 1 && this.n > 4 && p.prep === undefined && Math.random() < dt * 5 * g.punit) { c.evt('esquive'); this.plan = null; return; }
      if (p.prep === undefined && c.chargeN >= Math.min(p.but, c.chargeMax)) {
        const v = this.vise(1, 60); p.visee = v.a; p.prep = 0.09;
      }
      if (p.prep !== undefined) { p.prep -= dt; if (p.prep <= 0) { c.evt('haut'); this.plan = null; this.tirDans = g.tempo * hasard(0.7, 1.3); } }
      return;
    }
    this.tirDans -= dt;
    if (occupe || !c.peutAgir || e.z) return;

    if (this.punitT > 0) this.punitT -= dt;
    if (e.c > 0.05 && !(this.punitT > 0) && f.mun >= 1) {
      this.punitT = 0.5;
      if (Math.random() < g.punit) { this.plan = { type: 'tir', visee: this.vise(0, 60).a, prep: 0.07 }; return; }
    }
    if (this.tirDans > 0) return;
    // à court, un bon joueur laisse revenir quelques munitions
    if (f.mun < 1) this.sec = this.n > 3; else if (f.mun >= c.P.mun * 0.5) this.sec = false;
    if (this.sec) return;
    this.tirDans = g.tempo * hasard(0.6, 1.4);
    let pc = g.charge + (this.n > 4 ? this.contresVus * 0.06 : 0);
    pc += g.acheve * clamp((e.p - 50) / 50, 0, 1.4); // au-dessus, une charge peut éjecter
    if (this.danger > 0.6 && this.n > 3) pc *= 0.3;
    if (c.chargeMax > (this.n < 4 ? 0 : SEUIL_LOURD + 0.1) && Math.random() < pc) { c.evt('bas'); this.plan = { type: 'charge', but: e.p > 90 && this.n > 1 ? hasard(0.6, 1) : this.n < 4 ? hasard(0.2, 1) : hasard(SEUIL_LOURD + 0.1, 1) }; return; }
    if (f.mun < 1) return;
    const v = this.vise(0, 46);
    if (!v.bon && this.n > 5 && Math.random() < 0.5) { this.tirDans = 0.12; return; }
    this.plan = { type: 'tir', visee: v.a, prep: 0.08 };
  }
}
