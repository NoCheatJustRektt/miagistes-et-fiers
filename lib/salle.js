// Disposition d'une salle, en mètres. Salle centrée en (0, 0), sol à y=0, entrée côté +Z.
// Module pur (pas de Three.js) pour pouvoir le tester sous Node.

export const DALLE = 4;
export const HAUTEUR_SOCLE = 1.1;
export const PAS_SOCLES = 3.2;
export const DEMI_SOCLE = 0.45;
const DECALAGE_PORTE = 0.2;

const multipleDe4 = (v) => Math.max(12, DALLE * Math.ceil(v / DALLE));

// rotY : orientation d'un objet qui regarde vers +Z au repos.
const VERS_PLUS_X = Math.PI / 2;
const VERS_MOINS_X = -Math.PI / 2;

// nbOeuvres, nbPortes -> { largeur, profondeur, dalles, murs, piliers, expositions, portes, banc, depart }
export function disposerSalle(nbOeuvres, nbPortes) {
  const lignes = Math.ceil(nbOeuvres / 2);
  const parMur = Math.ceil(nbPortes / 2);
  const largeur = DALLE * Math.max(3, parMur);
  const profondeur = multipleDe4(lignes * PAS_SOCLES + DALLE);
  const demiL = largeur / 2;
  const demiP = profondeur / 2;

  const dalles = [];
  for (let x = -demiL + DALLE / 2; x < demiL; x += DALLE) {
    for (let z = -demiP + DALLE / 2; z < demiP; z += DALLE) dalles.push({ x, z });
  }

  // Face décorée de chaque module tournée vers l'intérieur de la salle.
  const murs = [];
  for (let x = -demiL + DALLE / 2; x < demiL; x += DALLE) {
    murs.push({ x, z: -demiP, rotY: 0 }, { x, z: demiP, rotY: Math.PI });
  }
  for (let z = -demiP + DALLE / 2; z < demiP; z += DALLE) {
    murs.push({ x: -demiL, z, rotY: VERS_PLUS_X }, { x: demiL, z, rotY: VERS_MOINS_X });
  }

  const piliers = [
    { x: -demiL, z: -demiP },
    { x: demiL, z: -demiP },
    { x: -demiL, z: demiP },
    { x: demiL, z: demiP },
  ];

  // Allée centrale : socles de part et d'autre, cadres tournés vers l'allée.
  const x = Math.min(demiL - 2, 4);
  const expositions = [];
  for (let i = 0; i < nbOeuvres; i++) {
    const gauche = i % 2 === 0;
    expositions.push({
      index: i,
      x: gauche ? -x : x,
      z: (Math.floor(i / 2) - (lignes - 1) / 2) * PAS_SOCLES,
      rotY: gauche ? VERS_PLUS_X : VERS_MOINS_X,
    });
  }

  // Portes sur les deux petits murs, centrées par mur ; le fond reçoit la première moitié.
  const portes = [];
  const emplacements = largeur / DALLE;
  const repartir = (indices, zMur, rotY) => {
    const debut = Math.floor((emplacements - indices.length) / 2);
    indices.forEach((index, k) => {
      const sens = rotY === 0 ? 1 : -1;
      portes.push({
        index,
        x: -demiL + DALLE / 2 + (debut + k) * DALLE,
        z: zMur + sens * DECALAGE_PORTE,
        rotY,
      });
    });
  };
  const toutes = Array.from({ length: nbPortes }, (_, i) => i);
  repartir(toutes.slice(0, parMur), -demiP, 0);
  repartir(toutes.slice(parMur), demiP, Math.PI);

  const banc = largeur >= 12 && profondeur >= 12 ? { x: 0, z: 0, rotY: Math.PI / 2 } : null;

  return {
    largeur,
    profondeur,
    dalles,
    murs,
    piliers,
    expositions,
    portes,
    banc,
    depart: { x: 0, z: demiP - 2.5 },
  };
}
