// Moteur de musique générative (Web Audio) : chaque œuvre musicale est évoquée par un arrangement
// composé en direct dans l'esprit de l'album (tempo, gamme, instruments), sans reprendre aucune
// mélodie ni aucun enregistrement existant. Client uniquement ; rien ne s'exécute à l'import.
import { hacherTexte, musiqueDe } from './evocations';

const GAMMES = {
  majeur: [0, 2, 4, 5, 7, 9, 11],
  mineur: [0, 2, 3, 5, 7, 8, 10],
  dorien: [0, 2, 3, 5, 7, 9, 10],
  mixolydien: [0, 2, 4, 5, 7, 9, 10],
  pentatonique: [0, 3, 5, 7, 10],
};
const FORMANTS = { a: [800, 1150, 2900], o: [450, 800, 2830], i: [300, 2300, 3000], u: [325, 700, 2530] };
const CODAS = [
  [0, 0.12, 0.24, 0.48],
  [0, 0.1, 0.2, 0.3, 0.55],
  [0, 0.25, 0.31, 0.37, 0.43],
];

const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);

function aleaGraine(graine) {
  let a = graine >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const bruits = new WeakMap();
function tamponBruit(ctx) {
  if (!bruits.has(ctx)) {
    const b = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    bruits.set(ctx, b);
  }
  return bruits.get(ctx);
}

function impulsion(ctx, duree, declin = 3) {
  const n = Math.floor(ctx.sampleRate * duree);
  const b = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** declin;
  }
  return b;
}

// Motif mélodique d'une œuvre : deux mesures (question, réponse), en degrés relatifs à l'accord.
function genererMotif(rng, pasParMesure, { densite = 0.4, pas = 1, bas = 0, haut = 7 } = {}) {
  const longueur = pasParMesure * 2;
  const notes = new Array(longueur).fill(null);
  let v = bas + 2 + Math.floor(rng() * 3);
  for (let i = 0; i < longueur; i += pas) {
    const fort = i % 4 === 0;
    if (rng() < densite * (fort ? 1.4 : 0.75)) {
      v = Math.min(haut, Math.max(bas, v + Math.round((rng() - 0.5) * 4)));
      notes[i] = v;
    }
  }
  // La réponse reprend le début de la question, puis varie.
  for (let i = 0; i < Math.floor(pasParMesure * 0.75); i++) notes[pasParMesure + i] = notes[i];
  if (notes[0] === null) notes[0] = bas + 2;
  const durees = notes.map((n, i) => {
    if (n === null) return 0;
    let j = i + 1;
    while (j < longueur && notes[j] === null && j - i < 6) j++;
    return j - i;
  });
  const rythme = Array.from({ length: pasParMesure }, () => rng() < 0.3);
  return { notes, durees, rythme };
}

