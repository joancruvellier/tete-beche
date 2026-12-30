// Déroulement d'un match : décompte, combat, fin. En mode balle, une courte pause suit chaque but.
// L'arbitre est l'hôte (ou le téléphone du joueur, contre l'IA) ; l'invité suit ses annonces.
// Dans les annonces, le joueur 0 est toujours l'hôte.
import { PAS, VIES, SCORE } from './const.js';
import { Cote } from './sim.js';
import { IA } from './ia.js';

export class Partie {
  // mode : 'ia' | 'hote' | 'invite' ; type : 'duel' | 'balle'
  constructor({ mode, type = 'duel', moi, adv, niveau = 5, envoie, surPhase }) {
    this.mode = mode; this.type = type; this.cible = type === 'balle' ? SCORE : VIES; this.persos = { moi, adv }; this.niveau = niveau;
    this.reseau = envoie || (() => {}); this.surPhase = surPhase || (() => {});
    this.idx = mode === 'invite' ? 1 : 0;
    this.arbitre = mode !== 'invite';
    this.manches = [0, 0]; // points marqués à la balle, ou éjections infligées
    this.phase = 'attente'; this.t = 0; this.reste = 0; this.pause = false; this.num = 0; this.latence = 0;
    this.bilan = { duree: 0, lances: 0, touches: 0, echange: 0, frappes: 0 };
  }
  demarre() { if (this.arbitre) this.compte(Math.random() < 0.5 ? 0 : 1); }
  // b : le joueur chez qui la balle démarre (celui qui vient d'encaisser)
  compte(b) { this.annonce({ ph: 'compte', m: this.manches, b }); }

  // Chiffres de fin de partie. En mode balle, chaque point repart d'un terrain neuf : on cumule.
  compteStats() {
    const s = this.moi?.stats, b = this.bilan; if (!s || s.vu) return; s.vu = true;
    b.duree += this.jeuT || 0; this.jeuT = 0; b.lances += s.lances; b.touches += s.touches; b.frappes += s.contres;
    b.echange = Math.max(b.echange, this.type === 'balle' ? s.contres : s.echange);
  }

  annonce(a) { if (this.mode === 'hote') this.reseau({ t: 'ph', ...a }); this.applique(a); }

  applique(a) {
    const autre = 1 - this.idx;
    if (a.m) this.manches = a.m;
    if (a.ph === 'fin' || a.ph === 'compte') this.compteStats();
    this.phase = a.ph; this.t = 0;
    switch (a.ph) {
      case 'compte': this.cree(a.b); this.num++; this.dernierK = 4; break;
      case 'jeu': this.moi.actif = true; if (this.autre) this.autre.actif = true; break;
      case 'fin': this.gagnant = a.gagnant; break;
    }
    this.surPhase(a.ph, { ...a, moi: this.idx, autre });
  }

  cree(b) {
    const { moi, adv } = this.persos, type = this.type, balle = (i) => type === 'balle' && b === i;
    this.finie = null;
    if (this.mode === 'ia') {
      // file d'attente : un message n'agit jamais au milieu du pas de l'autre terrain
      this.versAutre = []; this.versMoi = [];
      this.moi = new Cote({ perso: moi, type, balle: balle(0), env: (m) => this.versAutre.push(m) });
      this.autre = new Cote({ perso: adv, type, balle: balle(1), env: (m) => this.versMoi.push(m) });
      this.autre.surKo = (v) => this.ejection(1, v);
      this.autre.surBut = (pts) => this.tombe(1, pts);
      this.cerveau = new IA(this.autre, this.niveau);
    } else {
      this.moi = new Cote({ perso: moi, type, balle: balle(this.idx), env: (m) => this.reseau(m) });
    }
    this.moi.latence = this.latence;
    this.moi.surKo = (v) => this.ejection(this.idx, v);
    this.moi.surBut = (pts) => this.tombe(this.idx, pts);
  }

  ejection(qui, vies) { this.manches[1 - qui] = VIES - vies; if (vies <= 0) this.tombe(qui); }
  // Quelqu'un n'a plus de vies, ou vient d'encaisser. Seul l'arbitre tranche, dans l'ordre où il l'apprend.
  tombe(qui, pts = 0) { if (this.arbitre && this.phase === 'jeu' && !this.finie) this.finie = { qui, pts, t: this.type === 'balle' ? 0.7 : 1.5 }; }

  recoit(m) {
    if (m.t === 'ph') { if (!this.arbitre) this.applique(m); return; }
    if (m.t === 'ko') this.ejection(1 - this.idx, m.vies);
    if (m.t === 'but') this.tombe(1 - this.idx, m.pts);
    this.moi?.recoit(m);
  }

  // Avance d'un temps réel dt (déjà borné).
  avance(dt) {
    if (this.pause || this.phase === 'attente') return;
    this.t += dt;
    if (this.phase === 'compte') {
      // après un point, la balle repart presque aussitôt
      const relance = this.num > 1 && this.type === 'balle', k = 3 - Math.floor(this.t / 0.62);
      if (!relance && k !== this.dernierK && k > 0) { this.dernierK = k; this.surPhase('top', { k }); }
      if (this.arbitre && this.t >= (relance ? 0.5 : 1.86)) this.annonce({ ph: 'jeu' });
    } else if (this.phase === 'entracte' && this.arbitre && this.t > 0.6) this.compte(this.perdant);

    if (this.phase === 'jeu') this.jeuT = (this.jeuT || 0) + dt;
    if (this.phase === 'compte' || this.phase === 'jeu') {
      this.reste += dt;
      while (this.reste >= PAS) { this.reste -= PAS; this.pas(PAS); }
    }
    if (this.finie && this.phase === 'jeu') {
      this.finie.t -= dt;
      if (this.finie.t <= 0) this.termine(this.finie.qui, this.finie.pts);
    }
  }

  pas(dt) {
    this.moi.pas(dt);
    if (this.autre) {
      this.cerveau?.pas(dt);
      this.autre.pas(dt);
      this.autre.fx.length = 0;
      for (const m of this.versAutre.splice(0)) this.autre.recoit(m);
      for (const m of this.versMoi.splice(0)) this.moi.recoit(m);
    }
  }

  termine(perdant, pts) {
    this.finie = null; this.perdant = perdant;
    const m = this.manches.slice(), g = 1 - perdant;
    if (this.type === 'balle') m[g] += pts; else m[perdant] = Math.min(m[perdant], VIES - 1); // éjectés ensemble : le premier a perdu
    if (m[g] >= this.cible) { this.annonce({ ph: 'fin', m, gagnant: g }); return; }
    this.annonce({ ph: 'entracte', m, perdant });
  }
}
