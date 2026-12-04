// Carte de la surface d'une planète, en mètres. Module pur (testable sous Node).
//
//   - le vaisseau est posé au centre, sur une aire d'atterrissage plate ;
//   - les œuvres sont exposées le long d'un sentier circulaire, tournées vers le sentier ;
//   - le relief est aplani sur l'aire, le sentier et devant chaque présentoir, et monte vers l'horizon ;
//   - au-delà de rayonLointain, les grands décors ferment le paysage.
import { fbm2, aleatoire } from './bruit.js';

export const RAYON_AIRE = 7;
const LARGEUR_SENTIER = 3.2;

export function disposerSurface(nbOeuvres, graine = 1) {
  const rayonExpo = Math.max(17, nbOeuvres * 2.9);
  const rayonSentier = rayonExpo - 3;
  const rayonLointain = rayonExpo + 11;
  const rayonMonde = rayonLointain + 22;

  // Première œuvre juste devant le point de départ (sud), puis dans le sens horaire.
  const expositions = Array.from({ length: nbOeuvres }, (_, i) => {
    const angle = Math.PI / 2 + (i / Math.max(1, nbOeuvres)) * Math.PI * 2 + 0.35;
    const x = Math.cos(angle) * rayonExpo;
    const z = Math.sin(angle) * rayonExpo;
    // Face avant (+Z local) tournée vers le centre.
    return { index: i, x, z, rotY: Math.atan2(-x, -z), angle };
  });

  return {
    rayonExpo,
    rayonSentier,
    rayonLointain,
    rayonMonde,
    expositions,
    vaisseau: { x: 0, z: 0, rotY: 0 },
    depart: { x: 0, z: RAYON_AIRE + 4, rotY: 0 },
    graine,
  };
}

const lisse = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// Fonction de hauteur du sol : la même sert à construire le terrain et à poser l'explorateur.
export function creerRelief(carte, amplitude, { paliers = 0 } = {}) {
  const { rayonSentier, expositions, graine } = carte;
  return (x, z) => {
    const r = Math.hypot(x, z);
    let h = (fbm2(x * 0.045, z * 0.045, graine) - 0.45) * amplitude * 2.2;
    h += (fbm2(x * 0.16, z * 0.16, graine + 7) - 0.5) * amplitude * 0.35;
    // Montagnes vers l'horizon.
    h += lisse(rayonSentier + 18, rayonSentier + 60, r) * amplitude * 3.5 * fbm2(x * 0.03, z * 0.03, graine + 3);
    let plat = 1 - lisse(RAYON_AIRE, RAYON_AIRE + 5, r);
    plat = Math.max(plat, 1 - lisse(LARGEUR_SENTIER, LARGEUR_SENTIER + 4, Math.abs(r - rayonSentier)));
    for (const p of expositions) {
      const e = p.emprise ?? 3;
      plat = Math.max(plat, 1 - lisse(e, e + 4, Math.hypot(x - p.x, z - p.z)));
    }
    h *= 1 - plat;
    if (paliers > 0) h = Math.round(h / paliers) * paliers;
    return h;
  };
}

// Emplacements libres pour les décors : hors de l'aire, du sentier et des présentoirs.
export function emplacementsLibres(carte, nombre, { rayonMin = RAYON_AIRE + 4, rayonMax, marge = 4, graine = 0 } = {}) {
  const alea = aleatoire(carte.graine * 31 + graine);
  const max = rayonMax ?? carte.rayonMonde + 20;
  const reperes = carte.expositions;
  const pris = [];
  const resultat = [];
  for (let essai = 0; essai < nombre * 30 && resultat.length < nombre; essai++) {
    const angle = alea() * Math.PI * 2;
    const r = rayonMin + Math.sqrt(alea()) * (max - rayonMin);
    const x = Math.cos(angle) * r;
    const z = Math.sin(angle) * r;
    if (Math.abs(r - carte.rayonSentier) < LARGEUR_SENTIER + marge * 0.6) continue;
    if (reperes.some((p) => Math.hypot(x - p.x, z - p.z) < marge + (p.emprise ?? 3))) continue;
    if (pris.some((p) => Math.hypot(x - p.x, z - p.z) < marge)) continue;
    pris.push({ x, z });
    resultat.push({ x, z, r, angle, alea: alea(), alea2: alea(), alea3: alea() });
  }
  return resultat;
}