// --- Instruments : chaque fonction programme une note à l'instant t sur une piste. ---
function creerInstruments(ctx, P) {
  const bruit = tamponBruit(ctx);
  const oscillateur = (type, f, t) => {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    o.start(t);
    return o;
  };
  const enveloppe = (t, v, attaque, tenue, relache) => {
    const g = ctx.createGain();
    const crete = Math.max(v, 0.0002);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(crete, t + attaque);
    if (tenue > 0) g.gain.setValueAtTime(crete, t + attaque + tenue);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attaque + tenue + relache);
    return { g, fin: t + attaque + tenue + relache + 0.03 };
  };
  const sourceBruit = (t, duree) => {
    const s = ctx.createBufferSource();
    s.buffer = bruit;
    s.loop = true;
    s.start(t, Math.random() * 0.8);
    s.stop(t + duree + 0.05);
    return s;
  };
  const filtre = (type, f, q = 0.8) => {
    const b = ctx.createBiquadFilter();
    b.type = type;
    b.frequency.value = f;
    b.Q.value = q;
    return b;
  };
  const vibrato = (t, fin, vitesse, profondeur, cibles, delai = 0.15) => {
    const lfo = oscillateur('sine', vitesse, t);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(profondeur, t + delai + 0.2);
    lfo.connect(g);
    for (const c of cibles) g.connect(c.detune);
    lfo.stop(fin);
  };

  const I = {
    kick(t, v = 1) {
      const o = oscillateur('sine', 150, t);
      o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
      const { g, fin } = enveloppe(t, v * 0.95, 0.003, 0.02, 0.32);
      o.connect(g).connect(P.batterie);
      o.stop(fin);
    },
    caisse(t, v = 1) {
      const s = sourceBruit(t, 0.2);
      const e = enveloppe(t, v * 0.5, 0.002, 0, 0.17);
      s.connect(filtre('bandpass', 1900, 0.8)).connect(e.g).connect(P.batterie);
      const o = oscillateur('triangle', 190, t);
      o.frequency.exponentialRampToValueAtTime(150, t + 0.08);
      const e2 = enveloppe(t, v * 0.3, 0.002, 0, 0.09);
      o.connect(e2.g).connect(P.batterie);
      o.stop(e2.fin);
    },
    clap(t, v = 1) {
      const s = sourceBruit(t, 0.24);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      for (let k = 0; k < 3; k++) {
        g.gain.setValueAtTime(v * 0.55, t + k * 0.011);
        g.gain.linearRampToValueAtTime(v * 0.08, t + k * 0.011 + 0.009);
      }
      g.gain.setValueAtTime(v * 0.55, t + 0.033);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.21);
      s.connect(filtre('bandpass', 1300, 1.4)).connect(g).connect(P.batterie);
    },
    charley(t, v = 1, ouvert = false) {
      const duree = ouvert ? 0.2 : 0.045;
      const s = sourceBruit(t, duree);
      const e = enveloppe(t, v * 0.3, 0.001, 0, duree);
      s.connect(filtre('highpass', 7200, 0.7)).connect(e.g).connect(P.perc);
    },
    shaker(t, v = 1) {
      const s = sourceBruit(t, 0.1);
      const e = enveloppe(t, v * 0.16, 0.015, 0, 0.06);
      s.connect(filtre('bandpass', 5600, 1)).connect(e.g).connect(P.perc);
    },
    tom(t, midi, v = 1) {
      const o = oscillateur('sine', hz(midi) * 1.5, t);
      o.frequency.exponentialRampToValueAtTime(hz(midi), t + 0.08);
      const { g, fin } = enveloppe(t, v * 0.7, 0.003, 0, 0.45);
      o.connect(g).connect(P.perc);
      o.stop(fin);
    },
    clic(t, v = 1) {
      const s = sourceBruit(t, 0.02);
      const e = enveloppe(t, v * 0.9, 0.0005, 0, 0.014);
      s.connect(filtre('bandpass', 2600, 4)).connect(e.g).connect(P.perc);
    },
    basse(t, midi, d, v = 1, { forme = 'sawtooth', coupure = 700 } = {}) {
      const o = oscillateur(forme, hz(midi), t);
      const sub = oscillateur('sine', hz(midi), t);
      const gs = ctx.createGain();
      gs.gain.value = 0.5;
      const lp = filtre('lowpass', coupure, 4);
      lp.frequency.setValueAtTime(coupure * 3, t);
      lp.frequency.exponentialRampToValueAtTime(coupure, t + 0.15);
      const { g, fin } = enveloppe(t, v * 0.45, 0.005, Math.max(0, d * 0.7), 0.12);
      o.connect(lp);
      sub.connect(gs).connect(lp);
      lp.connect(g).connect(P.basse);
      o.stop(fin);
      sub.stop(fin);
    },
    nappe(t, notes, d, v = 1, { forme = 'sawtooth', coupure = 1500, attaque = 0.5, desaccord = 10, piste = 'harmonie' } = {}) {
      const lp = filtre('lowpass', coupure, 0.7);
      const { g, fin } = enveloppe(t, (v * 0.2) / Math.sqrt(notes.length), attaque, Math.max(0, d - attaque), 0.9);
      for (const n of notes)
        for (const sens of [-1, 1]) {
          const o = oscillateur(forme, hz(n), t);
          o.detune.value = sens * desaccord;
          o.connect(lp);
          o.stop(fin);
        }
      lp.connect(g).connect(P[piste]);
    },
    cordes(t, notes, d, v = 1) {
      const lp = filtre('lowpass', 2600, 0.6);
      const { g, fin } = enveloppe(t, (v * 0.2) / Math.sqrt(notes.length), 0.35, Math.max(0, d - 0.35), 0.8);
      const oscs = [];
      for (const n of notes)
        for (const sens of [-1, 1]) {
          const o = oscillateur('sawtooth', hz(n), t);
          o.detune.value = sens * 7;
          o.connect(lp);
          o.stop(fin);
          oscs.push(o);
        }
      vibrato(t, fin, 5.3, 7, oscs, 0.3);
      lp.connect(g).connect(P.harmonie);
    },
    piano(t, midi, d, v = 1) {
      const f = hz(midi);
      const { g, fin } = enveloppe(t, v * 0.3, 0.004, 0, Math.min(2.2, d + 0.8));
      const o1 = oscillateur('sine', f, t);
      const o2 = oscillateur('sine', f * 2, t);
      const o3 = oscillateur('triangle', f, t);
      const g2 = ctx.createGain();
      g2.gain.setValueAtTime(0.4, t);
      g2.gain.exponentialRampToValueAtTime(0.01, t + 0.3);
      const g3 = ctx.createGain();
      g3.gain.value = 0.15;
      o1.connect(g);
      o2.connect(g2).connect(g);
      o3.connect(g3).connect(g);
      g.connect(P.harmonie);
      for (const o of [o1, o2, o3]) o.stop(fin);
    },
    accordPiano(t, notes, d, v = 1) {
      notes.forEach((n, i) => I.piano(t + i * 0.004, n, d, v / Math.sqrt(notes.length)));
    },
    pluck(t, midi, d, v = 1, { forme = 'square', coupure = 2800, piste = 'lead' } = {}) {
      const o = oscillateur(forme, hz(midi), t);
      const lp = filtre('lowpass', coupure * 2, 2);
      lp.frequency.exponentialRampToValueAtTime(coupure * 0.4, t + Math.max(0.1, d));
      const { g, fin } = enveloppe(t, v * 0.2, 0.003, 0, Math.max(0.12, d));
      o.connect(lp).connect(g).connect(P[piste]);
      o.stop(fin);
    },
    celesta(t, midi, d, v = 1) {
      const f = hz(midi);
      const porteuse = oscillateur('sine', f, t);
      const mod = oscillateur('sine', f * 3.5, t);
      const gm = ctx.createGain();
      gm.gain.setValueAtTime(f * 2, t);
      gm.gain.exponentialRampToValueAtTime(1, t + 0.4);
      mod.connect(gm).connect(porteuse.frequency);
      const { g, fin } = enveloppe(t, v * 0.28, 0.002, 0, Math.max(0.8, d + 0.6));
      porteuse.connect(g).connect(P.lead);
      porteuse.stop(fin);
      mod.stop(fin);
    },
    marimba(t, midi, v = 1) {
      const f = hz(midi);
      const o = oscillateur('sine', f, t);
      const o4 = oscillateur('sine', f * 4, t);
      const g4 = ctx.createGain();
      g4.gain.setValueAtTime(0.3, t);
      g4.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
      const { g, fin } = enveloppe(t, v * 0.38, 0.002, 0, 0.5);
      o.connect(g);
      o4.connect(g4).connect(g);
      g.connect(P.perc);
      o.stop(fin);
      o4.stop(fin);
    },
    pizz(t, midi, v = 1) {
      const o = oscillateur('triangle', hz(midi), t);
      const o2 = oscillateur('sawtooth', hz(midi), t);
      const g2 = ctx.createGain();
      g2.gain.value = 0.25;
      const lp = filtre('lowpass', 1800, 1);
      const { g, fin } = enveloppe(t, v * 0.34, 0.002, 0, 0.35);
      o.connect(lp);
      o2.connect(g2).connect(lp);
      lp.connect(g).connect(P.harmonie);
      o.stop(fin);
      o2.stop(fin);
    },
    clavecin(t, midi, v = 1) {
      const o = oscillateur('sawtooth', hz(midi), t);
      const o2 = oscillateur('square', hz(midi) * 2, t);
      const g2 = ctx.createGain();
      g2.gain.value = 0.08;
      const hp = filtre('highpass', 500, 0.7);
      const { g, fin } = enveloppe(t, v * 0.17, 0.001, 0, 0.7);
      o.connect(hp);
      o2.connect(g2).connect(hp);
      hp.connect(g).connect(P.harmonie);
      o.stop(fin);
      o2.stop(fin);
    },
    violoncelle(t, midi, d, v = 1, depuis = null) {
      const o = oscillateur('sawtooth', hz(depuis ?? midi), t);
      if (depuis !== null && depuis !== midi) o.frequency.exponentialRampToValueAtTime(hz(midi), t + 0.15);
      const lp = filtre('lowpass', 1500, 1);
      const corps = filtre('peaking', 600, 1.5);
      corps.gain.value = 6;
      const { g, fin } = enveloppe(t, v * 0.3, 0.18, Math.max(0, d - 0.18), 0.4);
      vibrato(t, fin, 5, 12, [o]);
      o.connect(corps).connect(lp).connect(g).connect(P.lead);
      o.stop(fin);
    },
    voix(t, midi, d, v = 1, voyelle = 'a') {
      const o = oscillateur('sawtooth', hz(midi), t);
      const { g, fin } = enveloppe(t, v * 0.85, 0.06, Math.max(0, d - 0.06), 0.25);
      vibrato(t, fin, 5.5, 14, [o]);
      const somme = ctx.createGain();
      somme.gain.value = 1;
      FORMANTS[voyelle].forEach((f, k) => {
        const bp = filtre('bandpass', f, 8 + k * 2);
        const gk = ctx.createGain();
        gk.gain.value = [0.9, 0.5, 0.25][k];
        o.connect(bp).connect(gk).connect(somme);
      });
      somme.connect(g).connect(P.lead);
      o.stop(fin);
    },
    cuivre(t, midi, d, v = 1) {
      const lp = filtre('lowpass', 500, 1.2);
      lp.frequency.setValueAtTime(500, t);
      lp.frequency.exponentialRampToValueAtTime(2600, t + 0.08);
      lp.frequency.exponentialRampToValueAtTime(1400, t + 0.3);
      const { g, fin } = enveloppe(t, v * 0.22, 0.06, Math.max(0, d - 0.06), 0.2);
      for (const sens of [-1, 1]) {
        const o = oscillateur('sawtooth', hz(midi), t);
        o.detune.value = sens * 6;
        o.connect(lp);
        o.stop(fin);
      }
      lp.connect(g).connect(P.lead);
    },
    baleine(t, de, vers, d, v = 1) {
      const fin = t + d + 0.05;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(v * 0.4, t + d * 0.3);
      g.gain.setValueAtTime(v * 0.4, t + d * 0.6);
      g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      const oscs = [1, 2].map((k) => {
        const o = oscillateur('sine', hz(de) * k, t);
        o.frequency.exponentialRampToValueAtTime(hz(vers) * k, t + d * 0.7);
        o.frequency.exponentialRampToValueAtTime(hz(vers) * k * 0.94, t + d);
        const gk = ctx.createGain();
        gk.gain.value = k === 1 ? 1 : 0.2;
        o.connect(gk).connect(g);
        o.stop(fin);
        return o;
      });
      vibrato(t, fin, 3, 20, oscs, 0.4);
      g.connect(P.ambiance);
    },
    houle(t, d, v = 1) {
      const s = sourceBruit(t, d);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(v * 0.22, t + d * 0.45);
      g.gain.linearRampToValueAtTime(0.0001, t + d);
      s.connect(filtre('lowpass', 420, 0.5)).connect(g).connect(P.ambiance);
    },
  };
  return I;
}

