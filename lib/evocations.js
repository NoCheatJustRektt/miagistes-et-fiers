// Évocations des œuvres : de quoi les faire vivre dans le musée sans reproduire l'original.
// Les pochettes, les enregistrements et les sculptures contemporaines sont protégés par le droit
// d'auteur : on compose donc des évocations originales (musique synthétisée en direct dans l'esprit
// de l'album, pochette générative, sculpture 3D interprétée). Module pur (données).

// Musique : style d'arrangement (voir components/surface/musique.js), tonique (note MIDI),
// gamme, progression d'accords (degrés de la gamme) et pochette générative.
export const MUSIQUES = {
  'hatsune-miku': {
    style: 'vocaloid',
    tonique: 61,
    gamme: 'majeur',
    progression: [0, 4, 5, 3],
    ambiance: 'Pop électronique pétillante portée par une voix de synthèse',
    pochette: { motif: 'ondes', couleurs: ['#071a24', '#39d0c6', '#ff5fa2', '#e8fbff'] },
  },
  biophilia: {
    style: 'cristal',
    tonique: 62,
    gamme: 'dorien',
    progression: [0, 3, 1, 4],
    ambiance: 'Célesta cristallin en cinq temps, comme une structure qui pousse',
    pochette: { motif: 'cristal', couleurs: ['#120a2e', '#8a5cff', '#45f0ff', '#ffe0f7'] },
  },
  journey: {
    style: 'desert',
    tonique: 62,
    gamme: 'dorien',
    progression: [0, 3, 4, 0],
    ambiance: 'Violoncelle solitaire sur un bourdon de sable chaud',
    pochette: { motif: 'dunes', couleurs: ['#2b0f0a', '#e8833a', '#f6c86b', '#fff3d6'] },
  },
  'random-access-memories': {
    style: 'disco',
    tonique: 57,
    gamme: 'dorien',
    progression: [0, 3, 6, 4],
    ambiance: 'Disco-funk joué « comme en studio », basse ronde et voix robotique',
    pochette: { motif: 'chrome', couleurs: ['#050505', '#d9b45a', '#c0c6cf', '#fff7dc'] },
  },
  hamilton: {
    style: 'comedieMusicale',
    tonique: 58,
    gamme: 'mineur',
    progression: [0, 5, 2, 6],
    ambiance: 'Rythmique hip-hop et clavecin d’époque',
    pochette: { motif: 'etoile', couleurs: ['#0f0d0a', '#d9a13a', '#f4e3b5', '#8a1d1d'] },
  },
  lemonade: {
    style: 'rnb',
    tonique: 55,
    gamme: 'mineur',
    progression: [0, 5, 3, 4],
    ambiance: 'R&B lent et chaud, claquements de doigts',
    pochette: { motif: 'agrume', couleurs: ['#1a1405', '#f5d33a', '#fff6c2', '#2b2b2b'] },
  },
  damn: {
    style: 'boomBap',
    tonique: 53,
    gamme: 'mineur',
    progression: [0, 0, 5, 4],
    ambiance: 'Rap introspectif : batterie boom-bap et piano sombre',
    pochette: { motif: 'typo', couleurs: ['#f4f1ea', '#c8102e', '#111111', '#ffffff'] },
  },
  elbphilharmonie: {
    style: 'orchestre',
    tonique: 60,
    gamme: 'majeur',
    progression: [0, 5, 3, 4],
    ambiance: 'Cordes et pizzicati qui résonnent sous une vague de verre',
    pochette: { motif: 'vague', couleurs: ['#0b1b33', '#7fb8e6', '#e6f2ff', '#b5533c'] },
  },
  'abba-voyage': {
    style: 'eurodisco',
    tonique: 62,
    gamme: 'majeur',
    progression: [0, 5, 3, 4],
    ambiance: 'Euro-disco scintillant, piano et cordes brillantes',
    pochette: { motif: 'paillettes', couleurs: ['#14062b', '#c77dff', '#ffd6ff', '#7fdbff'] },
  },
  'chant-des-cachalots': {
    style: 'baleines',
    tonique: 45,
    gamme: 'pentatonique',
    progression: [0, 3],
    ambiance: 'Codas de cachalots, chants graves et houle',
    pochette: { motif: 'sonar', couleurs: ['#020c1b', '#0f4c75', '#3bb6e0', '#e0f7ff'] },
  },
  'symphonie-cent-villes': {
    style: 'symphonie',
    tonique: 60,
    gamme: 'mixolydien',
    progression: [0, 6, 3, 0],
    ambiance: 'Orchestre et percussions du monde en polyrythmie',
    pochette: { motif: 'globe', couleurs: ['#0d1321', '#f4a259', '#5b8e7d', '#f4e285'] },
  },
};

