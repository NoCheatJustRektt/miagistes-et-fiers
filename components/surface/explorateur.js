// Explorateur en combinaison spatiale, entièrement procédural.
// Membres en deux segments (genoux, coudes), visière dorée, sac de survie, gants et bottes.
// Il regarde vers +Z local ; sa taille est d'environ 1,8 m. Client uniquement.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { contourner } from './materiaux';

const capsule = (r, l, seg = 10) => new THREE.CapsuleGeometry(r, l, 4, seg);

// Profil de révolution du buste : hanches, taille marquée, poitrine plus large, épaules arrondies.
function geometrieBuste() {
  const profil = [
    [0.0, -0.02],
    [0.25, 0.0],
    [0.29, 0.08],
    [0.27, 0.22],
    [0.3, 0.38],
    [0.33, 0.52],
    [0.31, 0.62],
    [0.22, 0.7],
    [0.13, 0.73],
    [0.0, 0.74],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  const geo = new THREE.LatheGeometry(profil, 20);
  geo.scale(1, 1, 0.78);
  return geo;
}

export function creerExplorateur(biome, mat) {
  const racine = new THREE.Group();
  racine.name = 'Explorateur';

  const tissu = mat('#eef1f6', { rugosite: 0.8 });
  const tissuOmbre = mat('#d6dbe4', { rugosite: 0.85 });
  const gris = mat('#7d8696', { rugosite: 0.5, metal: 0.4 });
  const sombre = mat('#3a404c', { rugosite: 0.6, metal: 0.3 });
  const accent = mat(biome.accent, { rugosite: 0.4, emissif: biome.accent, intensite: 0.45 });
  const visiere = mat('#c8952e', { rugosite: 0.08, metal: 1, emissif: '#4a2a08', intensite: 0.4 });
  const voyantVert = mat('#5cff9a', { emissif: '#5cff9a', intensite: 2 });
  const voyantRouge = mat('#ff5a5a', { emissif: '#ff5a5a', intensite: 2 });
  const voyantEteint = mat('#2a3038', { rugosite: 0.5 });

  const ajouter = (parent, geo, m, x = 0, y = 0, z = 0) => {
    const o = new THREE.Mesh(geo, m);
    o.position.set(x, y, z);
    o.castShadow = true;
    parent.add(o);
    return o;
  };

  // Le bassin porte tout le haut du corps (il oscille pendant la marche).
  const bassin = new THREE.Group();
  bassin.position.y = 0.92;
  racine.add(bassin);

  // --- Buste ---
  const buste = new THREE.Group();
  bassin.add(buste);
  ajouter(buste, geometrieBuste(), tissu, 0, 0.02, 0);
  ajouter(buste, new THREE.TorusGeometry(0.27, 0.035, 8, 28), accent, 0, 0.06, 0).rotation.x = Math.PI / 2;
  // Poches de ceinture.
  for (const x of [-0.17, 0.17]) ajouter(buste, new RoundedBoxGeometry(0.11, 0.09, 0.06, 2, 0.02), gris, x, 0.07, 0.22);
  // Plastron de commandes : trois voyants.
  ajouter(buste, new RoundedBoxGeometry(0.26, 0.16, 0.06, 2, 0.02), gris, 0, 0.42, 0.25);
  const voyants = [-0.07, 0, 0.07].map((x, i) => {
    const v = ajouter(buste, new THREE.SphereGeometry(0.022, 8, 6), i === 1 ? voyantRouge : voyantVert, x, 0.44, 0.285);
    v.castShadow = false;
    return v;
  });
  // Col rigide où se fixe le casque.
  ajouter(buste, new THREE.TorusGeometry(0.17, 0.045, 8, 24), gris, 0, 0.73, 0).rotation.x = Math.PI / 2;

  // --- Sac de survie ---
  const sac = new THREE.Group();
  sac.position.set(0, 0.42, -0.27);
  buste.add(sac);
  ajouter(sac, new RoundedBoxGeometry(0.5, 0.56, 0.2, 3, 0.05), tissuOmbre);
  for (const x of [-0.13, 0.13]) ajouter(sac, new THREE.CapsuleGeometry(0.065, 0.32, 4, 10), gris, x, 0.02, -0.12);
  ajouter(sac, new THREE.BoxGeometry(0.06, 0.4, 0.02), accent, 0, 0.02, 0.105 - 0.22);
  // Tuyau entre le sac et le plastron.
  const tuyau = ajouter(sac, new THREE.TorusGeometry(0.2, 0.022, 6, 16, Math.PI * 0.9), sombre, 0.27, 0.12, 0.2);
  tuyau.rotation.set(0, Math.PI / 2, 0.2);

  // --- Casque ---
  const tete = new THREE.Group();
  tete.position.y = 0.95;
  buste.add(tete);
  ajouter(tete, new THREE.SphereGeometry(0.3, 28, 20), tissu);
  // Visière : calotte centrée sur l'avant du casque (phi = π/2 correspond à +Z).
  ajouter(tete, new THREE.SphereGeometry(0.262, 28, 16, Math.PI * 0.16, Math.PI * 0.68, Math.PI * 0.24, Math.PI * 0.42), visiere, 0, -0.01, 0.055);
  // Liseré autour de la visière.
  const lisere = ajouter(tete, new THREE.TorusGeometry(0.205, 0.018, 8, 36), gris, 0, -0.005, 0.215);
  lisere.scale.set(1.12, 0.86, 1);
  for (const x of [-0.29, 0.29]) {
    const oreille = ajouter(tete, new THREE.CylinderGeometry(0.07, 0.07, 0.06, 16), gris, x, 0, 0);
    oreille.rotation.z = Math.PI / 2;
  }
  // Lampe frontale et antenne au voyant clignotant.
  const lampe = ajouter(tete, new THREE.CylinderGeometry(0.035, 0.04, 0.08, 10), mat('#fff6d8', { emissif: '#fff6d8', intensite: 1.5 }), 0.24, 0.14, 0.13);
  lampe.rotation.x = Math.PI / 2;
  ajouter(tete, new THREE.CylinderGeometry(0.008, 0.008, 0.26, 6), gris, -0.17, 0.32, -0.08);
  const balise = ajouter(tete, new THREE.SphereGeometry(0.026, 8, 6), voyantRouge, -0.17, 0.46, -0.08);
  balise.castShadow = false;

  // --- Membres ---
  // pivot (épaule / hanche) -> segment haut -> articulation (coude / genou) -> segment bas -> extrémité.
  const membre = (parent, x, y, { rHaut, lHaut, rBas, lBas, epaulette }) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, 0);
    parent.add(pivot);
    ajouter(pivot, capsule(rHaut, lHaut), tissu, 0, -(lHaut / 2 + rHaut * 0.5), 0);
    if (epaulette) ajouter(pivot, new THREE.SphereGeometry(rHaut * 1.45, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), accent, 0, 0.01, 0);
    const articulation = new THREE.Group();
    articulation.position.y = -(lHaut + rHaut * 1.1);
    pivot.add(articulation);
    ajouter(articulation, new THREE.SphereGeometry(rBas * 1.12, 12, 8), tissuOmbre);
    ajouter(articulation, capsule(rBas, lBas), tissu, 0, -(lBas / 2 + rBas * 0.6), 0);
    return { pivot, articulation, bout: -(lBas + rBas * 1.4) };
  };

  const brasG = membre(buste, -0.37, 0.58, { rHaut: 0.085, lHaut: 0.2, rBas: 0.078, lBas: 0.18, epaulette: true });
  const brasD = membre(buste, 0.37, 0.58, { rHaut: 0.085, lHaut: 0.2, rBas: 0.078, lBas: 0.18, epaulette: true });
  for (const b of [brasG, brasD]) {
    const manchette = ajouter(b.articulation, new THREE.TorusGeometry(0.08, 0.022, 6, 16), accent, 0, b.bout + 0.06, 0);
    manchette.rotation.x = Math.PI / 2;
    const gant = ajouter(b.articulation, new THREE.SphereGeometry(0.085, 12, 10), gris, 0, b.bout - 0.02, 0.01);
    gant.scale.set(0.9, 1.15, 0.8);
  }

  const jambeG = membre(bassin, -0.14, -0.02, { rHaut: 0.11, lHaut: 0.3, rBas: 0.1, lBas: 0.27 });
  const jambeD = membre(bassin, 0.14, -0.02, { rHaut: 0.11, lHaut: 0.3, rBas: 0.1, lBas: 0.27 });
  for (const j of [jambeG, jambeD]) {
    const botte = ajouter(j.articulation, new RoundedBoxGeometry(0.2, 0.16, 0.32, 2, 0.05), sombre, 0, j.bout + 0.02, 0.05);
    botte.castShadow = true;
    ajouter(j.articulation, new THREE.BoxGeometry(0.21, 0.03, 0.33), accent, 0, j.bout - 0.055, 0.05);
    const genouillere = ajouter(j.articulation, new THREE.SphereGeometry(0.075, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2), gris, 0, 0, 0.06);
    genouillere.rotation.x = Math.PI / 2;
  }

  if (biome.toon) contourner(racine, 0.02);

  let phase = 0;
  let marcheLissee = 0;
  return {
    objet: racine,
    // vitesse en m/s, dt en s, t : temps des animations décoratives.
    animer(vitesse, dt, t) {
      marcheLissee += (Math.min(1, vitesse / 6) - marcheLissee) * Math.min(1, dt * 8);
      const m = marcheLissee;
      const course = Math.min(1, Math.max(0, (vitesse - 6) / 4));
      phase += dt * (1.5 + vitesse * 1.35);
      const s = Math.sin(phase);
      const c = Math.cos(phase);
      const amplitude = 0.55 + course * 0.25;

      // Jambes : balancement de hanche, genou qui plie quand la jambe revient vers l'avant.
      jambeG.pivot.rotation.x = s * amplitude * m;
      jambeD.pivot.rotation.x = -s * amplitude * m;
      jambeG.articulation.rotation.x = Math.max(0, -c) * 0.9 * m + 0.05;
      jambeD.articulation.rotation.x = Math.max(0, c) * 0.9 * m + 0.05;

      // Bras opposés aux jambes, coudes légèrement fléchis (plus en courant).
      brasG.pivot.rotation.x = -s * amplitude * 0.8 * m;
      brasD.pivot.rotation.x = s * amplitude * 0.8 * m;
      brasG.pivot.rotation.z = -0.12 - 0.05 * (1 - m);
      brasD.pivot.rotation.z = 0.12 + 0.05 * (1 - m);
      brasG.articulation.rotation.x = -(0.25 + 0.5 * course) * m - 0.15 * (1 - m);
      brasD.articulation.rotation.x = -(0.25 + 0.5 * course) * m - 0.15 * (1 - m);

      // Corps : rebond à faible gravité, torsion du buste, légère inclinaison en avant en courant.
      bassin.position.y = 0.92 + Math.abs(s) * 0.07 * m + Math.sin(t * 1.6) * 0.008 * (1 - m);
      buste.rotation.y = s * 0.12 * m;
      buste.rotation.x = 0.06 * m + 0.1 * course;
      buste.scale.setScalar(1 + Math.sin(t * 1.6) * 0.008 * (1 - m));
      tete.rotation.y = Math.sin(t * 0.45) * 0.35 * (1 - m);
      tete.rotation.x = -buste.rotation.x * 0.7;

      // Voyants du plastron et balise de l'antenne.
      const pas = Math.floor(t * 2.5);
      voyants.forEach((v, i) => {
        v.material = (pas + i) % 3 === 0 ? voyantEteint : i === 1 ? voyantRouge : voyantVert;
      });
      balise.visible = t % 1.4 < 0.15;
    },
  };
}