// Joue la note du motif tombant sur ce pas, s'il y en a une.
function phrase(x, octave, jouer) {
  const i = (x.mesure % 2) * x.pasParMesure + x.s;
  const val = x.motif.notes[i];
  if (val === null || val === undefined) return;
  jouer(x.note(x.degre + val, octave), x.motif.durees[i] * x.p);
}

// --- Styles d'arrangement ---
const STYLES = {
  disco: {
    bpm: 116,
    swing: 0.06,
    motif: { densite: 0.45 },
    jouer(x) {
      const { I, s, t, p, M, degre, note, accord, mesure } = x;
      if (s % 4 === 0) I.kick(t, 0.95);
      if (s === 4 || s === 12) I.clap(t, 0.55);
      if (s % 4 === 2) I.charley(t, 0.5, true);
      else if (s % 2 === 1) I.charley(t, 0.25);
      if (s % 2 === 0) I.basse(t, note(degre, -2) + (s % 4 === 2 ? 12 : 0), p * 1.5, 0.8, { coupure: 900 });
      if ([3, 6, 11, 14].includes(s)) I.accordPiano(t, accord(degre, 0, 4), p * 1.5, s === 6 || s === 14 ? 0.6 : 0.35);
      if (s === 0) I.cordes(t, accord(degre, 1), M, 0.22);
      if (mesure % 4 >= 2) phrase(x, 1, (m, d) => I.voix(t, m, d, 0.5, 'o'));
    },
  },
  eurodisco: {
    bpm: 124,
    motif: { densite: 0.5 },
    jouer(x) {
      const { I, s, t, p, M, degre, note, accord, mesure } = x;
      if (s % 4 === 0) I.kick(t, 0.95);
      if (s === 4 || s === 12) I.clap(t, 0.5);
      if (s % 4 === 2) I.charley(t, 0.45, true);
      else if (s % 2 === 1) I.charley(t, 0.18);
      if (s % 2 === 0) I.basse(t, note(degre, -2) + (s % 4 === 2 ? 12 : 0), p * 1.4, 0.75, { coupure: 1200 });
      if (s % 4 === 0) I.accordPiano(t, accord(degre, 0, 3), p * 2.5, 0.45);
      if (s === 0) I.cordes(t, accord(degre, 1), M, 0.2);
      if (s % 2 === 0) I.celesta(t, accord(degre, 2, 4)[(s / 2) % 4], p * 2, 0.16);
      if (mesure % 4 < 2) phrase(x, 1, (m, d) => I.voix(t, m, d, 0.5, 'a'));
    },
  },
  vocaloid: {
    bpm: 150,
    motif: { densite: 0.6 },
    jouer(x) {
      const { I, s, t, p, M, degre, note, accord } = x;
      if (s === 0 || s === 10) I.kick(t, 0.9);
      if (s === 4 || s === 12) I.caisse(t, 0.6);
      I.charley(t, s % 2 ? 0.12 : 0.22);
      if (s % 2 === 0) I.basse(t, note(degre, -2), p * 1.2, 0.65, { coupure: 1400 });
      const tons = [...accord(degre, 1, 4), ...accord(degre, 2, 2)];
      I.pluck(t, tons[[0, 1, 2, 3, 4, 5, 4, 2][s % 8]], p * 0.9, 0.28);
      if (s === 0) I.nappe(t, accord(degre, 0, 4), M, 0.3, { attaque: 0.03, coupure: 2600, desaccord: 18 });
      phrase(x, 1, (m, d) => I.voix(t, m, d, 0.45, 'i'));
    },
  },
  cristal: {
    gain: 1.3,
    bpm: 96,
    pasParMesure: 20,
    reverbe: 3.4,
    jouer(x) {
      const { I, s, t, p, M, degre, note, accord, mesure, motif } = x;
      const tons = [...accord(degre, 1, 4), ...accord(degre, 2, 3)];
      if ([0, 3, 6, 8, 11, 14, 16, 18].includes(s)) I.celesta(t, tons[(s * 3 + mesure) % tons.length], p * 3, 0.35);
      if (s === 0) I.basse(t, note(degre, -1), M * 0.95, 0.45, { forme: 'sine', coupure: 400 });
      if (s === 0) I.nappe(t, accord(degre, 0, 3), M, 0.18, { forme: 'triangle', attaque: 1.2, coupure: 1200 });
      if (motif.rythme[s]) I.clic(t, 0.22);
      if (s === 0 || s === 12) I.tom(t, note(degre, -1), 0.35);
    },
  },
  desert: {
    gain: 2.2,
    bpm: 66,
    reverbe: 3.8,
    motif: { densite: 0.75, pas: 4, bas: -2, haut: 6 },
    jouer(x) {
      const { I, s, t, p, M, degre, note, accord, mesure, etat } = x;
      if (s === 0 && mesure % 2 === 0) {
        I.nappe(t, [note(degre, -1), note(degre + 4, -1), note(degre, 0)], M * 2, 0.22, { coupure: 700, attaque: 1.5, piste: 'ambiance' });
      }
      if (s === 0) I.houle(t, M, 0.5);
      phrase(x, 0, (m, d) => {
        I.violoncelle(t, m, d * 1.1, 0.6, etat.precedente ?? null);
        etat.precedente = m;
      });
      if (mesure % 4 === 3 && s % 2 === 0) I.pizz(t, [...accord(degre, 1, 3), note(degre, 2)][(s / 2) % 4], 0.25);
      if (s === 0 && mesure % 4 === 0) I.tom(t, note(degre, -2), 0.5);
    },
  },
  comedieMusicale: {
    bpm: 100,
    swing: 0.08,
    motif: { densite: 0.5 },
    jouer(x) {
      const { I, s, t, p, degre, note, accord, mesure } = x;
      if ([0, 7, 10].includes(s)) I.kick(t, 0.9);
      if (s === 4 || s === 12) I.caisse(t, 0.65);
      if (s % 2 === 0) I.charley(t, 0.25);
      if (s % 2 === 0) I.clavecin(t, accord(degre, 1, 3)[[0, 1, 2, 1][(s / 2) % 4]], 0.5);
      if ([0, 7, 10].includes(s)) I.basse(t, note(degre, -2), p * 2, 0.7, { forme: 'square', coupure: 500 });
      if (s === 14) I.cordes(t, accord(degre, 0), p * 2, 0.2);
      if (mesure % 4 === 3) phrase(x, 1, (m, d) => I.cuivre(t, m, d, 0.4));
      else if (mesure % 4 < 2) phrase(x, 0, (m, d) => I.piano(t, m, d, 0.4));
    },
  },
  rnb: {
    bpm: 72,
    swing: 0.18,
    motif: { densite: 0.3 },
    jouer(x) {
      const { I, s, t, p, M, degre, note, accord } = x;
      if ([0, 7, 10].includes(s)) I.kick(t, 0.85);
      if (s === 4 || s === 12) I.clap(t, 0.4);
      I.charley(t, 0.08 + (s % 4 === 2 ? 0.1 : 0));
      if (s === 0) I.basse(t, note(degre, -2), p * 7, 0.8, { forme: 'triangle', coupure: 500 });
      if (s === 10) I.basse(t, note(degre + 4, -2), p * 5, 0.7, { forme: 'triangle', coupure: 500 });
      if (s === 0) I.accordPiano(t, accord(degre, 0, 4), p * 6, 0.45);
      if (s === 14) I.accordPiano(t, accord(degre, 0, 4), p * 2, 0.25);
      if (s === 0) I.nappe(t, accord(degre, 1, 3), M, 0.12, { forme: 'triangle', attaque: 0.8 });
      phrase(x, 1, (m, d) => I.voix(t, m, d, 0.42, 'u'));
    },
  },
  boomBap: {
    bpm: 90,
    swing: 0.22,
    jouer(x) {
      const { I, s, t, p, M, degre, note, accord, mesure } = x;
      const k = [0, 3, 7, 10].indexOf(s);
      if (k >= 0) I.kick(t, [0.95, 0.5, 0.8, 0.7][k]);
      if (s === 4 || s === 12) I.caisse(t, 0.7);
      if (s % 2 === 0) I.charley(t, 0.22, s === 14);
      if ([0, 3, 6].includes(s)) I.piano(t, s === 3 ? note(degre + 2, 0) : note(degre, 0), p * 2, 0.5);
      if (s === 8 && mesure % 2 === 1) I.piano(t, note(degre + 4, -1), p * 4, 0.4);
      if ([0, 7, 10].includes(s)) I.basse(t, note(degre, -2), p * 3, 0.9, { forme: 'sine', coupure: 300 });
      if (s === 0) I.nappe(t, accord(degre, -1, 3), M, 0.1, { coupure: 500, attaque: 1 });
    },
  },
  orchestre: {
    gain: 2.4,
    bpm: 84,
    reverbe: 3.6,
    motif: { densite: 0.35, pas: 2 },
    jouer(x) {
      const { I, s, t, p, M, degre, note, accord, mesure } = x;
      if (s === 0) I.cordes(t, accord(degre, 0, 4), M, 0.28);
      if (s % 2 === 0) I.pizz(t, [...accord(degre, 1, 3), note(degre, 2)][[0, 1, 2, 3, 2, 1, 0, 1][s / 2]], 0.3);
      if (s === 0 || s === 8) I.violoncelle(t, note(degre, -1), p * 8, 0.4);
      if (s === 0 && mesure % 4 === 0) I.tom(t, note(degre, -2), 0.55);
      if (s === 12 && mesure % 2 === 1) I.celesta(t, note(degre + 4, 2), p * 4, 0.2);
      phrase(x, 1, (m, d) => I.violoncelle(t, m, d, 0.3));
    },
  },
  baleines: {
    gain: 2.2,
    bpm: 60,
    reverbe: 4.5,
    jouer(x) {
      const { I, s, t, M, degre, note, accord, mesure, rng } = x;
      if (s === 0) I.houle(t, M * 1.2, 0.7);
      if (s === 0 && mesure % 2 === 0) I.baleine(t, note(degre, -1), note(degre + (rng() < 0.5 ? 2 : 3), -1), M * 1.6, 0.55);
      if (s === 0 && mesure % 2 === 1) for (const o of CODAS[mesure % 3]) I.clic(t + o * M, 0.5);
      if (s === 8 && mesure % 4 === 2) I.baleine(t, note(degre + 2, 1), note(degre, 1), M * 0.8, 0.18);
      if (s === 0 && mesure % 4 === 0) I.nappe(t, accord(degre, 0, 3), M * 4, 0.1, { forme: 'sine', attaque: 3, piste: 'ambiance' });
    },
  },
  chiptune: {
    bpm: 140,
    motif: { densite: 0.55 },
    jouer(x) {
      const { I, s, t, p, degre, note, accord } = x;
      if (s % 8 === 0) I.kick(t, 0.7);
      if (s === 4 || s === 12) I.caisse(t, 0.45);
      if (s % 2 === 0) I.charley(t, 0.15);
      if (s % 2 === 0) I.pluck(t, note(degre, -2) + (s % 4 === 2 ? 12 : 0), p * 1.6, 0.9, { forme: 'triangle', coupure: 3000, piste: 'basse' });
      I.pluck(t, accord(degre, 1, 3)[s % 3] + 12, p * 0.8, 0.16, { forme: 'square', coupure: 5000, piste: 'harmonie' });
      phrase(x, 1, (m, d) => I.pluck(t, m, d, 0.55, { forme: 'square', coupure: 4000 }));
    },
  },
  ambiant: {
    bpm: 70,
    reverbe: 4.2,
    gain: 2,
    motif: { densite: 0.25, pas: 2 },
    jouer(x) {
      const { I, s, t, M, degre, note, accord, mesure } = x;
      if (s === 0 && mesure % 2 === 0) I.nappe(t, accord(degre, 0, 4), M * 2, 0.3, { forme: 'triangle', attaque: 2, coupure: 1600, piste: 'ambiance' });
      if (s === 0) I.basse(t, note(degre, -2), M * 0.9, 0.4, { forme: 'sine', coupure: 300 });
      phrase(x, 1, (m, d) => I.celesta(t, m, d * 2, 0.25));
      if (s === 8 && mesure % 4 === 1) I.houle(t, M, 0.3);
    },
  },
  symphonie: {
    gain: 1.6,
    bpm: 108,
    motif: { densite: 0.45 },
    jouer(x) {
      const { I, s, t, M, degre, note, accord, mesure } = x;
      if (s % 3 === 0) I.tom(t, note(degre + [0, 4, 2][(s / 3) % 3], -1), s === 0 ? 0.6 : 0.35);
      I.shaker(t, s % 4 === 0 ? 0.5 : 0.25);
      if (s % 8 === 0) I.kick(t, 0.7);
      const tons = [...accord(degre, 1, 3), note(degre + 1, 1), note(degre + 5, 1)];
      if (s % 2 === 0) I.marimba(t, tons[(s * 2 + mesure) % 5], 0.35);
      if (s === 0) I.cordes(t, accord(degre, 0, 4), M, 0.2);
      if (mesure % 2 === 1) phrase(x, 1, (m, d) => I.cuivre(t, m, d, 0.35));
      else phrase(x, 1, (m, d) => I.voix(t, m, d, 0.3, 'a'));
    },
  },
};

