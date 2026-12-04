// Carte de la galaxie : une spirale à deux bras, en unités de scène.
// Le temps s'enroule depuis le cœur : les disciplines aux œuvres les plus anciennes (année moyenne)
// sont près du centre, celles tournées vers 2046 sur les bords.
// Module pur (pas de Three.js) pour pouvoir le tester sous Node.

export const RAYON_NOYAU = 120;
export const RAYON_GALAXIE = 900;
// Au-delà, le vaisseau est doucement ramené vers la galaxie.
export const LIMITE_VOL = 1500;

const RAYON_PLANETES_MIN = 200;
const RAYON_PLANETES_MAX = 740;
const ENROULEMENT = 2.1;

// Spirale logarithmique : angle d'un bras (0 ou 1) au rayon r.
export const angleSpirale = (r, bras) => bras * Math.PI + ENROULEMENT * Math.log(r / RAYON_NOYAU);

// planetes -> Map(id -> { x, y, z })
export function placerPlanetes(planetes) {
  const triees = [...planetes].sort(
    (a, b) => a.anneeMoyenne - b.anneeMoyenne || a.nom.localeCompare(b.nom, 'fr'),
  );
  const n = triees.length;
  const positions = new Map();
  triees.forEach((p, i) => {
    const t = n > 1 ? i / (n - 1) : 0.5;
    const r = RAYON_PLANETES_MIN + t * (RAYON_PLANETES_MAX - RAYON_PLANETES_MIN);
    const theta = angleSpirale(r, i % 2);
    positions.set(p.id, {
      x: Math.cos(theta) * r,
      y: Math.sin(i * 2.4) * 16,
      z: Math.sin(theta) * r,
    });
  });
  return positions;
}