const STYLES_REPLI = ['disco', 'rnb', 'cristal', 'orchestre', 'eurodisco', 'boomBap'];
const MOTIFS_REPLI = ['ondes', 'cristal', 'vague', 'paillettes', 'globe', 'typo'];

export function hacherTexte(texte) {
  let h = 2166136261;
  for (const c of String(texte)) {
    h ^= c.codePointAt(0);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// Toute œuvre exposée sur la planète Musique a une évocation, même sans entrée dédiée.
export function musiqueDe(oeuvre) {
  if (MUSIQUES[oeuvre.id]) return MUSIQUES[oeuvre.id];
  const h = hacherTexte(oeuvre.id);
  return {
    style: STYLES_REPLI[h % STYLES_REPLI.length],
    tonique: 55 + (h % 9),
    gamme: h % 2 ? 'mineur' : 'majeur',
    progression: [0, 5, 3, 4],
    ambiance: 'Évocation musicale',
    pochette: { motif: MOTIFS_REPLI[(h >> 3) % MOTIFS_REPLI.length], couleurs: ['#101426', '#7fb2ff', '#ffcf5a', '#f2f2f2'] },
  };
}

// Sculpture : chaque œuvre a sa construction 3D (components/surface/sculptures.js).
export const SCULPTURES = {
  'cloud-gate': 'miroir',
  'sunflower-seeds': 'graines',
  'ice-watch': 'glace',
  'arc-de-triomphe-empaquete': 'empaquete',
  mycelia: 'mycelium',
  'pavillon-regolithe': 'regolithe',
  recif: 'recif',
  'l-oubli': 'oubli',
};

export const sculptureDe = (oeuvre) => SCULPTURES[oeuvre.id] ?? 'abstraite';

// Bande-son des autres disciplines (films, jeux, installations, spectacles) : même moteur génératif.
// null = l'œuvre se vit en silence (c'est voulu).
const SONS = {
  avatar: { style: 'ambiant', tonique: 57, gamme: 'dorien' },
  flow: { style: 'desert', tonique: 60, gamme: 'dorien' },
  parasite: { style: 'orchestre', tonique: 57, gamme: 'mineur' },
  'anatomie-chute': { style: 'ambiant', tonique: 55, gamme: 'mineur' },
  'spider-verse': { style: 'boomBap', tonique: 58, gamme: 'mineur' },
  'persepolis-film': { style: 'orchestre', tonique: 62, gamme: 'mineur' },
  silence: null,
  archipel: { style: 'symphonie', tonique: 60, gamme: 'mixolydien' },
  minecraft: { style: 'ambiant', tonique: 60, gamme: 'majeur' },
  'breath-of-the-wild': { style: 'cristal', tonique: 64, gamme: 'majeur' },
  'outer-wilds': { style: 'desert', tonique: 55, gamme: 'mixolydien' },
  hades: { style: 'chiptune', tonique: 57, gamme: 'mineur', progression: [0, 5, 6, 4] },
  'gaia-commune': { style: 'chiptune', tonique: 60, gamme: 'majeur' },
  'teamlab-borderless': { style: 'cristal', tonique: 64, gamme: 'majeur' },
  unsupervised: { style: 'ambiant', tonique: 57, gamme: 'dorien' },
  everydays: { style: 'chiptune', tonique: 62, gamme: 'dorien' },
  constellations: { style: 'cristal', tonique: 60, gamme: 'mixolydien' },
  'musee-sans-murs': { style: 'orchestre', tonique: 60, gamme: 'majeur' },
  'edmond-de-belamy': { style: 'ambiant', tonique: 53, gamme: 'mineur' },
  'hockney-ipad': { style: 'ambiant', tonique: 62, gamme: 'majeur' },
  'l-oubli': { style: 'ambiant', tonique: 50, gamme: 'mineur' },
  'artist-is-present': null,
  'the-hill-we-climb': { style: 'ambiant', tonique: 57, gamme: 'majeur' },
  'ouverture-jo-paris': { style: 'orchestre', tonique: 62, gamme: 'majeur' },
  equilibres: { style: 'orchestre', tonique: 57, gamme: 'dorien' },
};
const SONS_DISCIPLINE = { Cinéma: 'orchestre', 'Jeu vidéo': 'chiptune', 'Art numérique': 'ambiant', 'Spectacle vivant': 'orchestre' };

export function sonDe(oeuvre, discipline) {
  if (oeuvre.id in SONS) {
    const s = SONS[oeuvre.id];
    return s && { progression: [0, 5, 3, 4], ...s };
  }
  if (MUSIQUES[oeuvre.id]) return MUSIQUES[oeuvre.id];
  const style = SONS_DISCIPLINE[discipline];
  if (!style) return null;
  const h = hacherTexte(oeuvre.id);
  return { style, tonique: 55 + (h % 9), gamme: h % 2 ? 'mineur' : 'majeur', progression: [0, 5, 3, 4] };
}