// Une session = un arrangement branché sur une sortie (contexte réel ou hors ligne).
function creerSession(ctx, sortie, oeuvre, evocation) {
  const evo = evocation ?? musiqueDe(oeuvre);
  const style = STYLES[evo.style] ?? STYLES.disco;
  const gamme = GAMMES[evo.gamme] ?? GAMMES.majeur;
  const n = gamme.length;
  const note = (degre, octave = 0) => {
    const k = Math.floor(degre / n);
    return evo.tonique + gamme[degre - k * n] + 12 * (k + octave);
  };
  const pasAccord = n === 5 ? [0, 1, 3, 4] : [0, 2, 4, 6];
  const accord = (degre, octave = 0, nb = 3) => pasAccord.slice(0, nb).map((d) => note(degre + d, octave));
  const pasParMesure = style.pasParMesure ?? 16;
  const rng = aleaGraine(hacherTexte(oeuvre.id));
  const motif = genererMotif(rng, pasParMesure, style.motif);

  const bus = ctx.createGain();
  // Les styles sans batterie sont plus calmes : on égalise le volume perçu d'une œuvre à l'autre.
  bus.gain.value = style.gain ?? 1;
  bus.connect(sortie);
  const reverbe = ctx.createConvolver();
  reverbe.buffer = impulsion(ctx, style.reverbe ?? 2.4);
  const retour = ctx.createGain();
  retour.gain.value = 0.8;
  reverbe.connect(retour).connect(bus);
  const piste = (sec, humide, pan = 0) => {
    const entree = ctx.createGain();
    const panneau = ctx.createStereoPanner();
    panneau.pan.value = pan;
    const gs = ctx.createGain();
    gs.gain.value = sec;
    const gh = ctx.createGain();
    gh.gain.value = humide;
    entree.connect(panneau);
    panneau.connect(gs).connect(bus);
    panneau.connect(gh).connect(reverbe);
    return entree;
  };
  const pistes = {
    batterie: piste(1, 0.08),
    perc: piste(0.8, 0.18, 0.25),
    basse: piste(0.9, 0.04),
    harmonie: piste(0.7, 0.45, -0.15),
    lead: piste(0.75, 0.35, 0.12),
    ambiance: piste(0.6, 0.75),
  };
  const I = creerInstruments(ctx, pistes);
  const p = 60 / style.bpm / 4;
  const etat = {};
  return {
    dureePas: p,
    bpm: style.bpm,
    jouerPas(pas, t) {
      const mesure = Math.floor(pas / pasParMesure);
      const s = pas % pasParMesure;
      const degre = evo.progression[mesure % evo.progression.length];
      const decalage = s % 2 === 1 ? (style.swing ?? 0) * p : 0;
      style.jouer({ I, s, t: t + decalage, p, M: p * pasParMesure, mesure, degre, note, accord, motif, rng, etat, pasParMesure });
    },
    fermer(t) {
      bus.gain.setTargetAtTime(0, t, 0.08);
      setTimeout(() => bus.disconnect(), 800);
    },
  };
}

