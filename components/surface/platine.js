// Présentoir de la planète Musique : console, platine vinyle, enceintes et pochette géante.
// Au repos, la pochette montre son verso ; quand on lance l'écoute, elle se retourne, le disque tourne,
// le bras se pose et l'égaliseur suit la musique (lib/musique.js). Regarde vers +Z local. Client uniquement.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { canvasPochette } from '@/lib/pochettes';
import { musiqueDe } from '@/lib/evocations';
import { lecteur } from '@/lib/musique';
import { courber } from './materiaux';

const NB_BANDES = 16;
const TOURS_PAR_SECONDE = 33.3 / 60;

const texture = (canvas) => {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
};

// Face supérieure du disque : sillons concentriques et étiquette centrale tirée de la pochette.
function textureVinyle(pochette) {
  const T = 512;
  const c = document.createElement('canvas');
  c.width = T;
  c.height = T;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#0c0c0e';
  ctx.fillRect(0, 0, T, T);
  for (let r = T * 0.49; r > T * 0.18; r -= 1.6) {
    ctx.strokeStyle = `rgba(255,255,255,${0.025 + 0.04 * Math.abs(Math.sin(r * 0.21))})`;
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.arc(T / 2, T / 2, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Plages entre les morceaux.
  for (const r of [0.44, 0.37, 0.3, 0.24]) {
    ctx.strokeStyle = 'rgba(0,0,0,0.9)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(T / 2, T / 2, r * T, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Reflet en éventail, comme sous une lampe.
  const g = ctx.createConicGradient(0.6, T / 2, T / 2);
  g.addColorStop(0, 'rgba(255,255,255,0.13)');
  g.addColorStop(0.08, 'rgba(255,255,255,0)');
  g.addColorStop(0.5, 'rgba(255,255,255,0.1)');
  g.addColorStop(0.58, 'rgba(255,255,255,0)');
  g.addColorStop(1, 'rgba(255,255,255,0.13)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(T / 2, T / 2, T * 0.49, 0, Math.PI * 2);
  ctx.arc(T / 2, T / 2, T * 0.18, 0, Math.PI * 2, true);
  ctx.fill();
  ctx.save();
  ctx.beginPath();
  ctx.arc(T / 2, T / 2, T * 0.17, 0, Math.PI * 2);
  ctx.clip();
  ctx.drawImage(pochette, T * 0.33, T * 0.33, T * 0.34, T * 0.34);
  ctx.restore();
  ctx.fillStyle = '#d8d8d8';
  ctx.beginPath();
  ctx.arc(T / 2, T / 2, T * 0.012, 0, Math.PI * 2);
  ctx.fill();
  return texture(c);
}

// Verso de la pochette : carton sombre, usure circulaire du disque, titre et liste des faces.
function textureVerso(oeuvre, couleurs) {
  const T = 512;
  const c = document.createElement('canvas');
  c.width = T;
  c.height = T;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#16131c';
  ctx.fillRect(0, 0, T, T);
  ctx.strokeStyle = 'rgba(255,255,255,0.07)';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(T / 2, T / 2, T * 0.43, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = couleurs[1];
  ctx.fillRect(T * 0.08, T * 0.1, T * 0.84, 6);
  ctx.fillStyle = '#f2f2f2';
  ctx.font = '700 34px system-ui, sans-serif';
  ctx.fillText('Face A', T * 0.08, T * 0.2);
  ctx.fillStyle = 'rgba(242,242,242,0.55)';
  for (let i = 0; i < 6; i++) ctx.fillRect(T * 0.08, T * 0.26 + i * 30, T * (0.35 + ((i * 37) % 30) / 100), 10);
  ctx.fillStyle = '#f2f2f2';
  ctx.font = '700 34px system-ui, sans-serif';
  ctx.fillText(String(oeuvre.annee), T * 0.08, T * 0.86);
  ctx.font = '500 24px system-ui, sans-serif';
  ctx.fillText('♪ Entrée pour écouter', T * 0.08, T * 0.92);
  return texture(c);
}

export function creerPlatine(oeuvre, mat, biome) {
  const g = new THREE.Group();
  const { pochette: style } = musiqueDe(oeuvre);
  const accent = style.couleurs[1];
  const imagePochette = canvasPochette(oeuvre, 512);

  const laque = mat('#15111f', { rugosite: 0.32, metal: 0.35 });
  const alu = mat('#b9bec8', { rugosite: 0.28, metal: 0.9 });
  const caoutchouc = mat('#0c0c10', { rugosite: 0.9 });
  const neon = mat(biome.accent, { emissif: biome.accent, intensite: 1.6 });
  const ajouter = (geo, m, x = 0, y = 0, z = 0) => {
    const o = new THREE.Mesh(geo, m);
    o.position.set(x, y, z);
    g.add(o);
    return o;
  };

  // --- Console et platine ---
  ajouter(new RoundedBoxGeometry(3.2, 1.0, 1.6, 3, 0.08), laque, 0, 0.5, -0.3);
  ajouter(new THREE.BoxGeometry(3.0, 0.04, 0.02), neon, 0, 0.82, 0.51);
  const socle = ajouter(new RoundedBoxGeometry(1.55, 0.14, 1.2, 2, 0.04), mat('#2a2233', { rugosite: 0.45, metal: 0.2 }), -0.45, 1.07, -0.3);
  socle.castShadow = true;
  const plateau = new THREE.Group();
  plateau.position.set(-0.6, 1.16, -0.3);
  g.add(plateau);
  const cylindre = (r, h, m, seg = 48) => new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), m);
  plateau.add(cylindre(0.56, 0.05, alu));
  const disque = new THREE.Group();
  disque.position.y = 0.032;
  plateau.add(disque);
  const vinyle = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.54, 0.012, 64), [
    caoutchouc,
    courber(new THREE.MeshStandardMaterial({ map: textureVinyle(imagePochette), roughness: 0.35, metalness: 0.1 })),
    caoutchouc,
  ]);
  disque.add(vinyle);
  const axe = cylindre(0.012, 0.06, alu, 8);
  axe.position.y = 0.03;
  disque.add(axe);
  // Bras de lecture : pivot, contrepoids, tube, cellule.
  const pivotBras = new THREE.Group();
  pivotBras.position.set(0.05, 1.2, -0.75);
  g.add(pivotBras);
  pivotBras.add(cylindre(0.06, 0.08, alu, 16));
  const contrepoids = cylindre(0.05, 0.1, mat('#30303a', { rugosite: 0.4, metal: 0.8 }), 16);
  contrepoids.rotation.x = Math.PI / 2;
  contrepoids.position.set(0, 0.07, -0.14);
  pivotBras.add(contrepoids);
  const tube = cylindre(0.012, 0.72, alu, 8);
  tube.rotation.x = Math.PI / 2;
  tube.position.set(0, 0.07, 0.34);
  pivotBras.add(tube);
  const cellule = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.03, 0.11), caoutchouc);
  cellule.position.set(0, 0.055, 0.72);
  pivotBras.add(cellule);
  const REPOS = 0.0;
  const LECTURE = -0.5; // vers le disque (−X)

  // Boutons et vu-mètre sur la console.
  for (const [x, c] of [
    [0.55, '#f2f2f2'],
    [0.75, accent],
  ])
    ajouter(new THREE.CylinderGeometry(0.06, 0.06, 0.05, 16), mat(c, { rugosite: 0.35, metal: 0.5 }), x, 1.03, 0.25);
  // Matériau propre : son intensité varie avec le son (le cache de matériaux est partagé).
  const vumetre = ajouter(
    new THREE.PlaneGeometry(0.5, 0.18),
    courber(new THREE.MeshStandardMaterial({ color: '#1b1626', emissive: accent, emissiveIntensity: 0.1 })),
    1.05,
    1.0,
    0.505,
  );
  vumetre.userData.sansContour = true;

  // --- Enceintes de part et d'autre ---
  const membranes = [];
  const matMembrane = mat('#26222e', { rugosite: 0.7 });
  const matCache = mat('#3c3646', { rugosite: 0.4, metal: 0.3 });
  for (const x of [-2.25, 2.25]) {
    ajouter(new RoundedBoxGeometry(1.0, 2.5, 0.9, 2, 0.06), laque, x, 1.25, -0.4);
    for (const [y, r] of [
      [0.75, 0.36],
      [1.62, 0.26],
    ]) {
      const anneau = ajouter(new THREE.TorusGeometry(r, 0.035, 8, 32), alu, x, y, 0.06);
      anneau.castShadow = false;
      const membrane = new THREE.Mesh(new THREE.ConeGeometry(r * 0.95, 0.14, 32, 1, true), matMembrane);
      membrane.rotation.x = -Math.PI / 2;
      membrane.position.set(x, y, 0.02);
      g.add(membrane);
      const cache = new THREE.Mesh(new THREE.SphereGeometry(r * 0.3, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), matCache);
      cache.rotation.x = Math.PI / 2;
      cache.position.set(x, y, -0.03);
      g.add(cache);
      membranes.push({ membrane, cache, z: 0.02 });
    }
    ajouter(new THREE.SphereGeometry(0.07, 12, 8), alu, x, 2.18, 0.04);
  }

  // --- Égaliseur ---
  const geoBande = new THREE.BoxGeometry(0.13, 1, 0.08);
  geoBande.translate(0, 0.5, 0);
  const bandes = [];
  const couleurBande = new THREE.Color();
  for (let i = 0; i < NB_BANDES; i++) {
    couleurBande.set(biome.accent).lerp(new THREE.Color(accent), i / (NB_BANDES - 1));
    const b = new THREE.Mesh(geoBande, mat(`#${couleurBande.getHexString()}`, { emissif: `#${couleurBande.getHexString()}`, intensite: 1.8 }));
    b.position.set(-1.35 + (i / (NB_BANDES - 1)) * 2.7, 1.0, -1.02);
    b.scale.y = 0.04;
    b.castShadow = false;
    g.add(b);
    bandes.push(b);
  }

  // --- Pochette géante qui se retourne ---
  const cadre = new THREE.Group();
  cadre.position.set(0, 3.25, -1.25);
  cadre.rotation.x = -0.06;
  g.add(cadre);
  const pivotPochette = new THREE.Group();
  cadre.add(pivotPochette);
  const geoFace = new THREE.PlaneGeometry(3.3, 3.3);
  const recto = new THREE.Mesh(geoFace, courber(new THREE.MeshBasicMaterial({ map: texture(imagePochette), toneMapped: false })));
  recto.position.z = 0.04;
  const verso = new THREE.Mesh(geoFace, courber(new THREE.MeshBasicMaterial({ map: textureVerso(oeuvre, style.couleurs), toneMapped: false })));
  verso.rotation.y = Math.PI;
  verso.position.z = -0.04;
  for (const f of [recto, verso]) {
    f.userData.sansContour = true;
    pivotPochette.add(f);
  }
  const tranche = new THREE.Mesh(new THREE.BoxGeometry(3.36, 3.36, 0.06), mat('#0d0b12', { rugosite: 0.6 }));
  pivotPochette.add(tranche);
  pivotPochette.rotation.y = Math.PI;
  // Montant qui porte la pochette.
  ajouter(new THREE.BoxGeometry(0.12, 1.6, 0.12), alu, 0, 0.8 + 0.6, -1.45);

  // Halo au sol qui bat avec le niveau sonore.
  const halo = new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.045, 8, 64), neon);
  halo.rotation.x = Math.PI / 2;
  halo.position.set(0, 0.05, 1.2);
  halo.castShadow = false;
  g.add(halo);

  let retournement = 0; // 0 : verso, 1 : recto
  let bras = REPOS;
  let angleDisque = 0;
  const niveaux = new Float32Array(NB_BANDES);

  return {
    groupe: g,
    collisions: [
      { x: 0, z: -0.3, r: 1.9 },
      { x: -2.25, z: -0.4, r: 0.75 },
      { x: 2.25, z: -0.4, r: 0.75 },
    ],
    activer() {
      lecteur().jouer(oeuvre);
    },
    estActif() {
      return lecteur().courant?.id === oeuvre.id;
    },
    libelleAction: 'Écouter',
    animer(t, ctx) {
      const L = lecteur();
      const selectionne = L.courant?.id === oeuvre.id;
      const joue = selectionne && !L.enPause;
      const dt = ctx?.dt ?? 0.016;
      const reduit = ctx?.reduit;
      const viser = (v, cible, vitesse) => (reduit ? cible : v + (cible - v) * Math.min(1, dt * vitesse));
      retournement = viser(retournement, selectionne ? 1 : 0, 3.2);
      pivotPochette.rotation.y = Math.PI * (1 - lisse(retournement));
      bras = viser(bras, joue ? LECTURE : REPOS, 2.5);
      pivotBras.rotation.y = bras;
      if (joue && !reduit) angleDisque += dt * TOURS_PAR_SECONDE * Math.PI * 2;
      disque.rotation.y = -angleDisque;

      const niveau = joue ? (ctx?.niveau ?? 0) : 0;
      if (joue && ctx?.spectre) niveaux.set(ctx.spectre);
      else niveaux.fill(0);
      bandes.forEach((b, i) => {
        const cible = 0.04 + niveaux[i] * 0.6;
        b.scale.y += (cible - b.scale.y) * Math.min(1, dt * 18);
      });
      const pousse = reduit ? 0 : niveau * 0.09;
      for (const m of membranes) {
        m.membrane.position.z = m.z + pousse;
        m.cache.position.z = -0.03 + pousse;
      }
      const s = 1 + (reduit ? 0 : niveau * 0.12 + 0.03 * Math.sin(t * 2 * Math.PI * 1.6));
      halo.scale.set(s, s, 1);
      vumetre.material.emissiveIntensity = 0.1 + niveau * 2.5;
    },
  };
}

const lisse = (x) => x * x * (3 - 2 * x);
