// Exercices guidés, un par mode : un geste à la fois, face à un kaiju immobile.
import { Partie } from './partie.js';
import { W, H } from './const.js';

const BOUGE = { mot: 'incline', touche: 'flèches', fait: (e) => e.chemin > 1.4 };
const ESQUIVE = { mot: 'glisse en haut', touche: 'Maj', fait: (e, s) => s.esquives >= 2 };
export const ETAPES = {
  duel: [
    BOUGE,
    { mot: 'tape', touche: 'espace', fait: (e, s) => s.tirs - s.charges >= 3 },
    { mot: 'tiens, lâche', touche: 'espace tenu', fait: (e, s) => s.charges >= 2 },
    { mot: 'glisse de côté', touche: 'F quand un tir arrive', aide: 'quand un tir arrive', tire: true, fait: (e, s) => s.contres >= 2 },
    ESQUIVE,
  ],
  balle: [
    BOUGE,
    { mot: 'tape', touche: 'espace, balle dans le cercle', aide: 'quand la balle est dans ton cercle', balle: true, fait: (e, s) => s.contres >= 3 },
    { mot: 'tiens, lâche', touche: 'espace tenu, lâche sur la balle', aide: 'lâche quand la balle est dans ton cercle', balle: true, fait: (e, s) => s.charges >= 2 },
  ],
};

export class Essai extends Partie {
  constructor(o) { super({ ...o, mode: 'ia' }); this.essai = true; this.i = -1; this.etapes = ETAPES[this.type]; }
  demarre() {
    this.cree(-1); this.cerveau = null; this.moi.actif = this.autre.actif = true; this.phase = 'jeu'; this.suit();
  }
  tombe() { /* rien à perdre ici */ }
  suit() {
    this.i++; this.chemin = 0; this.recharge = 0.6; this.fini = false;
    this.moi.f.mun = this.moi.P.mun;
    for (const k in this.moi.stats) this.moi.stats[k] = 0;
    if (this.i >= this.etapes.length) { this.phase = 'fin'; this.surPhase('essaiFini', {}); } else this.surPhase('etape', { ...this.etapes[this.i], i: this.i });
  }
  pas(dt) {
    super.pas(dt);
    const { moi, autre } = this, e = this.etapes[this.i]; if (!e || this.phase !== 'jeu') return;
    moi.f.pct = autre.f.pct = 0; moi.f.vies = autre.f.vies = 3; // on ne tombe pas
    moi.duree = 0; autre.balle = null;                          // les frappes n'accélèrent pas
    this.chemin += Math.hypot(moi.entree.ax, moi.entree.ay) * dt;
    if (e.tire && (this.recharge -= dt) <= 0) {
      this.recharge = 2.2;
      autre.f.x = W - moi.f.x; autre.f.y = H * 0.6; autre.lance({ k: 'rond', x: autre.f.x, y: autre.f.y - 20, vx: 0, vy: -330, r: 8, dmg: 2, reb: 0 }); autre.f.tirN++;
    }
    if (e.balle && !moi.balle && (this.recharge -= dt) <= 0) { this.recharge = 0.6; moi.balle = { x: W / 2, y: 40, vx: 0, vy: 140, a: 0 }; }
    if (!this.fini && e.fait(this, moi.stats)) { this.fini = true; this.attente = 0.7; this.surPhase('reussi', {}); }
    if (this.fini && (this.attente -= dt) <= 0) this.suit();
  }
}