// --- Lecteur partagé (un seul morceau à la fois dans tout le musée) ---
const AVANCE = 0.14; // secondes programmées à l'avance
const VOLUME = 0.55;

class Lecteur {
  constructor() {
    this.ctx = null;
    this.session = null;
    this.courant = null; // { id, titre, annee }
    this.enPause = false;
    this.proximite = 1;
    this.abonnes = new Set();
    this.instantane = { courant: null, enPause: false };
    this.horloge = null;
  }

  contexte() {
    if (!this.ctx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new Ctx();
      this.maitre = this.ctx.createGain();
      this.maitre.gain.value = VOLUME;
      this.compresseur = this.ctx.createDynamicsCompressor();
      this.compresseur.threshold.value = -16;
      this.compresseur.ratio.value = 4;
      this.analyseur = this.ctx.createAnalyser();
      this.analyseur.fftSize = 256;
      this.analyseur.smoothingTimeConstant = 0.6;
      this.maitre.connect(this.compresseur).connect(this.analyseur).connect(this.ctx.destination);
      this.donneesTemps = new Uint8Array(this.analyseur.fftSize);
      this.donneesFreq = new Uint8Array(this.analyseur.frequencyBinCount);
    }
    return this.ctx;
  }

  // À appeler pendant un geste de l'utilisateur : les navigateurs bloquent le son sinon.
  deverrouiller() {
    const ctx = this.contexte();
    if (ctx.state === 'suspended' && !this.enPause) ctx.resume().catch(() => {});
  }

