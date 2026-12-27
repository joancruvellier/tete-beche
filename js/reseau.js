// Liaison entre les deux téléphones, relayée par serveur.mjs.
// WebSocket d'abord ; sinon flux SSE + POST, qui passe là où Safari refuse le WebSocket.
export class Liaison {
  constructor({ salon, jeu, etat }) { this.salon = salon; this.jeu = jeu; this.etat = etat; this.latence = 0; this.file = []; this.ouvert = false; }

  async connecte() {
    this.voulu = true;
    const force = new URLSearchParams(location.search).get('liaison');
    if (force !== 'sse' && await this.ws()) return true;
    if (await this.sse()) return true;
    this.etat('echec'); return false;
  }
  ws() {
    return new Promise((ok) => {
      let s, fait = false; const fini = (v) => { if (!fait) { fait = true; clearTimeout(min); ok(v); } };
      const min = setTimeout(() => { s?.close(); fini(false); }, 2500);
      try { s = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`); } catch { return fini(false); }
      s.onopen = () => { if (fait) return s.close(); this.brut = (t) => s.readyState === 1 && s.send(t); this.coupe = () => s.close(); this.type = 'ws'; this.pret(); fini(true); };
      s.onmessage = (e) => this.recoit(e.data);
      s.onclose = s.onerror = () => { if (!fait) fini(false); else if (this.type === 'ws' && this.ouvert) this.perdu(); };
    });
  }
  sse() {
    return new Promise((ok) => {
      const es = new EventSource('/sse'); let id, vol = false; const attente = [];
      const min = setTimeout(() => { es.close(); ok(false); }, 5000);
      // un seul envoi à la fois : l'ordre des messages est gardé, le reste part groupé
      const pousse = async () => { if (vol || !attente.length) return; vol = true; const l = attente.splice(0).join('\n'); try { const r = await fetch(`/envoi?id=${id}`, { method: 'POST', body: l }); if (r.status === 410) this.perdu(); } catch { this.perdu(); } vol = false; if (attente.length) pousse(); };
      es.onmessage = (e) => {
        if (!id) { const m = JSON.parse(e.data); if (m.s !== 'id') return; id = m.id; clearTimeout(min); this.brut = (t) => { attente.push(t); pousse(); }; this.coupe = () => es.close(); this.type = 'sse'; this.pret(); ok(true); return; }
        this.recoit(e.data);
      };
      es.onerror = () => { if (id) { es.close(); this.perdu(); } };
    });
  }
  pret() { this.ouvert = true; this.etat('ouvert'); clearInterval(this.bat); this.bat = setInterval(() => { if (this.lie) this.dit({ t: 'ping', h: performance.now() }); }, 1000); }
  perdu() { if (!this.ouvert) return; this.ouvert = this.lie = false; clearInterval(this.bat); if (this.voulu) this.etat('perdu'); }
  ferme() { this.voulu = false; this.ouvert = this.lie = false; clearInterval(this.bat); this.coupe?.(); }

  demande(o) { this.brut?.(JSON.stringify(o)); }
  dit(o) { if (this.lie) this.brut(`>${JSON.stringify(o)}`); }
  recoit(txt) {
    if (txt[0] !== '>') { const m = JSON.parse(txt); if (m.s === 'pret') this.lie = true; if (m.s === 'parti') this.lie = false; this.salon(m); return; }
    const m = JSON.parse(txt.slice(1));
    if (m.t === 'ping') this.dit({ t: 'pong', h: m.h });
    else if (m.t === 'pong') { const l = (performance.now() - m.h) / 2000; this.latence = this.latence ? this.latence * 0.7 + l * 0.3 : l; } else this.jeu(m);
  }
}
