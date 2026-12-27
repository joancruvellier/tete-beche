// Déroulement d'un match : décompte, manches, choix du bonus, fin.
// L'arbitre est l'hôte (ou le téléphone du joueur, contre l'IA) ; l'invité suit ses annonces.
// Dans les annonces, le joueur 0 est toujours l'hôte.
import { PAS, MANCHES_GAGNANTES, hasard, choix } from './const.js';
import { BONUS } from './persos.js';
import { Cote } from './sim.js';
import { IA } from './ia.js';

export class Partie {
  // mode : 'ia' | 'hote' | 'invite'
  constructor({ mode, moi, adv, niveau = 5, envoie, surPhase }) {
    this.mode = mode; this.persos = { moi, adv }; this.niveau = niveau;
    this.reseau = envoie || (() => {}); this.surPhase = surPhase || (() => {});
    this.idx = mode === 'invite' ? 1 : 0;
    this.arbitre = mode !== 'invite';
    this.manches = [0, 0]; this.bonus = [[], []];
    this.phase = 'attente'; this.t = 0; this.reste = 0; this.pause = false; this.num = 0; this.latence = 0;
    this.total = { duree: 0, contres: 0, echange: 0, degats: 0, tirs: 0, touches: 0 };
  }
  demarre() { if (this.arbitre) this.annonce({ ph: 'compte', m: this.manches, b: this.bonus }); }

  annonce(a) { if (this.mode === 'hote') this.reseau({ t: 'ph', ...a }); this.applique(a); }

  applique(a) {
    const autre = 1 - this.idx;
    if (a.m) this.manches = a.m;
    if (a.b) this.bonus = a.b;
    this.phase = a.ph; this.t = 0;
    switch (a.ph) {
      case 'compte': this.cree(); this.num++; this.dernierK = 4; break;
      case 'jeu': this.moi.actif = true; if (this.autre) this.autre.actif = true; break;
      case 'bonus': this.perdant = a.perdant; this.choix = a.choix; this.cumule(); break;
      case 'pris': break;
      case 'fin': this.cumule(); this.gagnant = a.gagnant; break;
    }
    this.surPhase(a.ph, { ...a, moi: this.idx, autre });
  }

  cree() {
    const { moi, adv } = this.persos;
    this.finie = null;
    if (this.mode === 'ia') {
      // file d'attente : un message n'agit jamais au milieu du pas de l'autre terrain
      this.versAutre = []; this.versMoi = [];
      this.moi = new Cote({ perso: moi, bonus: this.bonus[0], env: (m) => this.versAutre.push(m) });
      this.autre = new Cote({ perso: adv, bonus: this.bonus[1], env: (m) => this.versMoi.push(m) });
      this.autre.surKo = (v) => { if (v <= 0) this.tombe(1); };
      this.cerveau = new IA(this.autre, this.niveau);
    } else {
      this.moi = new Cote({ perso: moi, bonus: this.bonus[this.idx], env: (m) => this.reseau(m) });
    }
    this.moi.latence = this.latence;
    this.moi.surKo = (v) => { if (v <= 0) this.tombe(this.idx); };
  }

  // Quelqu'un n'a plus de vies. Seul l'arbitre tranche, dans l'ordre où il l'apprend.
  tombe(qui) { if (this.arbitre && this.phase === 'jeu' && !this.finie) this.finie = { qui, t: 1.9 }; }

  recoit(m) {
    if (m.t === 'ph') { if (!this.arbitre) this.applique(m); return; }
    if (m.t === 'choix') { if (this.arbitre && this.phase === 'bonus') this.prend(m.b); return; }
    if (m.t === 'ko' && m.vies <= 0) this.tombe(1 - this.idx);
    this.moi?.recoit(m);
  }

  choisit(b) { // appelé par l'interface du perdant
    if (this.phase !== 'bonus' || this.perdant !== this.idx || !this.choix.includes(b)) return;
    if (this.arbitre) this.prend(b); else this.reseau({ t: 'choix', b });
  }
  prend(b) {
    if (this.phase !== 'bonus' || !this.choix.includes(b)) return;
    const l = this.bonus.map((x) => x.slice()); l[this.perdant].push(b);
    this.annonce({ ph: 'pris', b: l, pris: b, perdant: this.perdant });
  }

  cumule() {
    const s = this.moi.stats, t = this.total;
    t.contres += s.contres; t.degats += s.degats; t.tirs += s.tirs; t.touches += s.touches; t.echange = Math.max(t.echange, s.echange); t.duree += this.moi.duree;
  }

  // Avance d'un temps réel dt (déjà borné).
  avance(dt) {
    if (this.pause || this.phase === 'attente') return;
    this.t += dt;
    if (this.phase === 'compte') {
      const k = 3 - Math.floor(this.t / 0.62);
      if (k !== this.dernierK && k > 0) { this.dernierK = k; this.surPhase('top', { k }); }
      if (this.arbitre && this.t >= 1.86) this.annonce({ ph: 'jeu' });
    } else if (this.phase === 'bonus' && this.arbitre) {
      const iaPerd = this.mode === 'ia' && this.perdant === 1;
      if (iaPerd ? this.t > 2 : this.t > 20) this.prend(choix(this.choix));
    } else if (this.phase === 'pris' && this.arbitre && this.t > 1.7) this.annonce({ ph: 'compte', m: this.manches, b: this.bonus });

    if (this.phase === 'compte' || this.phase === 'jeu') {
      this.reste += dt;
      while (this.reste >= PAS) { this.reste -= PAS; this.pas(PAS); }
    }
    if (this.finie && this.phase === 'jeu') {
      this.finie.t -= dt;
      if (this.finie.t <= 0) this.termine(this.finie.qui);
    }
  }

  pas(dt) {
    this.moi.pas(dt);
    if (this.autre) {
      this.cerveau.pas(dt);
      this.autre.pas(dt);
      this.autre.fx.length = 0;
      // la silhouette de l'invasion est visible par celui qui la dirige
      this.moi.projBelier = this.moi.f.absent ? this.autre.projs.find((p) => p.k === 'belier' && !p.spectre) : null;
      for (const m of this.versAutre.splice(0)) this.autre.recoit(m);
      for (const m of this.versMoi.splice(0)) this.moi.recoit(m);
    }
  }

  termine(perdant) {
    this.finie = null;
    const m = this.manches.slice(), g = 1 - perdant; m[g]++;
    if (m[g] >= MANCHES_GAGNANTES) { this.annonce({ ph: 'fin', m, gagnant: g }); return; }
    const dispo = Object.keys(BONUS).filter((b) => !this.bonus[perdant].includes(b));
    const c = []; while (c.length < 3) c.push(...dispo.splice(Math.floor(hasard(0, dispo.length)), 1));
    this.annonce({ ph: 'bonus', m, perdant, choix: c });
  }
}