  notifier() {
    this.instantane = { courant: this.courant, enPause: this.enPause };
    for (const f of this.abonnes) f();
  }

  abonner(f) {
    this.abonnes.add(f);
    return () => this.abonnes.delete(f);
  }

  lit(id) {
    return this.courant?.id === id && !this.enPause;
  }

  // evocation : arrangement imposé (films, jeux, spectacles…) ; sinon celui de l'album.
  jouer(oeuvre, evocation) {
    const ctx = this.contexte();
    if (this.courant?.id === oeuvre.id) {
      this.reprendre();
      return;
    }
    this.couperSession();
    this.session = creerSession(ctx, this.maitre, oeuvre, evocation);
    this.courant = { id: oeuvre.id, titre: oeuvre.titre, annee: oeuvre.annee };
    this.enPause = false;
    ctx.resume().catch(() => {});
    let pas = 0;
    let prochain = ctx.currentTime + 0.08;
    const session = this.session;
    const avancer = () => {
      if (this.session !== session) return;
      // Onglet en arrière-plan ou contexte gelé : on ne rattrape pas le retard d'un coup.
      if (prochain < ctx.currentTime - 0.2) prochain = ctx.currentTime + 0.02;
      while (prochain < ctx.currentTime + AVANCE) {
        session.jouerPas(pas, prochain);
        pas += 1;
        prochain += session.dureePas;
      }
    };
    avancer();
    this.horloge = setInterval(avancer, 25);
    this.notifier();
  }

  couperSession() {
    clearInterval(this.horloge);
    this.horloge = null;
    if (this.session && this.ctx) this.session.fermer(this.ctx.currentTime);
    this.session = null;
  }

  pause() {
    if (!this.courant || this.enPause) return;
    this.enPause = true;
    this.ctx?.suspend().catch(() => {});
    this.notifier();
  }

  reprendre() {
    if (!this.courant) return;
    this.enPause = false;
    this.ctx?.resume().catch(() => {});
    this.notifier();
  }

  basculer(oeuvre) {
    if (this.courant?.id === oeuvre.id) {
      if (this.enPause) this.reprendre();
      else this.pause();
    } else this.jouer(oeuvre);
  }

  arreter() {
    if (!this.courant) return;
    this.couperSession();
    this.courant = null;
    this.enPause = false;
    this.notifier();
  }

  // 0 (loin) à 1 (devant l'œuvre) : le son baisse quand on s'éloigne du présentoir.
  regler(proximite) {
    if (!this.ctx || Math.abs(proximite - this.proximite) < 0.01) return;
    this.proximite = proximite;
    this.maitre.gain.setTargetAtTime(VOLUME * proximite, this.ctx.currentTime, 0.12);
  }

  // Niveau sonore instantané (0 à 1), pour animer les enceintes.
  niveau() {
    if (!this.analyseur || !this.courant || this.enPause) return 0;
    this.analyseur.getByteTimeDomainData(this.donneesTemps);
    let somme = 0;
    for (const v of this.donneesTemps) somme += ((v - 128) / 128) ** 2;
    return Math.min(1, Math.sqrt(somme / this.donneesTemps.length) * 3.2);
  }

  // Énergie de n bandes de fréquence (0 à 1), pour l'égaliseur.
  spectre(n, sortie) {
    if (!this.analyseur || !this.courant || this.enPause) return sortie.fill(0);
    this.analyseur.getByteFrequencyData(this.donneesFreq);
    const max = this.donneesFreq.length * 0.7;
    for (let i = 0; i < n; i++) {
      const a = Math.floor((i / n) ** 1.6 * max);
      const b = Math.max(a + 1, Math.floor(((i + 1) / n) ** 1.6 * max));
      let s = 0;
      for (let k = a; k < b; k++) s += this.donneesFreq[k];
      sortie[i] = s / (b - a) / 255;
    }
    return sortie;
  }
}

let lecteurUnique = null;
export function lecteur() {
  if (!lecteurUnique) lecteurUnique = new Lecteur();
  return lecteurUnique;
}

// Rendu hors ligne d'un extrait (tests) : renvoie le niveau RMS du mixage.
export async function rendreExtrait(oeuvre, secondes = 4) {
  const ctx = new OfflineAudioContext(2, Math.floor(44100 * secondes), 44100);
  const maitre = ctx.createGain();
  maitre.gain.value = VOLUME;
  maitre.connect(ctx.destination);
  const session = creerSession(ctx, maitre, oeuvre);
  for (let pas = 0, t = 0.05; t < secondes; pas++, t += session.dureePas) session.jouerPas(pas, t);
  const tampon = await ctx.startRendering();
  const d = tampon.getChannelData(0);
  let somme = 0;
  let crete = 0;
  for (const v of d) {
    somme += v * v;
    crete = Math.max(crete, Math.abs(v));
  }
  return { rms: Math.sqrt(somme / d.length), crete };
}
